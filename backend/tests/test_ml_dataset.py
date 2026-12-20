import unittest

from pipeline.build_ml_dataset import build_annual_dataset


def make_region(code, annual):
    return {
        "code": code,
        "name": f"Wilayah {code}",
        "floodSusceptibility": 12.5,
        "landslideSusceptibility": 20.0,
        "dibiHistory": {
            "flood": {"annual": annual},
            "landslide": {"annual": annual},
        },
    }


class AnnualDatasetTests(unittest.TestCase):
    def test_builds_region_year_rows_and_uses_only_prior_years_for_history(self):
        annual = {
            "2015": {"reportedEventCount": 2},
            "2017": {"reportedEventCount": 3},
        }
        profile = {"regions": [make_region(f"12{i:02d}", annual) for i in range(1, 34)]}

        dataset = build_annual_dataset(profile, start_year=2015, end_year=2017)
        rows = dataset["hazards"]["flood"]
        row_2015 = next(row for row in rows if row["region_code"] == "1201" and row["year"] == 2015)
        row_2016 = next(row for row in rows if row["region_code"] == "1201" and row["year"] == 2016)
        row_2017 = next(row for row in rows if row["region_code"] == "1201" and row["year"] == 2017)

        self.assertEqual(len(rows), 99)
        self.assertEqual(row_2015["prior_reported_event_count"], 0)
        self.assertEqual(row_2015["target_has_reported_event"], 1)
        self.assertEqual(row_2016["prior_reported_event_count"], 2)
        self.assertEqual(row_2016["prior_3y_reported_event_count"], 2)
        self.assertEqual(row_2016["target_has_reported_event"], 0)
        self.assertFalse(row_2016["target_year_has_source_record"])
        self.assertEqual(row_2017["prior_reported_event_count"], 2)
        self.assertEqual(row_2017["prior_3y_reported_event_count"], 2)
        self.assertEqual(row_2017["target_has_reported_event"], 1)
        self.assertTrue(row_2017["target_year_has_source_record"])
        self.assertEqual(dataset["quality"]["flood"]["yearsWithoutSourceRecords"], 33)
        self.assertNotIn("impact", row_2017)

    def test_rejects_duplicate_regions_and_invalid_reported_counts(self):
        profile = {"regions": [make_region("1201", {}) for _ in range(33)]}
        with self.assertRaisesRegex(ValueError, "duplicate"):
            build_annual_dataset(profile, start_year=2015, end_year=2016)

        profile = {
            "regions": [
                make_region(f"12{i:02d}", {"2015": {"reportedEventCount": -1}})
                for i in range(1, 34)
            ]
        }
        with self.assertRaisesRegex(ValueError, "invalid"):
            build_annual_dataset(profile, start_year=2015, end_year=2016)

    def test_documents_that_zero_means_no_export_record_not_verified_absence(self):
        profile = {"regions": [make_region(f"12{i:02d}", {}) for i in range(1, 34)]}

        dataset = build_annual_dataset(profile, start_year=2015, end_year=2016)

        self.assertIn("not verified absence", dataset["targetDefinition"])
        self.assertEqual(dataset["hazards"]["landslide"][0]["target_has_reported_event"], 0)


if __name__ == "__main__":
    unittest.main()
