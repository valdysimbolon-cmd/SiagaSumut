import json
import tempfile
import unittest
from datetime import date, datetime, timezone
from pathlib import Path
from unittest.mock import AsyncMock, patch

from app.config import Settings
from app.repository import (
    DataSourceUnavailable,
    Repository,
    _mark_stale_risks,
    _today_jakarta,
)


def cached_risk():
    return {
        "region_code": "1275",
        "region_name": "Kota Medan",
        "forecast_date": "2026-12-20",
        "hazard_type": "flood",
        "score": 54.2,
        "level": "Tinggi",
        "formula_score": 54.2,
        "ml_score": None,
        "rainfall_mm": 54.2,
        "rainfall_3d_mm": 81.0,
        "rainfall_7d_mm": 120.0,
        "rain_probability_max": 70,
        "main_factors": ["Hujan hari target 54.2 mm"],
        "explanation": "Fallback cache test.",
        "actions": ["Ikuti sumber resmi."],
        "data_status": "live",
        "explanation_source": "template",
        "model_version": "formula-v1",
        "generated_at": "2026-12-19T16:00:00+00:00",
    }


class FallbackRepositoryTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.cache_path = Path(self.temporary_directory.name) / "forecast-results.json"
        self.settings = Settings(
            supabase_url="https://example.supabase.co",
            supabase_anon_key="publishable-test-key",
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
        )
        self.repository = Repository(self.settings)

    def tearDown(self):
        self.temporary_directory.cleanup()

    async def test_empty_remote_forecast_table_uses_explicit_fallback_cache(self):
        self.cache_path.write_text(
            json.dumps({"riskRecords": [cached_risk()]}),
            encoding="utf-8",
        )
        with (
            patch("app.repository.CACHE_PATH", self.cache_path),
            patch.object(self.repository, "_remote_get", new_callable=AsyncMock, return_value=[]),
        ):
            rows = await self.repository.list_risks(
                forecast_date=date(2026, 12, 20),
                hazard_type="flood",
            )

        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["region_code"], "1275")
        self.assertEqual(rows[0]["data_status"], "fallback")

    async def test_remote_failure_uses_cache_but_never_invents_one(self):
        self.repository._remote_get = AsyncMock(
            side_effect=DataSourceUnavailable("Remote unavailable.")
        )
        with patch("app.repository.CACHE_PATH", self.cache_path):
            with self.assertRaises(DataSourceUnavailable):
                await self.repository.list_risks()

            self.cache_path.write_text(
                json.dumps({"riskRecords": [cached_risk()]}),
                encoding="utf-8",
            )
            rows = await self.repository.list_risks()

        self.assertEqual(rows[0]["data_status"], "fallback")

    async def test_remote_risks_without_date_only_fetch_today_onward(self):
        # Riwayat lama tidak boleh ikut terambil: baris bertambah 66/hari
        # dan jawaban Supabase terpotong pada 1.000 baris.
        self.repository._remote_get = AsyncMock(return_value=[cached_risk()])
        with patch("app.repository._today_jakarta", return_value=date(2026, 12, 27)):
            await self.repository.list_risks()

        table, params = self.repository._remote_get.await_args.args
        self.assertEqual(table, "risk_forecasts")
        self.assertIn(("forecast_date", "gte.2026-12-27"), params)
        self.assertFalse(
            any(value.startswith("eq.") for key, value in params if key == "forecast_date")
        )

    async def test_remote_risks_with_explicit_date_still_fetch_that_date(self):
        self.repository._remote_get = AsyncMock(return_value=[cached_risk()])
        await self.repository.list_risks(forecast_date=date(2026, 12, 20))

        _table, params = self.repository._remote_get.await_args.args
        self.assertIn(("forecast_date", "eq.2026-12-20"), params)
        self.assertFalse(
            any(value.startswith("gte.") for key, value in params if key == "forecast_date")
        )

    def test_today_jakarta_uses_wib_date_not_utc(self):
        # 2026-12-27 17:30 UTC sudah 2026-12-28 00:30 WIB.
        now = datetime(2026, 12, 27, 17, 30, tzinfo=timezone.utc)
        self.assertEqual(_today_jakarta(now), date(2026, 12, 28))

    def test_missing_invalid_and_future_timestamps_are_stale(self):
        rows = [
            {**cached_risk(), "generated_at": None},
            {**cached_risk(), "generated_at": "not-a-timestamp"},
            {**cached_risk(), "generated_at": "2999-01-01T00:00:00+00:00"},
        ]

        self.assertEqual(
            [row["data_status"] for row in _mark_stale_risks(rows)],
            ["fallback", "fallback", "fallback"],
        )
