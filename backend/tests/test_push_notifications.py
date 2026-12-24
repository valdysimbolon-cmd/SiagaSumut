import base64
import unittest
from unittest.mock import AsyncMock

from app.config import Settings
from app.push_notifications import (
    PushDeliveryError,
    PushSubscriptionStore,
    build_push_payload,
    dispatch_push_alerts,
    hash_endpoint,
    validate_browser_subscription,
)


def browser_subscription(endpoint="https://fcm.googleapis.com/fcm/send/test"):
    encode = lambda value: base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")
    return {
        "endpoint": endpoint,
        "keys": {
            "p256dh": encode(b"\x04" + b"\x01" * 64),
            "auth": encode(b"\x02" * 16),
        },
    }


class BrowserPushSubscriptionValidationTests(unittest.TestCase):
    def test_accepts_valid_subscription_from_approved_push_origin(self):
        subscription = browser_subscription()

        self.assertEqual(validate_browser_subscription(subscription), subscription)
        self.assertEqual(len(hash_endpoint(subscription["endpoint"])), 64)

    def test_rejects_unapproved_hosts_and_non_https_endpoints(self):
        for endpoint in (
            "https://attacker.example/fcm.googleapis.com",
            "https://127.0.0.1/fcm/send/test",
            "http://fcm.googleapis.com/fcm/send/test",
        ):
            with self.subTest(endpoint=endpoint):
                with self.assertRaisesRegex(ValueError, "approved HTTPS"):
                    validate_browser_subscription(browser_subscription(endpoint))

    def test_rejects_invalid_subscription_key_material(self):
        subscription = browser_subscription()
        subscription["keys"]["auth"] = "not-a-key"

        with self.assertRaises(ValueError):
            validate_browser_subscription(subscription)


class MemoryPushSubscriptionStoreTests(unittest.IsolatedAsyncioTestCase):
    @staticmethod
    def settings():
        return Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
            notification_app_url="http://localhost:5173",
            notification_min_interval_seconds=0,
            push_notifications_enabled=True,
            push_subscription_store="memory",
        )

    @staticmethod
    def risk(level="Tinggi", forecast_date="2026-12-25"):
        return {
            "region_code": "1275",
            "region_name": "Kota Medan",
            "forecast_date": forecast_date,
            "hazard_type": "flood",
            "model_version": "formula-v1",
            "level": level,
            "score": 67,
            "rainfall_mm": 32,
            "rainfall_3d_mm": 75,
            "rainfall_7d_mm": 110,
            "generated_at": "2026-12-25T01:00:00+00:00",
        }

    async def test_upsert_deduplicates_endpoint_and_replaces_region_selection(self):
        store = PushSubscriptionStore(self.settings())
        subscription = validate_browser_subscription(browser_subscription())

        first = await store.upsert_subscription(
            subscription,
            ["1275"],
            {"1275": {"flood": "Sedang", "landslide": None}},
        )
        updated = await store.upsert_subscription(
            subscription,
            ["1275", "1201"],
            {"1275": {"flood": "Tinggi"}, "1201": {"landslide": "Rendah"}},
        )

        self.assertEqual(first["subscriptionId"], updated["subscriptionId"])
        self.assertEqual(updated["regionCodes"], ["1275", "1201"])
        rows = await store.active_subscriptions()
        self.assertEqual({row["region_code"] for row in rows}, {"1275", "1201"})
        medans_state = next(row for row in rows if row["region_code"] == "1275")
        self.assertEqual(medans_state["last_notified_flood_level"], "Sedang")

        await store.delete_subscription(subscription["endpoint"])
        self.assertEqual(await store.active_subscriptions(), [])

    async def test_dispatch_sends_only_upward_levels_and_updates_baseline(self):
        settings = self.settings()
        store = PushSubscriptionStore(settings)
        subscription = validate_browser_subscription(browser_subscription())
        await store.upsert_subscription(
            subscription,
            ["1275"],
            {"1275": {"flood": "Sedang"}},
        )
        sender = AsyncMock()

        stats = await dispatch_push_alerts(
            settings,
            [self.risk(), self.risk("Rendah", "2026-12-26")],
            store,
            sender=sender,
        )

        self.assertEqual(stats["sent"], 1)
        payload = sender.await_args.args[2]
        self.assertIn("Kota Medan", payload["body"])
        self.assertIn("skor 67/100", payload["body"])
        self.assertIn("BMKG dan BPBD", payload["body"])
        self.assertIn("region=1275", payload["url"])
        rows = await store.active_subscriptions()
        self.assertEqual(rows[0]["last_notified_flood_level"], "Tinggi")

        sender.reset_mock()
        repeated = await dispatch_push_alerts(settings, [self.risk()], store, sender=sender)
        lowered = await dispatch_push_alerts(
            settings,
            [self.risk("Sedang", "2026-12-26")],
            store,
            sender=sender,
        )
        self.assertEqual(repeated["eligible"], 0)
        self.assertEqual(lowered["eligible"], 0)
        sender.assert_not_awaited()

    async def test_new_subscription_seeds_current_level_without_initial_alert(self):
        settings = self.settings()
        store = PushSubscriptionStore(settings)
        subscription = validate_browser_subscription(browser_subscription())
        await store.upsert_subscription(subscription, ["1275"], {})
        sender = AsyncMock()

        stats = await dispatch_push_alerts(
            settings,
            [self.risk()],
            store,
            sender=sender,
        )

        self.assertEqual(stats["eligible"], 0)
        sender.assert_not_awaited()
        rows = await store.active_subscriptions()
        self.assertEqual(rows[0]["last_notified_flood_level"], "Tinggi")

    async def test_expired_endpoint_is_removed_without_stopping_other_deliveries(self):
        settings = self.settings()
        store = PushSubscriptionStore(settings)
        first = validate_browser_subscription(browser_subscription())
        second = validate_browser_subscription(
            browser_subscription("https://fcm.googleapis.com/fcm/send/second")
        )
        for subscription in (first, second):
            await store.upsert_subscription(
                subscription,
                ["1275"],
                {"1275": {"flood": "Sedang"}},
            )
        sender = AsyncMock(side_effect=[PushDeliveryError("expired", 410), None])

        stats = await dispatch_push_alerts(
            settings,
            [self.risk()],
            store,
            sender=sender,
        )

        self.assertEqual(stats["failed"], 1)
        self.assertEqual(stats["expired"], 1)
        self.assertEqual(stats["sent"], 1)
        self.assertEqual(len(await store.active_subscriptions()), 1)

    async def test_notification_body_includes_hazard_specific_rain_summary(self):
        landslide = {
            **self.risk(),
            "hazard_type": "landslide",
            "rainfall_7d_mm": 142,
        }

        payload = build_push_payload(landslide, "https://siagasumut.example")

        self.assertIn("longsor", payload["title"])
        self.assertIn("hujan 7 hari 142 mm", payload["body"])
        self.assertIn("https://siagasumut.example/?region=1275", payload["url"])


if __name__ == "__main__":
    unittest.main()
