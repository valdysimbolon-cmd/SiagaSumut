import unittest

import numpy as np

from pipeline.build_daily_dataset import build_daily_rows, model_features
from pipeline.fetch_daily_weather import normalize_response
from pipeline.train_daily_models import _classifier, _metrics


def _fixture_inputs():
    dates = [f"2020-01-{day:02d}" for day in range(1, 11)]
    regions = []
    locations = []
    for index in range(33):
        code = f"{1200 + index:04d}"
        regions.append({
            "code": code,
            "name": f"Wilayah {code}",
            "floodSusceptibility": 10.0,
            "landslideSusceptibility": 20.0,
        })
        locations.append({
            "regionCode": code,
            "precipitationMm": [float(day) for day in range(10)],
        })
    profile = {"regions": regions}
    weather = {"dates": dates, "locations": locations}
    dibi = {
        "events": [
            {
                "id": "event-1",
                "regionCode": "1200",
                "date": "2020-01-09",
                "hazardType": "flood",
                "reportedEventCount": 1,
            }
        ]
    }
    return profile, dibi, weather


class DailyDatasetTests(unittest.TestCase):
    def test_features_use_only_prior_weather_and_target_day_report(self):
        profile, dibi, weather = _fixture_inputs()
        rows = build_daily_rows("flood", profile, dibi, weather)

        row = next(item for item in rows if item["region_code"] == "1200" and item["date"] == "2020-01-09")
        self.assertEqual(row["rain_previous_1d_mm"], 7.0)
        self.assertEqual(row["rain_previous_3d_mm"], 18.0)
        self.assertEqual(row["rain_previous_7d_mm"], 28.0)
        self.assertEqual(row["target_has_reported_event"], 1)
        self.assertEqual(row["prior_7d_reported_event_count"], 0)
        self.assertEqual(model_features(row)["region_code"], "1200")

    def test_missing_rainfall_is_rejected(self):
        profile, dibi, weather = _fixture_inputs()
        weather["locations"][0]["precipitationMm"][3] = None

        with self.assertRaisesRegex(ValueError, "finite non-negative"):
            build_daily_rows("flood", profile, dibi, weather)

    def test_conflicting_duplicate_event_ids_are_rejected(self):
        profile, dibi, weather = _fixture_inputs()
        dibi["events"].append({
            **dibi["events"][0],
            "date": "2020-01-10",
        })

        with self.assertRaisesRegex(ValueError, "conflicting duplicate"):
            build_daily_rows("flood", profile, dibi, weather)


class DailyWeatherTests(unittest.TestCase):
    def _fixture_response(self):
        regions = []
        locations = []
        for index in range(33):
            region = {
                "code": f"{1200 + index:04d}",
                "name": f"Wilayah {index}",
                "coordinates": {
                    "latitude": 1.0 + index * 0.1,
                    "longitude": 95.0 + index * 0.1,
                },
            }
            regions.append(region)
            locations.append({
                "latitude": region["coordinates"]["latitude"],
                "longitude": region["coordinates"]["longitude"],
                "daily": {
                    "time": ["2020-01-01"],
                    "precipitation_sum": [0.0],
                },
            })
        return regions, locations

    def test_normalizes_exactly_one_valid_grid_per_region(self):
        regions, locations = self._fixture_response()

        normalized = normalize_response(locations, regions, ["2020-01-01"])

        self.assertEqual(len(normalized), 33)
        self.assertEqual(normalized[0]["regionCode"], regions[0]["code"])
        self.assertEqual(normalized[0]["precipitationMm"], [0.0])

    def test_rejects_weather_response_mapped_to_a_different_grid(self):
        regions, locations = self._fixture_response()
        locations[0]["latitude"] += 0.3

        with self.assertRaisesRegex(ValueError, "different grid location"):
            normalize_response(locations, regions, ["2020-01-01"])


class DailyTrainingTests(unittest.TestCase):
    def test_candidate_classifiers_fit_small_sparse_feature_set(self):
        features = [
            {
                "region_code": f"12{i:02d}",
                "rain_previous_1d_mm": float(i),
                "rain_previous_3d_mm": float(i * 3),
                "rain_previous_7d_mm": float(i * 7),
                "susceptibility": float(i * 2),
                "prior_7d_reported_event_count": i % 2,
                "prior_30d_reported_event_count": i % 3,
                "prior_365d_reported_event_count": i % 4,
                "season_sin": 0.2,
                "season_cos": 0.8,
            }
            for i in range(12)
        ]
        labels = np.asarray([0, 1] * 6)

        for name in ("logistic_regression", "random_forest"):
            with self.subTest(model=name):
                model = _classifier(name)
                model.fit(features, labels)
                self.assertEqual(len(model.predict_proba(features)), len(labels))

    def test_metrics_report_calibration_and_confusion_matrix(self):
        metrics = _metrics(
            np.asarray([0, 0, 1, 1]),
            np.asarray([0.1, 0.8, 0.6, 0.4]),
            0.5,
            probability=True,
        )

        self.assertEqual(metrics["testPositiveRows"], 2)
        self.assertEqual(metrics["brierScore"], 0.2925)
        self.assertEqual(metrics["confusionMatrix"]["truePositive"], 1)
        self.assertTrue(metrics["calibrationBins"])


if __name__ == "__main__":
    unittest.main()
