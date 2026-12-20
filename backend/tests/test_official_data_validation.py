import json
import tempfile
import unittest
from pathlib import Path

from pipeline.validate_official_data import validate_records


class OfficialDataValidationTests(unittest.TestCase):
    def test_sensor_schema_accepts_complete_official_record(self):
        records = [{
            "id": "station-1",
            "name": "Stasiun Uji",
            "river": "Sungai Uji",
            "latitude": 3.5,
            "longitude": 99.0,
            "regionCode": "1208",
            "owner": "Instansi Uji",
            "unit": "m",
            "thresholds": {
                "normal": 1,
                "waspada": 2,
                "siaga": 3,
                "awas": 4,
            },
            "sourceUrl": "https://example.invalid/source",
            "license": "Atribusi resmi",
            "attribution": "Instansi Uji",
            "updatedAt": "2026-12-20T10:00:00Z",
            "status": "online",
        }]
        self.assertEqual(validate_records(records, "sensor"), 1)

    def test_sensor_schema_rejects_unordered_thresholds_and_duplicate_ids(self):
        record = {
            "id": "station-1",
            "name": "Stasiun Uji",
            "river": "Sungai Uji",
            "latitude": 3.5,
            "longitude": 99.0,
            "regionCode": "1208",
            "owner": "Instansi Uji",
            "unit": "m",
            "thresholds": {
                "normal": 4,
                "waspada": 3,
                "siaga": 2,
                "awas": 1,
            },
            "sourceUrl": "https://example.invalid/source",
            "license": "Atribusi resmi",
            "attribution": "Instansi Uji",
            "updatedAt": "2026-12-20T10:00:00Z",
            "status": "online",
        }
        with self.assertRaisesRegex(ValueError, "thresholds"):
            validate_records([record], "sensor")
        record["thresholds"] = {
            "normal": 1,
            "waspada": 2,
            "siaga": 3,
            "awas": 4,
        }
        with self.assertRaisesRegex(ValueError, "duplicate id"):
            validate_records([record, record], "sensor")

    def test_evacuation_schema_requires_official_verification_metadata(self):
        record = {
            "id": "evac-1",
            "name": "Lokasi Uji",
            "address": "Alamat Uji",
            "latitude": 3.5,
            "longitude": 99.0,
            "regionCode": "1208",
            "subdistrictCode": "12.08.01",
            "villageCode": "12.08.01.1001",
            "capacity": 100,
            "facilities": "Air",
            "status": "active",
            "sourceUrl": "https://example.invalid/source",
            "verifiedAt": "2026-12-20",
            "attribution": "BPBD Uji",
        }
        self.assertEqual(validate_records([record], "evacuation"), 1)
        del record["verifiedAt"]
        with self.assertRaisesRegex(ValueError, "missing verifiedAt"):
            validate_records([record], "evacuation")


if __name__ == "__main__":
    unittest.main()
