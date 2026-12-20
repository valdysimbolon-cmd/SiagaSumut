import unittest

import numpy as np

from pipeline.train_annual_models import _classifier, _metrics


class AnnualModelTests(unittest.TestCase):
    def test_candidate_classifiers_fit_and_return_bounded_scores(self):
        features = [
            {
                "region_code": f"120{i}",
                "year": 2015 + i,
                "flood_susceptibility": i * 5,
                "landslide_susceptibility": 100 - i * 5,
                "prior_reported_event_count": i,
                "prior_3y_reported_event_count": i % 4,
                "prior_reported_year_count": i % 3,
            }
            for i in range(8)
        ]
        labels = np.asarray([0, 1, 0, 1, 0, 1, 0, 1])

        for model_name in ("logistic_regression", "random_forest"):
            with self.subTest(model=model_name):
                model = _classifier(model_name)
                model.fit(features, labels)
                probabilities = model.predict_proba(features)[:, 1]

                self.assertEqual(len(probabilities), len(labels))
                self.assertTrue(np.all(probabilities >= 0))
                self.assertTrue(np.all(probabilities <= 1))

    def test_metrics_include_imbalance_aware_scores_and_confusion_matrix(self):
        metrics = _metrics(
            np.asarray([0, 0, 1, 1]),
            np.asarray([0.1, 0.8, 0.6, 0.4]),
        )

        self.assertEqual(metrics["precision"], 0.5)
        self.assertEqual(metrics["recall"], 0.5)
        self.assertEqual(metrics["f1"], 0.5)
        self.assertEqual(metrics["testPositiveRows"], 2)
        self.assertEqual(
            metrics["confusionMatrix"],
            {
                "trueNegative": 1,
                "falsePositive": 1,
                "falseNegative": 1,
                "truePositive": 1,
            },
        )


if __name__ == "__main__":
    unittest.main()
