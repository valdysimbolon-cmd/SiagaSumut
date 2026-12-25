import asyncio
import hashlib
import hmac
import ipaddress
import json
import logging
import re
import secrets
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from typing import Any, Literal
from uuid import UUID

from fastapi import FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from starlette.concurrency import run_in_threadpool

from app.config import Settings
from app.log_sanitizer import sanitize_text
from app.chatbot import (
    ASSISTANT_REFERENCES,
    MAX_ASSISTANT_QUESTION_LENGTH,
    assistant_rate_limiter,
)
from app.chatbot_agent import UNAVAILABLE_MESSAGE, GeminiChatAgent, GeminiUnavailable
from app.chatbot_data import chart_series
from app.chatbot_tools import ChatbotTools
from app.models import (
    AssistantChatRequest,
    AssistantChatResponse,
    AssistantChatRegion,
    BrowserPushSubscription,
    CitizenReportResponse,
    ModelMetadataResponse,
    NotificationSubscriptionCreate,
    NotificationSubscriptionCreated,
    NotificationSubscriptionResponse,
    NotificationSubscriptionUpdate,
    PushSubscriptionCreate,
    PushSubscriptionDelete,
    PushSubscriptionResponse,
    PushTestRequest,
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
from app.push_notifications import (
    PushDeliveryError,
    PushNotificationError,
    PushSubscriptionStore,
    group_current_alert_risks,
    send_browser_push,
    validate_browser_subscription,
)
from app.refresh_runs import read_run_records
from app.repository import DataSourceUnavailable, Repository
from app.reports import (
    MAX_REPORT_PHOTO_BYTES,
    ReportError,
    ReportStore,
    report_rate_limiter,
    report_created_at,
    report_is_public,
    validate_report_areas,
    validate_report_location,
)

logger = logging.getLogger(__name__)
settings = Settings.from_environment()
repository = Repository(settings)
notification_store = NotificationStore(settings)
push_subscription_store = PushSubscriptionStore(settings)
report_store = ReportStore(settings)
chatbot_agent = GeminiChatAgent(settings)


class ReportUploadBodyTooLarge(Exception):
    pass


class ReportUploadSizeLimitMiddleware:
    def __init__(self, app, limit: int):
        self.app = app
        self.limit = limit

    async def __call__(self, scope, receive, send):
        if (
            scope["type"] != "http"
            or scope["method"] != "POST"
            or scope["path"] != "/reports"
        ):
            await self.app(scope, receive, send)
            return

        headers = dict(scope.get("headers", []))
        content_length = headers.get(b"content-length")
        if content_length:
            try:
                if int(content_length) > self.limit:
                    response = JSONResponse(
                        status_code=413,
                        content={"detail": "Ukuran seluruh unggahan laporan melebihi batas."},
                    )
                    await response(scope, receive, send)
                    return
            except ValueError:
                response = JSONResponse(
                    status_code=400,
                    content={"detail": "Ukuran unggahan tidak valid."},
                )
                await response(scope, receive, send)
                return

        received_bytes = 0

        async def limited_receive():
            nonlocal received_bytes
            message = await receive()
            if message["type"] == "http.request":
                received_bytes += len(message.get("body", b""))
                if received_bytes > self.limit:
                    raise ReportUploadBodyTooLarge
            return message

        try:
            await self.app(scope, limited_receive, send)
        except ReportUploadBodyTooLarge:
            response = JSONResponse(
                status_code=413,
                content={"detail": "Ukuran seluruh unggahan laporan melebihi batas."},
            )
            await response(scope, receive, send)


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


# --- Refresh data terjadwal -------------------------------------------------
# Satu refresh utuh yang sama dipakai CLI, endpoint internal, dan scheduler
# backend. Mekanisme produksi utama adalah GitHub Actions cron (tetap hidup
# walau backend tidur); scheduler backend ini opsional untuk host yang selalu
# menyala. Nyalakan salah satu saja agar tidak dobel, walau refresh-nya
# idempoten dan dilindungi kunci anti-tumpang-tindih di proses ini.
_refresh_lock = asyncio.Lock()


def _refresh_interval_seconds() -> float:
    if settings.refresh_interval_seconds is not None:
        return settings.refresh_interval_seconds
    return settings.refresh_interval_hours * 3600


async def _run_refresh(trigger: str) -> dict[str, Any]:
    from pipeline.run_forecasts import run as run_forecast_refresh

    publish = bool(settings.supabase_url and settings.supabase_service_role_key)
    return await run_forecast_refresh(
        publish=publish, trigger=trigger, settings=settings
    )


async def _refresh_scheduler() -> None:
    interval = _refresh_interval_seconds()
    logger.info("Refresh scheduler aktif: selang %.0f detik", interval)
    while True:
        try:
            async with _refresh_lock:
                record = await _run_refresh("scheduler")
            logger.info(
                "Refresh terjadwal selesai: status=%s wilayah=%s/%s data=%s",
                record["status"],
                record["regionsSucceeded"],
                record["regionsTotal"],
                record["dataStatus"],
            )
        except asyncio.CancelledError:
            raise
        except Exception as error:
            # Satu run gagal tidak mematikan jadwal berikutnya.
            logger.warning(
                "Refresh terjadwal gagal (error_type=%s); jadwal tetap hidup",
                type(error).__name__,
            )
        await asyncio.sleep(interval)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    task = None
    if settings.refresh_scheduler_enabled:
        task = asyncio.create_task(_refresh_scheduler())
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass


def _require_refresh_key(x_refresh_key: str | None) -> None:
    if not settings.refresh_internal_key:
        raise HTTPException(
            status_code=503,
            detail="Endpoint refresh internal belum dikonfigurasi (REFRESH_INTERNAL_KEY).",
        )
    if not x_refresh_key or not hmac.compare_digest(
        x_refresh_key, settings.refresh_internal_key
    ):
        raise HTTPException(status_code=401, detail="Kunci refresh internal tidak valid.")

app = FastAPI(
    title="SiagaSumut API",
    description="API data wilayah dan prakiraan risiko SiagaSumut.",
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(
    ReportUploadSizeLimitMiddleware,
    limit=MAX_REPORT_PHOTO_BYTES + 128_000,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Refresh-Key"],
)


@app.exception_handler(DataSourceUnavailable)
async def handle_data_source_unavailable(request: Request, error: DataSourceUnavailable):
    logger.warning("Returning 503 for %s: %s", request.url.path, sanitize_text(error))
    return JSONResponse(status_code=503, content={"detail": str(error)})


@app.post("/internal/refresh")
async def internal_refresh(
    x_refresh_key: str | None = Header(default=None, alias="X-Refresh-Key"),
):
    """Refresh utuh untuk cron eksternal; wajib kunci rahasia dari env."""
    _require_refresh_key(x_refresh_key)
    if _refresh_lock.locked():
        raise HTTPException(status_code=409, detail="Refresh sedang berjalan.")
    async with _refresh_lock:
        try:
            record = await _run_refresh("internal-endpoint")
        except Exception as error:
            raise HTTPException(
                status_code=502,
                detail=f"Refresh gagal dan tercatat: {type(error).__name__}",
            ) from error
    return record


@app.get("/internal/refresh/runs")
async def internal_refresh_runs(
    x_refresh_key: str | None = Header(default=None, alias="X-Refresh-Key"),
    limit: int = Query(default=20, ge=1, le=100),
):
    _require_refresh_key(x_refresh_key)
    return {"runs": read_run_records(limit=limit)}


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


@app.get("/models/annual-comparison")
async def list_annual_ml_comparison(
    region_code: str | None = Query(default=None, pattern=r"^\d{4}$"),
    hazard: Literal["flood", "landslide"] | None = None,
):
    return repository.list_annual_ml_comparison(
        region_code=region_code,
        hazard_type=hazard,
    )


@app.get("/notifications/vapid-public-key")
async def get_vapid_public_key():
    if not settings.push_notifications_enabled or not settings.vapid_is_configured:
        raise HTTPException(status_code=503, detail="Notifikasi browser belum dikonfigurasi.")
    return {"publicKey": settings.vapid_public_key}


@app.post(
    "/notifications/push-subscriptions",
    response_model=PushSubscriptionResponse,
)
async def save_push_subscription(payload: PushSubscriptionCreate):
    if not settings.push_notifications_enabled or not settings.vapid_is_configured:
        raise HTTPException(status_code=503, detail="Notifikasi browser belum dikonfigurasi.")
    if len(set(payload.region_codes)) != len(payload.region_codes):
        raise HTTPException(status_code=422, detail="Pilihan wilayah tidak boleh berulang.")
    try:
        subscription = validate_browser_subscription(
            payload.subscription.model_dump(),
        )
    except ValueError as error:
        raise HTTPException(status_code=422, detail="Data langganan browser tidak valid.") from error

    try:
        known_codes = {region["code"] for region in await repository.list_regions()}
        current_risks = group_current_alert_risks(await repository.list_risks())
    except DataSourceUnavailable as error:
        raise HTTPException(status_code=503, detail="Data wilayah dan risiko belum tersedia.") from error
    if any(code not in known_codes for code in payload.region_codes):
        raise HTTPException(status_code=422, detail="Pilih kabupaten/kota Sumatera Utara yang tersedia.")
    current_levels: dict[str, dict[str, str | None]] = {}
    for risk in current_risks:
        current_levels.setdefault(risk["region_code"], {})[risk["hazard_type"]] = risk["level"]

    try:
        saved = await push_subscription_store.upsert_subscription(
            subscription,
            payload.region_codes,
            current_levels,
        )
    except PushNotificationError as error:
        raise HTTPException(status_code=503, detail="Langganan peringatan belum dapat disimpan.") from error
    return saved


@app.delete("/notifications/push-subscriptions", status_code=204)
async def delete_push_subscription(payload: PushSubscriptionDelete):
    try:
        subscription = validate_browser_subscription(
            payload.subscription.model_dump(),
        )
        await push_subscription_store.delete_subscription(subscription["endpoint"])
    except ValueError as error:
        raise HTTPException(status_code=422, detail="Data langganan browser tidak valid.") from error
    except PushNotificationError as error:
        raise HTTPException(status_code=503, detail="Langganan peringatan belum dapat dihapus.") from error


@app.post("/notifications/push-test")
async def send_push_test(
    payload: PushTestRequest,
    request: Request,
    authorization: str | None = Header(default=None),
):
    if not settings.push_test_secret:
        raise HTTPException(status_code=404, detail="Endpoint uji tidak tersedia.")
    try:
        local_client = bool(
            request.client and ipaddress.ip_address(request.client.host).is_loopback
        )
    except ValueError:
        local_client = False
    if not local_client:
        raise HTTPException(status_code=403, detail="Uji push hanya tersedia dari perangkat backend lokal.")
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token uji push diperlukan.")
    supplied_secret = authorization.removeprefix("Bearer ").strip()
    if not hmac.compare_digest(supplied_secret, settings.push_test_secret):
        raise HTTPException(status_code=401, detail="Token uji push tidak valid.")
    if not settings.push_notifications_enabled or not settings.vapid_is_configured:
        raise HTTPException(status_code=503, detail="Notifikasi browser belum dikonfigurasi.")
    try:
        regions = await repository.list_regions()
    except DataSourceUnavailable as error:
        raise HTTPException(status_code=503, detail="Data wilayah belum tersedia.") from error
    region = next((item for item in regions if item["code"] == payload.region_code), None)
    if region is None:
        raise HTTPException(status_code=404, detail="Wilayah tidak ditemukan.")

    targets: list[dict[str, Any]] = []
    try:
        if payload.subscription is not None:
            subscription = validate_browser_subscription(payload.subscription.model_dump())
            stored = await push_subscription_store.get_subscription_by_endpoint(
                subscription["endpoint"],
            )
            if stored is not None and payload.region_code in stored.get("regions", {}):
                targets = [stored]
        else:
            targets = [
                item
                for item in await push_subscription_store.active_subscriptions()
                if item.get("region_code") == payload.region_code
            ]
    except ValueError as error:
        raise HTTPException(status_code=422, detail="Data langganan browser tidak valid.") from error
    except PushNotificationError as error:
        raise HTTPException(status_code=503, detail="Data langganan belum dapat dibaca.") from error
    if not targets:
        raise HTTPException(status_code=404, detail="Langganan wilayah tidak ditemukan.")

    test_payload = {
        "title": f"Tes notifikasi SiagaSumut — {region['name']}",
        "body": (
            f"Ini notifikasi uji untuk {region['name']}, "
            "bukan peringatan risiko nyata."
        ),
        "url": f"{settings.notification_app_url}/?region={payload.region_code}",
    }
    sent = 0
    failed = 0
    for stored in targets:
        try:
            await send_browser_push(settings, stored, test_payload)
            sent += 1
        except PushDeliveryError as error:
            failed += 1
            if error.status_code in {404, 410}:
                try:
                    await push_subscription_store.delete_by_id(stored["id"])
                except PushNotificationError:
                    pass
    return {"sent": sent, "failed": failed}


def _assistant_chat_response(
    answer: str,
    status: str,
    *,
    region: dict[str, Any] | None = None,
    regions: list[dict[str, Any]] | None = None,
    candidates: list[dict[str, Any]] | None = None,
    hazards: list[str] | None = None,
    data_status: str | None = None,
    generated_at: datetime | None = None,
    answer_source: str = "unavailable",
    risk_facts: list[dict[str, Any]] | None = None,
    table_data: list[dict[str, Any]] | None = None,
    region_ranking: list[dict[str, Any]] | None = None,
    chart_data: list[dict[str, Any]] | None = None,
    references: list[dict[str, str]] | None = None,
) -> AssistantChatResponse:
    def public_region(item: dict[str, Any]) -> AssistantChatRegion:
        return AssistantChatRegion(
            code=item["region_code"] if "region_code" in item else item["code"],
            name=item["region_name"] if "region_name" in item else item["name"],
            matched_place=item.get("matched_place"),
            place_level=item.get("place_level"),
            parent_code=item.get("parent_code"),
            parent_name=item.get("parent_name"),
        )

    return AssistantChatResponse(
        answer=answer,
        status=status,
        region=public_region(region) if region else None,
        regions=[public_region(item) for item in (regions or [])],
        candidates=[public_region(item) for item in (candidates or [])],
        hazards=hazards or [],
        data_status=data_status,
        generated_at=generated_at,
        answer_source=answer_source,
        risk_facts=risk_facts or [],
        table_data=table_data or [],
        region_ranking=region_ranking or [],
        chart_data=chart_data or [],
        references=references if references is not None else ASSISTANT_REFERENCES,
    )


@app.post("/assistant/chat", response_model=AssistantChatResponse)
async def chat_with_assistant(
    payload: AssistantChatRequest,
    request: Request,
):
    """Chat bebas Gemini-first: Gemini menelaah, meminta alat, menjawab."""
    question = payload.question.strip()
    if not question:
        return _assistant_chat_response(
            "Tuliskan pertanyaan Anda, lalu saya jawab.",
            "clarification",
            answer_source="unavailable",
        )
    if len(question) > MAX_ASSISTANT_QUESTION_LENGTH:
        return _assistant_chat_response(
            f"Pertanyaan terlalu panjang. Ringkas menjadi maksimal {MAX_ASSISTANT_QUESTION_LENGTH} karakter, lalu coba lagi.",
            "too_long",
            answer_source="unavailable",
        )
    history = [
        {"role": turn.role, "content": turn.content[-1000:]}
        for turn in payload.history[-8:]
    ]
    client_host = request.client.host if request.client else "unknown"
    retry_after = await assistant_rate_limiter.check(client_host)
    if retry_after is not None:
        response = _assistant_chat_response(
            "Batas pertanyaan sementara tercapai. Tunggu sebentar, lalu kirim pertanyaan kembali.",
            "rate_limited",
            answer_source="unavailable",
        )
        return JSONResponse(
            status_code=429,
            content=response.model_dump(mode="json", by_alias=True),
            headers={"Retry-After": str(max(1, int(retry_after + 0.999)))},
        )

    tools = ChatbotTools(repository, report_store)
    try:
        result = await chatbot_agent.answer(
            question=question,
            history=history,
            tools=tools,
        )
    except GeminiUnavailable:
        return _assistant_chat_response(
            UNAVAILABLE_MESSAGE,
            "unavailable",
            answer_source="unavailable",
        )

    presentation = result["presentation"]
    regions = tools.regions_seen
    return _assistant_chat_response(
        result["reply"],
        "answered",
        region=regions[0] if regions else None,
        regions=regions,
        hazards=tools.hazards_seen,
        data_status=tools.data_status if tools.risk_facts else None,
        generated_at=tools.generated_at,
        answer_source="gemini",
        risk_facts=tools.risk_facts,
        table_data=tools.risk_facts if presentation["table"] else [],
        region_ranking=tools.region_ranking if presentation["table"] else [],
        chart_data=chart_series(tools.risk_facts) if presentation["chart"] else [],
        references=[
            {"label": source["title"], "href": source["url"]}
            for source in tools.web_sources[:5]
        ]
        + ASSISTANT_REFERENCES,
    )


def _normalize_citizen_report(row: dict[str, Any]) -> dict[str, Any]:
    relation = row.get("regions")
    if isinstance(relation, list):
        relation = relation[0] if relation else None
    region_name = relation.get("name") if isinstance(relation, dict) else None
    return {
        "id": row["id"],
        "region_code": row["region_code"],
        "region_name": region_name,
        "district_name": row.get("district_name"),
        "village_name": row.get("village_name"),
        "location_precision": row.get("location_precision", "approximate"),
        "latitude": round(row["latitude"], 2),
        "longitude": round(row["longitude"], 2),
        "hazard_type": row["hazard_type"],
        "occurred_at": row["occurred_at"],
        "description": row["description"],
        "photo_url": None,
        "photo_available": bool(row.get("photo_path")),
        "created_at": row["created_at"],
    }


@app.post("/reports", response_model=CitizenReportResponse, status_code=201)
async def create_citizen_report(
    request: Request,
    region_code: str = Form(..., alias="regionCode", pattern=r"^\d{4}$"),
    hazard_type: Literal["flood", "landslide"] = Form(..., alias="hazardType"),
    occurred_at: datetime = Form(..., alias="occurredAt"),
    description: str = Form(..., min_length=10, max_length=1000),
    latitude: float = Form(..., ge=-90, le=90),
    longitude: float = Form(..., ge=-180, le=180),
    district_code: str | None = Form(default=None, alias="districtCode", max_length=16),
    district_name: str | None = Form(default=None, alias="districtName", max_length=120),
    village_code: str | None = Form(default=None, alias="villageCode", max_length=20),
    village_name: str | None = Form(default=None, alias="villageName", max_length=120),
    location_precision: Literal["exact", "approximate"] = Form(
        default="approximate",
        alias="locationPrecision",
    ),
    photo: UploadFile | None = File(default=None),
):
    region = await repository.get_region(region_code)
    if region is None:
        raise HTTPException(status_code=404, detail="Wilayah laporan tidak ditemukan.")
    try:
        validate_report_location(region_code, latitude, longitude)
        (
            district_code,
            district_name,
            village_code,
            village_name,
        ) = validate_report_areas(
            region_code,
            district_code,
            district_name,
            village_code,
            village_name,
        )
    except ReportError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error
    if not request.client:
        raise HTTPException(status_code=400, detail="Alamat klien tidak tersedia.")
    payload = {
        "region_code": region_code,
        "district_code": district_code,
        "district_name": district_name,
        "village_code": village_code,
        "village_name": village_name,
        "location_precision": location_precision,
        "hazard_type": hazard_type,
        "occurred_at": occurred_at,
        "description": description,
        "latitude": latitude,
        "longitude": longitude,
    }
    try:
        await report_rate_limiter.check(request.client.host, datetime.now(timezone.utc).timestamp())
        photo_path = None
        report_id = str(UUID(bytes=secrets.token_bytes(16), version=4))
        if photo:
            if photo.content_type not in {"image/jpeg", "image/png"}:
                raise ReportError("Format foto harus JPEG atau PNG.", status_code=415)
            content_length = request.headers.get("content-length")
            if content_length:
                try:
                    request_size = int(content_length)
                except ValueError as error:
                    raise ReportError("Ukuran unggahan tidak valid.", status_code=400) from error
                if request_size > MAX_REPORT_PHOTO_BYTES + 128_000:
                    raise ReportError("Ukuran unggahan maksimal 5 MiB.", status_code=413)
            photo_bytes = await photo.read(MAX_REPORT_PHOTO_BYTES + 1)
            if len(photo_bytes) > MAX_REPORT_PHOTO_BYTES:
                raise ReportError("Ukuran foto maksimal 5 MiB.", status_code=413)
            photo_path = await report_store.upload_photo(report_id, photo_bytes, photo.content_type)
        try:
            row = await report_store.create_report(
                payload,
                report_id=report_id,
                photo_path=photo_path,
            )
        except ReportError:
            if photo_path:
                await report_store.delete_photo(photo_path)
            raise
    except ReportError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error
    normalized = _normalize_citizen_report(row)
    normalized["region_name"] = region["name"]
    return normalized


@app.get("/reports", response_model=list[CitizenReportResponse])
async def list_public_citizen_reports():
    try:
        rows = await report_store.list_public_reports()
    except ReportError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    visible_rows = [row for row in rows if report_is_public(row)]
    visible_rows.sort(key=report_created_at, reverse=True)
    photo_paths = [row["photo_path"] for row in visible_rows if row.get("photo_path")]
    signed_urls = await report_store.signed_photo_urls(photo_paths) if photo_paths else {}
    normalized = []
    for row in visible_rows:
        report = _normalize_citizen_report(row)
        if row.get("photo_path"):
            report["photo_url"] = signed_urls.get(row["photo_path"])
        normalized.append(report)
    return normalized


@app.get("/reports/{report_id}/photo")
async def get_public_report_photo(report_id: UUID):
    try:
        row = await report_store.get_report(str(report_id))
        if row is None or not report_is_public(row) or not row.get("photo_path"):
            raise HTTPException(status_code=404, detail="Foto laporan tidak ditemukan.")
        signed_url = await report_store.signed_photo_url(row["photo_path"])
    except ReportError as error:
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error
    return {"photoUrl": signed_url, "expiresIn": 60}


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
    raise HTTPException(
        status_code=410,
        detail="Kanal pesan lama tidak digunakan; gunakan peringatan browser SiagaSumut.",
    )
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
    raise HTTPException(
        status_code=410,
        detail="Kanal pesan lama tidak digunakan; gunakan peringatan browser SiagaSumut.",
    )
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
    raise HTTPException(
        status_code=410,
        detail="Kanal pesan lama tidak digunakan; gunakan peringatan browser SiagaSumut.",
    )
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
    raise HTTPException(
        status_code=410,
        detail="Kanal pesan lama tidak digunakan; gunakan peringatan browser SiagaSumut.",
    )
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
    raise HTTPException(status_code=410, detail="Webhook kanal lama sudah dinonaktifkan.")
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
    raise HTTPException(status_code=410, detail="Webhook kanal lama sudah dinonaktifkan.")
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
    raise HTTPException(status_code=410, detail="Webhook kanal lama sudah dinonaktifkan.")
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
