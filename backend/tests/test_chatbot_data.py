import unittest
from datetime import date, datetime, timezone
from unittest.mock import patch

from app.chatbot_data import build_grounded_forecast


def forecast(
    region_code="1206",
    region_name="Kab. Toba",
    hazard_type="flood",
    forecast_date="2026-12-24",
    score=9.66,
    level="Rendah",
    status="live",
    generated_at="2026-12-24T06:35:14.99835+00:00",
    rainfall=2,
):
    return {
        "region_code": region_code,
        "region_name": region_name,
        "hazard_type": hazard_type,
        "forecast_date": forecast_date,
        "score": score,
        "level": level,
        "rainfall_mm": rainfall,
        "rainfall_3d_mm": 20.0,
        "rainfall_7d_mm": 60.4,
        "main_factors": ["Indeks relatif riwayat DIBI flood 2015\ufffd2025 40.7/100"],
        "weather_source": "Open-Meteo Forecast API",
        "data_status": status,
        "generated_at": generated_at,
    }


class GroundedForecastTests(unittest.TestCase):
    def setUp(self):
        patcher = patch(
            "app.chatbot_data._utc_now",
            return_value=datetime(2026, 12, 24, 8, 0, tzinfo=timezone.utc),
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.location = {
            "region_code": "1206",
            "region_name": "Kab. Toba",
            "matched_place": "Balige",
            "place_level": "kecamatan",
            "parent_code": "1206",
            "parent_name": "Kecamatan Balige, Kab. Toba",
        }
        self.regions = [
            {
                "region_code": "1206",
                "region_name": "Kab. Toba",
                "matched_place": "Kab. Toba",
                "place_level": "kabupaten_kota",
            }
        ]
        self.intent = {
            "hazards": ["flood", "landslide"],
            "requests_conditions": True,
            "forecast_offsets": [0],
        }
        self.records = [
            forecast(hazard_type="flood", score=9.66, level="Rendah"),
            forecast(hazard_type="landslide", score=16.58, level="Rendah"),
        ]

    def test_exact_facts_are_returned_without_raw_fact_block(self):
        result = build_grounded_forecast(
            intent=self.intent,
            location=self.location,
            regions=self.regions,
            records=self.records,
            today=date(2026, 12, 24),
        )

        self.assertEqual(result["data_status"], "live")
        self.assertEqual(result["generated_at"].isoformat(), "2026-12-24T06:35:14.998350+00:00")
        self.assertEqual(
            {(fact["hazard_type"], fact["score"], fact["level"]) for fact in result["risk_facts"]},
            {("flood", 9.66, "Rendah"), ("landslide", 16.58, "Rendah")},
        )
        self.assertIn("9.66/100", result["answer"])
        self.assertIn("16.58/100", result["answer"])
        self.assertIn("bukan persentase peluang kejadian", result["answer"])
        self.assertIn("level Rendah: kategori indeks kewaspadaan rendah", result["answer"])
        self.assertIn("bukan pengukuran khusus kecamatan", result["answer"])
        self.assertNotIn("Ringkasan Fakta Risiko", result["answer"])
        self.assertNotIn("Faktor Utama:", result["answer"])

    def test_simulation_and_error_values_are_never_returned_as_current_scores(self):
        for status in ("simulation", "error"):
            with self.subTest(status=status):
                result = build_grounded_forecast(
                    intent=self.intent,
                    location=self.location,
                    regions=self.regions,
                    records=[
                        forecast(
                            hazard_type="flood",
                            score=99,
                            level="Sangat Tinggi",
                            status=status,
                        ),
                        forecast(
                            hazard_type="landslide",
                            score=98,
                            level="Sangat Tinggi",
                            status=status,
                        ),
                    ],
                    today=date(2026, 12, 24),
                )

                self.assertEqual(result["data_status"], status)
                self.assertTrue(all(fact["score"] is None for fact in result["risk_facts"]))
                self.assertNotIn("99/100", result["answer"])
                self.assertNotIn("98/100", result["answer"])
                self.assertEqual(result["chart_data"], [])

    def test_fallback_is_labeled_and_timestamp_is_retained(self):
        result = build_grounded_forecast(
            intent=self.intent,
            location=self.location,
            regions=self.regions,
            records=[
                forecast(hazard_type="flood", status="fallback"),
                forecast(hazard_type="landslide", status="fallback"),
            ],
            today=date(2026, 12, 24),
        )

        self.assertEqual(result["data_status"], "fallback")
        self.assertTrue(all(fact["generated_at"] is not None for fact in result["risk_facts"]))

    def test_table_and_chart_are_built_only_from_structured_facts(self):
        dates = ("2026-12-24", "2026-12-25", "2026-12-26")
        records = [
            forecast(hazard_type=hazard, forecast_date=day, score=score + index)
            for hazard, score in (("flood", 9.66), ("landslide", 16.58))
            for index, day in enumerate(dates)
        ]
        intent = {
            **self.intent,
            "forecast_offsets": [0, 1, 2],
            "table_requested": True,
            "chart_requested": True,
        }

        result = build_grounded_forecast(
            intent=intent,
            location=self.location,
            regions=self.regions,
            records=records,
            today=date(2026, 12, 24),
        )

        self.assertEqual(len(result["table_data"]), 6)
        self.assertIn("| 2026-12-24 | Kab. Toba | Banjir | 9.66 |", result["answer"])
        self.assertEqual(len(result["chart_data"]), 3)
        score_series = next(item for item in result["chart_data"] if item["label"].startswith("Indeks banjir"))
        self.assertEqual([point["score"] for point in score_series["points"]], [9.66, 10.66, 11.66])
        rain_series = next(item for item in result["chart_data"] if item["label"].startswith("Curah hujan"))
        self.assertEqual([point["rainfall_mm"] for point in rain_series["points"]], [2, 2, 2])

    def test_comparison_and_highest_risk_use_same_date_data(self):
        records = [
            forecast(region_code="1206", region_name="Kab. Toba", score=9.66),
            forecast(region_code="1275", region_name="Kota Medan", score=30.25),
            forecast(region_code="1217", region_name="Kab. Samosir", score=45.2),
        ]
        comparison = build_grounded_forecast(
            intent={"hazards": ["flood"], "comparison": True, "forecast_offsets": [0]},
            location=None,
            regions=[
                {"region_code": "1206", "region_name": "Kab. Toba"},
                {"region_code": "1275", "region_name": "Kota Medan"},
            ],
            records=records,
            today=date(2026, 12, 24),
        )
        highest = build_grounded_forecast(
            intent={"hazards": ["flood"], "highest_risk": True, "forecast_offsets": [0]},
            location=None,
            regions=[],
            records=records,
            today=date(2026, 12, 24),
        )

        self.assertEqual({fact["region_code"] for fact in comparison["risk_facts"]}, {"1206", "1275"})
        self.assertEqual(highest["risk_facts"][0]["region_code"], "1217")
        self.assertIn("2026-12-24", highest["answer"])

    def test_all_region_rainfall_ranking_compares_33_regions_without_claiming_daily_streaks(self):
        all_regions = [
            {"code": str(1200 + index), "name": f"Kabupaten {index:02d}"}
            for index in range(1, 34)
        ]
        records = []
        for index, region in enumerate(all_regions, start=1):
            for hazard, score in (("flood", index), ("landslide", index + 10)):
                row = forecast(
                    region_code=region["code"],
                    region_name=region["name"],
                    hazard_type=hazard,
                    score=score,
                    level="Rendah",
                )
                row["rainfall_3d_mm"] = float(index * 2)
                row["rainfall_7d_mm"] = float(index * 5)
                records.append(row)

        result = build_grounded_forecast(
            intent={
                "hazards": ["flood", "landslide"],
                "all_regions_weather": True,
                "forecast_offsets": [0],
            },
            location=None,
            regions=[],
            records=records,
            all_regions=all_regions,
            today=date(2026, 12, 24),
        )

        self.assertEqual(result["data_status"], "live")
        self.assertEqual(len(result["risk_facts"]), 66)
        self.assertEqual(len(result["region_ranking"]), 5)
        self.assertEqual(result["region_ranking"][0]["region_code"], "1233")
        self.assertEqual(result["region_ranking"][0]["rainfall_3d_mm"], 66.0)
        self.assertEqual(result["region_ranking"][0]["rainfall_7d_mm"], 165.0)
        self.assertEqual(result["region_ranking"][0]["flood_score"], 33)
        self.assertEqual(result["region_ranking"][0]["landslide_score"], 43)
        self.assertIn("tidak membuktikan", result["answer"])
        self.assertNotIn("Ringkasan Fakta Risiko", result["answer"])


if __name__ == "__main__":
    unittest.main()
