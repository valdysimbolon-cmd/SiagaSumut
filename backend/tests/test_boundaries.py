import json
import unittest
from pathlib import Path

from shapely.geometry import shape
from shapely.validation import explain_validity


BOUNDARY_FILE = (
    Path(__file__).resolve().parents[2] / "public" / "data" / "sumut-kabkota.geojson"
)
EXPECTED_BPS_CODES = {
    *(f"12{number:02d}" for number in range(1, 26)),
    *(f"127{number}" for number in range(1, 9)),
}


class BoundaryDataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads(BOUNDARY_FILE.read_text(encoding="utf-8"))
        cls.features = cls.data["features"]

    def test_subset_contains_only_33_unique_bps_regions(self):
        codes = [feature["properties"]["CC_2"] for feature in self.features]
        shape_ids = [feature["properties"]["shapeID"] for feature in self.features]
        metadata = self.data["sourceMetadata"]
        self.assertEqual(len(self.features), 33)
        self.assertEqual(len(set(codes)), 33)
        self.assertEqual(len(set(shape_ids)), 33)
        self.assertEqual(set(codes), EXPECTED_BPS_CODES)
        self.assertEqual(metadata["source"], "geoBoundaries")
        self.assertEqual(metadata["boundaryID"], "IDN-ADM2-22746128")
        self.assertEqual(metadata["boundaryYear"], "2020")
        self.assertIn("CC BY 3.0 IGO", metadata["license"])
        self.assertFalse(
            any(
                "danau" in feature["properties"]["NAME_2"].lower()
                or "waterbody" in feature["properties"]["NAME_2"].lower()
                for feature in self.features
            )
        )
        self.assertTrue(all("GID_2" not in feature["properties"] for feature in self.features))

    def test_all_subset_geometries_are_valid_polygonal_features(self):
        for feature in self.features:
            with self.subTest(code=feature["properties"]["CC_2"]):
                geometry = shape(feature["geometry"])
                self.assertFalse(geometry.is_empty)
                self.assertTrue(geometry.is_valid, explain_validity(geometry))
                self.assertIn(geometry.geom_type, {"Polygon", "MultiPolygon"})


if __name__ == "__main__":
    unittest.main()
