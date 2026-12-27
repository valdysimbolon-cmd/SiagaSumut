import asyncio
import json
import math
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import httpx
import rasterio
from shapely.geometry import shape

from app.scoring import RAINFALL_CAPS_MM
from pipeline.build_dem_susceptibility import (
    RAW_TILE_DIRECTORY,
    TARGET_RESOLUTION_M,
    regional_statistics,
)


PROJECT_ROOT = Path(__file__).resolve().parents[2]
BOUNDARY_DIR = PROJECT_ROOT / "public" / "data" / "sumut-big"
OUTPUT_DIR = PROJECT_ROOT / "public" / "data" / "sumut-big-risk"
CACHE_PATH = PROJECT_ROOT / "backend" / "data" / "cache" / "local-open-meteo-weather.json"
OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
FORMULA_VERSION = "formula-local-v1"
WEIGHTS = {
    "flood": {
        "rain_today": 0.45,
        "rain_3d": 0.30,
        "rain_7d": 0.10,
        "susceptibility": 0.15,
    },
    "landslide": {
        "rain_today": 0.35,
        "rain_3d": 0.35,
        "rain_7d": 0.15,
        "susceptibility": 0.15,
    },
}
BIG_ATTRIBUTION = (
    "Badan Informasi Geospasial (BIG), BATAS_DESAKEL_AR, "
    "Edisi Juni 2026; batas kecamatan merupakan data turunan "
    "yang diagregasi berdasarkan KDCPUM."
)
DEM_ATTRIBUTION = (
    "Copernicus DEM GLO-30 Public, 2021 release; "
    "processed with Copernicus DEM licence attribution."
)
WEATHER_ATTRIBUTION = "Weather data by Open-Meteo.com; CC BY 4.0."


def normalize_code(value):
    return re.sub(r"\D", "", str(value))


def load_local_regions():
    regions = []
    for path in sorted(BOUNDARY_DIR.glob("*.geojson")):
        collection = json.loads(path.read_text(encoding="utf-8"))
        region_code = collection["metadata"]["bpsRegionCode"]
        for feature in collection["features"]:
            properties = feature["properties"]
            level = properties["level"]
            code = properties["PUM_KEC_CODE"] if level == "kecamatan" else properties["PUM_DESA_CODE"]
            name = properties["NAME_3"] if level == "kecamatan" else properties["NAME_4"]
            geometry = shape(feature["geometry"])
            point = geometry.representative_point()
            regions.append({
                "code": code,
                "name": name,
                "level": level,
                "regionCode": region_code,
                "regionName": collection["metadata"].get("regionName", ""),
                "parentKecamatanCode": properties.get("PUM_KEC_CODE"),
                "parentKecamatanName": properties.get("NAME_3"),
                "unitType": properties.get("unitType"),
                "geometry": geometry,
                "latitude": point.y,
                "longitude": point.x,
                "pointInsideGeometry": geometry.covers(point),
            })
    if len(regions) != 6563:
        raise ValueError(f"Expected 455 kecamatan and 6108 desa/kelurahan; found {len(regions)}.")
    codes = [region["code"] for region in regions]
    if len(set(codes)) != len(codes):
        raise ValueError("Local PUM codes are not unique.")
    return sorted(regions, key=lambda item: (item["regionCode"], item["level"], item["code"]))


def load_tile_sources():
    sources = []
    for path in sorted(RAW_TILE_DIRECTORY.glob("*.tif")):
        source = rasterio.open(path)
        sources.append({
            "name": path.stem,
            "url": f"https://copernicus-dem-30m.s3.amazonaws.com/{path.stem}/{path.name}",
            "source": source,
            "regionCodes": set(),
        })
    if len(sources) != 18:
        raise ValueError(f"Expected 18 local GLO-30 tiles; found {len(sources)}.")
    return sources


def assign_tile_intersections(regions, tile_sources):
    for tile in tile_sources:
        bounds = tile["source"].bounds
        tile_box = shape({
            "type": "Polygon",
            "coordinates": [[
                [bounds.left, bounds.bottom],
                [bounds.right, bounds.bottom],
                [bounds.right, bounds.top],
                [bounds.left, bounds.top],
                [bounds.left, bounds.bottom],
            ]],
        })
        for region in regions:
            if region["geometry"].intersection(tile_box).area > 0:
                tile["regionCodes"].add(region["code"])


def aggregate_dem(regions, tile_sources):
    results = {}
    for index, region in enumerate(regions, start=1):
        region_sources = [
            (tile, tile["source"])
            for tile in tile_sources
            if region["code"] in tile["regionCodes"]
        ]
        metrics = regional_statistics(region, region_sources)
        flood_susceptibility = (
            0.7 * metrics["lowElevationAreaPercent"]
            + 0.3 * metrics["flatAreaPercent"]
        )
        metrics["floodSusceptibility"] = round(min(100, max(0, flood_susceptibility)), 4)
        metrics["floodMethod"] = (
            "0.7 * percent of valid DEM pixels at or below 10 m "
            "+ 0.3 * percent of valid slope pixels at or below 5 degrees"
        )
        metrics["landslideMethod"] = (
            "0.5 * percent area with slope >15 and <=25 degrees "
            "+ percent area with slope >25 degrees"
        )
        metrics["representativePoint"] = {
            "latitude": region["latitude"],
            "longitude": region["longitude"],
            "insideGeometry": region["pointInsideGeometry"],
        }
        metrics["regionCode"] = region["regionCode"]
        metrics["level"] = region["level"]
        metrics["parentKecamatanCode"] = region["parentKecamatanCode"]
        metrics["name"] = region["name"]
        results[region["code"]] = metrics
        if index % 500 == 0 or index == len(regions):
            print(f"DEM metrics: {index}/{len(regions)}")
    return results


def load_weather_cache():
    if not CACHE_PATH.exists():
        return {"schemaVersion": 1, "locations": {}}
    cache = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
    if cache.get("schemaVersion") != 1 or not isinstance(cache.get("locations"), dict):
        raise ValueError("Local weather cache has an invalid schema.")
    return cache


def save_weather_cache(cache):
    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    CACHE_PATH.write_text(
        json.dumps(cache, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )


def cache_location_is_current(location, today):
    times = location.get("daily", {}).get("time")
    if not isinstance(times, list) or len(times) < 10:
        return False
    return times[-3] >= today


async def fetch_weather_batch(client, semaphore, batch):
    params = {
        "latitude": ",".join(str(region["latitude"]) for region in batch),
        "longitude": ",".join(str(region["longitude"]) for region in batch),
        "daily": "precipitation_sum,precipitation_probability_max",
        "past_days": "7",
        "forecast_days": "3",
        "timezone": "Asia/Jakarta",
    }
    for attempt in range(1, 4):
        try:
            async with semaphore:
                response = await client.get(OPEN_METEO_URL, params=params)
                response.raise_for_status()
            payload = response.json()
            locations = payload if isinstance(payload, list) else [payload]
            if len(locations) != len(batch):
                raise ValueError(
                    f"Open-Meteo returned {len(locations)} locations for a {len(batch)}-point batch."
                )
            return locations
        except (httpx.RequestError, httpx.HTTPStatusError, ValueError) as error:
            if attempt == 3:
                raise RuntimeError("Open-Meteo local weather batch failed after three attempts.") from error
            await asyncio.sleep(attempt * 2)


async def fetch_weather(regions, cache, today):
    missing = [
        region
        for region in regions
        if not cache_location_is_current(cache["locations"].get(region["code"], {}), today)
    ]
    print(f"Weather cache: {len(regions) - len(missing)} current, {len(missing)} to fetch.")
    if not missing:
        return

    semaphore = asyncio.Semaphore(1)
    batches = [missing[index:index + 50] for index in range(0, len(missing), 50)]
    async with httpx.AsyncClient(timeout=60.0) as client:
        tasks = [
            fetch_weather_batch(client, semaphore, batch)
            for batch in batches
        ]
        for index, task in enumerate(tasks, start=1):
            result = await task
            batch = batches[index - 1]
            for region, location in zip(batch, result, strict=True):
                cache["locations"][region["code"]] = {
                    "latitude": location.get("latitude"),
                    "longitude": location.get("longitude"),
                    "daily": location.get("daily"),
                }
            save_weather_cache(cache)
            print(f"Weather batches: {index}/{len(batches)}")
            await asyncio.sleep(6.0)


def risk_level(score):
    if score >= 76:
        return "Sangat Tinggi"
    if score >= 51:
        return "Tinggi"
    if score >= 26:
        return "Sedang"
    return "Rendah"


def window_sum(values, index, days):
    start = index - days + 1
    if start < 0:
        raise ValueError("Not enough preceding precipitation values.")
    return round(sum(float(value) for value in values[start:index + 1]), 2)


def confidence_for(metrics):
    dem_coverage = metrics["validDemCoveragePercent"]
    slope_coverage = metrics["validSlopeCoveragePercent"]
    point_inside = metrics["representativePoint"]["insideGeometry"]
    if point_inside and dem_coverage >= 95 and slope_coverage >= 95:
        return {
            "level": "tinggi",
            "reason": "Titik representatif berada di dalam poligon dan cakupan DEM/slope >=95%.",
        }
    if point_inside and dem_coverage >= 80 and slope_coverage >= 80:
        return {
            "level": "sedang",
            "reason": "Titik representatif berada di dalam poligon tetapi cakupan DEM/slope <95%.",
        }
    return {
        "level": "rendah",
        "reason": "Titik atau cakupan DEM/slope tidak memenuhi ambang kualitas.",
    }


def build_forecast_scores(region, metrics, location, generated_at):
    daily = location.get("daily", {})
    times = daily.get("time")
    precipitation = daily.get("precipitation_sum")
    probabilities = daily.get("precipitation_probability_max")
    if not isinstance(times, list) or len(times) < 10:
        raise ValueError(f"{region['code']}: incomplete Open-Meteo date series.")
    if not isinstance(precipitation, list) or len(precipitation) != len(times):
        raise ValueError(f"{region['code']}: incomplete precipitation series.")
    if not isinstance(probabilities, list) or len(probabilities) != len(times):
        raise ValueError(f"{region['code']}: incomplete probability series.")

    confidence = confidence_for(metrics)
    forecasts = []
    for target_index in range(len(times) - 3, len(times)):
        rainfall = float(precipitation[target_index])
        rainfall_3d = window_sum(precipitation, target_index, 3)
        rainfall_7d = window_sum(precipitation, target_index, 7)
        rain_scores = {
            "rain_today": min(100.0, rainfall / RAINFALL_CAPS_MM["rain_today"] * 100),
            "rain_3d": min(100.0, rainfall_3d / RAINFALL_CAPS_MM["rain_3d"] * 100),
            "rain_7d": min(100.0, rainfall_7d / RAINFALL_CAPS_MM["rain_7d"] * 100),
        }
        scores = {}
        for hazard, weights in WEIGHTS.items():
            susceptibility = metrics[
                "floodSusceptibility" if hazard == "flood" else "landslideSusceptibility"
            ]
            components = [
                rain_scores["rain_today"] * weights["rain_today"],
                rain_scores["rain_3d"] * weights["rain_3d"],
                rain_scores["rain_7d"] * weights["rain_7d"],
                susceptibility * weights["susceptibility"],
            ]
            score = round(sum(components), 2)
            level = risk_level(score)
            factor_names = [
                f"Hujan hari target {rainfall:.1f} mm",
                f"Akumulasi hujan 3 hari {rainfall_3d:.1f} mm",
                f"Akumulasi hujan 7 hari {rainfall_7d:.1f} mm",
                (
                    f"Indeks kerentanan DEM-only banjir {susceptibility:.1f}/100"
                    if hazard == "flood"
                    else f"Indeks kerentanan DEM-only longsor {susceptibility:.1f}/100"
                ),
            ]
            scores[hazard] = {
                "score": score,
                "level": level,
                "mainFactors": factor_names,
            }
        forecasts.append({
            "forecastDate": times[target_index],
            "rainfallMm": round(rainfall, 2),
            "rainfall3dMm": rainfall_3d,
            "rainfall7dMm": rainfall_7d,
            "rainProbabilityMax": probabilities[target_index],
            "floodScore": scores["flood"]["score"],
            "floodLevel": scores["flood"]["level"],
            "landslideScore": scores["landslide"]["score"],
            "landslideLevel": scores["landslide"]["level"],
            "mainFactors": {
                "flood": scores["flood"]["mainFactors"],
                "landslide": scores["landslide"]["mainFactors"],
            },
            "generatedAt": generated_at,
            "formulaVersion": FORMULA_VERSION,
            "weatherSource": "Open-Meteo Forecast API",
            "confidence": confidence,
        })
    return forecasts


def build_output(regions, metrics, cache, generated_at):
    by_region = defaultdict(list)
    for region in regions:
        metric = metrics[region["code"]]
        location = cache["locations"][region["code"]]
        item = {
            "code": region["code"],
            "level": region["level"],
            "name": region["name"],
            "regionCode": region["regionCode"],
            "parentKecamatanCode": region["parentKecamatanCode"],
            "parentKecamatanName": region["parentKecamatanName"],
            "unitType": region["unitType"],
            "latitude": region["latitude"],
            "longitude": region["longitude"],
            "pointInsideGeometry": region["pointInsideGeometry"],
            "dem": {
                "elevationMeanM": metric["elevationMeanM"],
                "elevationMedianM": metric["elevationMedianM"],
                "elevationMinimumM": metric["elevationMinimumM"],
                "elevationMaximumM": metric["elevationMaximumM"],
                "lowElevationAreaPercent": metric["lowElevationAreaPercent"],
                "flatAreaPercent": metric["flatAreaPercent"],
                "slopeMeanDeg": metric["slopeMeanDeg"],
                "slopeMedianDeg": metric["slopeMedianDeg"],
                "slopeOver15AreaPercent": metric["slopeOver15AreaPercent"],
                "slopeOver25AreaPercent": metric["slopeOver25AreaPercent"],
                "floodSusceptibility": metric["floodSusceptibility"],
                "landslideSusceptibility": metric["landslideSusceptibility"],
                "validDemCoveragePercent": metric["validDemCoveragePercent"],
                "validSlopeCoveragePercent": metric["validSlopeCoveragePercent"],
            },
            "forecasts": build_forecast_scores(region, metric, location, generated_at),
        }
        by_region[region["regionCode"]].append(item)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    for region_code, features in by_region.items():
        features.sort(key=lambda item: (item["level"], item["code"]))
        output = {
            "schemaVersion": 1,
            "dataStatus": "snapshot",
            "generatedAt": generated_at,
            "bpsRegionCode": region_code,
            "formulaVersion": FORMULA_VERSION,
            "formulaMethod": {
                "flood": "45% rain today + 30% rain 3d + 10% rain 7d + 15% DEM flood susceptibility.",
                "landslide": "35% rain today + 35% rain 3d + 15% rain 7d + 15% DEM landslide susceptibility.",
                "history": "DIBI history is intentionally excluded at local level because local event mapping is not supported.",
            },
            "sources": {
                "boundaries": {
                    "name": "BIG BATAS_DESAKEL_AR",
                    "edition": "Juni 2026",
                    "attribution": BIG_ATTRIBUTION,
                },
                "dem": {
                    "name": "Copernicus DEM GLO-30 Public",
                    "resolution": f"{TARGET_RESOLUTION_M:g} m processing grid",
                    "attribution": DEM_ATTRIBUTION,
                },
                "weather": {
                    "name": "Open-Meteo Forecast API",
                    "attribution": WEATHER_ATTRIBUTION,
                },
            },
            "limitations": [
                "Scores are local screening indices, not calibrated probabilities or official warnings.",
                "One representative point is used for weather and polygon aggregate DEM metrics.",
                "DIBI history is not mapped to kecamatan/desa because source granularity is not supported.",
                "The snapshot is not a live sensor or official warning feed.",
            ],
            "features": features,
        }
        path = OUTPUT_DIR / f"{region_code}.json"
        path.write_text(
            json.dumps(output, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        print(f"Wrote {path} ({len(features)} features).")


async def main():
    regions = load_local_regions()
    tile_sources = load_tile_sources()
    assign_tile_intersections(regions, tile_sources)
    try:
        metrics = aggregate_dem(regions, tile_sources)
        cache = load_weather_cache()
        today = datetime.now(timezone.utc).astimezone().date().isoformat()
        await fetch_weather(regions, cache, today)
        generated_at = datetime.now(timezone.utc).isoformat()
        build_output(regions, metrics, cache, generated_at)
    finally:
        for tile in tile_sources:
            tile["source"].close()


if __name__ == "__main__":
    asyncio.run(main())
