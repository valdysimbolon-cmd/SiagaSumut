import json
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import httpx

from app.chatbot_agent import GeminiChatAgent, GeminiUnavailable, validate_reply
from app.chatbot_tools import ChatbotTools
from app.config import Settings


def settings():
    return Settings(
        supabase_url=None,
        supabase_anon_key=None,
        supabase_service_role_key=None,
        cors_origins=("http://localhost:5173",),
        llm_provider="gemini",
        llm_api_key="test-key",
        llm_model="gemini-3.5-flash-lite",
        llm_fallback_model="gemini-3.8-flash",
        llm_min_interval_seconds=0,
    )


def risk_rows():
    jakarta_now = datetime.now(timezone.utc) + timedelta(hours=7)
    rows = []
    for hazard, score in (("flood", 9.66), ("landslide", 16.58)):
        rows.append({
            "region_code": "1206",
            "region_name": "Kab. Toba",
            "forecast_date": jakarta_now.date().isoformat(),
            "hazard_type": hazard,
            "score": score,
            "level": "Rendah",
            "rainfall_mm": 2.0,
            "rainfall_3d_mm": 20.0,
            "rainfall_7d_mm": 60.4,
            "main_factors": ["Akumulasi hujan"],
            "weather_source": "Open-Meteo Forecast API",
            "data_status": "live",
            "generated_at": datetime.now(timezone.utc).isoformat(),
        })
    return rows


class FakeRepository:
    async def list_regions(self):
        return [{"code": "1206", "name": "Kab. Toba", "type": "kabupaten"}]

    async def list_risks(self):
        return risk_rows()

    async def get_region(self, code):
        return {"code": code, "name": "Kab. Tapanuli Utara"}

    def get_region_history(self, region):
        return {
            "region_code": region["code"],
            "region_name": region["name"],
            "source": "BNPB DIBI",
            "period": {"observedFrom": "2015-01-08", "observedThrough": "2025-12-20"},
            "limitations": ["Record bukan deduplikasi kejadian."],
            "events": [
                {"date": "2025-11-25", "year": 2025, "hazardType": "flood",
                 "reportedEventCount": 3},
                {"date": "2024-03-01", "year": 2024, "hazardType": "flood",
                 "reportedEventCount": 1},
            ],
        }


class FakeReportStore:
    async def list_public_reports(self):
        return []


class ScriptedGemini:
    """Gemini mock: mengembalikan keputusan berurutan, mencatat prompt."""

    def __init__(self, decisions):
        self.decisions = list(decisions)
        self.prompts = []

    def __call__(self, system_prompt, prompt):
        self.prompts.append(json.loads(prompt))
        return json.dumps(self.decisions.pop(0))


def make_agent(decisions):
    gemini = ScriptedGemini(decisions)
    agent = GeminiChatAgent(settings(), transport=gemini)
    tools = ChatbotTools(FakeRepository(), FakeReportStore())
    return agent, tools, gemini


class GeminiFirstAgentTests(unittest.IsolatedAsyncioTestCase):
    async def test_free_question_outside_old_patterns_plans_tools(self):
        agent, tools, gemini = make_agent([
            {"tool_calls": [
                {"tool": "search_regions", "args": {"query": "Balige"}},
            ]},
            {"tool_calls": [
                {"tool": "get_risk", "args": {
                    "region_codes": ["1206"], "hazards": ["flood"],
                    "day_offsets": [0]}},
                {"tool": "get_guidance", "args": {
                    "hazards": ["flood"], "phases": ["during"]}},
            ]},
            {"reply": (
                "Di Balige, Kab. Toba, indeks kewaspadaan banjir hari ini "
                "9.66/100 dengan level Rendah. Karena rumah kayu dua lantai, "
                "keluar lebih awal lewat jalur kering bila air cepat naik."
            ), "presentation": {"table": False, "chart": False}},
        ])
        result = await agent.answer(
            question="rumah kayu 2 lantai di balige, aman nggak malam ini?",
            history=[],
            tools=tools,
        )
        self.assertIn("9.66/100", result["reply"])
        self.assertEqual(
            result["tool_calls_made"],
            ["search_regions", "get_risk", "get_guidance"],
        )
        # Gemini melihat hasil alat sebelum menjawab.
        last_prompt = gemini.prompts[-1]
        self.assertEqual(len(last_prompt["tool_results_so_far"]), 3)
        self.assertEqual(tools.risk_facts[0]["score"], 9.66)

    async def test_history_question_uses_dibi_tool_not_clarification(self):
        agent, tools, _ = make_agent([
            {"tool_calls": [
                {"tool": "search_regions", "args": {"query": "Tapanuli Utara"}},
            ]},
            {"tool_calls": [
                {"tool": "get_history", "args": {
                    "region_code": "1206", "hazard": "flood"}},
            ]},
            {"tool_calls": [
                {"tool": "search_web", "args": {
                    "query": "banjir Tapanuli Utara November 2025 penyebab lama surut"}},
            ]},
            {"reply": (
                "Pernah tercatat. Catatan BNPB DIBI di SiagaSumut untuk Kab. "
                "Tapanuli Utara memuat 2 record banjir, terbaru 25 November "
                "2025; DIBI sendiri tidak mencatat penyebab dan durasi. "
                "Dari pencarian web, pemberitaan saat itu menyebut hujan "
                "ekstrem berhari-hari membuat sungai meluap dan genangan "
                "bertahan beberapa hari di dataran rendah. Secara umum "
                "banjir di Taput dipicu hujan lebat di hulu, luapan sungai, "
                "dan drainase yang tidak menampung debit puncak."
            )},
        ])
        tools._web_searcher = lambda query, limit: {
            "available": True,
            "query": query,
            "results": [{
                "title": "Banjir Taput",
                "url": "https://bnpb.go.id/berita/banjir-taput",
                "snippet": "Hujan ekstrem, genangan beberapa hari.",
                "source_domain": "bnpb.go.id",
                "official_source": True,
            }],
        }
        result = await agent.answer(
            question="pernah terjadi banjir di Tapanuli Utara? berapa lama?",
            history=[],
            tools=tools,
        )
        self.assertIn("pencarian web", result["reply"])
        self.assertEqual(
            result["tool_calls_made"],
            ["search_regions", "get_history", "search_web"],
        )
        self.assertEqual(tools.web_sources[0]["url"], "https://bnpb.go.id/berita/banjir-taput")

    async def test_validator_triggers_gemini_rewrite(self):
        agent, tools, gemini = make_agent([
            {"tool_calls": [
                {"tool": "get_risk", "args": {"region_codes": ["1206"]}},
            ]},
            {"reply": "Indeks banjir Kab. Toba 55/100, level Tinggi."},
            {"reply": (
                "Indeks banjir Kab. Toba 9.66/100 dan longsor 16.58/100, "
                "keduanya level Rendah."
            )},
        ])
        result = await agent.answer(
            question="bagaimana Toba?", history=[], tools=tools,
        )
        self.assertIn("9.66/100", result["reply"])
        correction = gemini.prompts[-1]["conversation"][-1]["content"]
        self.assertIn("belum lolos pemeriksaan", correction)

    async def test_gemini_down_raises_unavailable_no_template(self):
        def dead(system_prompt, prompt):
            raise GeminiUnavailable("down")

        agent = GeminiChatAgent(settings(), transport=dead)
        tools = ChatbotTools(FakeRepository(), FakeReportStore())
        with self.assertRaises(GeminiUnavailable):
            await agent.answer(question="halo", history=[], tools=tools)

    async def test_greeting_answered_directly_without_tools(self):
        agent, tools, _ = make_agent([
            {"reply": "Halo! Mau tanya kondisi banjir atau longsor di wilayah mana?"},
        ])
        result = await agent.answer(question="halo", history=[], tools=tools)
        self.assertEqual(result["tool_calls_made"], [])
        self.assertIn("Halo", result["reply"])

    async def test_followup_history_reaches_gemini(self):
        agent, tools, gemini = make_agent([
            {"tool_calls": [
                {"tool": "get_risk", "args": {
                    "region_codes": ["1206"], "hazards": ["landslide"]}},
            ]},
            {"reply": "Maksudnya indeks longsornya 16.58/100, level Rendah."},
        ])
        await agent.answer(
            question="kalau longsornya?",
            history=[
                {"role": "user", "content": "banjir di Toba bagaimana?"},
                {"role": "assistant", "content": "Indeks banjir Toba 9.66/100."},
            ],
            tools=tools,
        )
        conversation = gemini.prompts[0]["conversation"]
        self.assertEqual(conversation[0]["content"], "banjir di Toba bagaimana?")
        self.assertEqual(conversation[-1]["content"], "kalau longsornya?")

    async def test_table_presentation_from_gemini_decision(self):
        agent, tools, _ = make_agent([
            {"tool_calls": [
                {"tool": "get_risk", "args": {
                    "region_codes": ["1206"], "day_offsets": [0, 1, 2]}},
            ]},
            {"reply": "Ini perbandingan tiga hari untuk Kab. Toba dalam tabel.",
             "presentation": {"table": True, "chart": True}},
        ])
        result = await agent.answer(
            question="buatkan tabel dan grafik Toba 3 hari",
            history=[],
            tools=tools,
        )
        self.assertTrue(result["presentation"]["table"])
        self.assertTrue(result["presentation"]["chart"])
        self.assertTrue(tools.risk_facts)


class ResilienceTests(unittest.IsolatedAsyncioTestCase):
    async def test_short_refusal_forced_to_search_web_and_explain(self):
        agent, tools, _ = make_agent([
            {"tool_calls": [
                {"tool": "get_history", "args": {
                    "region_code": "1206", "hazard": "flood"}},
            ]},
            # Jawaban lama yang dikeluhkan pengguna: berhenti di keterbatasan.
            {"reply": (
                "Maaf, catatan historis DIBI hanya mencatat tanggal dan "
                "wilayah, tetapi tidak memuat penyebab maupun durasi banjir "
                "di Sibolga pada masa itu."
            )},
            {"tool_calls": [
                {"tool": "search_web", "args": {
                    "query": "penyebab banjir Sibolga berapa lama surut"}},
            ]},
            {"reply": (
                "Dari data SiagaSumut, DIBI mencatat banjir Sibolga tetapi "
                "tidak memuat penyebab/durasi. Dari pencarian web "
                "(bnpb.go.id), banjir itu dipicu hujan ekstrem dan luapan "
                "sungai, genangan surut dalam dua hari. Secara umum Sibolga "
                "rawan karena kota pesisir di kaki bukit: air hujan dari "
                "lereng cepat turun, sungai pendek meluap, dan pasang laut "
                "memperlambat surut."
            )},
        ])
        tools._web_searcher = lambda query, limit: {
            "available": True,
            "query": query,
            "results": [{
                "title": "Banjir Sibolga",
                "url": "https://bnpb.go.id/berita/banjir-sibolga",
                "snippet": "Hujan ekstrem, surut dua hari.",
                "source_domain": "bnpb.go.id",
                "official_source": True,
            }],
        }
        result = await agent.answer(
            question="kenapa terjadi banjir di sibolga pada masa itu, dan berapa lama banjirnya",
            history=[],
            tools=tools,
        )
        self.assertIn("search_web", result["tool_calls_made"])
        self.assertIn("bnpb.go.id", result["reply"])
        self.assertGreater(len(result["reply"]), 300)

    async def test_broken_json_repaired_by_gemini(self):
        outputs = [
            "Baik, ini jawabannya: {\"reply\": \"Taput bisa banjir bila hujan "
            "ekstrem di hulu membuat sungai meluap dan drainase penuh.\"",
            json.dumps({"reply": (
                "Taput bisa banjir bila hujan ekstrem di hulu membuat "
                "sungai meluap dan drainase penuh."
            )}),
        ]
        agent = GeminiChatAgent(
            settings(), transport=lambda system, prompt: outputs.pop(0)
        )
        tools = ChatbotTools(FakeRepository(), FakeReportStore())
        result = await agent.answer(
            question="apa kejadian yg dapat menyebabkan taput akan banjir",
            history=[],
            tools=tools,
        )
        self.assertIn("hujan ekstrem", result["reply"])

    def _http_agent(self):
        return GeminiChatAgent(settings())

    def test_retry_503_then_success(self):
        calls = []

        def fake_post(url, **kwargs):
            calls.append(url)
            if len(calls) < 3:
                return httpx.Response(503, json={})
            return httpx.Response(200, json={
                "candidates": [{"content": {"parts": [
                    {"text": json.dumps({"reply": "Jawaban sesudah retry."})}
                ]}}]
            })

        agent = self._http_agent()
        with patch("app.chatbot_agent.httpx.post", side_effect=fake_post), \
                patch("app.chatbot_agent.time.sleep", return_value=None):
            decision = agent._ask_gemini("{}")
        self.assertEqual(decision["reply"], "Jawaban sesudah retry.")
        self.assertEqual(len(calls), 3)
        self.assertTrue(all("gemini-3.5-flash-lite" in url for url in calls))

    def test_fallback_model_after_primary_fails(self):
        calls = []

        def fake_post(url, **kwargs):
            calls.append(url)
            if "gemini-3.5-flash-lite" in url:
                return httpx.Response(429, json={})
            return httpx.Response(200, json={
                "candidates": [{"content": {"parts": [
                    {"text": json.dumps({"reply": "Dari model cadangan."})}
                ]}}]
            })

        agent = self._http_agent()
        with patch("app.chatbot_agent.httpx.post", side_effect=fake_post), \
                patch("app.chatbot_agent.time.sleep", return_value=None):
            decision = agent._ask_gemini("{}")
        self.assertEqual(decision["reply"], "Dari model cadangan.")
        self.assertTrue(any("gemini-3.8-flash" in url for url in calls))

    def test_unavailable_only_after_all_attempts_fail(self):
        calls = []

        def fake_post(url, **kwargs):
            calls.append(url)
            return httpx.Response(503, json={})

        agent = self._http_agent()
        with patch("app.chatbot_agent.httpx.post", side_effect=fake_post), \
                patch("app.chatbot_agent.time.sleep", return_value=None):
            with self.assertRaises(GeminiUnavailable):
                agent._ask_gemini("{}")
        # 3 percobaan model utama + 2 model cadangan.
        self.assertEqual(len(calls), 5)


class ValidateReplyTests(unittest.TestCase):
    def test_wrong_score_and_percent_probability_flagged(self):
        facts = [{"score": 9.66, "level": "Rendah", "data_status": "live",
                  "rainfall_3d_mm": 20.0}]
        issues = validate_reply(
            "Skornya 80/100, peluang banjir 80%.", [], facts,
        )
        self.assertTrue(any("80/100" in issue for issue in issues))
        self.assertTrue(any("persentase" in issue for issue in issues))

    def test_correct_numbers_pass(self):
        facts = [{"score": 9.66, "level": "Rendah", "data_status": "live",
                  "rainfall_3d_mm": 20.0}]
        self.assertEqual(
            validate_reply(
                "Indeks banjir 9.66/100 level Rendah, prakiraan hujan "
                "3 hari 20 mm, status data live.",
                [],
                facts,
            ),
            [],
        )


if __name__ == "__main__":
    unittest.main()
