import json
import logging
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any

import httpx

from app.config import Settings
from app.log_sanitizer import safe_error_summary

logger = logging.getLogger(__name__)
BACKEND_DIR = Path(__file__).resolve().parents[1]
PROFILE_PATH = BACKEND_DIR / "data" / "processed" / "region-profiles-2015-2025-glo30.json"
DIBI_EVENTS_PATH = BACKEND_DIR / "data" / "processed" / "dibi-events-2015-2025.json"
RISK_SAMPLE_PATH = BACKEND_DIR / "data" / "samples" / "risk-forecasts.json"
CACHE_PATH = BACKEND_DIR / "data" / "cache" / "forecast-results.json"
ANNUAL_COMPARISON_PATH = BACKEND_DIR.parent / "public" / "data" / "ml-annual-comparison-scores.json"
# WIB tidak mengenal daylight saving, jadi offset tetap +07:00 setara
# Asia/Jakarta untuk menentukan tanggal hari ini (pola yang sama dipakai
# chatbot_data.JAKARTA).
JAKARTA = timezone(timedelta(hours=7))


def _today_jakarta(now: datetime | None = None) -> date:
    """Tanggal hari ini di Asia/Jakarta; ``now`` hanya untuk pengujian."""
    return (now or datetime.now(timezone.utc)).astimezone(JAKARTA).date()


def _mark_stale_risks(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    result = []

    for row in rows:
        raw = row.get("generated_at")

        try:
            generated = datetime.fromisoformat(raw.replace("Z", "+00:00"))

            if generated.tzinfo is None:
                generated = generated.replace(tzinfo=timezone.utc)

            generated = generated.astimezone(timezone.utc)
            stale = generated > now or now - generated > timedelta(hours=12)

        except (TypeError, ValueError, AttributeError):
            stale = True

        result.append({
            **row,
            "data_status": "fallback" if stale else row.get("data_status", "live"),
        })

    return result


class DataSourceUnavailable(RuntimeError):
    pass


@lru_cache(maxsize=1)
def _read_local_profile() -> list[dict[str, Any]]:
    data = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
    return data["regions"]


@lru_cache(maxsize=1)
def _read_local_risk_sample() -> list[dict[str, Any]]:
    return json.loads(RISK_SAMPLE_PATH.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _read_local_dibi_events() -> dict[str, Any]:
    try:
        data = json.loads(DIBI_EVENTS_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        logger.warning("Could not read the processed DIBI event file: %s", safe_error_summary(error))
        raise DataSourceUnavailable("Processed DIBI event history is unavailable.") from error
    if (
        not isinstance(data, dict)
        or not isinstance(data.get("events"), list)
        or not isinstance(data.get("license"), dict)
        or not isinstance(data.get("period"), dict)
        or not isinstance(data.get("limitations"), list)
    ):
        raise DataSourceUnavailable("Processed DIBI event history has an invalid format.")
    return data


def _read_cached_risks() -> list[dict[str, Any]] | None:
    if not CACHE_PATH.exists():
        return None
    data = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
    rows = data.get("riskRecords")
    if not isinstance(rows, list):
        raise ValueError("Cached forecast file does not contain a riskRecords list.")
    return rows


class Repository:
    def __init__(self, settings: Settings):
        self.settings = settings

    @property
    def is_remote(self) -> bool:
        return self.settings.supabase_url is not None

    async def _remote_get(self, table: str, params: list[tuple[str, str]]) -> list[dict[str, Any]]:
        if not self.settings.supabase_url or not self.settings.supabase_anon_key:
            raise RuntimeError("Remote data was requested without Supabase configuration.")

        url = f"{self.settings.supabase_url}/rest/v1/{table}"
        headers = {
            "apikey": self.settings.supabase_anon_key,
            "Authorization": f"Bearer {self.settings.supabase_anon_key}",
        }
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(url, params=params, headers=headers)
                response.raise_for_status()
        except (httpx.RequestError, httpx.HTTPStatusError) as error:
            logger.warning("Supabase read failed for table %s: %s", table, safe_error_summary(error))
            raise DataSourceUnavailable(f"Configured Supabase source is unavailable for {table}.") from error

        payload = response.json()
        if not isinstance(payload, list):
            raise DataSourceUnavailable(f"Supabase returned an invalid response for {table}.")
        return payload

    @staticmethod
    def _normalize_region(row: dict[str, Any], remote: bool) -> dict[str, Any]:
        if remote:
            return {
                "code": row["code"],
                "name": row["name"],
                "type": row["region_type"],
                "latitude": row["latitude"],
                "longitude": row["longitude"],
                "flood_susceptibility": row["flood_susceptibility"],
                "landslide_susceptibility": row["landslide_susceptibility"],
                "dem": row["dem_stats"],
                "dibi_history": row["dibi_history"],
            }
        coordinates = row["coordinates"]
        return {
            "code": row["code"],
            "name": row["name"],
            "type": row["type"],
            "latitude": coordinates["latitude"],
            "longitude": coordinates["longitude"],
            "flood_susceptibility": row["floodSusceptibility"],
            "landslide_susceptibility": row["landslideSusceptibility"],
            "dem": row["dem"],
            "dibi_history": row["dibiHistory"],
        }

    def _local_regions(self) -> list[dict[str, Any]]:
        return [self._normalize_region(row, remote=False) for row in _read_local_profile()]

    def get_local_region(self, code: str) -> dict[str, Any] | None:
        """Wilayah dari profil lokal repo; tidak menyentuh Supabase.

        Dipakai jalur yang hanya butuh nama/kode wilayah (mis. notifikasi
        uji) agar timeout Supabase tidak menggagalkan pengiriman.
        """
        row = next((item for item in _read_local_profile() if item["code"] == code), None)
        return self._normalize_region(row, remote=False) if row else None

    async def list_regions(self) -> list[dict[str, Any]]:
        if self.is_remote:
            try:
                rows = await self._remote_get("regions", [("select", "*"), ("order", "code.asc")])
            except DataSourceUnavailable:
                # Daftar 33 wilayah statis dan sama dengan profil lokal repo;
                # timeout Supabase tidak boleh menggagalkan pembacanya.
                logger.warning("Falling back to local region profile.")
                return self._local_regions()
            return [self._normalize_region(row, remote=True) for row in rows]
        return self._local_regions()

    async def count_regions(self) -> int:
        if self.is_remote:
            try:
                rows = await self._remote_get("regions", [("select", "code")])
            except DataSourceUnavailable:
                return len(_read_local_profile())
            return len(rows)
        return len(_read_local_profile())

    async def get_region(self, code: str) -> dict[str, Any] | None:
        if self.is_remote:
            try:
                rows = await self._remote_get(
                    "regions",
                    [("select", "*"), ("code", f"eq.{code}"), ("limit", "1")],
                )
            except DataSourceUnavailable:
                logger.warning("Falling back to local region profile for %s.", code)
                return self.get_local_region(code)
            return self._normalize_region(rows[0], remote=True) if rows else None
        return self.get_local_region(code)

    def get_region_history(self, region: dict[str, Any]) -> dict[str, Any]:
        data = _read_local_dibi_events()
        events = [
            event for event in data["events"]
            if event.get("regionCode") == region["code"]
        ]
        license_details = data["license"]
        return {
            "region_code": region["code"],
            "region_name": region["name"],
            "source": data["source"],
            "source_url": data["sourceUrl"],
            "attribution": license_details["attribution"],
            "license_name": license_details["name"],
            "license_url": license_details["url"],
            "period": data["period"],
            "record_count": len(events),
            "limitations": data["limitations"],
            "events": events,
        }

    async def list_risks(
        self,
        forecast_date: date | None = None,
        hazard_type: str | None = None,
    ) -> list[dict[str, Any]]:
        if self.is_remote:
            params = [("select", "*,regions(name)"), ("order", "forecast_date.asc")]
            if forecast_date:
                params.append(("forecast_date", f"eq.{forecast_date.isoformat()}"))
            else:
                # Tanpa tanggal eksplisit hanya prakiraan hari ini ke depan
                # yang dibutuhkan peta, chatbot (offset 0-2 hari), dan
                # notifikasi. Riwayat lama tidak diambil: baris bertambah
                # 66/hari dan jawaban Supabase terpotong pada 1.000 baris,
                # yang akan menghilangkan tanggal terbaru lebih dulu.
                # Riwayat kejadian chatbot memakai data DIBI lokal
                # (get_region_history), bukan tabel ini.
                params.append(("forecast_date", f"gte.{_today_jakarta().isoformat()}"))
            if hazard_type:
                params.append(("hazard_type", f"eq.{hazard_type}"))
            try:
                rows = await self._remote_get("risk_forecasts", params)
            except DataSourceUnavailable:
                cached = _read_cached_risks()
                if cached is None:
                    raise
                fallback = [self._normalize_risk(row) for row in cached]
                return self._filter_risks(
                    self._with_status(fallback, "fallback"),
                    forecast_date,
                    hazard_type,
                )
            if rows:
                normalized = [self._normalize_risk(row) for row in rows]
                return self._filter_risks(_mark_stale_risks(normalized), forecast_date, hazard_type)
            cached = _read_cached_risks()
            if cached is None:
                return []
            fallback = [self._normalize_risk(row) for row in cached]
            return self._filter_risks(
                self._with_status(fallback, "fallback"),
                forecast_date,
                hazard_type,
            )

        cached = _read_cached_risks()
        if cached is not None:
            # Cache lokal hasil refresh terakhir: segar (<=12 jam) berstatus
            # live sesuai generated_at-nya, basi menjadi fallback. Data lama
            # tidak pernah dilabeli live.
            rows = [self._normalize_risk(row) for row in cached]
            return self._filter_risks(
                _mark_stale_risks(rows),
                forecast_date,
                hazard_type,
            )
        return self._filter_risks(_read_local_risk_sample(), forecast_date, hazard_type)

    async def list_model_metadata(self) -> list[dict[str, Any]]:
        if self.is_remote:
            return await self._remote_get(
                "model_metadata",
                [("select", "*"), ("order", "created_at.desc")],
            )
        return []

    def list_annual_ml_comparison(
        self,
        region_code: str | None = None,
        hazard_type: str | None = None,
    ) -> list[dict[str, Any]]:
        try:
            data = json.loads(ANNUAL_COMPARISON_PATH.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            logger.warning("Could not read annual ML comparison scores: %s", safe_error_summary(error))
            raise DataSourceUnavailable("Annual ML comparison scores are unavailable.") from error
        rows = data.get("records") if isinstance(data, dict) else None
        if not isinstance(rows, list):
            raise DataSourceUnavailable("Annual ML comparison scores have an invalid format.")
        return [
            row for row in rows
            if (region_code is None or row.get("regionCode") == region_code)
            and (hazard_type is None or row.get("hazardType") == hazard_type)
        ]

    @staticmethod
    def _normalize_risk(row: dict[str, Any]) -> dict[str, Any]:
        relation = row.get("regions")
        if isinstance(relation, list):
            relation = relation[0] if relation else None
        return {
            "region_code": row["region_code"],
            "region_name": row.get("region_name") or (
                relation.get("name") if isinstance(relation, dict) else None
            ),
            "forecast_date": row["forecast_date"],
            "hazard_type": row["hazard_type"],
            "score": row["score"],
            "level": row["level"],
            "formula_score": row["formula_score"],
            "ml_score": row["ml_score"],
            "rainfall_mm": row["rainfall_mm"],
            "rainfall_3d_mm": row["rainfall_3d_mm"],
            "rainfall_7d_mm": row["rainfall_7d_mm"],
            "rain_probability_max": row["rain_probability_max"],
            "weather_source": row.get("weather_source", "Open-Meteo Forecast API"),
            "main_factors": row["main_factors"],
            "explanation": row["explanation"],
            "actions": row["actions"],
            "data_status": row["data_status"],
            "explanation_source": row["explanation_source"],
            "model_version": row["model_version"],
            "generated_at": row["generated_at"],
        }

    @staticmethod
    def _with_status(rows: list[dict[str, Any]], status: str) -> list[dict[str, Any]]:
        return [{**row, "data_status": status} for row in rows]

    @staticmethod
    def _filter_risks(
        rows: list[dict[str, Any]],
        forecast_date: date | None,
        hazard_type: str | None,
    ) -> list[dict[str, Any]]:
        return [
            row
            for row in rows
            if (
                forecast_date is None
                or row.get("forecast_date", row.get("forecastDate")) == forecast_date.isoformat()
            )
            and (
                hazard_type is None
                or row.get("hazard_type", row.get("hazardType")) == hazard_type
            )
        ]
