import asyncio
import unittest
from unittest.mock import AsyncMock, patch

from app.config import Settings
from app.notifications import (
    NotificationError,
    NotificationStore,
    build_alert_message,
    deliver_with_retries,
    dispatch_risk_alerts,
    rising_above_threshold,
    send_provider_message,
)


@unittest.skip("Telegram/WhatsApp notifications were retired in favor of browser push.")
class NotificationRulesTests(unittest.TestCase):
    def test_only_upward_moves_reaching_selected_threshold_are_eligible(self):
        self.assertTrue(rising_above_threshold("Sedang", "Tinggi", "Tinggi"))
        self.assertTrue(rising_above_threshold("Tinggi", "Sangat Tinggi", "Sangat Tinggi"))
        self.assertFalse(rising_above_threshold("Rendah", "Sedang", "Tinggi"))
        self.assertFalse(rising_above_threshold("Tinggi", "Tinggi", "Tinggi"))
        self.assertFalse(rising_above_threshold("Sangat Tinggi", "Sedang", "Tinggi"))
        self.assertFalse(rising_above_threshold(None, "Tinggi", "Tinggi"))

    def test_message_includes_structured_risk_and_action_context(self):
        message = build_alert_message({
            "region_name": "Kota Medan",
            "forecast_date": "2026-12-21",
            "hazard_type": "flood",
            "score": 78,
            "level": "Tinggi",
            "main_factors": ["Hujan 70 mm"],
            "actions": ["Ikuti arahan BPBD."],
            "generated_at": "2026-12-20T10:00:00+07:00",
        }, "https://siagasumut.example")

        for expected in (
            "Kota Medan",
            "banjir",
            "78/100",
            "Tinggi",
            "2026-12-21",
            "Hujan 70 mm",
            "Ikuti arahan BPBD.",
            "2026-12-20T10:00:00+07:00",
            "bukan peringatan resmi",
            "https://siagasumut.example",
        ):
            self.assertIn(expected, message)


@unittest.skip("Telegram/WhatsApp notifications were retired in favor of browser push.")
class DeliveryRetryTests(unittest.IsolatedAsyncioTestCase):
    async def test_retries_are_bounded_and_back_off(self):
        calls = 0
        delays = []

        async def sender():
            nonlocal calls
            calls += 1
            if calls < 3:
                raise NotificationError("provider unavailable")

        async def sleep(delay):
            delays.append(delay)

        attempts = await deliver_with_retries(sender, sleep)

        self.assertEqual(attempts, 3)
        self.assertEqual(calls, 3)
        self.assertEqual(delays, [1.0, 2.0])

    async def test_stops_after_three_failed_attempts(self):
        calls = 0

        async def sender():
            nonlocal calls
            calls += 1
            raise NotificationError("provider unavailable")

        with self.assertRaisesRegex(NotificationError, "provider unavailable"):
            await deliver_with_retries(sender, asyncio.sleep)

        self.assertEqual(calls, 3)


@unittest.skip("Telegram/WhatsApp notifications were retired in favor of browser push.")
class ProviderRequestTests(unittest.IsolatedAsyncioTestCase):
    class FakeResponse:
        content = b"{}"

        def __init__(self, result):
            self.result = result

        def raise_for_status(self):
            return None

        def json(self):
            return self.result

    class FakeClient:
        def __init__(self, result):
            self.result = result
            self.calls = []

        async def __aenter__(self):
            return self

        async def __aexit__(self, exc_type, exc, traceback):
            return False

        async def post(self, url, **kwargs):
            self.calls.append((url, kwargs))
            return ProviderRequestTests.FakeResponse(self.result)

    def setUp(self):
        self.risk = {
            "region_name": "Kota Medan",
            "forecast_date": "2026-12-21",
            "hazard_type": "flood",
            "score": 78,
            "level": "Tinggi",
            "main_factors": ["Hujan 70 mm"],
            "actions": ["Ikuti arahan BPBD."],
            "generated_at": "2026-12-20T10:00:00+07:00",
        }

    async def test_whatsapp_uses_official_template_with_nine_structured_parameters(self):
        from app import notifications

        client = self.FakeClient({"messages": [{"id": "wamid.test"}]})
        settings = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
            whatsapp_access_token="private-token",
            whatsapp_phone_number_id="123456",
            whatsapp_business_phone="15551234567",
            whatsapp_app_secret="app-secret",
            whatsapp_verify_token="verify-token",
            whatsapp_template_name="risk_alert",
        )
        with patch.object(notifications.httpx, "AsyncClient", return_value=client):
            await send_provider_message(settings, "whatsapp", "15550001111", self.risk)

        url, request = client.calls[0]
        self.assertIn("graph.facebook.com", url)
        self.assertEqual(request["headers"]["Authorization"], "Bearer private-token")
        parameters = request["json"]["template"]["components"][0]["parameters"]
        self.assertEqual(len(parameters), 9)
        self.assertEqual(parameters[0]["text"], "Kota Medan")
        self.assertEqual(parameters[-1]["text"], settings.notification_app_url)

    async def test_telegram_provider_false_acknowledgement_is_not_treated_as_success(self):
        from app import notifications

        client = self.FakeClient({"ok": False})
        settings = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
            telegram_bot_token="bot-token",
            telegram_bot_username="siagasumut_bot",
            telegram_webhook_secret="webhook-secret",
        )
        with (
            patch.object(notifications.httpx, "AsyncClient", return_value=client),
            self.assertRaisesRegex(NotificationError, "did not acknowledge"),
        ):
            await send_provider_message(settings, "telegram", "123", self.risk)


@unittest.skip("Telegram/WhatsApp notifications were retired in favor of browser push.")
class NotificationStoreTests(unittest.IsolatedAsyncioTestCase):
    async def test_supabase_secret_key_is_not_sent_as_bearer_token(self):
        from app import notifications

        class FakeResponse:
            content = b"[]"

            def raise_for_status(self):
                return None

            def json(self):
                return []

        class FakeClient:
            last_request = None

            def __init__(self, timeout):
                pass

            async def __aenter__(self):
                return self

            async def __aexit__(self, exc_type, exc, traceback):
                return False

            async def request(self, method, url, **kwargs):
                FakeClient.last_request = kwargs
                return FakeResponse()

        settings = Settings(
            supabase_url="https://example.supabase.co",
            supabase_anon_key="public-key",
            supabase_service_role_key="sb_secret_private",
            cors_origins=("http://localhost:5173",),
        )
        with patch.object(notifications.httpx, "AsyncClient", FakeClient):
            rows = await NotificationStore(settings).request("GET", "notification_subscriptions")

        self.assertEqual(rows, [])
        self.assertEqual(FakeClient.last_request["headers"]["apikey"], "sb_secret_private")
        self.assertNotIn("Authorization", FakeClient.last_request["headers"])

    async def test_delivery_claim_uses_atomic_unique_key_upsert(self):
        from app import notifications

        class FakeResponse:
            content = b"[]"

            def raise_for_status(self):
                return None

            def json(self):
                return []

        class FakeClient:
            last_request = None

            def __init__(self, timeout):
                pass

            async def __aenter__(self):
                return self

            async def __aexit__(self, exc_type, exc, traceback):
                return False

            async def request(self, method, url, **kwargs):
                FakeClient.last_request = {"method": method, "url": url, **kwargs}
                return FakeResponse()

        settings = Settings(
            supabase_url="https://example.supabase.co",
            supabase_anon_key="public-key",
            supabase_service_role_key="secret-key",
            cors_origins=("http://localhost:5173",),
        )
        with patch.object(notifications.httpx, "AsyncClient", FakeClient):
            claimed = await NotificationStore(settings).claim_delivery("sub-1", "event-1")

        self.assertFalse(claimed)
        self.assertEqual(
            FakeClient.last_request["params"],
            [("on_conflict", "subscription_id,event_key")],
        )
        self.assertIn(
            "resolution=ignore-duplicates",
            FakeClient.last_request["headers"]["Prefer"],
        )


class FakeStore:
    def __init__(self):
        self.deliveries = set()
        self.updates = []

    async def active_subscriptions(self):
        return [
            {
                "id": "sub-high",
                "region_code": "1275",
                "hazard_type": "flood",
                "threshold": "Tinggi",
                "channel": "telegram",
                "destination": "123",
                "status": "active",
            },
            {
                "id": "sub-very-high",
                "region_code": "1275",
                "hazard_type": "flood",
                "threshold": "Sangat Tinggi",
                "channel": "telegram",
                "destination": "456",
                "status": "active",
            },
            {
                "id": "sub-unsubscribed",
                "region_code": "1275",
                "hazard_type": "flood",
                "threshold": "Tinggi",
                "channel": "telegram",
                "destination": "789",
                "status": "unsubscribed",
            },
        ]

    async def claim_delivery(self, subscription_id, event_key):
        key = (subscription_id, event_key)
        if key in self.deliveries:
            return False
        self.deliveries.add(key)
        return True

    async def update_delivery(self, subscription_id, event_key, values):
        self.updates.append((subscription_id, values))


@unittest.skip("Telegram/WhatsApp notifications were retired in favor of browser push.")
class DispatchTests(unittest.IsolatedAsyncioTestCase):
    async def test_dispatch_escalation_is_deduplicated_and_respects_threshold(self):
        store = FakeStore()
        previous = [{
            "region_code": "1275",
            "forecast_date": "2026-12-21",
            "hazard_type": "flood",
            "model_version": "formula-v1",
            "level": "Sedang",
        }]
        current = [{
            "region_code": "1275",
            "region_name": "Kota Medan",
            "forecast_date": "2026-12-21",
            "hazard_type": "flood",
            "model_version": "formula-v1",
            "level": "Tinggi",
            "score": 71,
            "main_factors": [],
            "actions": [],
        }]
        settings = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
        )
        sender = AsyncMock()
        with patch("app.notifications.send_provider_message", sender):
            first = await dispatch_risk_alerts(settings, previous, current, store, AsyncMock(), 0)
            second = await dispatch_risk_alerts(settings, previous, current, store, AsyncMock(), 0)

        self.assertEqual(first, {
            "eligible": 1,
            "sent": 1,
            "failed": 0,
            "deduplicated": 0,
            "attempts": 1,
            "storageErrors": 0,
        })
        self.assertEqual(second, {
            "eligible": 1,
            "sent": 0,
            "failed": 0,
            "deduplicated": 1,
            "attempts": 0,
            "storageErrors": 0,
        })
        sender.assert_awaited_once()
        self.assertEqual(store.updates[0][1]["status"], "sent")

    async def test_provider_failure_is_reported_and_recorded_after_bounded_retries(self):
        store = FakeStore()
        sender = AsyncMock(side_effect=NotificationError("provider unavailable"))
        settings = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
        )
        previous = [{
            "region_code": "1275",
            "forecast_date": "2026-12-21",
            "hazard_type": "flood",
            "model_version": "formula-v1",
            "level": "Sedang",
        }]
        current = [{
            "region_code": "1275",
            "region_name": "Kota Medan",
            "forecast_date": "2026-12-21",
            "hazard_type": "flood",
            "model_version": "formula-v1",
            "level": "Tinggi",
            "score": 71,
            "main_factors": [],
            "actions": [],
        }]
        with patch("app.notifications.send_provider_message", sender):
            result = await dispatch_risk_alerts(settings, previous, current, store, AsyncMock(), 0)

        self.assertEqual(result["failed"], 1)
        self.assertEqual(result["attempts"], 3)
        self.assertEqual(sender.await_count, 3)
        self.assertEqual(store.updates[0][1]["status"], "failed")
        self.assertEqual(store.updates[0][1]["attempts"], 3)

    async def test_delivery_storage_failure_preserves_provider_attempt_counts(self):
        class FailingStore(FakeStore):
            async def update_delivery(self, subscription_id, event_key, values):
                raise NotificationError("storage unavailable")

        store = FailingStore()
        sender = AsyncMock()
        settings = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
        )
        previous = [{
            "region_code": "1275",
            "forecast_date": "2026-12-21",
            "hazard_type": "flood",
            "model_version": "formula-v1",
            "level": "Sedang",
        }]
        current = [{
            "region_code": "1275",
            "region_name": "Kota Medan",
            "forecast_date": "2026-12-21",
            "hazard_type": "flood",
            "model_version": "formula-v1",
            "level": "Tinggi",
            "score": 71,
            "main_factors": [],
            "actions": [],
        }]
        with patch("app.notifications.send_provider_message", sender):
            result = await dispatch_risk_alerts(settings, previous, current, store, AsyncMock(), 0)

        self.assertEqual(result["sent"], 1)
        self.assertEqual(result["attempts"], 1)
        self.assertEqual(result["storageErrors"], 1)
        sender.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
