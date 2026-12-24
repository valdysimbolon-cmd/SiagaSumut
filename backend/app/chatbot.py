import asyncio
import difflib
import json
import re
import time
import unicodedata
from collections import deque
from functools import lru_cache
from pathlib import Path
from typing import Callable


class AssistantRateLimiter:
    def __init__(
        self,
        limit: int = 8,
        window_seconds: float = 60.0,
        clock: Callable[[], float] = time.monotonic,
    ):
        self.limit = limit
        self.window_seconds = window_seconds
        self.clock = clock
        self._requests: dict[str, deque[float]] = {}
        self._lock = asyncio.Lock()

    async def check(self, key: str) -> float | None:
        now = self.clock()
        cutoff = now - self.window_seconds
        async with self._lock:
            requests = self._requests.setdefault(key, deque())
            while requests and requests[0] <= cutoff:
                requests.popleft()
            if len(requests) >= self.limit:
                return max(0.0, requests[0] + self.window_seconds - now)
            requests.append(now)
            for stale_key in [
                candidate
                for candidate, timestamps in self._requests.items()
                if not timestamps or timestamps[-1] <= cutoff
            ]:
                self._requests.pop(stale_key, None)
            return None


assistant_rate_limiter = AssistantRateLimiter()
MAX_ASSISTANT_QUESTION_LENGTH = 1000
MAX_HISTORY_TURNS = 8
ASSISTANT_REFERENCES = [
    {"label": "Peta risiko SiagaSumut", "href": "/"},
    {"label": "Panduan mitigasi", "href": "/panduan"},
    {"label": "Metode dan batasan", "href": "/metode#formula-v1"},
    {"label": "BPBD Sumatera Utara", "href": "https://bpbd.sumutprov.go.id/"},
    {"label": "BMKG", "href": "https://www.bmkg.go.id/"},
]

ROOT_DIR = Path(__file__).resolve().parents[2]
REGION_PROFILE_PATH = ROOT_DIR / "backend" / "data" / "processed" / "region-profiles-2015-2025-glo30.json"
ADMIN_BOUNDARY_DIR = ROOT_DIR / "public" / "data" / "sumut-big"
REGION_ALIASES = {
    "taput": "1205",
    "tapsel": "1203",
    "tapteng": "1204",
    "sergai": "1218",
    "delser": "1212",
    "madina": "1202",
    "palas": "1221",
    "paluta": "1220",
    "labura": "1223",
    "labusel": "1222",
    "humbahas": "1215",
    "tobasa": "1206",
    "batubara": "1219",
    "toba samosir": "1206",
    "pematang siantar": "1273",
    "tanjung balai": "1272",
    "gunung sitoli": "1278",
    "padang sidempuan": "1277",
}
LOCATION_MARKERS = {
    "di",
    "kab",
    "kabupaten",
    "kota",
    "kec",
    "kecamatan",
    "desa",
    "kelurahan",
}
STOP_LOCATION_WORDS = {
    "saya",
    "tinggal",
    "sekarang",
    "skrg",
    "saat",
    "hari",
    "ini",
    "besok",
    "lusa",
    "dan",
    "dengan",
    "yang",
    "untuk",
    "bagaimana",
    "kondisi",
    "risiko",
    "banjir",
    "longsor",
    "rumah",
    "jika",
    "kalau",
    "sebuah",
    "rumah",
    "lantai",
    "berbahan",
    "kayu",
    "bata",
    "beton",
}
CONDITION_WORDS = {
    "kondisi",
    "keadaan",
    "sekarang",
    "saat ini",
    "hari ini",
    "risiko",
    "resiko",
    "skor",
    "level",
    "curah hujan",
    "prakiraan",
    "hujan",
}
GUIDE_WORDS = {
    "lakukan",
    "harus",
    "cara",
    "panduan",
    "persiapan",
    "siapkan",
    "disiapkan",
    "menyiapkan",
    "dipersiapkan",
    "perlengkapan",
    "tas darurat",
    "tas siaga",
    "menghadapi",
    "tindakan",
    "jika terjadi",
    "kalau terjadi",
    "sebelum",
    "setelah",
    "sesudah",
}
EMERGENCY_PATTERNS = (
    r"\bterjebak\b",
    r"\bair\s+(?:sudah\s+)?naik\s+cepat\b",
    r"\bair\s+(?:sudah\s+)?masuk\s+rumah\b",
    r"\bbanjir\s+(?:sedang\s+)?terjadi\b",
    r"\blongsor\s+(?:sedang\s+)?terjadi\b",
    r"\blongsor\s+terjadi\b",
    r"\bdalam\s+bahaya\b",
    r"\bbutuh\s+bantuan\s+sekarang\b",
    r"\brumah\s+(?:mulai\s+)?roboh\b",
)


def normalize_location_text(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value.casefold())
    ascii_text = "".join(char for char in normalized if not unicodedata.combining(char))
    return " ".join(re.sub(r"[^a-z0-9]+", " ", ascii_text).split())


@lru_cache(maxsize=1)
def _region_directory() -> tuple[dict[str, str], ...]:
    try:
        payload = json.loads(REGION_PROFILE_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise ValueError("Local region profile is unavailable or invalid.") from error
    rows = payload.get("regions") if isinstance(payload, dict) else None
    if not isinstance(rows, list) or not rows:
        raise ValueError("Local region profile does not contain regions.")
    result = []
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get("code"), str) or not isinstance(row.get("name"), str):
            raise ValueError("Local region profile contains an invalid entry.")
        result.append({"code": row["code"], "name": row["name"]})
    return tuple(result)


def _region_aliases(region: dict[str, str]) -> set[str]:
    name = normalize_location_text(region["name"])
    aliases = {name}
    aliases.add(re.sub(r"^(?:kabupaten|kab|kota)\s+", "", name))
    if name.startswith("kab "):
        aliases.add("kabupaten " + name[4:])
    elif name.startswith("kabupaten "):
        aliases.add("kab " + name[10:])
    return {alias for alias in aliases if alias}


@lru_cache(maxsize=1)
def _location_alias_index() -> dict[str, tuple[dict[str, str], ...]]:
    aliases: dict[str, list[dict[str, str]]] = {}
    regions = _region_directory()
    region_by_code = {row["code"]: row for row in regions}
    for region in regions:
        for alias in _region_aliases(region):
            aliases.setdefault(alias, []).append(
                {
                    "kind": "region",
                    "region_code": region["code"],
                    "region_name": region["name"],
                    "matched_place": region["name"],
                    "place_level": "kabupaten_kota",
                }
            )
    for alias, region_code in REGION_ALIASES.items():
        region = region_by_code.get(region_code)
        if region:
            aliases.setdefault(normalize_location_text(alias), []).append(
                {
                    "kind": "region",
                    "region_code": region_code,
                    "region_name": region["name"],
                    "matched_place": region["name"],
                    "place_level": "kabupaten_kota",
                }
            )

    if not ADMIN_BOUNDARY_DIR.is_dir():
        raise ValueError("Administrative boundary directory is unavailable.")
    boundary_files = sorted(ADMIN_BOUNDARY_DIR.glob("*.geojson"))
    if len(boundary_files) != 33:
        raise ValueError("Administrative boundary directory must contain 33 regions.")
    for path in boundary_files:
        region = region_by_code.get(path.stem)
        if not region:
            raise ValueError("Administrative boundary contains an unknown region code.")
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            raise ValueError("Administrative boundary file is unavailable or invalid.") from error
        features = payload.get("features") if isinstance(payload, dict) else None
        if not isinstance(features, list):
            raise ValueError("Administrative boundary file has an invalid feature list.")
        for feature in features:
            properties = feature.get("properties") if isinstance(feature, dict) else None
            if not isinstance(properties, dict):
                continue
            level = properties.get("level")
            if level == "kecamatan":
                name = properties.get("NAME_3")
                administrative_code = properties.get("PUM_KEC_CODE")
                place_level = "kecamatan"
                parent = f"Kecamatan {name}, {region['name']}"
            elif level == "desa":
                name = properties.get("NAME_4")
                administrative_code = properties.get("PUM_DESA_CODE")
                place_level = "desa"
                parent = f"Kecamatan {properties.get('NAME_3')}, {region['name']}"
            else:
                continue
            alias = normalize_location_text(name) if isinstance(name, str) else ""
            if not alias or not isinstance(administrative_code, str):
                continue
            aliases.setdefault(alias, []).append(
                {
                    "kind": "place",
                    "region_code": region["code"],
                    "region_name": region["name"],
                    "matched_place": name,
                    "place_level": place_level,
                    "parent_code": region["code"],
                    "parent_name": parent,
                    "administrative_code": administrative_code,
                }
            )

    return {
        alias: tuple(
            {
                tuple(sorted(candidate.items())): candidate
                for candidate in candidates
            }.values()
        )
        for alias, candidates in aliases.items()
    }


def _select_non_overlapping_matches(
    text: str,
    aliases: dict[str, tuple[dict[str, str], ...]],
) -> list[tuple[int, int, str, tuple[dict[str, str], ...]]]:
    tokens = normalize_location_text(text).split()
    max_words = max((len(alias.split()) for alias in aliases), default=1)
    matches = []
    for start in range(len(tokens)):
        for size in range(min(max_words, len(tokens) - start), 0, -1):
            alias = " ".join(tokens[start : start + size])
            candidates = aliases.get(alias)
            if candidates:
                matches.append((start, start + size, alias, candidates))
    selected = []
    for candidate in sorted(matches, key=lambda match: (match[0], -(match[1] - match[0]))):
        if all(candidate[1] <= match[0] or candidate[0] >= match[1] for match in selected):
            selected.append(candidate)
    return selected


def _fuzzy_location_candidates(
    text: str,
    aliases: dict[str, tuple[dict[str, str], ...]],
) -> list[dict[str, str]]:
    tokens = normalize_location_text(text).split()
    hints = []
    for index, token in enumerate(tokens[:-1]):
        if token not in LOCATION_MARKERS:
            continue
        hint_tokens = []
        for candidate in tokens[index + 1 : index + 4]:
            if candidate in STOP_LOCATION_WORDS:
                break
            hint_tokens.append(candidate)
        if hint_tokens:
            for size in range(min(3, len(hint_tokens)), 0, -1):
                hints.append(" ".join(hint_tokens[:size]))
    for hint in hints:
        suggestions = difflib.get_close_matches(
            hint,
            list(aliases),
            n=5,
            cutoff=0.78,
        )
        candidates = []
        for suggestion in suggestions:
            candidates.extend(aliases[suggestion])
        place_candidates = [candidate for candidate in candidates if candidate["kind"] == "place"]
        if place_candidates:
            unique = {}
            for candidate in place_candidates:
                unique[(candidate["region_code"], candidate["matched_place"], candidate["place_level"])] = candidate
            return list(unique.values())[:3]
        region_candidates = [candidate for candidate in candidates if candidate["kind"] == "region"]
        if region_candidates:
            return region_candidates[:3]
    return []


def _explicit_location_matches(text: str) -> dict[str, object]:
    aliases = _location_alias_index()
    matches = _select_non_overlapping_matches(text, aliases)
    if not matches:
        return {
            "status": "not_found",
            "location": None,
            "regions": [],
            "candidates": _fuzzy_location_candidates(text, aliases),
        }

    region_mentions = []
    place_mentions = []
    tokens = normalize_location_text(text).split()
    for start, _, _, candidates in matches:
        prefix = tokens[start - 1] if start else ""
        if prefix in {"kab", "kabupaten", "kota"}:
            preferred = [candidate for candidate in candidates if candidate["kind"] == "region"]
        elif prefix in {"kecamatan", "kec"}:
            preferred = [
                candidate for candidate in candidates
                if candidate["kind"] == "place" and candidate["place_level"] == "kecamatan"
            ]
        elif prefix in {"desa", "kelurahan"}:
            preferred = [
                candidate for candidate in candidates
                if candidate["kind"] == "place" and candidate["place_level"] == "desa"
            ]
        else:
            preferred = list(candidates)
        places_for_mention = []
        for candidate in preferred:
            if candidate["kind"] == "region":
                region_mentions.append(candidate)
            else:
                places_for_mention.append(candidate)
        if places_for_mention:
            place_mentions.append(places_for_mention)

    unique_regions = {
        candidate["region_code"]: candidate
        for candidate in region_mentions
    }
    mentioned_region_codes = set(unique_regions)
    normalized_place_mentions = []
    for mention in place_mentions:
        unique_places = {
            (
                candidate["region_code"],
                candidate["matched_place"],
                candidate["place_level"],
                candidate["administrative_code"],
            ): candidate
            for candidate in mention
        }
        place_candidates = list(unique_places.values())
        matching_parent = [
            candidate for candidate in place_candidates
            if candidate["region_code"] in mentioned_region_codes
        ]
        if matching_parent:
            place_candidates = matching_parent
        normalized_place_mentions.append(place_candidates)
    ambiguous_places = [
        candidate
        for mention in normalized_place_mentions
        if len(mention) > 1
        for candidate in mention
    ]
    if ambiguous_places:
        return {
            "status": "ambiguous",
            "location": None,
            "regions": list(unique_regions.values()),
            "candidates": ambiguous_places[:5],
        }
    place_candidates = [mention[0] for mention in normalized_place_mentions if mention]
    if place_candidates:
        location = place_candidates[0]
        all_regions = dict(unique_regions)
        for place in place_candidates:
            all_regions[place["region_code"]] = {
                "kind": "region",
                "region_code": place["region_code"],
                "region_name": place["region_name"],
                "matched_place": place["region_name"],
                "place_level": "kabupaten_kota",
            }
        return {
            "status": "found",
            "location": location,
            "regions": list(all_regions.values()),
            "candidates": [],
        }
    if unique_regions:
        regions = list(unique_regions.values())
        return {
            "status": "found",
            "location": regions[0],
            "regions": regions,
            "candidates": [],
        }
    return {
        "status": "not_found",
        "location": None,
        "regions": [],
        "candidates": [],
    }


def resolve_location(
    question: str,
    history: list[dict[str, str]] | None = None,
) -> dict[str, object]:
    current = _explicit_location_matches(question)
    if current["status"] != "not_found":
        return current
    for turn in reversed((history or [])[-MAX_HISTORY_TURNS:]):
        if turn.get("role") != "user":
            continue
        previous = _explicit_location_matches(turn.get("content", ""))
        if previous["status"] != "not_found":
            return previous
    return current


def classify_question(
    question: str,
    selected_hazard: str | None = None,
    history: list[dict[str, str]] | None = None,
) -> dict[str, object]:
    text = normalize_location_text(question)
    mentioned_hazards = []
    if re.search(r"\bbanjir(?:nya)?\b|\bgenangan\b", text):
        mentioned_hazards.append("flood")
    if re.search(r"\blongsor(?:nya)?\b|\btanah longsor\b", text):
        mentioned_hazards.append("landslide")
    if not mentioned_hazards:
        for turn in reversed((history or [])[-MAX_HISTORY_TURNS:]):
            if turn.get("role") != "user":
                continue
            previous_text = normalize_location_text(turn.get("content", ""))
            if re.search(r"\bbanjir(?:nya)?\b|\bgenangan\b", previous_text):
                mentioned_hazards.append("flood")
            if re.search(r"\blongsor(?:nya)?\b|\btanah longsor\b", previous_text):
                mentioned_hazards.append("landslide")
            if mentioned_hazards:
                break

    condition = any(word in text for word in CONDITION_WORDS)
    hazards = mentioned_hazards or ([selected_hazard] if selected_hazard else [])
    specific_hazard_question = bool(
        re.search(
            r"\b(?:risiko|resiko|skor|level|prakiraan|kemungkinan|peluang|persentase|persen)"
            r"\s+(?:banjir|longsor)(?:nya)?\b",
            text,
        )
        or re.search(r"\b(?:kondisi|keadaan)\s+(?:banjir|longsor)(?:nya)?\b", text)
    )
    if condition and not specific_hazard_question:
        hazards = ["flood", "landslide"]

    conditional_emergency = bool(
        re.search(r"\b(?:jika|kalau|bila|seandainya)\b.{0,32}\b(?:terjadi|banjir|longsor)\b", text)
    )
    emergency = any(re.search(pattern, text) for pattern in EMERGENCY_PATTERNS)
    if conditional_emergency and not any(
        re.search(pattern, text)
        for pattern in (r"\bterjebak\b", r"\bair\s+(?:sudah\s+)?naik\s+cepat\b", r"\bdalam\s+bahaya\b")
    ):
        emergency = False

    guide_requested = any(
        re.search(rf"\b{re.escape(word)}\b", text)
        for word in GUIDE_WORDS
    )
    phase_matches = []
    if re.search(
        r"\b(?:sebelum|persiapan|siapkan|disiapkan|menyiapkan|tas darurat|tas siaga)\b",
        text,
    ):
        phase_matches.append("before")
    if re.search(r"\bsaat\b|\bketika\b|\bjika terjadi\b|\bkalau terjadi\b|\bmenghadapi\b", text):
        phase_matches.append("during")
    if re.search(r"\bsetelah\b|\bsesudah\b|\bpasca\b", text):
        phase_matches.append("after")
    evacuation = bool(
        re.search(r"\b(?:titik|lokasi|posko)\s+evakuasi\b|\bpengungsian\b|\bshelter\b", text)
    )
    comparison = bool(re.search(r"\b(?:bandingkan|perbandingan|dibanding|versus|vs)\b", text))
    highest_risk = bool(re.search(r"\b(?:tertinggi|paling berisiko|top\s*5|lima tertinggi)\b", text))
    table_requested = bool(re.search(r"\b(?:tabel|buatkan tabel)\b", text))
    chart_requested = bool(re.search(r"\b(?:grafik|visualisasi|diagram)\b", text))
    all_regions_weather = bool(
        re.search(r"\b(?:daerah|wilayah|kabupaten|kota|seluruh wilayah|semua daerah)\b", text)
        and re.search(r"\b(?:hujan|curah hujan|hujannya)\b", text)
    )
    trigger_question = bool(
        re.search(r"\b(?:pemicu|penyebab)\b", text)
        or re.search(
            r"\b(?:kejadian|peristiwa|hal)\b.{0,60}\b(?:bisa|dapat)?\s*"
            r"(?:menaikkan|meningkatkan|memicu|menyebabkan)\b",
            text,
        )
    )
    explicit_risk_snapshot = bool(
        re.search(
            r"\b(?:kondisi|keadaan|sekarang|saat ini|hari ini|skor|level|indeks|"
            r"angka|berapa|curah hujan|prakiraan|status data)\b",
            text,
        )
    )
    definition_question = bool(
        re.search(r"\b(?:apa itu|apa arti|arti istilah|maksud dari|apa maksud)\b", text)
    )
    definition_of_term = definition_question and not re.search(
        r"\b(?:sekarang|saat ini|hari ini|berapa)\b",
        text,
    )
    requests_risk_snapshot = bool(
        (explicit_risk_snapshot and not definition_of_term)
        or (condition and not trigger_question and not definition_of_term)
        or (bool(mentioned_hazards) and "bagaimana" in text and not trigger_question)
        or comparison
        or highest_risk
    )
    history_requested = bool(
        re.search(r"\b(?:riwayat|historis|sejarah|kejadian sebelumnya|catatan dibi)\b", text)
    )
    offsets = []
    if re.search(r"\b(?:hari ini|sekarang|saat ini|hari ini)\b", text):
        offsets.append(0)
    if re.search(r"\bbesok\b|\besok\b", text):
        offsets.append(1)
    if re.search(r"\blusa\b", text):
        offsets.append(2)
    if re.search(r"\b3\s+hari\b|\btiga hari\b", text):
        offsets.extend((0, 1, 2))
    if all_regions_weather:
        offsets = [0]
    if not offsets and history and (
        table_requested
        or chart_requested
        or re.search(r"\b(?:terus|lanjut|itu|tersebut)\b|\b\w+nya\b", text)
    ):
        for turn in reversed(history):
            if turn.get("role") != "user":
                continue
            previous = classify_question(turn.get("content", ""), selected_hazard)
            if previous["forecast_offsets"]:
                offsets.extend(previous["forecast_offsets"])
                break
    if not offsets and (condition or any(word in text for word in ("prakiraan", "risiko", "skor", "level"))):
        offsets.append(0)
    offsets = sorted(set(offsets))

    floors = None
    floor_match = re.search(r"\b(\d{1,2}|satu|dua|tiga|empat)\s+lantai\b", text)
    if floor_match:
        word_numbers = {"satu": 1, "dua": 2, "tiga": 3, "empat": 4}
        floors = word_numbers.get(floor_match.group(1), floor_match.group(1))
        if isinstance(floors, str):
            floors = int(floors)
    material = next(
        (word for word in ("kayu", "bata", "beton", "seng", "bambu") if re.search(rf"\b{word}\b", text)),
        None,
    )
    personal_context = {
        "floor_count": floors,
        "building_material": material,
        "mentions_children": bool(re.search(r"\b(?:anak|bayi)\b", text)),
        "mentions_elderly": bool(re.search(r"\b(?:lansia|orang tua)\b", text)),
        "mentions_disability": bool(re.search(r"\b(?:disabilitas|kursi roda)\b", text)),
        "mentions_vehicle": bool(re.search(r"\b(?:motor|mobil|kendaraan)\b", text)),
        "mentions_pets": bool(re.search(r"\b(?:hewan peliharaan|ternak|anjing|kucing)\b", text)),
    }
    known_scope = bool(
        hazards
        or guide_requested
        or condition
        or emergency
        or evacuation
        or comparison
        or highest_risk
        or chart_requested
        or table_requested
        or all_regions_weather
        or re.search(r"\b(?:kamera|sensor|titik evakuasi|laporan warga)\b", text)
    )
    return {
        "hazards": hazards,
        "guidance_hazards": mentioned_hazards or ([selected_hazard] if selected_hazard else hazards),
        "requests_conditions": condition or bool(mentioned_hazards and "bagaimana" in text),
        "requests_risk_snapshot": requests_risk_snapshot,
        "requests_guidance": guide_requested or emergency,
        "guide_phases": phase_matches or (["during"] if guide_requested else []),
        "emergency": emergency,
        "evacuation": evacuation,
        "comparison": comparison,
        "highest_risk": highest_risk,
        "all_regions_weather": all_regions_weather,
        "table_requested": table_requested,
        "chart_requested": chart_requested,
        "history_requested": history_requested,
        "trigger_question": trigger_question,
        "forecast_offsets": offsets,
        "personal_context": personal_context,
        "out_of_scope": not known_scope,
    }


def personal_context_from_history(
    question: str,
    history: list[dict[str, str]],
    selected_hazard: str | None = None,
) -> dict[str, object]:
    context = classify_question(question, selected_hazard)["personal_context"]
    merged = dict(context)
    for turn in reversed(history[-MAX_HISTORY_TURNS:]):
        if turn.get("role") != "user":
            continue
        previous = classify_question(turn.get("content", ""), selected_hazard)["personal_context"]
        for key in ("floor_count", "building_material"):
            if merged[key] is None and previous[key] is not None:
                merged[key] = previous[key]
        for key in (
            "mentions_children",
            "mentions_elderly",
            "mentions_disability",
            "mentions_vehicle",
            "mentions_pets",
        ):
            merged[key] = bool(merged[key] or previous[key])
    return merged
