import argparse
import csv
import json
from datetime import datetime
from pathlib import Path


SENSOR_REQUIRED = (
    "id",
    "name",
    "river",
    "latitude",
    "longitude",
    "regionCode",
    "owner",
    "unit",
    "thresholds",
    "sourceUrl",
    "license",
    "attribution",
    "updatedAt",
    "status",
)
EVACUATION_REQUIRED = (
    "id",
    "name",
    "address",
    "latitude",
    "longitude",
    "regionCode",
    "subdistrictCode",
    "villageCode",
    "capacity",
    "facilities",
    "status",
    "sourceUrl",
    "verifiedAt",
    "attribution",
)
THRESHOLD_REQUIRED = ("normal", "waspada", "siaga", "awas")


def load_records(path):
    path = Path(path)
    if path.suffix.lower() == ".json":
        payload = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(payload, dict):
            payload = payload.get("records")
        if not isinstance(payload, list):
            raise ValueError("JSON input must be a list or an object with a records list.")
        return payload
    if path.suffix.lower() == ".csv":
        with path.open(encoding="utf-8-sig", newline="") as source:
            return list(csv.DictReader(source))
    raise ValueError("Input must be .json or .csv.")


def parse_number(value, label):
    if isinstance(value, bool):
        raise ValueError(f"{label} must be numeric.")
    number = float(value)
    if number != number or number in (float("inf"), float("-inf")):
        raise ValueError(f"{label} must be finite.")
    return number


def parse_timestamp(value, label):
    if not isinstance(value, str) or not value:
        raise ValueError(f"{label} must be an ISO timestamp.")
    normalized = value[:-1] + "+00:00" if value.endswith("Z") else value
    datetime.fromisoformat(normalized)


def validate_sensor(record, index):
    missing = [field for field in SENSOR_REQUIRED if record.get(field) in (None, "")]
    if missing:
        raise ValueError(f"sensor record {index}: missing {', '.join(missing)}")

    latitude = parse_number(record["latitude"], "latitude")
    longitude = parse_number(record["longitude"], "longitude")
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise ValueError(f"sensor record {index}: coordinates are outside valid WGS84 bounds")
    if not record["regionCode"].startswith("12"):
        raise ValueError(f"sensor record {index}: regionCode must be a Sumut BPS code")

    thresholds = record["thresholds"]
    if isinstance(thresholds, str):
        thresholds = json.loads(thresholds)
    if not isinstance(thresholds, dict):
        raise ValueError(f"sensor record {index}: thresholds must be an object")
    missing_thresholds = [field for field in THRESHOLD_REQUIRED if field not in thresholds]
    if missing_thresholds:
        raise ValueError(
            f"sensor record {index}: missing thresholds {', '.join(missing_thresholds)}"
        )
    values = [parse_number(thresholds[field], field) for field in THRESHOLD_REQUIRED]
    if values != sorted(values):
        raise ValueError(
            f"sensor record {index}: thresholds must increase normal < waspada < siaga < awas"
        )
    parse_timestamp(record["updatedAt"], "updatedAt")
    if record["status"] not in ("online", "offline", "stale"):
        raise ValueError(f"sensor record {index}: invalid status")


def validate_evacuation(record, index):
    missing = [field for field in EVACUATION_REQUIRED if record.get(field) in (None, "")]
    if missing:
        raise ValueError(f"evacuation record {index}: missing {', '.join(missing)}")

    latitude = parse_number(record["latitude"], "latitude")
    longitude = parse_number(record["longitude"], "longitude")
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise ValueError(f"evacuation record {index}: coordinates are outside valid WGS84 bounds")
    if not record["regionCode"].startswith("12"):
        raise ValueError(f"evacuation record {index}: regionCode must be a Sumut BPS code")
    parse_timestamp(record["verifiedAt"], "verifiedAt")
    if record["status"] not in ("active", "inactive"):
        raise ValueError(f"evacuation record {index}: invalid status")


def validate_records(records, kind):
    if not isinstance(records, list):
        raise ValueError("records must be a list")
    seen_ids = set()
    for index, record in enumerate(records, start=1):
        if not isinstance(record, dict):
            raise ValueError(f"record {index}: expected an object")
        record_id = record.get("id")
        if not record_id:
            raise ValueError(f"record {index}: missing id")
        if record_id in seen_ids:
            raise ValueError(f"duplicate id: {record_id}")
        seen_ids.add(record_id)
        if kind == "sensor":
            validate_sensor(record, index)
        else:
            validate_evacuation(record, index)
    return len(records)


def main():
    parser = argparse.ArgumentParser(
        description="Validate official sensor or evacuation import data."
    )
    parser.add_argument("--kind", choices=("sensor", "evacuation"), required=True)
    parser.add_argument("--input", required=True)
    args = parser.parse_args()
    records = load_records(args.input)
    count = validate_records(records, args.kind)
    print(json.dumps({"kind": args.kind, "validRecords": count}))


if __name__ == "__main__":
    main()
