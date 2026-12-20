import tempfile
import httpx
import unittest
from pathlib import Path
from httpx import ASGITransport
from unittest.mock import patch

from app.main import app
from app.config import Settings
from app.repository import Repository


class ApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.cache_patcher = patch(
            "app.repository.CACHE_PATH",
            Path(self.temporary_directory.name) / "missing-cache.json",
        )
        self.cache_patcher.start()
        self.repository_patcher = patch(
            "app.main.repository",
            Repository(
                Settings(
                    supabase_url=None,
                    supabase_anon_key=None,
                    supabase_service_role_key=None,
                    admin_refresh_token=None,
                    cors_origins=("http://localhost:5173",),
                )
            ),
        )
        self.repository_patcher.start()
        self.client = httpx.AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        )

    async def asyncTearDown(self):
        await self.client.aclose()
        self.repository_patcher.stop()
        self.cache_patcher.stop()
        self.temporary_directory.cleanup()

    async def test_health_reports_local_profile_and_33_regions(self):
        response = await self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["dataSource"], "local-profile")
        self.assertEqual(response.json()["regionCount"], 33)

    async def test_regions_return_complete_profile_with_camel_case_api_fields(self):
        response = await self.client.get("/regions")
        self.assertEqual(response.status_code, 200)
        regions = response.json()
        self.assertEqual(len(regions), 33)
        medan = next(region for region in regions if region["code"] == "1275")
        self.assertEqual(medan["name"], "Kota Medan")
        self.assertIn("elevationMeanM", medan["dem"])
        self.assertIn("flood", medan["dibiHistory"])

    async def test_region_code_validation_and_missing_region(self):
        self.assertEqual((await self.client.get("/regions/not-a-code")).status_code, 422)
        self.assertEqual((await self.client.get("/regions/9999")).status_code, 404)

    async def test_region_history_returns_source_dated_records_and_limitations(self):
        response = await self.client.get("/regions/1201/history")
        self.assertEqual(response.status_code, 200)
        history = response.json()
        self.assertEqual(history["regionCode"], "1201")
        self.assertEqual(history["sourceUrl"], "https://dibi.bnpb.go.id/")
        self.assertIn("BNPB", history["attribution"])
        self.assertGreater(history["recordCount"], 0)
        self.assertEqual(history["recordCount"], len(history["events"]))
        self.assertTrue(all(event["regionCode"] == "1201" for event in history["events"]))
        self.assertTrue(all(
            event["date"] and event["sourceDateTime"] and event["year"]
            for event in history["events"]
        ))
        self.assertTrue(any("bukan bukti" in item for item in history["limitations"]))

    async def test_region_history_validates_codes_and_missing_regions(self):
        self.assertEqual((await self.client.get("/regions/nope/history")).status_code, 422)
        self.assertEqual((await self.client.get("/regions/9999/history")).status_code, 404)

    async def test_risk_sample_is_explicitly_simulated_and_filterable(self):
        response = await self.client.get("/risks", params={"hazard": "flood"})
        self.assertEqual(response.status_code, 200)
        risk = response.json()[0]
        self.assertEqual(risk["regionCode"], "1275")
        self.assertEqual(risk["dataStatus"], "simulation")
        self.assertIsNone(risk["mlScore"])
        self.assertEqual(risk["score"], risk["formulaScore"])
        self.assertEqual(
            (await self.client.get("/risks", params={"date": "2026-12-21"})).json(),
            [],
        )
        self.assertEqual(
            (await self.client.get(
                "/risks/1275",
                params={"days": 3, "hazard": "flood"},
            )).json()[0]["regionCode"],
            "1275",
        )

    async def test_model_metadata_reports_no_trained_model(self):
        response = await self.client.get("/models/metadata")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "not-trained")
        self.assertEqual(response.json()["items"], [])


if __name__ == "__main__":
    unittest.main()
