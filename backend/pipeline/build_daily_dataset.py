import math
from datetime import date, datetime
from typing import Any


HAZARDS = ("flood", "landslide")
FEATURE_NAMES = (
    "region_code",
    "rain_previous_1d_mm",
    "rain_previous_3d_mm",
    "rain_previous_7d_mm",
    "susceptibility",
    "prior_7d_reported_event_count",
    "prior_30d_reported_event_count",
    "prior_365d_reported_event_count",
    "season_sin",
    "season_cos",
)


def _finite_nonnegative(value: Any, label: str) -> float:
    if (
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or not math.isfinite(value)
        or value < 0
    ):
        raise ValueError(f"{label} must be a finite non-negative number.")
    return float(value)


def build_daily_rows(
    hazard: str,
    profile: dict[str, Any],
    dibi: dict[str, Any],
    weather: dict[str, Any],
) -> list[dict[str, Any]]:
    if hazard not in HAZARDS:
        raise ValueError(f"Unsupported hazard type: {hazard}")
    regions = profile.get("regions")
    dates = weather.get("dates")
    locations = weather.get("locations")
    events = dibi.get("events")
    if not isinstance(regions, list) or len(regions) != 33:
        raise ValueError("Processed profile must contain exactly 33 regions.")
    if not isinstance(dates, list) or not isinstance(locations, list):
        raise ValueError("Historical weather snapshot is missing dates or locations.")
    if len(locations) != 33 or not isinstance(events, list):
        raise ValueError("Historical weather or DIBI data does not cover 33 regions.")
    if any(not isinstance(value, str) for value in dates):
        raise ValueError("Historical weather dates must be strings.")
    if dates != sorted(set(dates)):
        raise ValueError("Historical weather dates must be unique and ascending.")
    parsed_dates = [date.fromisoformat(value) for value in dates]
    if any((right - left).days != 1 for left, right in zip(parsed_dates, parsed_dates[1:])):
        raise ValueError("Historical weather dates must be a gap-free daily series.")

    region_by_code = {}
    for region in regions:
        code = region.get("code")
        if not isinstance(code, str) or code in region_by_code:
            raise ValueError("Processed profile contains missing or duplicate BPS codes.")
        region_by_code[code] = region
    if len(region_by_code) != 33:
        raise ValueError("Processed profile contains missing or duplicate BPS codes.")
    date_index = {value: index for index, value in enumerate(dates)}
    weather_by_code: dict[str, list[float]] = {}
    for location in locations:
        code = location.get("regionCode")
        if not isinstance(code, str) or code not in region_by_code or code in weather_by_code:
            raise ValueError("Historical weather contains an unknown or duplicate region code.")
        values = location.get("precipitationMm")
        if not isinstance(values, list) or len(values) != len(dates):
            raise ValueError(f"Historical weather is incomplete for {code}.")
        weather_by_code[code] = [
            _finite_nonnegative(value, f"{code} precipitation on {dates[index]}")
            for index, value in enumerate(values)
        ]
    if set(weather_by_code) != set(region_by_code):
        raise ValueError("Historical weather region codes do not match the processed profile.")

    event_ids: dict[str, dict[str, Any]] = {}
    event_counts: dict[tuple[str, str], float] = {}
    event_records: dict[tuple[str, str], int] = {}
    for event in events:
        if not isinstance(event, dict):
            raise ValueError("DIBI contains a malformed event record.")
        if event.get("hazardType") != hazard:
            continue
        event_id = event.get("id")
        code = event.get("regionCode")
        event_date = event.get("date")
        if not isinstance(event_id, str) or not isinstance(code, str) or code not in region_by_code:
            raise ValueError("DIBI contains a missing event ID or unknown region code.")
        if event_id in event_ids:
            if event_ids[event_id] != event:
                raise ValueError(f"DIBI event ID {event_id} has conflicting duplicate records.")
            continue
        event_ids[event_id] = event
        if event_date not in date_index:
            raise ValueError(f"DIBI event {event_id} is outside the weather date range.")
        count = _finite_nonnegative(
            event.get("reportedEventCount"),
            f"DIBI reported event count for {event_id}",
        )
        key = (code, event_date)
        event_counts[key] = event_counts.get(key, 0.0) + count
        event_records[key] = event_records.get(key, 0) + 1

    rows = []
    for code in sorted(region_by_code):
        region = region_by_code[code]
        susceptibility = _finite_nonnegative(
            region.get(f"{hazard}Susceptibility"),
            f"{code} {hazard} susceptibility",
        )
        if susceptibility > 100:
            raise ValueError(f"{code} {hazard} susceptibility exceeds 100.")
        rainfall = weather_by_code[code]
        record_counts = [
            event_records.get((code, event_date), 0)
            for event_date in dates
        ]
        reported_counts = [
            event_counts.get((code, event_date), 0.0)
            for event_date in dates
        ]
        prefix_records = [0]
        prefix_reported = [0.0]
        for records, reported in zip(record_counts, reported_counts, strict=True):
            prefix_records.append(prefix_records[-1] + records)
            prefix_reported.append(prefix_reported[-1] + reported)

        for index in range(7, len(dates)):
            event_date = parsed_dates[index]
            year_days = 366 if (event_date.year % 4 == 0 and (
                event_date.year % 100 != 0 or event_date.year % 400 == 0
            )) else 365
            angle = 2 * math.pi * (event_date.timetuple().tm_yday - 1) / year_days
            rows.append({
                "region_code": code,
                "region_name": region.get("name", code),
                "date": dates[index],
                "year": event_date.year,
                "rain_previous_1d_mm": rainfall[index - 1],
                "rain_previous_3d_mm": round(sum(rainfall[index - 3:index]), 2),
                "rain_previous_7d_mm": round(sum(rainfall[index - 7:index]), 2),
                "susceptibility": susceptibility,
                "prior_7d_reported_event_count": prefix_records[index] - prefix_records[index - 7],
                "prior_30d_reported_event_count": prefix_records[index] - prefix_records[max(0, index - 30)],
                "prior_365d_reported_event_count": prefix_records[index] - prefix_records[max(0, index - 365)],
                "prior_reported_event_count": round(prefix_reported[index], 4),
                "target_reported_event_count": round(reported_counts[index], 4),
                "target_dibi_record_count": record_counts[index],
                "target_has_reported_event": int(record_counts[index] > 0),
                "season_sin": round(math.sin(angle), 6),
                "season_cos": round(math.cos(angle), 6),
            })
    expected_rows = 33 * (len(dates) - 7)
    if len(rows) != expected_rows:
        raise ValueError(f"Daily dataset has {len(rows)} rows; expected {expected_rows}.")
    return rows


def model_features(row: dict[str, Any]) -> dict[str, Any]:
    return {name: row[name] for name in FEATURE_NAMES}


def dataset_quality(rows: list[dict[str, Any]]) -> dict[str, Any]:
    positive_rows = [row for row in rows if row["target_has_reported_event"]]
    years = sorted({row["year"] for row in rows})
    return {
        "rows": len(rows),
        "positiveReportedEventDays": len(positive_rows),
        "reportedEventRecords": sum(row["target_dibi_record_count"] for row in positive_rows),
        "regions": len({row["region_code"] for row in rows}),
        "startDate": min(row["date"] for row in rows),
        "endDate": max(row["date"] for row in rows),
        "years": years,
    }
