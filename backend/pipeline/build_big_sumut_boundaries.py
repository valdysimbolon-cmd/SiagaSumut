import json
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import httpx
from shapely import make_valid
from shapely.geometry import Polygon, MultiPolygon, mapping, shape
from shapely.validation import explain_validity
from shapely.ops import unary_union


ROOT = Path(__file__).resolve().parents[2]
PROFILE_PATH = ROOT / "backend" / "data" / "processed" / "region-profiles-2015-2025-glo30.json"
OUTPUT_DIR = ROOT / "public" / "data" / "sumut-big"
QUERY_URL = (
    "https://geoservices.big.go.id/rbi/rest/services/"
    "BATASWILAYAH/BATAS_DESAKEL_AR/MapServer/0/query"
)
SOURCE_URL = "https://data.go.id/dataset/dataset/batas_desakel_ar"
SERVICE_URL = (
    "https://geoservices.big.go.id/rbi/rest/services/"
    "BATASWILAYAH/BATAS_DESAKEL_AR/MapServer"
)
EDITION = "Juni 2026"
EXPECTED_FEATURES = 6108
EXPECTED_DISTRICTS = 455
SIMPLIFY_TOLERANCE_DEGREES = 0.0001
PROPERTIES = (
    "KDPKAB,WADMKK,KDCPUM,WADMKC,KDEPUM,WADMKD,TIPADM"
)
ATTRIBUTION = (
    "Badan Informasi Geospasial (BIG), BATAS_DESAKEL_AR, "
    "Edisi Juni 2026; batas kecamatan merupakan data turunan "
    "yang diagregasi berdasarkan KDCPUM."
)


def normalize_name(value):
    value = re.sub(r"^(kabupaten|kab\.?|kota)\s*", "", value.strip(), flags=re.IGNORECASE)
    return re.sub(r"[^a-z0-9]", "", value.lower())


def fetch_source_features(client):
    where = "KDPPUM = '12' AND TIPADM IN (1, 2)"
    count_response = client.get(
        QUERY_URL,
        params={"where": where, "returnCountOnly": "true", "f": "json"},
    )
    count_response.raise_for_status()
    expected_count = count_response.json().get("count")
    if expected_count != EXPECTED_FEATURES:
        raise ValueError(
            f"BIG returned {expected_count} coded village features; "
            f"expected {EXPECTED_FEATURES}. Review source edition before updating."
        )

    ids_response = client.get(
        QUERY_URL,
        params={"where": where, "returnIdsOnly": "true", "f": "json"},
    )
    ids_response.raise_for_status()
    object_ids = ids_response.json().get("objectIds", [])
    if len(object_ids) != expected_count:
        raise ValueError("BIG object ID count does not match the filtered feature count.")

    features = []
    for offset in range(0, len(object_ids), 200):
        batch = object_ids[offset:offset + 200]
        response = client.get(
            QUERY_URL,
            params={
                "objectIds": ",".join(str(value) for value in batch),
                "outFields": PROPERTIES,
                "returnGeometry": "true",
                "outSR": "4326",
                "f": "geojson",
            },
        )
        response.raise_for_status()
        batch_features = response.json().get("features", [])
        if len(batch_features) != len(batch):
            raise ValueError(
                f"BIG returned {len(batch_features)} geometries for "
                f"{len(batch)} requested object IDs."
            )
        features.extend(batch_features)
    return features


def feature_geometry(feature):
    geometry = feature.get("geometry")
    if not geometry:
        raise ValueError("BIG returned a feature without geometry.")
    parsed = shape(geometry)
    if parsed.geom_type not in ("Polygon", "MultiPolygon") or parsed.is_empty:
        raise ValueError(f"Unexpected BIG geometry type: {parsed.geom_type}.")
    if not parsed.is_valid:
        validity_reason = explain_validity(parsed)
        repaired = make_valid(parsed)
        polygon_parts = [
            item for item in getattr(repaired, "geoms", [repaired])
            if isinstance(item, (Polygon, MultiPolygon)) and not item.is_empty
        ]
        if not polygon_parts:
            raise ValueError(f"BIG polygon repair produced no polygonal area: {validity_reason}.")
        parsed = unary_union(polygon_parts)
        if parsed.geom_type not in ("Polygon", "MultiPolygon") or not parsed.is_valid:
            raise ValueError(f"BIG polygon repair did not produce valid polygonal geometry: {validity_reason}.")
        return parsed, validity_reason
    return parsed, None


def build_boundary_files():
    profile = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
    region_codes = {}
    for region in profile["regions"]:
        normalized = normalize_name(region["name"])
        if normalized in region_codes:
            raise ValueError(f"Duplicate normalized region name: {region['name']}.")
        region_codes[normalized] = region["code"]

    with httpx.Client(timeout=120) as client:
        source_features = fetch_source_features(client)

    villages_by_region = defaultdict(list)
    districts = {}
    village_codes = set()
    geometry_repair_reasons = defaultdict(int)

    for feature in source_features:
        properties = feature.get("properties", {})
        kab_code = properties.get("KDPKAB")
        kec_code = properties.get("KDCPUM")
        desa_code = properties.get("KDEPUM")
        kab_name = properties.get("WADMKK", "").strip()
        kec_name = properties.get("WADMKC", "").strip()
        desa_name = properties.get("WADMKD", "").strip()
        unit_type = properties.get("TIPADM")

        if (
            not kab_code
            or not kec_code
            or not desa_code
            or not kab_name
            or not kec_name
            or not desa_name
            or unit_type not in (1, 2)
            or "--" in kab_code
            or "--" in kec_code
            or "--" in desa_code
        ):
            raise ValueError("Filtered BIG feature has an incomplete administrative code or name.")
        if not re.fullmatch(r"12\.\d{2}", kab_code):
            raise ValueError(f"Unexpected BIG regency/city PUM code: {kab_code}.")
        if not re.fullmatch(r"12\.\d{2}\.\d{2}", kec_code):
            raise ValueError(f"Unexpected BIG subdistrict PUM code: {kec_code}.")
        if desa_code.rsplit(".", 1)[0] != kec_code:
            raise ValueError(f"Village code {desa_code} does not match subdistrict {kec_code}.")

        region_code = region_codes.get(normalize_name(kab_name))
        if not region_code:
            raise ValueError(f"BIG regency/city name has no BPS crosswalk: {kab_name}.")
        if desa_code in village_codes:
            raise ValueError(f"Duplicate BIG village PUM code: {desa_code}.")
        village_codes.add(desa_code)

        geometry, repair_reason = feature_geometry(feature)
        if repair_reason:
            geometry_repair_reasons[repair_reason] += 1
        geometry = geometry.simplify(SIMPLIFY_TOLERANCE_DEGREES, preserve_topology=True)
        if geometry.geom_type not in ("Polygon", "MultiPolygon") or not geometry.is_valid:
            raise ValueError(f"Geometry simplification failed for village {desa_code}.")
        district_key = (region_code, kec_code)
        district_record = districts.setdefault(
            district_key,
            {
                "regionCode": region_code,
                "bigRegencyCode": kab_code,
                "regencyName": kab_name,
                "code": kec_code,
                "name": kec_name,
                "geometries": [],
            },
        )
        if district_record["name"] != kec_name or district_record["bigRegencyCode"] != kab_code:
            raise ValueError(f"Inconsistent attributes for BIG subdistrict code {kec_code}.")
        district_record["geometries"].append(geometry)

        villages_by_region[region_code].append(
            {
                "properties": {
                    "level": "desa",
                    "CC_2": region_code,
                    "NAME_2": kab_name,
                    "NAME_3": kec_name,
                    "NAME_4": desa_name,
                    "PUM_KAB_CODE": kab_code,
                    "PUM_KEC_CODE": kec_code,
                    "PUM_DESA_CODE": desa_code,
                    "TIPADM": unit_type,
                    "unitType": "Desa" if unit_type == 1 else "Kelurahan",
                },
                "geometry": mapping(geometry),
            }
        )

    if len(village_codes) != EXPECTED_FEATURES:
        raise ValueError(f"Expected {EXPECTED_FEATURES} unique village codes, got {len(village_codes)}.")
    if len(districts) != EXPECTED_DISTRICTS:
        raise ValueError(f"Expected {EXPECTED_DISTRICTS} subdistrict codes, got {len(districts)}.")
    if set(villages_by_region) != set(region["code"] for region in profile["regions"]):
        raise ValueError("BIG-to-BPS crosswalk did not cover exactly the 33 application regions.")

    districts_by_region = defaultdict(list)
    for record in districts.values():
        dissolved = unary_union(record["geometries"])
        if dissolved.geom_type not in ("Polygon", "MultiPolygon") or dissolved.is_empty or not dissolved.is_valid:
            raise ValueError(f"Invalid dissolved geometry for BIG subdistrict {record['code']}.")
        dissolved = dissolved.simplify(SIMPLIFY_TOLERANCE_DEGREES, preserve_topology=True)
        if dissolved.geom_type not in ("Polygon", "MultiPolygon") or not dissolved.is_valid:
            raise ValueError(f"Geometry simplification failed for subdistrict {record['code']}.")
        districts_by_region[record["regionCode"]].append(
            {
                "type": "Feature",
                "properties": {
                    "level": "kecamatan",
                    "CC_2": record["regionCode"],
                    "NAME_2": record["regencyName"],
                    "NAME_3": record["name"],
                    "PUM_KAB_CODE": record["bigRegencyCode"],
                    "PUM_KEC_CODE": record["code"],
                },
                "geometry": mapping(dissolved),
            }
        )

    source_metadata = {
        "provider": "Badan Informasi Geospasial (BIG)",
        "dataset": "BATAS_DESAKEL_AR",
        "edition": EDITION,
        "sourceUrl": SOURCE_URL,
        "serviceUrl": SERVICE_URL,
        "accessedAt": datetime.now(timezone.utc).date().isoformat(),
        "regionFilter": "KDPPUM = '12'",
        "includedFeatures": EXPECTED_FEATURES,
        "derivedSubdistrictFeatures": EXPECTED_DISTRICTS,
        "geometrySimplificationToleranceDegrees": SIMPLIFY_TOLERANCE_DEGREES,
        "invalidSourceGeometriesRepaired": sum(geometry_repair_reasons.values()),
        "geometryRepairReasons": dict(sorted(geometry_repair_reasons.items())),
        "administrativeCodeSystem": "Kode PUM BIG; CC_2 is the crosswalked BPS kabupaten/kota code.",
        "attribution": ATTRIBUTION,
    }

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    total_bytes = 0
    for region_code in sorted(villages_by_region):
        villages = villages_by_region[region_code]
        villages.sort(key=lambda item: (item["properties"]["PUM_KEC_CODE"], item["properties"]["PUM_DESA_CODE"]))
        subdistrict_features = districts_by_region[region_code]
        subdistrict_features.sort(key=lambda item: item["properties"]["PUM_KEC_CODE"])
        collection = {
            "type": "FeatureCollection",
            "metadata": {**source_metadata, "bpsRegionCode": region_code},
            "features": subdistrict_features + [
                {"type": "Feature", **feature} for feature in villages
            ],
        }
        output_path = OUTPUT_DIR / f"{region_code}.geojson"
        output_path.write_text(
            json.dumps(collection, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        total_bytes += output_path.stat().st_size

    print(
        f"Wrote {len(villages_by_region)} Sumut region files: "
        f"{EXPECTED_DISTRICTS} dissolved kecamatan and {EXPECTED_FEATURES} villages/kelurahan "
        f"({total_bytes:,} bytes); repaired {sum(geometry_repair_reasons.values())} "
        "invalid source polygons."
    )


if __name__ == "__main__":
    build_boundary_files()
