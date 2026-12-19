import math
import unittest
from datetime import datetime, timezone

from app.scoring import build_forecasts, history_scores


def make_region(code, flood, landslide, flood_count=0, landslide_count=0):
    return {
        "code": code,
        "name": f"Wilayah {code}",
        "floodSusceptibility": flood,
        "landslideSusceptibility": landslide,
        "dibiHistory": {
            "flood": {"reportedEventCount": flood_count},
            "landslide": {"reportedEventCount": landslide_count},
        },
    }


def make_weather(daily_rain):
    values = [0.0] * 7 + list(daily_rain)
    dates = [f"2026-12-{day:02d}" for day in range(13, 23)]
    return {
        "daily": {
            "time": dates,
            "precipitation_sum": values,
            "precipitation_probability_max": [0] * len(dates),
        }
    }


class HistoryScoreTests(unittest.TestCase):
    def test_log_normalization_maps_zero_and_maximum_without_linear_dominance(self):
        regions = [
            make_region("1201", 0, 0, flood_count=0),
            make_region("1202", 0, 0, flood_count=4),
            make_region("1203", 0, 0, flood_count=16),
        ]
        scores = history_scores(regions, "flood")
        self.assertEqual(scores["1201"], 0)
        self.assertEqual(scores["1203"], 100)
        self.assertAlmostEqual(scores["1202"], 100 * math.log1p(4) / math.log1p(16), places=4)
        self.assertNotAlmostEqual(scores["1202"], 25, places=1)

    def test_no_history_for_any_region_produces_zero_history_scores(self):
        regions = [make_region("1201", 0, 0), make_region("1202", 0, 0)]
        self.assertEqual(history_scores(regions, "landslide"), {"1201": 0.0, "1202": 0.0})


class FormulaScoreTests(unittest.TestCase):
    def build(self, regions, rain):
        fixed_now = datetime(2026, 12, 19, tzinfo=timezone.utc)
        return build_forecasts(regions, [make_weather(rain) for _ in regions], fixed_now)

    def test_zero_rain_and_maximum_history_do_not_create_extreme_landslide_score(self):
        regions = [make_region(f"12{number:02d}", 0, 0) for number in range(1, 34)]
        regions[0] = make_region("1201", 0, 100, landslide_count=16)
        _, risks = self.build(regions, [0, 0, 0])
        target = next(
            row for row in risks
            if row["region_code"] == "1201"
            and row["forecast_date"] == "2026-12-20"
            and row["hazard_type"] == "landslide"
        )
        self.assertEqual(target["score"], 25)
        self.assertEqual(target["level"], "Rendah")

    def test_heavy_rain_increases_flood_score_and_returns_three_drivers(self):
        regions = [
            make_region(f"12{number:02d}", 5, 5, flood_count=4)
            for number in range(1, 34)
        ]
        _, dry = self.build(regions, [0, 0, 0])
        _, wet = self.build(regions, [90, 90, 90])
        dry_score = next(row["score"] for row in dry if row["region_code"] == "1201" and row["forecast_date"] == "2026-12-20" and row["hazard_type"] == "flood")
        wet_score = next(row["score"] for row in wet if row["region_code"] == "1201" and row["forecast_date"] == "2026-12-20" and row["hazard_type"] == "flood")
        wet_risk = next(row for row in wet if row["region_code"] == "1201" and row["forecast_date"] == "2026-12-20" and row["hazard_type"] == "flood")
        self.assertGreater(wet_score, dry_score)
        self.assertEqual(len(wet_risk["main_factors"]), 3)

    def test_same_heavy_rain_is_more_concerning_for_steep_landslide_terrain(self):
        regions = [make_region(f"12{number:02d}", 5, 0) for number in range(1, 34)]
        regions[1] = make_region("1202", 5, 100)
        _, risks = self.build(regions, [100, 100, 100])
        flat = next(row["score"] for row in risks if row["region_code"] == "1201" and row["forecast_date"] == "2026-12-20" and row["hazard_type"] == "landslide")
        steep = next(row["score"] for row in risks if row["region_code"] == "1202" and row["forecast_date"] == "2026-12-20" and row["hazard_type"] == "landslide")
        self.assertLess(flat, 76)
        self.assertGreater(steep, flat)

    def test_forecast_window_requires_complete_precipitation(self):
        regions = [make_region(f"12{i:02d}", 1, 1) for i in range(1, 34)]
        locations = [make_weather([1, 2, 3]) for _ in regions]
        locations[0]["daily"]["precipitation_sum"][7] = None
        with self.assertRaisesRegex(ValueError, "precipitation"):
            build_forecasts(
                regions,
                locations,
                datetime(2026, 12, 19, tzinfo=timezone.utc),
            )


if __name__ == "__main__":
    unittest.main()
