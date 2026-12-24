import base64
import unittest

from app.config import Settings
from app.push_notifications import (
    PushSubscriptionStore,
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
    async def test_upsert_deduplicates_endpoint_and_replaces_region_selection(self):
        settings = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
            push_subscription_store="memory",
        )
        store = PushSubscriptionStore(settings)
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


if __name__ == "__main__":
    unittest.main()
