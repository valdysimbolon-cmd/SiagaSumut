import hashlib
import hmac
import json
import logging
import re
import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Any, Literal

from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse

from app.config import Settings
from app.models import (
    CitizenReportCreate,
    CitizenReportModeration,
    CitizenReportResponse,
    ModelMetadataResponse,
    NotificationSubscriptionCreate,
    NotificationSubscriptionCreated,
    NotificationSubscriptionResponse,
    NotificationSubscriptionUpdate,
    RegionHistoryResponse,
    RegionResponse,
    RiskForecastResponse,
)
from app.notifications import (
    NotificationError,
    NotificationStore,
    activation_url,
    hash_token,
    provider_ready,
)
from app.repository import DataSourceUnavailable, Repository
from app.reports import ReportError, ReportStore

logger = logging.getLogger(__name__)
settings = Settings.from_environment()
repository = Repository(settings)
notification_store = NotificationStore(settings)
report_store = ReportStore(settings)


async def _read_webhook_payload(request: Request) -> tuple[dict[str, Any], bytes]:
    body = await request.body()
    if len(body) > 1_000_000:
        raise HTTPException(status_code=413, detail="Payload webhook terlalu besar.")
    try:
        payload = json.loads(body)
    except json.JSONDecodeError as error:
        raise HTTPException(status_code=422, detail="Payload webhook bukan JSON yang valid.") from error
    if not isinstance(payload, dict):
        raise HTTPException(status_code=422, detail="Payload webhook harus berupa objek JSON.")
    return payload, body

app = FastAPI(
    title="SiagaSumut API",
    description="API data wilayah dan prakiraan risiko SiagaSumut.",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Admin-Token"],
)


@app.exception_handler(DataSourceUnavailable)
async def handle_data_source_unavailable(request: Request, error: DataSourceUnavailable):
    logger.warning("Returning 503 for %s: %s", request.url.path, error)
    return JSONResponse(status_code=503, content={"detail": str(error)})


@app.get("/health")
async def health():
    region_count = await repository.count_regions()
    if region_count != 33:
        raise HTTPException(
            status_code=503,
            detail=f"Data wilayah belum siap: diharapkan 33 baris, ditemukan {region_count}.",
        )
    return {
        "status": "ok",
        "dataSource": "supabase" if repository.is_remote else "local-profile",
        "regionCount": region_count,
        "supabaseConfigured": repository.is_remote,
    }


@app.get("/regions", response_model=list[RegionResponse])
async def list_regions():
    return await repository.list_regions()


@app.get("/regions/{code}", response_model=RegionResponse)
async def get_region(code: str):
    if len(code) != 4 or not code.isdigit():
        raise HTTPException(status_code=422, detail="Kode BPS harus terdiri dari empat digit.")
    region = await repository.get_region(code)
    if region is None:
        raise HTTPException(status_code=404, detail=f"Wilayah dengan kode BPS {code} tidak ditemukan.")
    return region


@app.get("/regions/{code}/history", response_model=RegionHistoryResponse)
async def get_region_history(code: str):
    if len(code) != 4 or not code.isdigit():
        raise HTTPException(status_code=422, detail="Kode BPS harus terdiri dari empat digit.")
    region = await repository.get_region(code)
    if region is None:
        raise HTTPException(status_code=404, detail=f"Wilayah dengan kode BPS {code} tidak ditemukan.")
    return repository.get_region_history(region)


@app.get("/risks", response_model=list[RiskForecastResponse])
async def list_risks(
    forecast_date: date | None = Query(default=None, alias="date"),
    hazard: Literal["flood", "landslide"] | None = None,
):
    return await repository.list_risks(forecast_date=forecast_date, hazard_type=hazard)


@app.get("/risks/{code}", response_model=list[RiskForecastResponse])
async def list_region_risks(
    code: str,
    days: int = Query(default=3, ge=1, le=7),
    hazard: Literal["flood", "landslide"] | None = None,
):
    if len(code) != 4 or not code.isdigit():
        raise HTTPException(status_code=422, detail="Kode BPS harus terdiri dari empat digit.")
    region = await repository.get_region(code)
    if region is None:
        raise HTTPException(status_code=404, detail=f"Wilayah dengan kode BPS {code} tidak ditemukan.")
    forecasts = await repository.list_risks(hazard_type=hazard)
    return [
        item
        for item in forecasts
        if item.get("region_code", item.get("regionCode")) == code
    ][:days]


@app.get("/models/metadata", response_model=ModelMetadataResponse)
async def list_model_metadata():
    items = await repository.list_model_metadata()
    if items:
        return {"items": items, "status": "available"}
    return {
        "items": [],
        "status": "not-trained",
        "message": "Belum ada metadata model inferensi yang terdaftar.",
    }


def _normalize_citizen_report(row: dict[str, Any]) -> dict[str, Any]:
    relation = row.get("regions")
    if isinstance(relation, list):
        relation = relation[0] if relation else None
    region_name = relation.get("name") if isinstance(relation, dict) else None
    return {**row, "region_name": region_name}


@app.post("/reports", response_model=CitizenReportResponse, status_code=201)
async def create_citizen_report(payload: CitizenReportCreate, request: Request):
    region = await repository.get_region(payload.region_code)
    if region is None:
        raise HTTPException(status_code=404, detail="Wilayah laporan tidak ditemukan.")
    if payload.photo_url:
        parsed = httpx.URL(payload.photo_url)
        if parsed.scheme != "https" or not parsed.host:
            raise HTTPException(status_code=422, detail="Foto harus menggunakan URL HTTPS yang sah.")
    try:
        row = await report_store.create_report(payload.model_dump())
    except ReportError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return _normalize_citizen_report(row)


@app.get("/reports", response_model=list[CitizenReportResponse])
async def list_verified_citizen_reports():
    try:
        rows = await report_store.list_public_reports()
    except ReportError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return [_normalize_citizen_report(row) for row in rows]


@app.get("/admin/reports", response_model=list[CitizenReportResponse])
async def list_admin_citizen_reports(x_admin_token: str | None = Header(default=None, alias="X-Admin-Token")):
    expected = settings.admin_refresh_token
    if not expected:
        raise HTTPException(status_code=503, detail="ADMIN_REFRESH_TOKEN belum dikonfigurasi.")
    if x_admin_token is None or not secrets.compare_digest(x_admin_token, expected):
        raise HTTPException(status_code=403, detail="Token admin tidak valid.")
    try:
        rows = await report_store.list_pending_reports()
    except ReportError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return [_normalize_citizen_report(row) for row in rows]


@app.patch("/admin/reports/{report_id}", response_model=CitizenReportResponse)
async def moderate_citizen_report(
    report_id: str,
    payload: CitizenReportModeration,
    x_admin_token: str | None = Header(default=None, alias="X-Admin-Token"),
):
    expected = settings.admin_refresh_token
    if not expected:
        raise HTTPException(status_code=503, detail="ADMIN_REFRESH_TOKEN belum dikonfigurasi.")
    if x_admin_token is None or not secrets.compare_digest(x_admin_token, expected):
        raise HTTPException(status_code=403, detail="Token admin tidak valid.")
    try:
        row = await report_store.moderate_report(report_id, payload.status, payload.reason)
    except ReportError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return _normalize_citizen_report(row)


def _subscription_public_fields(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "region_code": row["region_code"],
        "hazard_type": row["hazard_type"],
        "threshold": row["threshold"],
        "channel": row["channel"],
        "status": row["status"],
        "consent_at": row["consent_at"],
    }


async def _authorized_subscription(
    subscription_id: str,
    authorization: str | None,
) -> dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token pengelolaan langganan diperlukan.")
    token = authorization.removeprefix("Bearer ").strip()
    if len(token) < 32:
        raise HTTPException(status_code=401, detail="Token pengelolaan tidak valid.")
    try:
        row = await notification_store.get_subscription(subscription_id)
    except NotificationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    if row is None or not hmac.compare_digest(
        row["management_token_hash"],
        hash_token(token),
    ):
        raise HTTPException(status_code=403, detail="Akses langganan ditolak.")
    return row


def _activation_response(
    row: dict,
    management_token: str,
    code: str,
) -> dict:
    try:
        link = activation_url(settings, row["channel"], code)
    except NotificationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return {
        "subscription": _subscription_public_fields(row),
        "management_token": management_token,
        "activation_url": link,
        "link_expires_at": row["link_expires_at"],
    }


@app.post(
    "/notifications/subscriptions",
    response_model=NotificationSubscriptionCreated,
    status_code=201,
)
async def create_notification_subscription(payload: NotificationSubscriptionCreate):
    if payload.consent is not True:
        raise HTTPException(status_code=422, detail="Persetujuan eksplisit wajib diberikan.")
    if not settings.notifications_enabled:
        raise HTTPException(status_code=503, detail="NOTIFICATIONS_ENABLED belum diaktifkan.")
    if not provider_ready(settings, payload.channel):
        raise HTTPException(
            status_code=503,
            detail=f"Kanal {payload.channel} belum dikonfigurasi dengan kredensial resmi.",
        )
    if await repository.get_region(payload.region_code) is None:
        raise HTTPException(status_code=404, detail="Wilayah tidak ditemukan.")
    try:
        row, code, management_token = await notification_store.create_subscription(
            payload.region_code,
            payload.hazard_type,
            payload.threshold,
            payload.channel,
        )
    except NotificationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return _activation_response(row, management_token, code)


@app.get(
    "/notifications/subscriptions/{subscription_id}",
    response_model=NotificationSubscriptionResponse,
)
async def get_notification_subscription(
    subscription_id: str,
    authorization: str | None = Header(default=None),
):
    row = await _authorized_subscription(subscription_id, authorization)
    return _subscription_public_fields(row)


@app.patch(
    "/notifications/subscriptions/{subscription_id}",
    response_model=NotificationSubscriptionCreated,
)
async def update_notification_subscription(
    subscription_id: str,
    payload: NotificationSubscriptionUpdate,
    authorization: str | None = Header(default=None),
):
    row = await _authorized_subscription(subscription_id, authorization)
    if row["status"] == "unsubscribed":
        raise HTTPException(status_code=409, detail="Langganan sudah dihentikan.")
    if not settings.notifications_enabled:
        raise HTTPException(status_code=503, detail="NOTIFICATIONS_ENABLED belum diaktifkan.")
    if not provider_ready(settings, row["channel"]):
        raise HTTPException(
            status_code=503,
            detail=f"Kanal {row['channel']} belum dikonfigurasi dengan kredensial resmi.",
        )
    if await repository.get_region(payload.region_code) is None:
        raise HTTPException(status_code=404, detail="Wilayah tidak ditemukan.")
    code = secrets.token_urlsafe(18)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=20)
    try:
        updated = await notification_store.update_subscription(
            subscription_id,
            {
                "region_code": payload.region_code,
                "hazard_type": payload.hazard_type,
                "threshold": payload.threshold,
                "status": "pending",
                "destination": None,
                "consent_at": datetime.now(timezone.utc).isoformat(),
                "consent_version": "v1",
                "link_token_hash": hash_token(code),
                "link_expires_at": expires_at.isoformat(),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
        )
    except NotificationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    if updated is None:
        raise HTTPException(status_code=404, detail="Langganan tidak ditemukan.")
    return _activation_response(updated, authorization.removeprefix("Bearer ").strip(), code)


@app.delete("/notifications/subscriptions/{subscription_id}", status_code=204)
async def delete_notification_subscription(
    subscription_id: str,
    authorization: str | None = Header(default=None),
):
    await _authorized_subscription(subscription_id, authorization)
    try:
        await notification_store.update_subscription(
            subscription_id,
            {
                "status": "unsubscribed",
                "destination": None,
                "link_token_hash": None,
                "link_expires_at": None,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
        )
    except NotificationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error


@app.post("/webhooks/telegram")
async def telegram_webhook(
    request: Request,
    telegram_secret: str | None = Header(default=None, alias="X-Telegram-Bot-Api-Secret-Token"),
):
    expected = settings.telegram_webhook_secret
    if not expected or not telegram_secret or not hmac.compare_digest(telegram_secret, expected):
        raise HTTPException(status_code=403, detail="Webhook Telegram tidak terverifikasi.")
    payload, _ = await _read_webhook_payload(request)
    message = payload.get("message", {})
    text = message.get("text", "") if isinstance(message, dict) else ""
    chat = message.get("chat", {}) if isinstance(message, dict) else {}
    destination = str(chat.get("id", "")) if isinstance(chat, dict) else ""
    if not destination or not isinstance(text, str):
        return {"ok": True}
    try:
        if text.strip().lower() in {"/stop", "stop"}:
            rows = await notification_store.find_active_destination("telegram", destination)
            for row in rows:
                await notification_store.update_subscription(
                    row["id"],
                    {
                        "status": "unsubscribed",
                        "destination": None,
                        "updated_at": datetime.now(timezone.utc).isoformat(),
                    },
                )
            return {"ok": True, "unsubscribed": len(rows)}
        if not settings.notifications_enabled:
            return {"ok": True, "disabled": True}
        match = re.fullmatch(r"(?:/start|AKTIFKAN)\s+([A-Za-z0-9_-]{20,64})", text.strip())
        if not match:
            return {"ok": True}
        row = await notification_store.find_pending_code(match.group(1))
        if row is None or row["channel"] != "telegram":
            return {"ok": True, "activated": False}
        await notification_store.update_subscription(
            row["id"],
            {
                "status": "active",
                "destination": destination,
                "link_token_hash": None,
                "link_expires_at": None,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
        )
    except NotificationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return {"ok": True, "activated": True}


@app.get("/webhooks/whatsapp")
async def verify_whatsapp_webhook(request: Request):
    query = request.query_params
    if (
        query.get("hub.mode") != "subscribe"
        or not settings.whatsapp_verify_token
        or not hmac.compare_digest(
            query.get("hub.verify_token", ""),
            settings.whatsapp_verify_token,
        )
    ):
        raise HTTPException(status_code=403, detail="Verifikasi webhook WhatsApp gagal.")
    return PlainTextResponse(query.get("hub.challenge", ""))


@app.post("/webhooks/whatsapp")
async def whatsapp_webhook(
    request: Request,
    signature: str | None = Header(default=None, alias="X-Hub-Signature-256"),
):
    secret = settings.whatsapp_app_secret
    payload, body = await _read_webhook_payload(request)
    expected = "sha256=" + hmac.new(
        (secret or "").encode("utf-8"),
        body,
        hashlib.sha256,
    ).hexdigest()
    if not secret or not signature or not hmac.compare_digest(signature, expected):
        raise HTTPException(status_code=403, detail="Webhook WhatsApp tidak terverifikasi.")
    messages = []
    entries = payload.get("entry", [])
    if not isinstance(entries, list):
        raise HTTPException(status_code=422, detail="Payload webhook WhatsApp tidak valid.")
    for entry in entries:
        if not isinstance(entry, dict) or not isinstance(entry.get("changes"), list):
            continue
        for change in entry["changes"]:
            if not isinstance(change, dict):
                continue
            value = change.get("value", {})
            metadata = value.get("metadata", {}) if isinstance(value, dict) else {}
            if (
                isinstance(metadata, dict)
                and metadata.get("phone_number_id") == settings.whatsapp_phone_number_id
            ):
                value_messages = value.get("messages", [])
                if isinstance(value_messages, list):
                    messages.extend(
                        item for item in value_messages if isinstance(item, dict)
                    )
    handled = 0
    try:
        for message in messages:
            destination = str(message.get("from", ""))
            text = (
                message.get("text", {}).get("body", "")
                if message.get("type") == "text"
                else ""
            )
            if not destination or not isinstance(text, str):
                continue
            if text.strip().lower() in {"stop", "berhenti", "unsubscribe"}:
                rows = await notification_store.find_active_destination("whatsapp", destination)
                for row in rows:
                    await notification_store.update_subscription(
                        row["id"],
                        {
                            "status": "unsubscribed",
                            "destination": None,
                            "updated_at": datetime.now(timezone.utc).isoformat(),
                        },
                    )
                handled += len(rows)
                continue
            if not settings.notifications_enabled:
                continue
            match = re.fullmatch(r"AKTIFKAN\s+([A-Za-z0-9_-]{20,64})", text.strip(), re.IGNORECASE)
            if not match:
                continue
            row = await notification_store.find_pending_code(match.group(1))
            if row is None or row["channel"] != "whatsapp":
                continue
            await notification_store.update_subscription(
                row["id"],
                {
                    "status": "active",
                    "destination": destination,
                    "link_token_hash": None,
                    "link_expires_at": None,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                },
            )
            handled += 1
    except NotificationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    return {"ok": True, "handled": handled}


@app.post("/admin/refresh")
async def refresh_data(x_admin_token: str | None = Header(default=None, alias="X-Admin-Token")):
    expected = settings.admin_refresh_token
    if expected is None:
        raise HTTPException(status_code=503, detail="ADMIN_REFRESH_TOKEN belum dikonfigurasi.")
    if x_admin_token is None or not secrets.compare_digest(x_admin_token, expected):
        raise HTTPException(status_code=403, detail="Token admin tidak valid.")
    raise HTTPException(
        status_code=501,
        detail="Pipeline refresh belum diimplementasikan; endpoint ini belum mengubah data.",
    )
