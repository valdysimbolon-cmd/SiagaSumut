import asyncio
import json
import os
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app import main
from app.config import Settings
from app.refresh_runs import read_run_records
from app.repository import _mark_stale_risks
from pipeline import run_forecasts


def _settings(**overrides):
    values = {
        "supabase_url": None,
        "supabase_anon_key": None,
        "supabase_service_role_key": None,
        "cors_origins": ("http://localhost:5173",),
    }
    values.update(overrides)
    return Settings(**values)


def _location(precipitation=None):
    times = [f"2026-12-{day:02d}" for day in range(16, 26)]
    return {
        "daily": {
            "time": times,
            "precipitation_sum": precipitation if precipitation is not None else [1.0] * 10,
            "precipitation_probability_max": [50] * 10,
        }
    }


class RefreshRunTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.log_path = Path(self.tmp.name) / "refresh-runs.jsonl"
        self.cache_path = Path(self.tmp.name) / "forecast-results.json"
        env = patch.dict(os.environ, {"REFRESH_RUN_LOG_PATH": str(self.log_path)})
        env.start()
        self.addCleanup(env.stop)
        cache = patch.object(run_forecasts, "CACHE_PATH", self.cache_path)
        cache.start()
        self.addCleanup(cache.stop)

    async def _run_with_locations(self, locations, regions=None):
        regions = regions or [{"code": f"12{index:02d}"} for index in range(33)]

        def fake_build(valid_regions, valid_locations, settings, explanation_generator):
            generated = datetime.now(timezone.utc).isoformat()
            weather = [
                {"region_code": r["code"], "forecast_date": "2026-12-25", "source": "x"}
                for r in valid_regions
            ]
            risks = [
                {
                    "region_code": r["code"],
                    "forecast_date": "2026-12-25",
                    "hazard_type": "flood",
                    "model_version": "formula-v1",
                    "generated_at": generated,
                }
                for r in valid_regions
            ]
            return weather, risks

        with (
            patch.object(
                run_forecasts, "load_profile", return_value={"regions": regions}
            ),
            patch.object(
                run_forecasts,
                "fetch_open_meteo",
                new_callable=AsyncMock,
                return_value=locations,
            ),
            patch.object(run_forecasts, "build_forecasts", side_effect=fake_build),
        ):
            return await run_forecasts.run(
                publish=False, trigger="test", settings=_settings()
            )

    async def test_refresh_recomputes_33_regions_and_records_run(self):
        record = await self._run_with_locations([_location() for _ in range(33)])
        self.assertEqual(record["status"], "complete")
        self.assertEqual(record["dataStatus"], "live")
        self.assertEqual(record["regionsSucceeded"], 33)
        self.assertEqual(record["regionsTotal"], 33)
        self.assertIsNotNone(record["generatedAt"])
        self.assertTrue(self.cache_path.exists())
        records = read_run_records(path=self.log_path)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["runId"], record["runId"])
        self.assertIsNone(records[0]["error"])

    async def test_partial_regions_recorded_honestly_and_cache_merged(self):
        await self._run_with_locations([_location() for _ in range(33)])
        locations = [_location() for _ in range(32)] + [_location(precipitation=[None] * 10)]
        record = await self._run_with_locations(locations)
        self.assertEqual(record["status"], "complete")
        self.assertEqual(record["dataStatus"], "partial")
        self.assertEqual(record["regionsSucceeded"], 32)
        cache = json.loads(self.cache_path.read_text(encoding="utf-8"))
        codes = {row["region_code"] for row in cache["riskRecords"]}
        self.assertEqual(len(codes), 33)  # wilayah gagal tidak hilang dari cache

    async def test_failed_run_keeps_good_cache_and_records_fallback(self):
        await self._run_with_locations([_location() for _ in range(33)])
        cache_before = self.cache_path.read_text(encoding="utf-8")
        with (
            patch.object(
                run_forecasts,
                "load_profile",
                return_value={"regions": [{"code": "1201"}] * 33},
            ),
            patch.object(
                run_forecasts,
                "fetch_open_meteo",
                new_callable=AsyncMock,
                side_effect=RuntimeError("source down"),
            ),
        ):
            with self.assertRaises(RuntimeError):
                await run_forecasts.run(
                    publish=False, trigger="test", settings=_settings()
                )
        self.assertEqual(self.cache_path.read_text(encoding="utf-8"), cache_before)
        records = read_run_records(path=self.log_path)
        self.assertEqual(records[-1]["status"], "failed")
        self.assertEqual(records[-1]["dataStatus"], "fallback")
        self.assertIn("source down", records[-1]["error"])

    async def test_two_consecutive_runs_recorded_and_generated_at_advances(self):
        first = await self._run_with_locations([_location() for _ in range(33)])
        await asyncio.sleep(0.02)
        second = await self._run_with_locations([_location() for _ in range(33)])
        records = read_run_records(path=self.log_path)
        self.assertEqual([r["status"] for r in records], ["complete", "complete"])
        self.assertGreater(second["generatedAt"], first["generatedAt"])
        self.assertGreater(second["startedAt"], first["startedAt"])


class FreshnessLabelTests(unittest.TestCase):
    def test_fresh_cache_live_stale_cache_fallback(self):
        now = datetime.now(timezone.utc)
        rows = [
            {"generated_at": now.isoformat(), "data_status": "live"},
            {
                "generated_at": (now - timedelta(hours=13)).isoformat(),
                "data_status": "live",
            },
        ]
        marked = _mark_stale_risks(rows)
        self.assertEqual(marked[0]["data_status"], "live")
        self.assertEqual(marked[1]["data_status"], "fallback")


class InternalEndpointTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app, raise_server_exceptions=False)

    def test_internal_refresh_rejects_without_key(self):
        with patch.object(main, "settings", _settings(refresh_internal_key="k" * 40)):
            self.assertEqual(self.client.post("/internal/refresh").status_code, 401)
            self.assertEqual(
                self.client.post(
                    "/internal/refresh", headers={"X-Refresh-Key": "salah"}
                ).status_code,
                401,
            )
            self.assertEqual(self.client.get("/internal/refresh/runs").status_code, 401)

    def test_internal_refresh_unconfigured_is_503(self):
        with patch.object(main, "settings", _settings(refresh_internal_key=None)):
            self.assertEqual(
                self.client.post(
                    "/internal/refresh", headers={"X-Refresh-Key": "k" * 40}
                ).status_code,
                503,
            )

    def test_internal_refresh_with_key_runs_and_lists_records(self):
        fake_record = {"status": "complete", "regionsSucceeded": 33}
        with (
            patch.object(main, "settings", _settings(refresh_internal_key="k" * 40)),
            patch.object(
                main, "_run_refresh", new_callable=AsyncMock, return_value=fake_record
            ),
            patch.object(main, "read_run_records", return_value=[fake_record]),
        ):
            response = self.client.post(
                "/internal/refresh", headers={"X-Refresh-Key": "k" * 40}
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["regionsSucceeded"], 33)
            runs = self.client.get(
                "/internal/refresh/runs", headers={"X-Refresh-Key": "k" * 40}
            )
            self.assertEqual(runs.json()["runs"][0]["status"], "complete")


class SchedulerTests(unittest.IsolatedAsyncioTestCase):
    async def test_scheduler_runs_repeatedly_and_survives_failure(self):
        calls = []

        async def flaky(trigger):
            calls.append(trigger)
            if len(calls) == 1:
                raise RuntimeError("source down")
            return {
                "status": "complete",
                "regionsSucceeded": 33,
                "regionsTotal": 33,
                "dataStatus": "live",
            }

        with (
            patch.object(main, "_run_refresh", side_effect=flaky),
            patch.object(main, "_refresh_interval_seconds", return_value=0.01),
        ):
            task = asyncio.create_task(main._refresh_scheduler())
            try:
                for _ in range(100):
                    if len(calls) >= 3:
                        break
                    await asyncio.sleep(0.01)
            finally:
                task.cancel()
                with self.assertRaises(asyncio.CancelledError):
                    await task
        # Run pertama gagal, jadwal tetap hidup dan run berikutnya jalan.
        self.assertGreaterEqual(len(calls), 3)
        self.assertTrue(all(trigger == "scheduler" for trigger in calls))


if __name__ == "__main__":
    unittest.main()
