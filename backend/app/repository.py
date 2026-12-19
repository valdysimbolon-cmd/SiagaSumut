import json
import logging
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Any

import httpx

from app.config import Settings

logger = logging.getLogger(__name__)
BACKEND_DIR = Path(__file__).resolve().parents[1]
PROFILE_PATH = BACKEND_DIR / "data" / "processed" / "region-profiles-2015-2025-glo30.json"
RISK_SAMPLE_PATH = BACKEND_DIR / "data" / "samples" / "risk-forecasts.json"


class DataSourceUnavailable(RuntimeError):
    pass


@lru_cache(maxsize=1)
def _read_local_profile() -> list[dict[str, Any]]:
    data = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
    return data["regions"]


@lru_cache(maxsize=1)
def _read_local_risk_sample() -> list[dict[str, Any]]:
    return json.loads(RISK_SAMPLE_PATH.read_text(encoding="utf-8"))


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
            logger.exception("Supabase read failed for table %s", table)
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

    async def list_regions(self) -> list[dict[str, Any]]:
        if self.is_remote:
            rows = await self._remote_get("regions", [("select", "*"), ("order", "code.asc")])
            return [self._normalize_region(row, remote=True) for row in rows]
        return [self._normalize_region(row, remote=False) for row in _read_local_profile()]

    async def count_regions(self) -> int:
        if self.is_remote:
            rows = await self._remote_get("regions", [("select", "code")])
            return len(rows)
        return len(_read_local_profile())

    async def get_region(self, code: str) -> dict[str, Any] | None:
        if self.is_remote:
            rows = await self._remote_get(
                "regions",
                [("select", "*"), ("code", f"eq.{code}"), ("limit", "1")],
            )
            return self._normalize_region(rows[0], remote=True) if rows else None
        row = next((item for item in _read_local_profile() if item["code"] == code), None)
        return self._normalize_region(row, remote=False) if row else None

    async def list_risks(
        self,
        forecast_date: date | None = None,
        hazard_type: str | None = None,
    ) -> list[dict[str, Any]]:
        if self.is_remote:
            params = [("select", "*,regions(name)"), ("order", "forecast_date.asc")]
            if forecast_date:
                params.append(("forecast_date", f"eq.{forecast_date.isoformat()}"))
            if hazard_type:
                params.append(("hazard_type", f"eq.{hazard_type}"))
            rows = await self._remote_get("risk_forecasts", params)
            return [self._normalize_risk(row) for row in rows]

        rows = _read_local_risk_sample()
        return [
            row
            for row in rows
            if (forecast_date is None or row["forecastDate"] == forecast_date.isoformat())
            and (hazard_type is None or row["hazardType"] == hazard_type)
        ]

    async def list_model_metadata(self) -> list[dict[str, Any]]:
        if self.is_remote:
            return await self._remote_get(
                "model_metadata",
                [("select", "*"), ("order", "created_at.desc")],
            )
        return []

    @staticmethod
    def _normalize_risk(row: dict[str, Any]) -> dict[str, Any]:
        relation = row.get("regions")
        if isinstance(relation, list):
            relation = relation[0] if relation else None
        return {
            "region_code": row["region_code"],
            "region_name": relation.get("name") if isinstance(relation, dict) else None,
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
            "main_factors": row["main_factors"],
            "explanation": row["explanation"],
            "actions": row["actions"],
            "data_status": row["data_status"],
            "explanation_source": row["explanation_source"],
            "model_version": row["model_version"],
            "generated_at": row["generated_at"],
        }
