import math
from datetime import datetime, timezone
from typing import Any

from app.config import Settings
from app.explanation import ExplanationGenerator


# Batas normalisasi hujan (mm): skor komponen hujan mencapai 100 pada
# nilai ini. Satu-satunya sumber nilai untuk scoring dan pipeline.
RAINFALL_CAPS_MM = {
    "rain_today": 150,
    "rain_3d": 250,
    "rain_7d": 300,
}

WEIGHTS = {
    "flood": {
        "rain_today": 0.40,
        "rain_3d": 0.25,
        "rain_7d": 0.10,
        "susceptibility": 0.15,
        "history": 0.10,
    },
    "landslide": {
        "rain_today": 0.30,
        "rain_3d": 0.30,
        "rain_7d": 0.15,
        "susceptibility": 0.20,
        "history": 0.05,
    },
}


def _nonnegative_number(value: Any, label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{label} must be a non-negative number.")
    number = float(value)
    if not math.isfinite(number) or number < 0:
        raise ValueError(f"{label} must be a finite non-negative number.")
    return number


def history_scores(regions: list[dict[str, Any]], hazard: str) -> dict[str, float]:
    if hazard not in WEIGHTS:
        raise ValueError(f"Unsupported hazard type: {hazard}")

    counts = {
        region["code"]: _nonnegative_number(
            region["dibiHistory"][hazard]["reportedEventCount"],
            f"{region['code']} {hazard} DIBI reported event count",
        )
        for region in regions
    }
    maximum = max(counts.values(), default=0.0)
    if maximum == 0:
        return {code: 0.0 for code in counts}
    denominator = math.log1p(maximum)
    return {
        code: round(100 * math.log1p(count) / denominator, 4)
        for code, count in counts.items()
    }


def _risk_level(score: float) -> str:
    if score >= 76:
        return "Sangat Tinggi"
    if score >= 51:
        return "Tinggi"
    if score >= 26:
        return "Sedang"
    return "Rendah"


def _window_sum(values: list[Any], index: int, days: int) -> float:
    start = index - days + 1
    if start < 0:
        raise ValueError(f"Not enough preceding daily values for a {days}-day rainfall window.")
    window = values[start:index + 1]
    if len(window) != days:
        raise ValueError(f"Expected {days} daily rainfall values.")
    return round(sum(_nonnegative_number(value, "Daily precipitation") for value in window), 2)


def _factor(name: str, actual: float, normalized: float, weight: float) -> dict[str, Any]:
    return {
        "name": name,
        "actual": actual,
        "normalized": normalized,
        "weight": weight,
        "contribution": normalized * weight,
    }


def _format_factor(factor: dict[str, Any], hazard: str) -> str:
    if factor["name"] == "rain_today":
        return f"Hujan hari target {factor['actual']:.1f} mm"
    if factor["name"] == "rain_3d":
        return f"Akumulasi hujan 3 hari {factor['actual']:.1f} mm"
    if factor["name"] == "rain_7d":
        return f"Akumulasi hujan 7 hari {factor['actual']:.1f} mm"
    if factor["name"] == "history":
        return f"Indeks relatif riwayat DIBI {hazard} 2015–2025 {factor['normalized']:.1f}/100"
    return f"Indeks kerentanan DEM-only {hazard} {factor['actual']:.1f}/100"


def _actions(level: str, hazard: str) -> list[str]:
    if level in {"Tinggi", "Sangat Tinggi"}:
        hazard_action = (
            "Pantau tinggi muka air dan hindari arus banjir."
            if hazard == "flood"
            else "Waspadai retakan tanah, pohon miring, atau suara gemuruh di lereng."
        )
        return [
            hazard_action,
            "Ikuti informasi resmi BMKG, BNPB, dan BPBD setempat.",
        ]
    return [
        "Tetap pantau informasi cuaca dan kondisi lingkungan setempat.",
        "Ikuti arahan resmi BMKG, BNPB, dan BPBD.",
    ]


def build_forecasts(
    regions: list[dict[str, Any]],
    locations: list[dict[str, Any]],
    generated_at: datetime | None = None,
    settings: Settings | None = None,
    explanation_generator: ExplanationGenerator | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    if not regions or len(regions) != len(locations):
        raise ValueError("Expected Open-Meteo data matching the region list.")

    if settings is None:
        settings = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
        )
    if explanation_generator is None:
        explanation_generator = ExplanationGenerator(settings)

    generated = (generated_at or datetime.now(timezone.utc)).astimezone(timezone.utc).isoformat()
    histories = {
        hazard: history_scores(regions, hazard)
        for hazard in WEIGHTS
    }
    first_times = locations[0].get("daily", {}).get("time")
    if not isinstance(first_times, list) or len(first_times) < 10:
        raise ValueError("Open-Meteo response must include seven preceding days and three forecast days.")
    forecast_dates = first_times[-3:]

    weather_records: list[dict[str, Any]] = []
    risk_records: list[dict[str, Any]] = []

    for region, location in zip(regions, locations, strict=True):
        daily = location.get("daily", {})
        times = daily.get("time")
        precipitation = daily.get("precipitation_sum")
        probabilities = daily.get("precipitation_probability_max")
        if times != first_times:
            raise ValueError(f"Daily dates are inconsistent for region {region['code']}.")
        if not isinstance(precipitation, list) or len(precipitation) != len(times):
            raise ValueError(f"Missing daily precipitation for region {region['code']}.")
        if not isinstance(probabilities, list) or len(probabilities) != len(times):
            raise ValueError(f"Missing daily precipitation probabilities for region {region['code']}.")

        for target_index, forecast_date in enumerate(forecast_dates, start=len(times) - 3):
            rainfall = _nonnegative_number(
                precipitation[target_index],
                f"{region['code']} precipitation on {forecast_date}",
            )
            rainfall_3d = _window_sum(precipitation, target_index, 3)
            rainfall_7d = _window_sum(precipitation, target_index, 7)
            probability = probabilities[target_index]
            if probability is not None:
                probability = _nonnegative_number(probability, "Precipitation probability")
                if probability > 100:
                    raise ValueError("Precipitation probability cannot exceed 100 percent.")

            weather_records.append({
                "region_code": region["code"],
                "forecast_date": forecast_date,
                "rainfall_mm": round(rainfall, 2),
                "rainfall_3d_mm": rainfall_3d,
                "rainfall_7d_mm": rainfall_7d,
                "rain_probability_max": probability,
                "source": "Open-Meteo Forecast API",
                "raw_data": {
                    "dailyDate": forecast_date,
                    "precipitationSumMm": round(rainfall, 2),
                    "precipitationProbabilityMax": probability,
                },
                "fetched_at": generated,
            })

            rain_scores = {
                "rain_today": min(100.0, rainfall / RAINFALL_CAPS_MM["rain_today"] * 100),
                "rain_3d": min(100.0, rainfall_3d / RAINFALL_CAPS_MM["rain_3d"] * 100),
                "rain_7d": min(100.0, rainfall_7d / RAINFALL_CAPS_MM["rain_7d"] * 100),
            }
            for hazard, weights in WEIGHTS.items():
                susceptibility = _nonnegative_number(
                    region[f"{hazard}Susceptibility"],
                    f"{region['code']} {hazard} DEM susceptibility",
                )
                if susceptibility > 100:
                    raise ValueError(f"{region['code']} {hazard} susceptibility cannot exceed 100.")
                dibi_count = _nonnegative_number(
                    region["dibiHistory"][hazard]["reportedEventCount"],
                    f"{region['code']} {hazard} DIBI reported event count",
                )
                components = [
                    _factor("rain_today", rainfall, rain_scores["rain_today"], weights["rain_today"]),
                    _factor("rain_3d", rainfall_3d, rain_scores["rain_3d"], weights["rain_3d"]),
                    _factor("rain_7d", rainfall_7d, rain_scores["rain_7d"], weights["rain_7d"]),
                    _factor(
                        "susceptibility",
                        susceptibility,
                        susceptibility,
                        weights["susceptibility"],
                    ),
                    _factor("history", dibi_count, histories[hazard][region["code"]], weights["history"]),
                ]
                score = round(sum(item["contribution"] for item in components), 2)
                level = _risk_level(score)
                top_factors = sorted(
                    components,
                    key=lambda item: item["contribution"],
                    reverse=True,
                )[:3]
                main_factors = [_format_factor(item, hazard) for item in top_factors]
                facts = {
                    "region_name": region["name"],
                    "forecast_date": forecast_date,
                    "hazard_type": hazard,
                    "score": score,
                    "level": level,
                    "rainfall_mm": rainfall,
                    "rainfall_3d_mm": rainfall_3d,
                    "rainfall_7d_mm": rainfall_7d,
                    "main_factors": main_factors,
                    "actions": _actions(level, hazard),
                }
                explanation, explanation_source = explanation_generator.generate(facts)
                risk_records.append({
                    "region_code": region["code"],
                    "region_name": region["name"],
                    "forecast_date": forecast_date,
                    "hazard_type": hazard,
                    "score": score,
                    "level": level,
                    "formula_score": score,
                    "ml_score": None,
                    "rainfall_mm": round(rainfall, 2),
                    "rainfall_3d_mm": rainfall_3d,
                    "rainfall_7d_mm": rainfall_7d,
                    "rain_probability_max": probability,
                    "weather_source": "Open-Meteo Forecast API",
                    "main_factors": main_factors,
                    "explanation": explanation,
                    "actions": facts["actions"],
                    "data_status": "live",
                    "explanation_source": explanation_source,
                    "model_version": "formula-v1",
                    "generated_at": generated,
                })

    return weather_records, risk_records
