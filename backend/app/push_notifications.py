import base64
import hashlib
import json
import logging
import re
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse
from uuid import uuid4

import httpx

from app.config import Settings

logger = logging.getLogger(__name__)
PUSH_ENDPOINT_SUFFIXES = (
    "fcm.googleapis.com",
    "push.services.mozilla.com",
    "notify.windows.com",
    "push.apple.com",
)
RISK_LEVELS = ("Rendah", "Sedang", "Tinggi", "Sangat Tinggi")


class PushNotificationError(RuntimeError):
    pass


def hash_endpoint(endpoint: str) -> str:
    return hashlib.sha256(endpoint.encode("utf-8")).hexdigest()


def _decode_key(value: str, expected_length: int, name: str) -> bytes:
    if not re.fullmatch(r"[A-Za-z0-9_-]+={0,2}", value):
        raise ValueError(f"{name} must be URL-safe base64.")
    try:
        decoded = base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
    except ValueError as error:
        raise ValueError(f"{name} must be URL-safe base64.") from error
    if len(decoded) != expected_length:
        raise ValueError(f"{name} has an invalid length.")
    return decoded


def validate_browser_subscription(value: dict[str, Any]) -> dict[str, Any]:
    endpoint = value.get("endpoint")
    keys = value.get("keys")
    if not isinstance(endpoint, str) or len(endpoint) > 2048:
        raise ValueError("Push endpoint is missing or too long.")
    try:
        parsed = urlparse(endpoint)
        hostname = (parsed.hostname or "").lower().rstrip(".")
        port = parsed.port
    except ValueError as error:
        raise ValueError("Push endpoint is not a valid HTTPS URL.") from error
    allowed_host = any(
        hostname == suffix or hostname.endswith(f".{suffix}")
        for suffix in PUSH_ENDPOINT_SUFFIXES
    )
    if (
        parsed.scheme != "https"
        or not hostname
        or parsed.username
        or parsed.password
        or port not in {None, 443}
        or not allowed_host
    ):
        raise ValueError("Push endpoint must use an approved HTTPS push service.")
    if not isinstance(keys, dict):
        raise ValueError("Push subscription keys are missing.")

    p256dh = keys.get("p256dh")
    auth = keys.get("auth")
    if not isinstance(p256dh, str) or not isinstance(auth, str):
        raise ValueError("Push subscription keys are invalid.")
    public_key = _decode_key(p256dh, 65, "p256dh")
    _decode_key(auth, 16, "auth")
    if public_key[0] != 4:
        raise ValueError("p256dh must be an uncompressed P-256 public key.")
    return {"endpoint": endpoint, "keys": {"p256dh": p256dh, "auth": auth}}


def _empty_region_state(levels: dict[str, Any] | None = None) -> dict[str, str | None]:
    levels = levels or {}
    return {
        "last_notified_flood_level": levels.get("flood"),
        "last_notified_landslide_level": levels.get("landslide"),
    }


class PushSubscriptionStore:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._subscriptions: dict[str, dict[str, Any]] = {}
        self._deliveries: dict[tuple[str, str], dict[str, Any]] = {}

    def _uses_memory(self) -> bool:
        return self.settings.push_subscription_store == "memory"

    def require_database(self) -> tuple[str, str]:
        if not self.settings.supabase_url or not self.settings.supabase_service_role_key:
            raise PushNotificationError(
                "Push notifications require SUPABASE_URL and backend-only SUPABASE_SERVICE_ROLE_KEY."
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
            logger.warning("Push subscription storage request failed for table %s", table)
            raise PushNotificationError(
                f"Push subscription storage is unavailable for {table}."
            ) from error
        if not response.content:
            return []
        try:
            result = response.json()
        except ValueError as error:
            raise PushNotificationError(
                f"Push subscription storage returned invalid JSON for {table}."
            ) from error
        if not isinstance(result, list):
            raise PushNotificationError(
                f"Push subscription storage returned an invalid response for {table}."
            )
        return result

    async def upsert_subscription(
        self,
        subscription: dict[str, Any],
        region_codes: list[str],
        current_levels: dict[str, dict[str, str | None]],
    ) -> dict[str, Any]:
        endpoint = subscription["endpoint"]
        endpoint_hash = hash_endpoint(endpoint)
        now = datetime.now(timezone.utc).isoformat()
        if self._uses_memory():
            existing = self._subscriptions.get(endpoint_hash)
            subscription_id = existing["id"] if existing else str(uuid4())
            old_regions = existing["regions"] if existing else {}
            regions = {
                code: old_regions.get(code, _empty_region_state(current_levels.get(code)))
                for code in region_codes
            }
            self._subscriptions[endpoint_hash] = {
                "id": subscription_id,
                "endpoint_hash": endpoint_hash,
                "endpoint": endpoint,
                "keys": dict(subscription["keys"]),
                "regions": regions,
                "created_at": existing["created_at"] if existing else now,
                "updated_at": now,
            }
            return {"subscriptionId": subscription_id, "regionCodes": list(region_codes)}

        rows = await self.request(
            "POST",
            "push_subscriptions",
            params=[("on_conflict", "endpoint_hash")],
            payload={
                "endpoint_hash": endpoint_hash,
                "endpoint": endpoint,
                "p256dh": subscription["keys"]["p256dh"],
                "auth": subscription["keys"]["auth"],
                "updated_at": now,
            },
            prefer="resolution=merge-duplicates,return=representation",
        )
        if len(rows) != 1 or not rows[0].get("id"):
            raise PushNotificationError("Push subscription was not saved.")
        subscription_id = str(rows[0]["id"])
        existing_regions = await self.request(
            "GET",
            "push_subscription_regions",
            params=[
                ("select", "region_code"),
                ("subscription_id", f"eq.{subscription_id}"),
            ],
        )
        existing_codes = {row["region_code"] for row in existing_regions}
        selected_codes = set(region_codes)
        for removed_code in existing_codes - selected_codes:
            await self.request(
                "DELETE",
                "push_subscription_regions",
                params=[
                    ("subscription_id", f"eq.{subscription_id}"),
                    ("region_code", f"eq.{removed_code}"),
                ],
                prefer="return=minimal",
            )
        new_rows = [
            {
                "subscription_id": subscription_id,
                "region_code": code,
                **_empty_region_state(current_levels.get(code)),
            }
            for code in selected_codes - existing_codes
        ]
        if new_rows:
            await self.request(
                "POST",
                "push_subscription_regions",
                payload=new_rows,
                prefer="return=minimal",
            )
        return {"subscriptionId": subscription_id, "regionCodes": list(region_codes)}

    async def delete_subscription(self, endpoint: str) -> None:
        endpoint_hash = hash_endpoint(endpoint)
        if self._uses_memory():
            self._subscriptions.pop(endpoint_hash, None)
            return
        await self.request(
            "DELETE",
            "push_subscriptions",
            params=[("endpoint_hash", f"eq.{endpoint_hash}")],
            prefer="return=minimal",
        )

    async def get_subscription(self, subscription_id: str) -> dict[str, Any] | None:
        if self._uses_memory():
            return next(
                (
                    dict(row)
                    for row in self._subscriptions.values()
                    if row["id"] == subscription_id
                ),
                None,
            )
        rows = await self.request(
            "GET",
            "push_subscriptions",
            params=[
                ("select", "id,endpoint,p256dh,auth"),
                ("id", f"eq.{subscription_id}"),
                ("limit", "1"),
            ],
        )
        if not rows:
            return None
        row = rows[0]
        region_rows = await self.request(
            "GET",
            "push_subscription_regions",
            params=[
                (
                    "select",
                    "region_code,last_notified_flood_level,last_notified_landslide_level",
                ),
                ("subscription_id", f"eq.{subscription_id}"),
            ],
        )
        return {
            **row,
            "keys": {"p256dh": row["p256dh"], "auth": row["auth"]},
            "regions": {
                item["region_code"]: {
                    "last_notified_flood_level": item["last_notified_flood_level"],
                    "last_notified_landslide_level": item["last_notified_landslide_level"],
                }
                for item in region_rows
            },
        }

    async def active_subscriptions(self) -> list[dict[str, Any]]:
        if self._uses_memory():
            subscriptions = list(self._subscriptions.values())
        else:
            parents = await self.request(
                "GET",
                "push_subscriptions",
                params=[("select", "id,endpoint,p256dh,auth"), ("limit", "10000")],
            )
            region_rows = await self.request(
                "GET",
                "push_subscription_regions",
                params=[
                    (
                        "select",
                        "subscription_id,region_code,last_notified_flood_level,"
                        "last_notified_landslide_level",
                    ),
                    ("limit", "10000"),
                ],
            )
            regions_by_subscription: dict[str, dict[str, Any]] = {}
            for item in region_rows:
                regions_by_subscription.setdefault(item["subscription_id"], {})[
                    item["region_code"]
                ] = {
                    "last_notified_flood_level": item["last_notified_flood_level"],
                    "last_notified_landslide_level": item["last_notified_landslide_level"],
                }
            subscriptions = [
                {
                    **row,
                    "keys": {"p256dh": row["p256dh"], "auth": row["auth"]},
                    "regions": regions_by_subscription.get(row["id"], {}),
                }
                for row in parents
            ]
        return [
            {
                "id": subscription["id"],
                "endpoint": subscription["endpoint"],
                "keys": subscription["keys"],
                "region_code": region_code,
                **region_state,
            }
            for subscription in subscriptions
            for region_code, region_state in subscription["regions"].items()
        ]

    async def delete_by_id(self, subscription_id: str) -> None:
        if self._uses_memory():
            for endpoint_hash, row in list(self._subscriptions.items()):
                if row["id"] == subscription_id:
                    del self._subscriptions[endpoint_hash]
            return
        await self.request(
            "DELETE",
            "push_subscriptions",
            params=[("id", f"eq.{subscription_id}")],
            prefer="return=minimal",
        )

    async def claim_delivery(self, subscription_id: str, event_key: str) -> bool:
        if self._uses_memory():
            key = (subscription_id, event_key)
            if key in self._deliveries:
                return False
            self._deliveries[key] = {"status": "sending", "attempts": 0}
            return True
        rows = await self.request(
            "POST",
            "push_notification_deliveries",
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

    async def record_delivery(
        self,
        subscription_id: str,
        event_key: str,
        values: dict[str, Any],
    ) -> None:
        if self._uses_memory():
            self._deliveries[(subscription_id, event_key)].update(values)
            return
        await self.request(
            "PATCH",
            "push_notification_deliveries",
            params=[
                ("subscription_id", f"eq.{subscription_id}"),
                ("event_key", f"eq.{event_key}"),
            ],
            payload=values,
            prefer="return=minimal",
        )

    async def set_last_notified_level(
        self,
        subscription_id: str,
        region_code: str,
        hazard_type: str,
        level: str,
    ) -> None:
        column = (
            "last_notified_flood_level"
            if hazard_type == "flood"
            else "last_notified_landslide_level"
        )
        if self._uses_memory():
            for row in self._subscriptions.values():
                if row["id"] == subscription_id:
                    row["regions"][region_code][column] = level
                    return
            return
        await self.request(
            "PATCH",
            "push_subscription_regions",
            params=[
                ("subscription_id", f"eq.{subscription_id}"),
                ("region_code", f"eq.{region_code}"),
            ],
            payload={column: level},
            prefer="return=minimal",
        )
