import argparse
import asyncio
import json
import logging
import os
from datetime import datetime, timezone
from pathlib import Path
import sys
import time
from typing import Any
import uuid

import httpx

from app.config import Settings
from app.explanation import ExplanationGenerator
from app.log_sanitizer import safe_error_summary, sanitize_text
from app.push_notifications import (
    PushSubscriptionStore,
    dispatch_push_alerts,
)
from app.refresh_runs import append_run_record
from app.scoring import build_forecasts


BACKEND_DIR = Path(__file__).resolve().parents[1]
PROFILE_PATH = BACKEND_DIR / "data" / "processed" / "region-profiles-2015-2025-glo30.json"
CACHE_PATH = BACKEND_DIR / "data" / "cache" / "forecast-results.json"
DEFAULT_OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"


def open_meteo_url() -> str:
    # Dapat diarahkan ke sumber uji yang gagal lewat env untuk membuktikan
    # perilaku Fallback/Error tanpa mengubah kode.
    return os.getenv("OPEN_METEO_URL", "").strip() or DEFAULT_OPEN_METEO_URL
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
            response = await client.get(open_meteo_url(), params=params)
            response.raise_for_status()
    except (httpx.RequestError, httpx.HTTPStatusError) as error:
        logger.warning(
            "Open-Meteo forecast request failed: %s", safe_error_summary(error)
        )
        raise RuntimeError("Could not retrieve the 33-region Open-Meteo forecast.") from error

    payload = response.json()
    locations = payload if isinstance(payload, list) else [payload]
    if not locations:
        raise ValueError("Open-Meteo returned no locations.")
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
        logger.warning(
            "Supabase upsert failed for table %s: %s",
            table,
            safe_error_summary(error),
        )
        raise RuntimeError(f"Supabase upsert failed for {table}; no fallback write was attempted.") from error


async def publish_forecasts(
    settings: Settings,
    weather_records: list[dict[str, Any]],
    risk_records: list[dict[str, Any]],
) -> None:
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


def _valid_locations(
    regions: list[dict[str, Any]], locations: list[dict[str, Any]]
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Pisahkan wilayah yang data cuacanya lengkap dari yang rusak/hilang."""
    valid_regions: list[dict[str, Any]] = []
    valid_locations: list[dict[str, Any]] = []
    first_times = None
    for region, location in zip(regions, locations):
        daily = location.get("daily", {}) if isinstance(location, dict) else {}
        times = daily.get("time")
        precipitation = daily.get("precipitation_sum")
        probabilities = daily.get("precipitation_probability_max")
        if (
            not isinstance(times, list)
            or len(times) < 10
            or not isinstance(precipitation, list)
            or len(precipitation) != len(times)
            or not isinstance(probabilities, list)
            or len(probabilities) != len(times)
            or any(
                not isinstance(value, (int, float)) or isinstance(value, bool)
                for value in precipitation
            )
        ):
            logger.warning("Skipping region %s: incomplete weather data", region.get("code"))
            continue
        if first_times is None:
            first_times = times
        elif times != first_times:
            logger.warning("Skipping region %s: inconsistent forecast dates", region.get("code"))
            continue
        valid_regions.append(region)
        valid_locations.append(location)
    return valid_regions, valid_locations


def _merge_with_previous_cache(
    weather_records: list[dict[str, Any]],
    risk_records: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Run parsial tidak menghapus wilayah lain dari cache.

    Record wilayah yang gagal diperbarui dipertahankan apa adanya dengan
    generated_at lamanya, sehingga statusnya jujur menjadi fallback saat
    melewati aturan segar 12 jam.
    """
    if not CACHE_PATH.exists():
        return weather_records, risk_records
    try:
        previous = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return weather_records, risk_records

    def merge(new_rows, old_rows, key_fields):
        merged = {tuple(row.get(field) for field in key_fields): row for row in old_rows}
        for row in new_rows:
            merged[tuple(row.get(field) for field in key_fields)] = row
        return list(merged.values())

    weather = merge(
        weather_records,
        previous.get("weatherRecords", []),
        ("region_code", "forecast_date", "source"),
    )
    risks = merge(
        risk_records,
        previous.get("riskRecords", []),
        ("region_code", "forecast_date", "hazard_type", "model_version"),
    )
    return weather, risks


async def publish_run_record(settings: Settings, record: dict[str, Any]) -> bool:
    """Simpan catatan run ke Supabase agar bukti tidak hilang di CI ephemeral."""
    service_key = settings.supabase_service_role_key
    if not settings.supabase_url or not service_key:
        return False
    row = {
        "run_id": record["runId"],
        "trigger": record["trigger"],
        "started_at": record["startedAt"],
        "finished_at": record["finishedAt"],
        "duration_seconds": record["durationSeconds"],
        "source": record["source"],
        "regions_succeeded": record["regionsSucceeded"],
        "regions_total": record["regionsTotal"],
        "data_status": record["dataStatus"],
        "status": record["status"],
        "published": record["published"],
        "forecast_dates": record["forecastDates"],
        "generated_at": record["generatedAt"],
        "notifications": record["notifications"],
        "error": record["error"],
    }
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(
                f"{settings.supabase_url}/rest/v1/forecast_refresh_runs",
                headers={**_service_headers(service_key), "Prefer": "return=minimal"},
                json=row,
            )
            response.raise_for_status()
    except (httpx.RequestError, httpx.HTTPStatusError) as error:
        # Migration tabel catatan mungkin belum diterapkan; refresh data
        # sendiri tidak boleh gagal karenanya, tetapi keadaan ini dicatat.
        logger.warning(
            "Could not store refresh run record in Supabase (error_type=%s). "
            "Apply migration 20261226000000_add_forecast_refresh_runs.sql.",
            type(error).__name__,
        )
        return False
    return True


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


async def run(
    publish: bool,
    llm_max_explanations: int | None = None,
    trigger: str = "manual",
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Satu refresh utuh: cuaca -> skor 33 wilayah -> cache -> Supabase.

    Idempoten (upsert per wilayah/tanggal/bahaya/model) dan aman diulang.
    Setiap run, sukses maupun gagal, dicatat persisten. Kegagalan sumber
    tidak menimpa cache/data baik; statusnya jujur fallback/error.
    Mengembalikan catatan run; melempar ulang error sesudah mencatatnya
    agar pemanggil (CLI/scheduler/endpoint) tahu run ini gagal.
    """
    refresh_started = time.monotonic()
    started_at = datetime.now(timezone.utc)
    generator: ExplanationGenerator | None = None
    status = "failed"
    data_status = "error"
    regions_succeeded = 0
    regions_total = 33
    forecast_dates: list[str] = []
    generated_at: str | None = None
    error_message: str | None = None
    summary: dict[str, Any] = {}
    notification_stats: dict[str, Any] = {
        "status": "not-published",
        "sent": 0,
        "failed": 0,
    }
    resolved_settings: Settings | None = settings
    try:
        if resolved_settings is None:
            resolved_settings = Settings.from_environment()
        settings = resolved_settings
        if publish and llm_max_explanations is not None:
            raise ValueError("A limited LLM test run cannot publish forecasts.")
        if publish and (not settings.supabase_url or not settings.supabase_service_role_key):
            raise RuntimeError(
                "Set SUPABASE_SERVICE_ROLE_KEY in backend/.env before publishing. "
                "Never use the publishable key for writes."
            )

        profile = load_profile()
        regions_total = len(profile["regions"])
        locations = await fetch_open_meteo(profile["regions"])
        valid_regions, valid_locations = _valid_locations(profile["regions"], locations)
        if not valid_regions:
            raise RuntimeError("Open-Meteo returned no usable region data.")
        generator = ExplanationGenerator(
            settings,
            max_calls=llm_max_explanations,
            # Uji terbatas --llm-max-explanations menyalakan penjelasan
            # secara eksplisit; refresh biasa mengikuti env (bawaan mati).
            enabled=True if llm_max_explanations is not None else None,
        )
        weather_records, risk_records = build_forecasts(
            valid_regions,
            valid_locations,
            settings=settings,
            explanation_generator=generator,
        )
        generator.save_cache()
        regions_succeeded = len(valid_regions)
        forecast_dates = sorted({row["forecast_date"] for row in weather_records})
        generated_at = max(
            (row.get("generated_at") for row in risk_records if row.get("generated_at")),
            default=None,
        )
        data_status = "live" if regions_succeeded == regions_total else "partial"
        cache_weather, cache_risks = _merge_with_previous_cache(
            weather_records, risk_records
        )
        write_cache(cache_weather, cache_risks)

        if publish:
            await publish_forecasts(settings, weather_records, risk_records)
            if settings.push_notifications_enabled:
                try:
                    delivery_stats = await dispatch_push_alerts(
                        settings,
                        risk_records,
                        PushSubscriptionStore(settings),
                    )
                except Exception as error:
                    logger.error(
                        "Browser push dispatch failed (error_type=%s).",
                        type(error).__name__,
                    )
                    notification_stats = {
                        "status": "failed",
                        "sent": 0,
                        "failed": 1,
                        "storageErrors": 1,
                    }
                else:
                    notification_stats = {
                        "status": (
                            "partial"
                            if delivery_stats["failed"] or delivery_stats["storageErrors"]
                            else "complete"
                        ),
                        **delivery_stats,
                    }
            else:
                notification_stats = {
                    "status": "disabled",
                    "sent": 0,
                    "failed": 0,
                }
        status = "complete"
        summary = {
            "published": publish,
            "regions": regions_succeeded,
            "weatherRecords": len(weather_records),
            "riskRecords": len(risk_records),
            "forecastDates": forecast_dates,
            "llm": {
                "provider": settings.llm_provider,
                "model": settings.llm_model or None,
                "maxExplanations": llm_max_explanations,
                **generator.stats(),
            },
            "notifications": notification_stats,
        }
    except Exception as error:
        error_message = sanitize_text(
            f"{type(error).__name__}: {error}",
            secrets=(
                resolved_settings.llm_api_key if resolved_settings else None,
                resolved_settings.supabase_service_role_key if resolved_settings else None,
                resolved_settings.refresh_internal_key if resolved_settings else None,
            ),
        )[:500]
        # Data lama tetap tampil apa adanya; labelnya fallback bila cache
        # ada, error bila tidak ada data sama sekali.
        data_status = "fallback" if CACHE_PATH.exists() else "error"
        raise
    finally:
        finished_at = datetime.now(timezone.utc)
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
        record = {
            "runId": str(uuid.uuid4()),
            "trigger": trigger,
            "startedAt": started_at.isoformat(),
            "finishedAt": finished_at.isoformat(),
            "durationSeconds": round(time.monotonic() - refresh_started, 3),
            "source": "Open-Meteo Forecast API",
            "regionsSucceeded": regions_succeeded,
            "regionsTotal": regions_total,
            "dataStatus": data_status,
            "status": status,
            "published": publish and status == "complete",
            "runRecordPublished": False,
            "forecastDates": forecast_dates,
            "generatedAt": generated_at,
            "notifications": notification_stats,
            "error": error_message,
        }
        if publish and resolved_settings is not None:
            record["runRecordPublished"] = await publish_run_record(
                resolved_settings, record
            )
        append_run_record(record)
        summary.update({
            "notifications": notification_stats,
            "status": status,
            "dataStatus": data_status,
            "regionsSucceeded": regions_succeeded,
            "regionsTotal": regions_total,
            "generatedAt": generated_at,
            "runId": record["runId"],
            "startedAt": record["startedAt"],
            "finishedAt": record["finishedAt"],
            "refreshDurationSeconds": record["durationSeconds"],
        })
        print(json.dumps(summary, ensure_ascii=False))
    return record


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
    parser.add_argument(
        "--trigger",
        default="manual",
        help="Label pemicu run untuk catatan (manual/scheduler/github-actions).",
    )
    args = parser.parse_args()
    try:
        asyncio.run(run(
            publish=args.publish,
            llm_max_explanations=args.llm_max_explanations,
            trigger=args.trigger,
        ))
    except Exception as error:
        print(
            f"Refresh gagal: {safe_error_summary(error)}",
            file=sys.stderr,
        )
        raise SystemExit(1) from error


if __name__ == "__main__":
    main()
