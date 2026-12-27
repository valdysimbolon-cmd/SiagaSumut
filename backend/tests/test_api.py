import hashlib
import hmac
import json
import base64
import tempfile
import httpx
import unittest
from pathlib import Path
from httpx import ASGITransport
from unittest.mock import AsyncMock, patch

from app.main import app
from app.config import Settings
from app.push_notifications import PushSubscriptionStore
from app.repository import DataSourceUnavailable, Repository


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
                    cors_origins=("http://localhost:5173",),
                )
            ),
        )
        self.repository_patcher.start()
        self.settings_patcher = patch(
            "app.main.settings",
            Settings(
                supabase_url=None,
                supabase_anon_key=None,
                supabase_service_role_key=None,
                cors_origins=("http://localhost:5173",),
            ),
        )
        self.settings_patcher.start()
        self.client = httpx.AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        )

    async def asyncTearDown(self):
        await self.client.aclose()
        self.repository_patcher.stop()
        self.settings_patcher.stop()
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

    async def test_vapid_public_key_is_only_exposed_when_push_is_configured(self):
        unavailable = await self.client.get("/notifications/vapid-public-key")
        self.assertEqual(unavailable.status_code, 503)

        configured = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
            vapid_public_key="public-test-key",
            vapid_private_key="private-test-key",
            vapid_subject="mailto:push-test@example.org",
            push_notifications_enabled=True,
        )
        with patch("app.main.settings", configured):
            response = await self.client.get("/notifications/vapid-public-key")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"publicKey": "public-test-key"})
        self.assertNotIn("private", response.text)

    async def test_browser_push_subscription_can_be_created_and_removed(self):
        configured = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
            vapid_public_key="public-test-key",
            vapid_private_key="private-test-key",
            vapid_subject="mailto:push-test@example.org",
            push_notifications_enabled=True,
            push_subscription_store="memory",
        )
        store = PushSubscriptionStore(configured)
        encode = lambda value: base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")
        body = {
            "subscription": {
                "endpoint": "https://fcm.googleapis.com/fcm/send/test",
                "keys": {
                    "p256dh": encode(b"\x04" + b"\x01" * 64),
                    "auth": encode(b"\x02" * 16),
                },
            },
            "regionCodes": ["1275"],
        }
        with (
            patch("app.main.settings", configured),
            patch("app.main.push_subscription_store", store),
        ):
            created = await self.client.post("/notifications/push-subscriptions", json=body)
            self.assertEqual(created.status_code, 200)
            self.assertEqual(created.json()["regionCodes"], ["1275"])
            self.assertEqual(len(await store.active_subscriptions()), 1)

            removed = await self.client.request(
                "DELETE",
                "/notifications/push-subscriptions",
                json={"subscription": body["subscription"]},
            )

        self.assertEqual(removed.status_code, 204)
        self.assertEqual(await store.active_subscriptions(), [])

    async def test_browser_push_subscription_rejects_unknown_region_and_endpoint_host(self):
        configured = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
            vapid_public_key="public-test-key",
            vapid_private_key="private-test-key",
            vapid_subject="mailto:push-test@example.org",
            push_notifications_enabled=True,
            push_subscription_store="memory",
        )
        encode = lambda value: base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")
        body = {
            "subscription": {
                "endpoint": "https://attacker.example/push",
                "keys": {
                    "p256dh": encode(b"\x04" + b"\x01" * 64),
                    "auth": encode(b"\x02" * 16),
                },
            },
            "regionCodes": ["9999"],
        }
        with (
            patch("app.main.settings", configured),
            patch("app.main.push_subscription_store", PushSubscriptionStore(configured)),
        ):
            invalid_host = await self.client.post("/notifications/push-subscriptions", json=body)
            body["subscription"]["endpoint"] = "https://fcm.googleapis.com/fcm/send/test"
            invalid_region = await self.client.post("/notifications/push-subscriptions", json=body)

        self.assertEqual(invalid_host.status_code, 422)
        self.assertEqual(invalid_region.status_code, 422)

    async def test_local_push_test_requires_secret_and_uses_only_saved_subscription(self):
        configured = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
            vapid_public_key="public-test-key",
            vapid_private_key="private-test-key",
            vapid_subject="mailto:push-test@example.org",
            push_notifications_enabled=True,
            push_subscription_store="memory",
            push_test_secret="local-test-secret-with-32-chars",
        )
        store = PushSubscriptionStore(configured)
        encode = lambda value: base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")
        subscription = {
            "endpoint": "https://fcm.googleapis.com/fcm/send/test",
            "keys": {
                "p256dh": encode(b"\x04" + b"\x01" * 64),
                "auth": encode(b"\x02" * 16),
            },
        }
        await store.upsert_subscription(
            subscription,
            ["1275"],
            {"1275": {"flood": "Sedang"}},
        )
        body = {"subscription": subscription, "regionCode": "1275"}
        with (
            patch("app.main.settings", configured),
            patch("app.main.push_subscription_store", store),
            patch("app.main.send_browser_push", new_callable=AsyncMock) as send_push,
        ):
            unauthorized = await self.client.post("/notifications/push-test", json=body)
            sent = await self.client.post(
                "/notifications/push-test",
                json=body,
                headers={"Authorization": f"Bearer {configured.push_test_secret}"},
            )

        self.assertEqual(unauthorized.status_code, 401)
        self.assertEqual(sent.status_code, 200)
        self.assertEqual(sent.json(), {"sent": 1, "failed": 0})
        self.assertEqual(
            send_push.await_args.args[2]["title"],
            "Tes notifikasi SiagaSumut — Kota Medan",
        )
        self.assertIn("Kota Medan", send_push.await_args.args[2]["body"])
        self.assertTrue(send_push.await_args.args[2]["url"].endswith("/?region=1275"))

    async def test_local_push_test_by_region_uses_stored_subscriptions(self):
        configured = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
            vapid_public_key="public-test-key",
            vapid_private_key="private-test-key",
            vapid_subject="mailto:push-test@example.org",
            push_notifications_enabled=True,
            push_subscription_store="memory",
            push_test_secret="local-test-secret-with-32-chars",
        )
        store = PushSubscriptionStore(configured)
        encode = lambda value: base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")
        for suffix in ("one", "two"):
            await store.upsert_subscription(
                {
                    "endpoint": f"https://fcm.googleapis.com/fcm/send/{suffix}",
                    "keys": {
                        "p256dh": encode(b"\x04" + b"\x01" * 64),
                        "auth": encode(b"\x02" * 16),
                    },
                },
                ["1205"],
                {"1205": {"flood": "Sedang"}},
            )
        headers = {"Authorization": f"Bearer {configured.push_test_secret}"}
        with (
            patch("app.main.settings", configured),
            patch("app.main.push_subscription_store", store),
            patch("app.main.send_browser_push", new_callable=AsyncMock) as send_push,
            # Supabase timeout: nama wilayah harus tetap dari profil lokal.
            patch.object(
                Repository,
                "list_regions",
                new_callable=AsyncMock,
                side_effect=DataSourceUnavailable("timeout"),
            ),
            patch.object(
                Repository,
                "get_region",
                new_callable=AsyncMock,
                side_effect=DataSourceUnavailable("timeout"),
            ),
        ):
            sent = await self.client.post(
                "/notifications/push-test",
                json={"regionCode": "1205"},
                headers=headers,
            )
            unknown_region = await self.client.post(
                "/notifications/push-test",
                json={"regionCode": "9999"},
                headers=headers,
            )
            wrong_secret = await self.client.post(
                "/notifications/push-test",
                json={"regionCode": "1205"},
                headers={"Authorization": "Bearer wrong-secret-wrong-secret-wrong"},
            )
            no_subscription = await self.client.post(
                "/notifications/push-test",
                json={"regionCode": "1275"},
                headers=headers,
            )
            async with httpx.AsyncClient(
                transport=ASGITransport(app=app, client=("203.0.113.10", 12345)),
                base_url="http://test",
            ) as remote_client:
                non_loopback = await remote_client.post(
                    "/notifications/push-test",
                    json={"regionCode": "1205"},
                    headers=headers,
                )

        self.assertEqual(sent.status_code, 200)
        self.assertEqual(sent.json(), {"sent": 2, "failed": 0})
        self.assertNotIn("fcm.googleapis.com", sent.text)
        self.assertEqual(send_push.await_count, 2)
        payload = send_push.await_args.args[2]
        self.assertIn("Kab. Tapanuli Utara", payload["title"])
        self.assertIn("notifikasi uji", payload["body"])
        self.assertTrue(payload["url"].endswith("/?region=1205"))
        self.assertEqual(wrong_secret.status_code, 401)
        self.assertEqual(unknown_region.status_code, 404)
        self.assertEqual(no_subscription.status_code, 404)
        self.assertEqual(non_loopback.status_code, 403)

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

    async def test_annual_ml_comparison_exposes_two_hazards_for_all_33_regions(self):
        response = await self.client.get("/models/annual-comparison")
        self.assertEqual(response.status_code, 200)
        records = response.json()
        self.assertEqual(len(records), 66)
        regions_response = await self.client.get("/regions")
        region_codes = {region["code"] for region in regions_response.json()}
        self.assertEqual(
            {(row["regionCode"], row["hazardType"]) for row in records},
            {
                (code, hazard)
                for code in region_codes
                for hazard in ("flood", "landslide")
            },
        )
        self.assertTrue(all(row["available"] for row in records))
        self.assertTrue(all(
            0 <= score <= 100
            for row in records
            for score in row["scores"].values()
        ))

    async def test_retired_messaging_channels_answer_410(self):
        telegram = await self.client.post("/webhooks/telegram", json={})
        whatsapp = await self.client.post("/webhooks/whatsapp", json={})
        self.assertEqual(telegram.status_code, 410)
        self.assertEqual(whatsapp.status_code, 410)

