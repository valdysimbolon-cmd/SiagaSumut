import unittest
from unittest.mock import patch

import httpx
from httpx import ASGITransport

from app.chatbot import AssistantRateLimiter
from app.main import app
from app.repository import DataSourceUnavailable


class AssistantChatApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.client = httpx.AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        )
        self.region = {
            "code": "1206",
            "name": "Kab. Toba",
        }

    async def asyncTearDown(self):
        await self.client.aclose()

    async def test_chat_endpoint_returns_bounded_response_contract(self):
        with (
            patch("app.main.repository.get_region", return_value=self.region),
            patch("app.main.assistant_rate_limiter", AssistantRateLimiter()),
        ):
            response = await self.client.post(
                "/assistant/chat",
                json={
                    "question": (
                        "saya tinggal di balige skrg, di sebuah rumah 2 lantai "
                        "berbahan kayu, bagaimana kondisi balige sekarang, dan "
                        "jika terjadi banjir secara tiba tiba, apa yg harus saya lakukan"
                    ),
                    "history": [{"role": "user", "content": "Kondisi Toba?"}],
                    "selectedRegionCode": "1206",
                    "selectedHazard": "flood",
                },
            )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["status"], "clarification")
        self.assertEqual(body["answerSource"], "template")
        self.assertEqual(
            body["region"],
            {
                "code": "1206",
                "name": "Kab. Toba",
                "matchedPlace": None,
                "placeLevel": None,
                "parentCode": None,
                "parentName": None,
            },
        )
        self.assertEqual(body["hazards"], ["flood"])
        self.assertIsNone(body["dataStatus"])
        self.assertIsNone(body["generatedAt"])
        self.assertEqual(body["chartData"], [])
        self.assertTrue(any(reference["href"] == "/metode#formula-v1" for reference in body["references"]))
        self.assertNotIn("api_key", body)
        self.assertNotIn("prompt", body)

    async def test_oversized_question_gets_polite_structured_reply(self):
        response = await self.client.post(
            "/assistant/chat",
            json={"question": "Toba " * 250},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "too_long")
        self.assertIn("maksimal 1000 karakter", response.json()["answer"])

    async def test_rate_limit_returns_polite_message_and_retry_after(self):
        limiter = AssistantRateLimiter(limit=1, window_seconds=60)
        with (
            patch("app.main.assistant_rate_limiter", limiter),
            patch("app.main.repository.get_region", return_value=self.region),
        ):
            first = await self.client.post(
                "/assistant/chat",
                json={"question": "Apa kondisi Toba?", "selectedRegionCode": "1206"},
            )
            second = await self.client.post(
                "/assistant/chat",
                json={"question": "Apa risiko banjir?", "selectedRegionCode": "1206"},
            )

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 429)
        self.assertEqual(second.headers["retry-after"], "60")
        self.assertEqual(second.json()["status"], "rate_limited")
        self.assertIn("Tunggu sebentar", second.json()["answer"])

    async def test_unavailable_region_source_does_not_expose_internal_errors(self):
        with patch(
            "app.main.repository.get_region",
            side_effect=DataSourceUnavailable("internal backend detail"),
        ):
            response = await self.client.post(
                "/assistant/chat",
                json={"question": "Kondisi Toba?", "selectedRegionCode": "1206"},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "unavailable")
        self.assertNotIn("internal backend detail", response.text)


if __name__ == "__main__":
    unittest.main()
