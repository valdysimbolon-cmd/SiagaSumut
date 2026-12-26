import math
from datetime import date, datetime, timedelta, timezone
from typing import Any

JAKARTA = timezone(timedelta(hours=7))
VALID_DATA_STATUSES = {"live", "fallback", "simulation"}
SUMUT_REGION_COUNT = 33
INDONESIAN_MONTHS = (
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
)


def _finite_number(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = float(value)
    return number if math.isfinite(number) and number >= 0 else None


def _parse_date(value: object) -> date | None:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if not isinstance(value, str):
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


def _parse_datetime(value: object) -> datetime | None:
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    else:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)

def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _local_data_status(raw_status: object, generated_at: datetime | None) -> str:
    if raw_status not in VALID_DATA_STATUSES:
        return "error"
    if raw_status == "live":
        now = _utc_now()
        if generated_at is None or generated_at > now or now - generated_at > timedelta(hours=12):
            return "fallback"
    return str(raw_status)


def _clean_factor(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    normalized = " ".join(value.replace("\ufffd", "–").split())
    return normalized or None


def _status_label(status: str) -> str:
    return {
        "live": "Live",
        "fallback": "Fallback/cache",
        "partial": "Parsial",
        "simulation": "Simulasi",
        "error": "Error",
    }.get(status, "Error")


def _format_timestamp(value: datetime | None) -> str:
    if value is None:
        return "waktu pembaruan tidak tersedia"
    local = value.astimezone(JAKARTA)
    month = INDONESIAN_MONTHS[local.month - 1]
    return f"{local.day} {month} {local.year} pukul {local:%H:%M} WIB"


def _normalize_fact(
    row: dict[str, Any],
    region_by_code: dict[str, dict[str, Any]],
) -> dict[str, Any] | None:
    region_code = row.get("region_code", row.get("regionCode"))
    hazard = row.get("hazard_type", row.get("hazardType"))
    forecast_date = _parse_date(row.get("forecast_date", row.get("forecastDate")))
    if not isinstance(region_code, str) or hazard not in {"flood", "landslide"} or forecast_date is None:
        return None
    region = region_by_code.get(region_code, {})
    generated_at = _parse_datetime(row.get("generated_at", row.get("generatedAt")))
    status = _local_data_status(row.get("data_status", row.get("dataStatus")), generated_at)
    actual_data = status in {"live", "fallback"}
    score = _finite_number(row.get("score")) if actual_data else None
    level = row.get("level") if actual_data and isinstance(row.get("level"), str) else None
    if score is not None and score > 100:
        score = None
    if score is None or not level:
        if status in {"live", "fallback"}:
            status = "error"
        actual_data = False
    factors = row.get("main_factors", row.get("mainFactors", []))
    if not actual_data or not isinstance(factors, list):
        factors = []
    return {
        "region_code": region_code,
        "region_name": row.get("region_name", row.get("regionName")) or region.get("name") or region_code,
        "administrative_scope": region.get("scope") or region.get("name") or row.get("region_name") or region_code,
        "hazard_type": hazard,
        "forecast_date": forecast_date,
        "score": score,
        "level": level,
        "rainfall_mm": _finite_number(row.get("rainfall_mm", row.get("rainfallMm"))) if actual_data else None,
        "rainfall_3d_mm": _finite_number(row.get("rainfall_3d_mm", row.get("rainfall3dMm"))) if actual_data else None,
        "rainfall_7d_mm": _finite_number(row.get("rainfall_7d_mm", row.get("rainfall7dMm"))) if actual_data else None,
        "main_factors": [
            factor
            for value in factors
            if (factor := _clean_factor(value)) is not None
        ],
        "weather_source": (
            row.get("weather_source", row.get("weatherSource"))
            if actual_data and isinstance(row.get("weather_source", row.get("weatherSource")), str)
            else None
        ),
        "data_status": status,
        "generated_at": generated_at,
    }


def _combined_status(facts: list[dict[str, Any]], expected_count: int | None) -> str:
    if not facts:
        return "error"
    statuses = {fact["data_status"] for fact in facts}
    if expected_count is not None and len(facts) < expected_count:
        return "partial"
    if len(statuses) > 1:
        return "partial"
    return next(iter(statuses))


def _regions_from_location(
    location: dict[str, Any] | None,
    regions: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    source = regions or ([location] if location else [])
    result = []
    seen = set()
    for item in source:
        if not isinstance(item, dict):
            continue
        code = item.get("region_code", item.get("code"))
        name = item.get("region_name", item.get("name"))
        if not isinstance(code, str) or not isinstance(name, str) or code in seen:
            continue
        seen.add(code)
        place = item.get("matched_place")
        level = item.get("place_level")
        scope = name
        if isinstance(place, str) and level in {"kecamatan", "desa"}:
            scope = f"{place} ({name}, level kabupaten/kota)"
        result.append({"code": code, "name": name, "scope": scope})
    return result


def _region_rainfall_ranking(
    facts: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    grouped: dict[str, dict[str, Any]] = {}
    for fact in facts:
        region_code = fact["region_code"]
        row = grouped.setdefault(
            region_code,
            {
                "region_code": region_code,
                "region_name": fact["region_name"],
                "rainfall_values": set(),
                "rainfall_7d_values": set(),
                "flood_score": None,
                "flood_level": None,
                "landslide_score": None,
                "landslide_level": None,
            },
        )
        rainfall_3d = fact.get("rainfall_3d_mm")
        rainfall_7d = fact.get("rainfall_7d_mm")
        if rainfall_3d is not None:
            row["rainfall_values"].add(rainfall_3d)
        if rainfall_7d is not None:
            row["rainfall_7d_values"].add(rainfall_7d)
        hazard = fact["hazard_type"]
        row[f"{hazard}_score"] = fact.get("score")
        row[f"{hazard}_level"] = fact.get("level")

    if len(grouped) != SUMUT_REGION_COUNT:
        return []

    ranking = []
    for row in grouped.values():
        rainfall_values = row.pop("rainfall_values")
        rainfall_7d_values = row.pop("rainfall_7d_values")
        if len(rainfall_values) != 1 or len(rainfall_7d_values) != 1:
            return []
        row["rainfall_3d_mm"] = next(iter(rainfall_values))
        row["rainfall_7d_mm"] = next(iter(rainfall_7d_values))
        ranking.append(row)
    if len(ranking) != SUMUT_REGION_COUNT:
        return []
    return sorted(
        ranking,
        key=lambda row: (-row["rainfall_3d_mm"], row["region_name"]),
    )[:5]


def _requested_dates(intent: dict[str, Any], today: date) -> list[date]:
    offsets = intent.get("forecast_offsets")
    if not isinstance(offsets, list) or not offsets:
        offsets = [0]
    return [today + timedelta(days=offset) for offset in offsets if isinstance(offset, int) and 0 <= offset <= 7]


def _format_value(value: float | None) -> str:
    if value is None:
        return "tidak tersedia"
    return str(value)


def level_meaning(level: str) -> str:
    return {
        "Rendah": "kategori indeks kewaspadaan rendah, bukan jaminan tanpa risiko",
        "Sedang": "kategori indeks menengah; tetap pantau keadaan sekitar",
        "Tinggi": "kategori indeks tinggi; tingkatkan kewaspadaan",
        "Sangat Tinggi": "kategori indeks sangat tinggi; ikuti arahan resmi",
    }.get(level, "kategori kewaspadaan sesuai data backend")


def _row_for_answer(fact: dict[str, Any]) -> str:
    hazard = "banjir" if fact["hazard_type"] == "flood" else "tanah longsor"
    if fact["score"] is None:
        return (
            f"- {fact['forecast_date']}, {fact['administrative_scope']}, {hazard}: "
            f"data berstatus {_status_label(fact['data_status'])}; skor aktual tidak tersedia."
        )
    rainfall = (
        f"hujan sumber 1/3/7 hari: {_format_value(fact['rainfall_mm'])}/"
        f"{_format_value(fact['rainfall_3d_mm'])}/{_format_value(fact['rainfall_7d_mm'])} mm"
    )
    factors = "; ".join(fact["main_factors"]) or "faktor utama tidak tersedia"
    return (
        f"- {fact['forecast_date']}, {fact['administrative_scope']}, {hazard}: indeks "
        f"{fact['score']}/100, level {fact['level']}; {rainfall}. "
        f"Faktor: {factors}. Status {_status_label(fact['data_status'])}; "
        f"{_format_timestamp(fact['generated_at'])}; sumber cuaca "
        f"{fact['weather_source'] or 'tidak tersedia'}."
    )


def _markdown_table(facts: list[dict[str, Any]]) -> str:
    lines = [
        "| Tanggal prakiraan | Wilayah data | Bahaya | Indeks /100 | Level | Hujan 1 hari (mm) | Status | Pembaruan |",
        "| --- | --- | --- | ---: | --- | ---: | --- | --- |",
    ]
    for fact in facts:
        hazard = "Banjir" if fact["hazard_type"] == "flood" else "Longsor"
        score = f"{fact['score']}" if fact["score"] is not None else "Tidak tersedia"
        level = fact["level"] or "Tidak tersedia"
        rain = _format_value(fact["rainfall_mm"])
        lines.append(
            f"| {fact['forecast_date']} | {fact['administrative_scope']} | {hazard} | "
            f"{score} | {level} | {rain} | {_status_label(fact['data_status'])} | "
            f"{_format_timestamp(fact['generated_at'])} |"
        )
    return "\n".join(lines)


def chart_series(facts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    valid = [fact for fact in facts if fact["data_status"] in {"live", "fallback"}]
    grouped: dict[tuple[str, str], list[dict[str, Any]]] = {}
    by_region: dict[str, list[dict[str, Any]]] = {}
    for fact in valid:
        grouped.setdefault((fact["region_code"], fact["hazard_type"]), []).append(fact)
        by_region.setdefault(fact["region_code"], []).append(fact)

    series = []
    for (_, hazard), rows in grouped.items():
        rows.sort(key=lambda fact: fact["forecast_date"])
        statuses = {row["data_status"] for row in rows}
        status = next(iter(statuses)) if len(statuses) == 1 else "partial"
        hazard_label = "banjir" if hazard == "flood" else "longsor"
        region_name = rows[0]["region_name"]
        series.append({
            "label": f"Indeks {hazard_label} — {region_name}",
            "unit": "indeks /100",
            "data_status": status,
            "points": [
                {"date": row["forecast_date"], "score": row["score"]}
                for row in rows
                if row["score"] is not None
            ],
        })
    for rows in by_region.values():
        rainfall_by_date = {}
        for row in sorted(rows, key=lambda fact: fact["forecast_date"]):
            if row["rainfall_mm"] is not None:
                rainfall_by_date.setdefault(row["forecast_date"], row)
        if not rainfall_by_date:
            continue
        statuses = {row["data_status"] for row in rainfall_by_date.values()}
        series.append({
            "label": f"Curah hujan — {rows[0]['region_name']}",
            "unit": "mm",
            "data_status": next(iter(statuses)) if len(statuses) == 1 else "partial",
            "points": [
                {"date": row["forecast_date"], "rainfall_mm": row["rainfall_mm"]}
                for row in rainfall_by_date.values()
            ],
        })
    return series


def build_grounded_forecast(
    *,
    intent: dict[str, Any],
    location: dict[str, Any] | None,
    regions: list[dict[str, Any]],
    records: list[dict[str, Any]],
    all_regions: list[dict[str, Any]] | None = None,
    today: date | None = None,
) -> dict[str, Any]:
    current_date = today or datetime.now(JAKARTA).date()
    region_contexts = _regions_from_location(location, regions)
    all_region_contexts = (
        _regions_from_location(None, all_regions or [])
        if intent.get("all_regions_weather")
        else []
    )
    if all_region_contexts:
        region_contexts = all_region_contexts
    region_by_code = {item["code"]: item for item in region_contexts}
    hazard_types = intent.get("hazards")
    if not isinstance(hazard_types, list) or not hazard_types:
        hazard_types = ["flood", "landslide"]
    dates = _requested_dates(intent, current_date)
    all_regions_weather = bool(intent.get("all_regions_weather"))
    wants_all_regions = bool(intent.get("highest_risk") or all_regions_weather)
    requested_region_codes = set() if wants_all_regions else set(region_by_code)
    expected_count = (
        SUMUT_REGION_COUNT * len(hazard_types) * len(dates)
        if all_regions_weather
        else None
        if wants_all_regions
        else len(requested_region_codes) * len(hazard_types) * len(dates)
    )

    selected_rows = []
    for row in records:
        if not isinstance(row, dict):
            continue
        code = row.get("region_code", row.get("regionCode"))
        hazard = row.get("hazard_type", row.get("hazardType"))
        forecast_date = _parse_date(row.get("forecast_date", row.get("forecastDate")))
        if (
            hazard in hazard_types
            and forecast_date in dates
            and (wants_all_regions or code in requested_region_codes)
        ):
            selected_rows.append(row)

    all_region_contexts = {**region_by_code}
    for row in selected_rows:
        code = row.get("region_code", row.get("regionCode"))
        if code not in all_region_contexts:
            name = row.get("region_name", row.get("regionName")) or code
            all_region_contexts[code] = {"code": code, "name": name, "scope": name}
    facts = [
        fact
        for row in selected_rows
        if (fact := _normalize_fact(row, all_region_contexts)) is not None
    ]
    facts.sort(key=lambda fact: (fact["region_name"], fact["forecast_date"], fact["hazard_type"]))
    data_status = _combined_status(facts, expected_count)
    if (
        all_regions_weather
        and len({fact["region_code"] for fact in facts}) != SUMUT_REGION_COUNT
    ):
        data_status = "partial" if facts else "error"

    region_ranking = _region_rainfall_ranking(facts) if all_regions_weather else []
    if all_regions_weather:
        facts_for_answer = []
    elif wants_all_regions:
        top_facts = []
        for hazard in hazard_types:
            top_facts.extend(
                sorted(
                    (
                        fact for fact in facts
                        if fact["hazard_type"] == hazard and fact["score"] is not None
                    ),
                    key=lambda fact: fact["score"],
                    reverse=True,
                )[:5]
            )
        facts_for_answer = top_facts
    else:
        facts_for_answer = facts

    location_note = ""
    if location:
        place = location.get("matched_place")
        place_level = location.get("place_level")
        region_name = location.get("region_name")
        if place and place_level in {"kecamatan", "desa"}:
            location_note = (
                f"Lokasi yang disebut adalah {place} pada {region_name}. "
                "Data prakiraan yang tersedia berlevel kabupaten/kota, bukan pengukuran khusus "
                "kecamatan atau desa; angka di bawah hanya berlaku pada level kabupaten/kota.\n"
            )
        elif region_name:
            location_note = f"Wilayah data: {region_name}.\n"
    elif wants_all_regions:
        location_note = "Peringkat dihitung hanya dari data SiagaSumut pada tanggal dan status yang sama.\n"

    if all_regions_weather:
        if not region_ranking:
            answer = (
                "Data akumulasi hujan yang lengkap untuk membandingkan wilayah belum tersedia. "
                "Saya tidak dapat memastikan daerah mana yang paling basah dari data yang ada."
            )
        else:
            answer = (
                "Daftar di bawah mengurutkan akumulasi prakiraan hujan 3 hari dan membandingkannya "
                "dengan akumulasi 7 hari serta skor risiko. Data akumulasi ini tidak membuktikan "
                "hujan turun pada setiap hari berturut-turut atau sedang berlangsung saat ini."
            )
    elif not facts:
        answer = (
            "Data prakiraan yang cocok dengan wilayah, tanggal, dan bahaya yang diminta tidak tersedia. "
            "Saya tidak akan mengisi kekosongan dengan angka simulasi. Periksa kembali pilihan tanggal "
            "atau sumber resmi BPBD/BMKG."
        )
    elif not any(fact["score"] is not None for fact in facts):
        statuses = {_status_label(fact["data_status"]) for fact in facts}
        status_text = ", ".join(sorted(statuses))
        answer = (
            f"{location_note}Data yang tersedia berstatus {status_text}. Skor simulasi, data error, "
            "atau nilai yang tidak lengkap tidak ditampilkan sebagai kondisi aktual. "
            "Periksa pembaruan resmi BPBD/BMKG."
        )
    else:
        answer_lines = []
        if wants_all_regions:
            answer_lines.append("Berikut wilayah dengan skor risiko tertinggi pada data yang tersedia:")
            answer_lines.extend(_row_for_answer(fact) for fact in facts_for_answer)
        else:
            name = location.get("region_name") if location else facts[0]["region_name"]
            relevant_facts = [
                fact
                for fact in facts
                if fact["score"] is not None and fact["level"]
            ]
            descriptions = [
                f"indeks kewaspadaan {('banjir' if fact['hazard_type'] == 'flood' else 'tanah longsor')} "
                f"{fact['score']}/100 (level {fact['level']}: {level_meaning(fact['level'])})"
                for fact in relevant_facts
            ]
            scope_note = ""
            if location and location.get("matched_place") and location.get("place_level") in {
                "kecamatan",
                "desa",
            }:
                scope_note = (
                    f" Data untuk {location['matched_place']} hanya tersedia pada cakupan "
                    f"kabupaten/kota {location['region_name']}, bukan pengukuran khusus "
                    f"{location.get('place_level')} tersebut."
                )
            answer_lines.append(
                f"Untuk {name}, " + "; ".join(descriptions)
                + ". Skor adalah indeks kewaspadaan, bukan persentase peluang kejadian."
                + scope_note
            )
        if data_status == "partial":
            answer_lines.append(
                "Sebagian data wilayah atau bahaya belum lengkap; angka yang tersedia hanya mencakup data terverifikasi."
            )
        if intent.get("table_requested"):
            answer_lines.extend(["", "Rincian terstruktur:", _markdown_table(facts_for_answer)])
        answer_lines.extend(["", "Untuk peringatan resmi, ikuti informasi BMKG, BNPB, dan BPBD setempat."])
        answer = "\n".join(line for line in answer_lines if line is not None)

    common_timestamps = {fact["generated_at"] for fact in facts}
    generated_at = next(iter(common_timestamps)) if len(common_timestamps) == 1 else None
    chart_data = chart_series(facts) if intent.get("chart_requested") else []
    table_data = facts_for_answer if intent.get("table_requested") else []
    return {
        "answer": answer,
        "data_status": data_status,
        "generated_at": generated_at,
        "risk_facts": facts,
        "table_data": table_data,
        "chart_data": chart_data,
        "region_ranking": region_ranking,
    }
