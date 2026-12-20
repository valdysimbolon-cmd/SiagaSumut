import math
from typing import Any


HAZARDS = ("flood", "landslide")
FEATURE_NAMES = (
    "region_code",
    "year",
    "flood_susceptibility",
    "landslide_susceptibility",
    "prior_reported_event_count",
    "prior_3y_reported_event_count",
    "prior_reported_year_count",
)


def build_annual_dataset(
    profile: dict[str, Any],
    start_year: int = 2015,
    end_year: int = 2025,
) -> dict[str, Any]:
    regions = profile.get("regions")
    if not isinstance(regions, list) or len(regions) != 33:
        raise ValueError("Processed profile must contain exactly 33 regions.")
    if start_year >= end_year:
        raise ValueError("The training period must contain at least two years.")

    codes = [region.get("code") for region in regions]
    if any(not isinstance(code, str) or len(code) != 4 for code in codes):
        raise ValueError("Every region must have a four-character BPS code.")
    if len(set(codes)) != len(codes):
        raise ValueError("Processed profile contains duplicate BPS codes.")

    rows_by_hazard: dict[str, list[dict[str, Any]]] = {hazard: [] for hazard in HAZARDS}
    quality_by_hazard: dict[str, dict[str, int]] = {}
    for region in sorted(regions, key=lambda item: item["code"]):
        for field in ("floodSusceptibility", "landslideSusceptibility"):
            value = region.get(field)
            if (
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
                or not 0 <= value <= 100
            ):
                raise ValueError(f"{region['code']} has invalid {field}.")

        for hazard in HAZARDS:
            annual = region.get("dibiHistory", {}).get(hazard, {}).get("annual")
            if not isinstance(annual, dict):
                raise ValueError(f"{region['code']} is missing annual DIBI data for {hazard}.")

            reported_counts: dict[int, float] = {}
            source_year_present: dict[int, bool] = {}
            for year in range(start_year, end_year + 1):
                summary = annual.get(str(year), {})
                source_year_present[year] = str(year) in annual
                count = summary.get("reportedEventCount", 0)
                if (
                    isinstance(count, bool)
                    or not isinstance(count, (int, float))
                    or not math.isfinite(count)
                    or count < 0
                ):
                    raise ValueError(
                        f"{region['code']} has invalid {hazard} DIBI count for {year}."
                    )
                reported_counts[year] = float(count)

            for year in range(start_year, end_year + 1):
                prior_years = range(start_year, year)
                prior_counts = [reported_counts[prior_year] for prior_year in prior_years]
                recent_counts = [
                    reported_counts[prior_year]
                    for prior_year in range(max(start_year, year - 3), year)
                ]
                event_count = reported_counts[year]
                rows_by_hazard[hazard].append({
                    "region_code": region["code"],
                    "region_name": region["name"],
                    "year": year,
                    "flood_susceptibility": float(region["floodSusceptibility"]),
                    "landslide_susceptibility": float(region["landslideSusceptibility"]),
                    "prior_reported_event_count": round(sum(prior_counts), 4),
                    "prior_3y_reported_event_count": round(sum(recent_counts), 4),
                    "prior_reported_year_count": sum(count > 0 for count in prior_counts),
                    "target_reported_event_count": event_count,
                    "target_year_has_source_record": source_year_present[year],
                    "target_has_reported_event": int(event_count > 0),
                })

    expected_rows = len(regions) * (end_year - start_year + 1)
    if any(len(rows) != expected_rows for rows in rows_by_hazard.values()):
        raise ValueError("Annual event dataset has an incomplete region-year grid.")
    for hazard, rows in rows_by_hazard.items():
        quality_by_hazard[hazard] = {
            "rows": len(rows),
            "sourceYearRecords": sum(row["target_year_has_source_record"] for row in rows),
            "yearsWithoutSourceRecords": sum(not row["target_year_has_source_record"] for row in rows),
            "rowsWithReportedEvents": sum(row["target_has_reported_event"] for row in rows),
        }

    return {
        "schemaVersion": 1,
        "targetDefinition": (
            "1 means at least one DIBI reported event for this region and calendar year; "
            "0 means no matching event row in the supplied export, not verified absence."
        ),
        "period": {"startYear": start_year, "endYear": end_year},
        "rowGranularity": "region-calendar-year",
        "featureNames": list(FEATURE_NAMES),
        "label": "target_has_reported_event",
        "source": "BNPB/DIBI annual aggregates in the processed region profile",
        "quality": quality_by_hazard,
        "hazards": rows_by_hazard,
    }
