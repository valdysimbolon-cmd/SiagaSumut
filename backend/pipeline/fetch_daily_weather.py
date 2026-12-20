import json
import math
from datetime import date, timedelta, timezone, datetime
from pathlib import Path
from typing import Any

import httpx


BACKEND_DIR = Path(__file__).resolve().parents[1]
PROFILE_PATH = BACKEND_DIR / "data" / "processed" / "region-profiles-2015-2025-glo30.json"
DIBI_PATH = BACKEND_DIR / "data" / "processed" / "dibi-events-2015-2025.json"
OUTPUT_PATH = BACKEND_DIR / "data" / "source" / "open-meteo-era5-historical-sumut.json"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"


def _read_json(path: Path) -> dict[str, Any]:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"{path.name} must contain a JSON object.")
    return value


def _date_range(start: str, end: str) -> list[str]:
    start_date = date.fromisoformat(start)
    end_date = date.fromisoformat(end)
    if start_date > end_date:
        raise ValueError("Historical weather start date must not follow its end date.")
    return [
        (start_date + timedelta(days=offset)).isoformat()
        for offset in range((end_date - start_date).days + 1)
    ]


def normalize_response(
    payload: Any,
    regions: list[dict[str, Any]],
    expected_dates: list[str],
) -> list[dict[str, Any]]:
    locations = payload if isinstance(payload, list) else [payload]
    if len(regions) != 33 or len(locations) != len(regions):
        raise ValueError("Open-Meteo must return exactly one location for each of 33 regions.")
    codes = [region.get("code") for region in regions]
    if any(not isinstance(code, str) for code in codes) or len(set(codes)) != 33:
        raise ValueError("Processed profile must contain 33 unique region codes.")

    normalized = []
    for region, location in zip(regions, locations, strict=True):
        daily = location.get("daily") if isinstance(location, dict) else None
        times = daily.get("time") if isinstance(daily, dict) else None
        precipitation = daily.get("precipitation_sum") if isinstance(daily, dict) else None
        if times != expected_dates or not isinstance(precipitation, list):
            raise ValueError(f"Open-Meteo returned an incomplete date series for {region['code']}.")
        if len(precipitation) != len(expected_dates):
            raise ValueError(f"Open-Meteo returned an incomplete rainfall series for {region['code']}.")
        grid_latitude = location.get("latitude")
        grid_longitude = location.get("longitude")
        if (
            isinstance(grid_latitude, bool)
            or not isinstance(grid_latitude, (int, float))
            or not math.isfinite(grid_latitude)
            or isinstance(grid_longitude, bool)
            or not isinstance(grid_longitude, (int, float))
            or not math.isfinite(grid_longitude)
            or abs(grid_latitude - region["coordinates"]["latitude"]) > 0.2
            or abs(grid_longitude - region["coordinates"]["longitude"]) > 0.2
        ):
            raise ValueError(f"Open-Meteo returned a different grid location for {region['code']}.")
        values = []
        for index, value in enumerate(precipitation):
            if (
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
                or value < 0
            ):
                raise ValueError(
                    f"Missing or invalid precipitation for {region['code']} on {expected_dates[index]}."
                )
            values.append(round(float(value), 2))
        normalized.append({
            "regionCode": region["code"],
            "regionName": region["name"],
            "requestedLatitude": region["coordinates"]["latitude"],
            "requestedLongitude": region["coordinates"]["longitude"],
            "gridLatitude": grid_latitude,
            "gridLongitude": grid_longitude,
            "elevationM": location.get("elevation"),
            "precipitationMm": values,
        })
    return normalized


def fetch_daily_weather(
    profile: dict[str, Any],
    dibi: dict[str, Any],
    client: httpx.Client | None = None,
) -> dict[str, Any]:
    regions = profile.get("regions")
    period = dibi.get("period")
    if not isinstance(regions, list) or not isinstance(period, dict):
        raise ValueError("Region profile or DIBI period metadata is missing.")
    start = period.get("observedFrom")
    end = period.get("observedThrough")
    if not isinstance(start, str) or not isinstance(end, str):
        raise ValueError("DIBI observed date range is missing.")
    dates = _date_range(start, end)
    params = {
        "latitude": ",".join(str(region["coordinates"]["latitude"]) for region in regions),
        "longitude": ",".join(str(region["coordinates"]["longitude"]) for region in regions),
        "start_date": start,
        "end_date": end,
        "daily": "precipitation_sum",
        "timezone": "Asia/Jakarta",
        "models": "era5",
    }

    if client is None:
        with httpx.Client(timeout=120) as http_client:
            response = http_client.get(ARCHIVE_URL, params=params)
    else:
        response = client.get(ARCHIVE_URL, params=params)
    response.raise_for_status()
    locations = normalize_response(response.json(), regions, dates)

    return {
        "schemaVersion": 1,
        "source": "Open-Meteo Historical Weather API, ERA5 reanalysis",
        "sourceUrl": ARCHIVE_URL,
        "license": {
            "name": "Creative Commons Attribution 4.0 International (CC BY 4.0)",
            "url": "https://creativecommons.org/licenses/by/4.0/",
            "attribution": "Weather data by Open-Meteo.com; ERA5 reanalysis.",
        },
        "model": "ERA5, 0.25 degree",
        "timezone": "Asia/Jakarta",
        "variable": "daily precipitation_sum in mm",
        "period": {"startDate": start, "endDate": end},
        "dates": dates,
        "locations": locations,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
    }


def run() -> dict[str, Any]:
    profile = _read_json(PROFILE_PATH)
    dibi = _read_json(DIBI_PATH)
    snapshot = fetch_daily_weather(profile, dibi)
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(json.dumps({
        "outputPath": str(OUTPUT_PATH),
        "regions": len(snapshot["locations"]),
        "days": len(snapshot["dates"]),
        "missingValues": 0,
        "source": snapshot["sourceUrl"],
        "license": snapshot["license"]["name"],
    }, ensure_ascii=False))
    return snapshot


if __name__ == "__main__":
    run()
