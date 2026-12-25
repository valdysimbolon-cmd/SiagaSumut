import json
import unittest
from unittest.mock import patch

import httpx
from httpx import ASGITransport

from app.chatbot import AssistantRateLimiter
from app.chatbot_agent import GeminiChatAgent, GeminiUnavailable
from app.config import Settings
from app.main import app
from tests.test_chatbot_agent import FakeReportStore, FakeRepository, ScriptedGemini


def make_agent(transport):
    settings = Settings(
        supabase_url=None,
        supabase_anon_key=None,
        supabase_service_role_key=None,
        cors_origins=("http://localhost:5173",),
        llm_provider="gemini",
        llm_api_key="test-key",
        llm_model="gemini-3.5-flash-lite",
        llm_min_interval_seconds=0,
    )
    return GeminiChatAgent(settings, transport=transport)


class AssistantChatApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.client = httpx.AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        )

    async def asyncTearDown(self):
        await self.client.aclose()

    async def test_gemini_first_flow_returns_gemini_answer_and_facts(self):
        agent = make_agent(ScriptedGemini([
            {"tool_calls": [
                {"tool": "search_regions", "args": {"query": "Balige"}},
            ]},
            {"tool_calls": [
                {"tool": "get_risk", "args": {"region_codes": ["1206"]}},
            ]},
            {"reply": (
                "Di Balige, Kab. Toba, indeks banjir 9.66/100 dan longsor "
                "16.58/100, keduanya level Rendah."
            ), "presentation": {"table": True, "chart": False}},
        ]))
        with (
            patch("app.main.chatbot_agent", agent),
            patch("app.main.repository", FakeRepository()),
            patch("app.main.report_store", FakeReportStore()),
            patch("app.main.assistant_rate_limiter", AssistantRateLimiter()),
        ):
            response = await self.client.post(
                "/assistant/chat",
                json={"question": "balige malam ini gimana?", "history": []},
            )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["status"], "answered")
        self.assertEqual(body["answerSource"], "gemini")
        self.assertIn("9.66/100", body["answer"])
        self.assertEqual(body["dataStatus"], "live")
        self.assertEqual(len(body["tableData"]), 2)
        self.assertNotIn("api_key", json.dumps(body))

    async def test_gemini_unavailable_is_honest_without_template(self):
        def dead(system_prompt, prompt):
            raise GeminiUnavailable("down")

        agent = make_agent(dead)
        with (
            patch("app.main.chatbot_agent", agent),
            patch("app.main.assistant_rate_limiter", AssistantRateLimiter()),
        ):
            response = await self.client.post(
                "/assistant/chat",
                json={"question": "kondisi Toba?", "history": []},
            )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["status"], "unavailable")
        self.assertEqual(body["answerSource"], "unavailable")
        self.assertIn("sudah mencoba menghubungi layanan AI beberapa kali", body["answer"])
        self.assertEqual(body["riskFacts"], [])


if __name__ == "__main__":
    unittest.main()
