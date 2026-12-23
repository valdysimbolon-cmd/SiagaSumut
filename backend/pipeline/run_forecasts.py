import argparse
import asyncio
import json
import logging
import os
from pathlib import Path
import time
from typing import Any

import httpx

from app.config import Settings
from app.explanation import ExplanationGenerator
from app.notifications import (
    NotificationError,
    NotificationStore,
    dispatch_risk_alerts,
    provider_ready,
)
from app.scoring import build_forecasts


BACKEND_DIR = Path(__file__).resolve().parents[1]
PROFILE_PATH = BACKEND_DIR / "data" / "processed" / "region-profiles-2015-2025-glo30.json"
CACHE_PATH = BACKEND_DIR / "data" / "cache" / "forecast-results.json"
OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
logger = logging.getLogger(__name__)


def load_profile() -> dict[str, Any]:
    profile = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
    regions = profile.get("regions")
    if not isinstance(regions, list) or len(regions) != 33:
        raise ValueError("Processed profile must contain exactly 33 regions.")
    codes = [region.get("code") for region in regions]
    if len(set(codes)) != 33:
        raise ValueError("Processed profile contains duplicate BPS codes.")
    return profile


async def fetch_open_meteo(regions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    params = {
        "latitude": ",".join(str(region["coordinates"]["latitude"]) for region in regions),
        "longitude": ",".join(str(region["coordinates"]["longitude"]) for region in regions),
        "daily": "precipitation_sum,precipitation_probability_max",
        "past_days": "7",
        "forecast_days": "3",
        "timezone": "Asia/Jakarta",
    }
    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            response = await client.get(OPEN_METEO_URL, params=params)
            response.raise_for_status()
    except (httpx.RequestError, httpx.HTTPStatusError) as error:
        logger.exception("Open-Meteo forecast request failed")
        raise RuntimeError("Could not retrieve the 33-region Open-Meteo forecast.") from error

    payload = response.json()
    locations = payload if isinstance(payload, list) else [payload]
    if len(locations) != len(regions):
        raise ValueError(f"Expected {len(regions)} Open-Meteo locations, received {len(locations)}.")
    return locations


def _service_headers(key: str) -> dict[str, str]:
    headers = {"apikey": key, "Content-Type": "application/json"}
    if not key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {key}"
    return headers


async def _upsert(
    client: httpx.AsyncClient,
    base_url: str,
    headers: dict[str, str],
    table: str,
    conflict_columns: str,
    rows: list[dict[str, Any]],
) -> None:
    try:
        response = await client.post(
            f"{base_url}/rest/v1/{table}",
            params={"on_conflict": conflict_columns},
            headers={**headers, "Prefer": "resolution=merge-duplicates,return=minimal"},
            json=rows,
        )
        response.raise_for_status()
    except (httpx.RequestError, httpx.HTTPStatusError) as error:
        logger.exception("Supabase upsert failed for table %s", table)
        raise RuntimeError(f"Supabase upsert failed for {table}; no fallback write was attempted.") from error


async def publish_forecasts(
    settings: Settings,
    weather_records: list[dict[str, Any]],
    risk_records: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    service_key = settings.supabase_service_role_key
    if not settings.supabase_url or not service_key:
        raise RuntimeError(
            "Publishing requires SUPABASE_URL and backend-only SUPABASE_SERVICE_ROLE_KEY; "
            "the publishable/anon key cannot write through the current RLS policies."
        )
    headers = _service_headers(service_key)
    database_risks = [
        {key: value for key, value in row.items() if key != "region_name"}
        for row in risk_records
    ]
    async with httpx.AsyncClient(timeout=45.0) as client:
        region_codes = sorted({row["region_code"] for row in database_risks})
        forecast_dates = sorted({row["forecast_date"] for row in database_risks})
        previous_risks: list[dict[str, Any]] = []
        if region_codes and forecast_dates:
            response = await client.get(
                f"{settings.supabase_url}/rest/v1/risk_forecasts",
                params=[
                    ("select", "region_code,forecast_date,hazard_type,level,score,model_version"),
                    ("region_code", f"in.({','.join(region_codes)})"),
                    ("forecast_date", f"in.({','.join(forecast_dates)})"),
                ],
                headers=headers,
            )
            response.raise_for_status()
            payload = response.json()
            if not isinstance(payload, list):
                raise RuntimeError("Supabase returned an invalid prior risk forecast response.")
            previous_risks = payload
        await _upsert(
            client,
            settings.supabase_url,
            headers,
            "weather_forecasts",
            "region_code,forecast_date,source",
            weather_records,
        )
        await _upsert(
            client,
            settings.supabase_url,
            headers,
            "risk_forecasts",
            "region_code,forecast_date,hazard_type,model_version",
            database_risks,
        )
    return previous_risks


def write_cache(
    weather_records: list[dict[str, Any]],
    risk_records: list[dict[str, Any]],
) -> None:
    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "schemaVersion": 1,
        "source": "Open-Meteo Forecast API",
        "weatherRecords": weather_records,
        "riskRecords": risk_records,
        "forecastDates": sorted({row["forecast_date"] for row in weather_records}),
    }
    temporary_path = CACHE_PATH.with_name(f"{CACHE_PATH.name}.{os.getpid()}.tmp")
    temporary_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary_path.replace(CACHE_PATH)


async def run(publish: bool, llm_max_explanations: int | None = None) -> None:
    refresh_started = time.monotonic()
    generator: ExplanationGenerator | None = None
    status = "failed"
    summary: dict[str, Any] = {}
    notification_stats: dict[str, Any] = {
        "status": "not-published",
        "eligible": 0,
        "sent": 0,
        "failed": 0,
        "deduplicated": 0,
        "attempts": 0,
        "storageErrors": 0,
    }
    try:
        settings = Settings.from_environment()
        if publish and llm_max_explanations is not None:
            raise ValueError("A limited LLM test run cannot publish forecasts.")
        if publish and (not settings.supabase_url or not settings.supabase_service_role_key):
            raise RuntimeError(
                "Set SUPABASE_SERVICE_ROLE_KEY in backend/.env before publishing. "
                "Never use the publishable key for writes."
            )

        profile = load_profile()
        locations = await fetch_open_meteo(profile["regions"])
        generator = ExplanationGenerator(
            settings,
            max_calls=llm_max_explanations,
        )
        weather_records, risk_records = build_forecasts(
            profile["regions"],
            locations,
            settings=settings,
            explanation_generator=generator,
        )
        generator.save_cache()
        write_cache(weather_records, risk_records)

        if publish:
            previous_risks = await publish_forecasts(settings, weather_records, risk_records)
            configured_channels = [
                channel
                for channel in ("telegram", "whatsapp")
                if settings.notifications_enabled and provider_ready(settings, channel)
            ]
            if configured_channels:
                try:
                    delivery_stats = await dispatch_risk_alerts(
                        settings,
                        previous_risks,
                        risk_records,
                        NotificationStore(settings),
                        asyncio.sleep,
                        settings.notification_min_interval_seconds,
                    )
                    notification_stats = {
                        "status": (
                            "partial"
                            if delivery_stats["failed"] or delivery_stats["storageErrors"]
                            else "complete"
                        ),
                        **delivery_stats,
                    }
                except NotificationError as error:
                    logger.exception("Notification dispatch failed after forecast publish")
                    notification_stats = {
                        "status": "failed",
                        "eligible": 0,
                        "sent": 0,
                        "failed": 0,
                        "deduplicated": 0,
                        "attempts": 0,
                        "storageErrors": 1,
                        "error": str(error),
                    }
            else:
                notification_stats = {
                    "status": "disabled",
                    "eligible": 0,
                    "sent": 0,
                    "failed": 0,
                    "deduplicated": 0,
                    "attempts": 0,
                    "storageErrors": 0,
                    "reason": (
                        "Notifications are disabled by NOTIFICATIONS_ENABLED."
                        if not settings.notifications_enabled
                        else "No official notification provider is fully configured."
                    ),
                }
        status = "complete"
        summary = {
            "published": publish,
            "regions": len(profile["regions"]),
            "weatherRecords": len(weather_records),
            "riskRecords": len(risk_records),
            "forecastDates": sorted({row["forecast_date"] for row in weather_records}),
            "llm": {
                "provider": settings.llm_provider,
                "model": settings.llm_model or None,
                "maxExplanations": llm_max_explanations,
                **generator.stats(),
            },
            "notifications": notification_stats,
        }
    finally:
        if generator is not None:
            summary.setdefault(
                "llm",
                {
                    "provider": generator.settings.llm_provider,
                    "model": generator.settings.llm_model or None,
                    "maxExplanations": llm_max_explanations,
                    **generator.stats(),
                },
            )
        summary.update({
            "notifications": notification_stats,
            "status": status,
            "refreshDurationSeconds": round(time.monotonic() - refresh_started, 3),
        })
        print(json.dumps(summary, ensure_ascii=False))


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Fetch Open-Meteo data and compute formula-based Sumut risk indices."
    )
    parser.add_argument(
        "--publish",
        action="store_true",
        help="Upsert results into Supabase using SUPABASE_SERVICE_ROLE_KEY.",
    )
    parser.add_argument(
        "--llm-max-explanations",
        type=int,
        choices=range(1, 4),
        metavar="{1,2,3}",
        help="Limit this non-publishing test run to at most three uncached LLM calls.",
    )
    args = parser.parse_args()
    asyncio.run(run(
        publish=args.publish,
        llm_max_explanations=args.llm_max_explanations,
    ))


if __name__ == "__main__":
    main()
