import io
import json
import unittest
from contextlib import redirect_stdout
from unittest.mock import AsyncMock, patch

from app.config import Settings
from pipeline import run_forecasts


def _locations(count):
    times = [f"2026-12-{day:02d}" for day in range(16, 26)]
    return [
        {"daily": {"time": times, "precipitation_sum": [1.0] * 10,
                   "precipitation_probability_max": [50] * 10}}
        for _ in range(count)
    ]


class ForecastPipelineTests(unittest.IsolatedAsyncioTestCase):
    async def test_cache_is_written_before_remote_publish(self):
        settings = Settings(
            supabase_url="https://example.supabase.co",
            supabase_anon_key="public-key",
            supabase_service_role_key="secret-key",
            cors_origins=("http://localhost:5173",),
        )
        events = []

        def fake_build_forecasts(regions, locations, settings, explanation_generator):
            return (
                [{"forecast_date": "2026-12-24"}],
                [{"forecast_date": "2026-12-24"}],
            )

        async def fake_publish(settings, weather_records, risk_records):
            events.append("publish")
            return []

        def fake_write_cache(weather_records, risk_records):
            events.append("cache")

        with (
            patch.object(run_forecasts.Settings, "from_environment", return_value=settings),
            patch.object(run_forecasts, "load_profile", return_value={"regions": [{"code": "1201"}]}),
            patch.object(run_forecasts, "fetch_open_meteo", new_callable=AsyncMock, return_value=_locations(1)),
            patch.object(run_forecasts, "build_forecasts", side_effect=fake_build_forecasts),
            patch.object(run_forecasts, "write_cache", side_effect=fake_write_cache),
            patch.object(run_forecasts, "publish_forecasts", side_effect=fake_publish),
            patch.object(run_forecasts, "publish_run_record", new_callable=AsyncMock, return_value=True),
        ):
            await run_forecasts.run(publish=True)

        self.assertEqual(events, ["cache", "publish"])

    async def test_refresh_emits_llm_counts_and_duration(self):
        settings = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
        )
        regions = [{"code": f"12{index:02d}"} for index in range(33)]

        def fake_build_forecasts(regions, locations, settings, explanation_generator):
            explanation_generator.generate({
                "region_name": "Kota Medan",
                "forecast_date": "2026-12-20",
                "hazard_type": "flood",
                "score": 54.2,
                "level": "Tinggi",
                "rainfall_mm": 54.2,
                "rainfall_3d_mm": 81.0,
                "rainfall_7d_mm": 120.0,
                "main_factors": ["Hujan hari target 54.2 mm"],
                "actions": ["Ikuti arahan resmi BMKG, BNPB, dan BPBD."],
            })
            return [], []

        stdout = io.StringIO()
        with (
            patch.object(run_forecasts.Settings, "from_environment", return_value=settings),
            patch.object(run_forecasts, "load_profile", return_value={"regions": regions}),
            patch.object(run_forecasts, "fetch_open_meteo", new_callable=AsyncMock, return_value=_locations(33)),
            patch.object(run_forecasts, "build_forecasts", side_effect=fake_build_forecasts),
            patch.object(run_forecasts, "write_cache"),
            redirect_stdout(stdout),
        ):
            await run_forecasts.run(publish=False, llm_max_explanations=3)

        summary = json.loads(stdout.getvalue())
        self.assertEqual(summary["status"], "complete")
        self.assertEqual(summary["llm"]["provider"], "none")
        self.assertEqual(summary["llm"]["calls"], 0)
        self.assertEqual(summary["llm"]["templateOnly"], 1)
        self.assertIn("fallbacks", summary["llm"])
        self.assertIn("validatorRejections", summary["llm"])
        self.assertEqual(summary["notifications"]["status"], "not-published")
        self.assertGreaterEqual(summary["refreshDurationSeconds"], 0)

    async def test_publish_summary_reports_push_disabled(self):
        settings = Settings(
            supabase_url="https://example.supabase.co",
            supabase_anon_key="public-key",
            supabase_service_role_key="secret-key",
            cors_origins=("http://localhost:5173",),
        )
        regions = [{"code": f"12{index:02d}"} for index in range(33)]

        def fake_build_forecasts(regions, locations, settings, explanation_generator):
            return [], []

        stdout = io.StringIO()
        with (
            patch.object(run_forecasts.Settings, "from_environment", return_value=settings),
            patch.object(run_forecasts, "load_profile", return_value={"regions": regions}),
            patch.object(run_forecasts, "fetch_open_meteo", new_callable=AsyncMock, return_value=_locations(33)),
            patch.object(run_forecasts, "build_forecasts", side_effect=fake_build_forecasts),
            patch.object(run_forecasts, "publish_forecasts", new_callable=AsyncMock, return_value=[]),
            patch.object(run_forecasts, "publish_run_record", new_callable=AsyncMock, return_value=True),
            patch.object(run_forecasts, "dispatch_push_alerts", new_callable=AsyncMock),
            patch.object(run_forecasts, "write_cache"),
            redirect_stdout(stdout),
        ):
            await run_forecasts.run(publish=True)

        summary = json.loads(stdout.getvalue())
        self.assertEqual(summary["status"], "complete")
        self.assertEqual(summary["notifications"]["status"], "disabled")
        self.assertEqual(summary["notifications"]["sent"], 0)

    async def test_push_dispatch_runs_only_after_successful_forecast_publish(self):
        settings = Settings(
            supabase_url="https://example.supabase.co",
            supabase_anon_key="public-key",
            supabase_service_role_key="secret-key",
            cors_origins=("http://localhost:5173",),
            vapid_public_key="public-test-key",
            vapid_private_key="private-test-key",
            vapid_subject="mailto:push-test@example.org",
            push_notifications_enabled=True,
            push_subscription_store="memory",
        )
        events = []

        async def fake_publish(settings, weather_records, risk_records):
            events.append("publish")

        async def fake_dispatch(settings, risk_records, store):
            events.append("push")
            return {
                "eligible": 1,
                "sent": 1,
                "failed": 0,
                "deduplicated": 0,
                "storageErrors": 0,
                "expired": 0,
            }

        stdout = io.StringIO()
        with (
            patch.object(run_forecasts.Settings, "from_environment", return_value=settings),
            patch.object(run_forecasts, "load_profile", return_value={"regions": [{"code": "1201"}]}),
            patch.object(run_forecasts, "fetch_open_meteo", new_callable=AsyncMock, return_value=_locations(1)),
            patch.object(run_forecasts, "build_forecasts", return_value=([], [])),
            patch.object(run_forecasts, "write_cache"),
            patch.object(run_forecasts, "publish_forecasts", side_effect=fake_publish),
            patch.object(run_forecasts, "publish_run_record", new_callable=AsyncMock, return_value=True),
            patch.object(run_forecasts, "dispatch_push_alerts", side_effect=fake_dispatch),
            redirect_stdout(stdout),
        ):
            await run_forecasts.run(publish=True)

        summary = json.loads(stdout.getvalue())
        self.assertEqual(events, ["publish", "push"])
        self.assertEqual(summary["notifications"]["status"], "complete")
        self.assertEqual(summary["notifications"]["sent"], 1)


if __name__ == "__main__":
    unittest.main()
