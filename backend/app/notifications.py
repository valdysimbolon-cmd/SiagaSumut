import hashlib
import logging
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Awaitable, Callable
from urllib.parse import quote
from uuid import uuid4

import httpx

from app.config import Settings
from app.log_sanitizer import safe_error_summary

logger = logging.getLogger(__name__)
LEVEL_ORDER = ("Rendah", "Sedang", "Tinggi", "Sangat Tinggi")
MAX_DELIVERY_ATTEMPTS = 3


class NotificationError(RuntimeError):
    pass


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def rising_above_threshold(
    previous_level: str | None,
    current_level: str,
    threshold: str,
) -> bool:
    if previous_level not in LEVEL_ORDER or current_level not in LEVEL_ORDER or threshold not in LEVEL_ORDER:
        return False
    return LEVEL_ORDER.index(previous_level) < LEVEL_ORDER.index(current_level) and (
        LEVEL_ORDER.index(current_level) >= LEVEL_ORDER.index(threshold)
    )


def alert_event_key(risk: dict[str, Any]) -> str:
    fields = (
        risk["region_code"],
        risk["forecast_date"],
        risk["hazard_type"],
        risk["model_version"],
        risk["level"],
    )
    return hashlib.sha256("|".join(str(value) for value in fields).encode("utf-8")).hexdigest()


def _compact_context(values: list[str] | None, fallback: str) -> str:
    text = "; ".join(values or []) or fallback
    return text if len(text) <= 280 else f"{text[:277].rstrip()}..."


def build_alert_message(risk: dict[str, Any], app_url: str) -> str:
    hazard = "banjir" if risk["hazard_type"] == "flood" else "longsor"
    factors = _compact_context(risk.get("main_factors"), "Faktor rinci tidak tersedia.")
    actions = _compact_context(risk.get("actions"), "Ikuti informasi resmi BMKG, BNPB, dan BPBD.")
    generated_at = risk.get("generated_at") or "waktu pembaruan tidak tersedia"
    return (
        f"SiagaSumut · Risiko {hazard} meningkat\n"
        f"Wilayah: {risk['region_name']}\n"
        f"Tanggal prakiraan: {risk['forecast_date']}\n"
        f"Skor formula-v1: {risk['score']}/100 ({risk['level']})\n"
        f"Alasan: {factors}\n"
        f"Tindakan: {actions}\n"
        f"Diperbarui: {generated_at}\n"
        "Ini bukan peringatan resmi; ikuti informasi BMKG, BNPB, dan BPBD.\n"
        f"Lihat rincian: {app_url}"
    )


class NotificationStore:
    def __init__(self, settings: Settings):
        self.settings = settings

    def require_database(self) -> tuple[str, str]:
        if not self.settings.supabase_url or not self.settings.supabase_service_role_key:
            raise NotificationError(
                "Notifikasi memerlukan SUPABASE_URL dan backend-only SUPABASE_SERVICE_ROLE_KEY."
            )
        return self.settings.supabase_url, self.settings.supabase_service_role_key

    async def request(
        self,
        method: str,
        table: str,
        *,
        params: list[tuple[str, str]] | None = None,
        payload: Any = None,
        prefer: str | None = None,
    ) -> list[dict[str, Any]]:
        base_url, key = self.require_database()
        headers = {"apikey": key, "Content-Type": "application/json"}
        if not key.startswith("sb_secret_"):
            headers["Authorization"] = f"Bearer {key}"
        if prefer:
            headers["Prefer"] = prefer
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.request(
                    method,
                    f"{base_url}/rest/v1/{table}",
                    params=params,
                    headers=headers,
                    json=payload,
                )
                response.raise_for_status()
        except (httpx.RequestError, httpx.HTTPStatusError) as error:
            logger.warning("Notification storage request failed for table %s", table)
            raise NotificationError(f"Notification storage is unavailable for {table}.") from error
        if not response.content:
            return []
        try:
            result = response.json()
        except ValueError as error:
            raise NotificationError(f"Notification storage returned invalid JSON for {table}.") from error
        if not isinstance(result, list):
            raise NotificationError(f"Notification storage returned an invalid response for {table}.")
        return result

    async def create_subscription(
        self,
        region_code: str,
        hazard_type: str,
        threshold: str,
        channel: str,
    ) -> tuple[dict[str, Any], str, str]:
        code = secrets.token_urlsafe(18)
        management_token = secrets.token_urlsafe(32)
        now = datetime.now(timezone.utc)
        record = {
            "id": str(uuid4()),
            "region_code": region_code,
            "hazard_type": hazard_type,
            "threshold": threshold,
            "channel": channel,
            "status": "pending",
            "consent_at": now.isoformat(),
            "consent_version": "v1",
            "link_token_hash": hash_token(code),
            "link_expires_at": (now + timedelta(minutes=20)).isoformat(),
            "management_token_hash": hash_token(management_token),
        }
        rows = await self.request(
            "POST",
            "notification_subscriptions",
            payload=record,
            prefer="return=representation",
        )
        if len(rows) != 1:
            raise NotificationError("Notification subscription was not created.")
        return rows[0], code, management_token

    async def get_subscription(self, subscription_id: str) -> dict[str, Any] | None:
        rows = await self.request(
            "GET",
            "notification_subscriptions",
            params=[
                (
                    "select",
                    "id,region_code,hazard_type,threshold,channel,status,consent_at,management_token_hash",
                ),
                ("id", f"eq.{subscription_id}"),
                ("limit", "1"),
            ],
        )
        return rows[0] if rows else None

    async def update_subscription(
        self,
        subscription_id: str,
        values: dict[str, Any],
    ) -> dict[str, Any] | None:
        rows = await self.request(
            "PATCH",
            "notification_subscriptions",
            params=[
                ("id", f"eq.{subscription_id}"),
                ("select", "id,region_code,hazard_type,threshold,channel,status,consent_at,link_expires_at"),
            ],
            payload=values,
            prefer="return=representation",
        )
        return rows[0] if rows else None

    async def find_pending_code(self, code: str) -> dict[str, Any] | None:
        rows = await self.request(
            "GET",
            "notification_subscriptions",
            params=[
                ("select", "id,channel,region_code,hazard_type,threshold,status"),
                ("link_token_hash", f"eq.{hash_token(code)}"),
                ("status", "eq.pending"),
                ("link_expires_at", f"gt.{datetime.now(timezone.utc).isoformat()}"),
                ("limit", "1"),
            ],
        )
        return rows[0] if rows else None

    async def find_active_destination(self, channel: str, destination: str) -> list[dict[str, Any]]:
        return await self.request(
            "GET",
            "notification_subscriptions",
            params=[
                ("select", "id"),
                ("channel", f"eq.{channel}"),
                ("destination", f"eq.{destination}"),
                ("status", "eq.active"),
            ],
        )

    async def active_subscriptions(self) -> list[dict[str, Any]]:
        return await self.request(
            "GET",
            "notification_subscriptions",
            params=[
                ("select", "id,region_code,hazard_type,threshold,channel,destination,status"),
                ("status", "eq.active"),
            ],
        )

    async def claim_delivery(self, subscription_id: str, event_key: str) -> bool:
        rows = await self.request(
            "POST",
            "notification_deliveries",
            params=[("on_conflict", "subscription_id,event_key")],
            payload={
                "subscription_id": subscription_id,
                "event_key": event_key,
                "status": "sending",
                "attempts": 0,
            },
            prefer="resolution=ignore-duplicates,return=representation",
        )
        return bool(rows)

    async def update_delivery(
        self,
        subscription_id: str,
        event_key: str,
        values: dict[str, Any],
    ) -> None:
        await self.request(
            "PATCH",
            "notification_deliveries",
            params=[
                ("subscription_id", f"eq.{subscription_id}"),
                ("event_key", f"eq.{event_key}"),
            ],
            payload=values,
            prefer="return=minimal",
        )


def activation_url(settings: Settings, channel: str, code: str) -> str:
    if channel == "telegram":
        if not settings.telegram_bot_username:
            raise NotificationError("TELEGRAM_BOT_USERNAME belum dikonfigurasi.")
        return f"https://t.me/{settings.telegram_bot_username}?start={quote(code)}"
    if not settings.whatsapp_business_phone:
        raise NotificationError("WHATSAPP_BUSINESS_PHONE belum dikonfigurasi.")
    return f"https://wa.me/{settings.whatsapp_business_phone}?text={quote(f'AKTIFKAN {code}')}"


def provider_ready(settings: Settings, channel: str) -> bool:
    if channel == "telegram":
        return bool(settings.telegram_bot_token and settings.telegram_bot_username and settings.telegram_webhook_secret)
    if channel == "whatsapp":
        return bool(
            settings.whatsapp_access_token
            and settings.whatsapp_phone_number_id
            and settings.whatsapp_business_phone
            and settings.whatsapp_app_secret
            and settings.whatsapp_verify_token
            and settings.whatsapp_template_name
        )
    return False


async def send_provider_message(
    settings: Settings,
    channel: str,
    destination: str,
    risk: dict[str, Any],
) -> None:
    message = build_alert_message(risk, settings.notification_app_url)
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            if channel == "telegram":
                if not provider_ready(settings, channel):
                    raise NotificationError("Konfigurasi bot Telegram resmi belum lengkap.")
                response = await client.post(
                    f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage",
                    json={"chat_id": destination, "text": message, "disable_web_page_preview": True},
                )
            elif channel == "whatsapp":
                if not provider_ready(settings, channel):
                    raise NotificationError("Konfigurasi WhatsApp Business Platform belum lengkap.")
                parts = [
                    risk["region_name"],
                    "banjir" if risk["hazard_type"] == "flood" else "longsor",
                    str(risk["score"]),
                    risk["level"],
                    str(risk["forecast_date"]),
                    _compact_context(risk.get("main_factors"), "Tidak tersedia"),
                    _compact_context(risk.get("actions"), "Ikuti arahan resmi"),
                    str(risk.get("generated_at") or "Tidak tersedia"),
                    settings.notification_app_url,
                ]
                response = await client.post(
                    f"https://graph.facebook.com/{settings.whatsapp_api_version}/"
                    f"{settings.whatsapp_phone_number_id}/messages",
                    headers={"Authorization": f"Bearer {settings.whatsapp_access_token}"},
                    json={
                        "messaging_product": "whatsapp",
                        "to": destination,
                        "type": "template",
                        "template": {
                            "name": settings.whatsapp_template_name,
                            "language": {"code": settings.whatsapp_template_language},
                            "components": [{
                                "type": "body",
                                "parameters": [{"type": "text", "text": value} for value in parts],
                            }],
                        },
                    },
                )
            else:
                raise NotificationError("Kanal notifikasi tidak didukung.")
            response.raise_for_status()
            try:
                provider_result = response.json()
            except ValueError as error:
                raise NotificationError(f"Provider {channel} returned invalid JSON.") from error
            if not isinstance(provider_result, dict):
                raise NotificationError(f"Provider {channel} returned an invalid response.")
            if channel == "telegram" and provider_result.get("ok") is not True:
                raise NotificationError("Provider Telegram did not acknowledge the message.")
            if channel == "whatsapp":
                messages = provider_result.get("messages")
                if not isinstance(messages, list) or not any(
                    item.get("id")
                    for item in messages
                    if isinstance(item, dict)
                ):
                    raise NotificationError("Provider WhatsApp did not acknowledge the message.")
    except (httpx.RequestError, httpx.HTTPStatusError) as error:
        raise NotificationError(f"Provider {channel} gagal menerima notifikasi.") from error


async def deliver_with_retries(
    sender: Callable[[], Awaitable[None]],
    sleep: Callable[[float], Awaitable[None]],
) -> int:
    for attempt in range(1, MAX_DELIVERY_ATTEMPTS + 1):
        try:
            await sender()
            return attempt
        except NotificationError:
            if attempt == MAX_DELIVERY_ATTEMPTS:
                raise
            await sleep(float(2 ** (attempt - 1)))
    raise NotificationError("Provider gagal setelah batas percobaan.")


async def dispatch_risk_alerts(
    settings: Settings,
    previous_risks: list[dict[str, Any]],
    current_risks: list[dict[str, Any]],
    store: NotificationStore,
    sleep: Callable[[float], Awaitable[None]],
    min_interval_seconds: float = 1.0,
) -> dict[str, int]:
    previous_by_key = {
        (
            row["region_code"],
            row["forecast_date"],
            row["hazard_type"],
            row["model_version"],
        ): row
        for row in previous_risks
    }
    subscriptions = await store.active_subscriptions()
    counts = {
        "eligible": 0,
        "sent": 0,
        "failed": 0,
        "deduplicated": 0,
        "attempts": 0,
        "storageErrors": 0,
    }
    stop_dispatch = False
    for risk in current_risks:
        if stop_dispatch:
            break
        key = (risk["region_code"], risk["forecast_date"], risk["hazard_type"], risk["model_version"])
        previous = previous_by_key.get(key)
        if not previous or not rising_above_threshold(
            previous.get("level"),
            risk.get("level", ""),
            "Tinggi",
        ):
            continue
        event_key = alert_event_key(risk)
        for subscription in subscriptions:
            if (
                subscription.get("region_code") != risk["region_code"]
                or subscription.get("hazard_type") != risk["hazard_type"]
                or subscription.get("status") != "active"
                or not rising_above_threshold(
                    previous.get("level"),
                    risk.get("level", ""),
                    subscription.get("threshold", "Tinggi"),
                )
            ):
                continue
            counts["eligible"] += 1
            try:
                claimed = await store.claim_delivery(subscription["id"], event_key)
            except NotificationError as error:
                counts["storageErrors"] += 1
                stop_dispatch = True
                logger.warning("Could not claim risk notification delivery: %s", safe_error_summary(error))
                break
            if not claimed:
                counts["deduplicated"] += 1
                continue
            try:
                attempts = await deliver_with_retries(
                    lambda: send_provider_message(
                        settings,
                        subscription["channel"],
                        subscription["destination"],
                        risk,
                    ),
                    sleep,
                )
            except NotificationError as error:
                counts["attempts"] += MAX_DELIVERY_ATTEMPTS
                counts["failed"] += 1
                logger.warning("Risk notification delivery failed for subscription %s", subscription["id"])
                delivery_values = {
                    "status": "failed",
                    "attempts": MAX_DELIVERY_ATTEMPTS,
                    "last_error": str(error)[:250],
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }
            else:
                counts["attempts"] += attempts
                counts["sent"] += 1
                delivery_values = {
                    "status": "sent",
                    "attempts": attempts,
                    "sent_at": datetime.now(timezone.utc).isoformat(),
                    "last_error": None,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }
            try:
                await store.update_delivery(
                    subscription["id"],
                    event_key,
                    delivery_values,
                )
            except NotificationError as error:
                counts["storageErrors"] += 1
                stop_dispatch = True
                logger.warning("Could not record risk notification delivery result: %s", safe_error_summary(error))
            if min_interval_seconds:
                await sleep(min_interval_seconds)
    return counts
