import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import httpx
from httpx import ASGITransport

from app.chatbot import AssistantRateLimiter
from app.chatbot_llm import FINAL_DISCLAIMER
from app.main import app


def risk_rows(region_code="1206", region_name="Kab. Toba"):
    jakarta_now = datetime.now(timezone.utc) + timedelta(hours=7)
    forecast_date = jakarta_now.date().isoformat()
    generated_at = datetime.now(timezone.utc).isoformat()
    rows = []
    for hazard, score in (("flood", 9.66), ("landslide", 16.58)):
        rows.append({
            "region_code": region_code,
            "region_name": region_name,
            "forecast_date": forecast_date,
            "hazard_type": hazard,
            "score": score,
            "level": "Rendah",
            "rainfall_mm": 2.0,
            "rainfall_3d_mm": 20.0,
            "rainfall_7d_mm": 60.4,
            "main_factors": ["Akumulasi hujan 3 hari 20.0 mm"],
            "weather_source": "Open-Meteo Forecast API",
            "data_status": "live",
            "generated_at": generated_at,
        })
    return rows


class AssistantChatApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.client = httpx.AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        )
        self.generator_patch = patch(
            "app.main.chatbot_answer_generator.generate",
            return_value=(None, "template"),
        )
        self.generator_mock = self.generator_patch.start()
        self.region = {
            "code": "1206",
            "name": "Kab. Toba",
        }

    async def asyncTearDown(self):
        await self.client.aclose()
        self.generator_patch.stop()

    async def test_chat_endpoint_returns_bounded_response_contract(self):
        with (
            patch("app.main.repository.list_risks", return_value=risk_rows()),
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
                },
            )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["status"], "answered")
        self.assertEqual(body["answerSource"], "template")
        self.assertEqual(
            body["region"],
            {
                "code": "1206",
                "name": "Kab. Toba",
                "matchedPlace": "Balige",
                "placeLevel": "kecamatan",
                "parentCode": "1206",
                "parentName": "Kecamatan Balige, Kab. Toba",
            },
        )
        self.assertEqual(body["hazards"], ["flood", "landslide"])
        self.assertEqual(body["dataStatus"], "live")
        self.assertEqual(body["riskFacts"][0]["score"], 9.66)
        self.assertEqual(body["riskFacts"][1]["score"], 16.58)
        self.assertIn("9.66/100", body["answer"])
        self.assertIn("16.58/100", body["answer"])
        self.assertIn("bukan pengukuran khusus kecamatan", body["answer"])
        self.assertIn("bukan persentase peluang kejadian", body["answer"])
        self.assertIn("rumah Anda bertingkat dan berbahan kayu", body["answer"])
        self.assertIn("lantai atas hanya bila strukturnya masih kokoh", body["answer"])
        self.assertIn("jangan berjalan atau menerobos arus air banjir", body["answer"].casefold())
        self.assertIn("MCB atau sekering hanya jika panel dan jalan menuju panel masih kering", body["answer"])
        self.assertIn("jangan menunggu aplikasi", body["answer"].casefold())
        self.assertIn("Setelah bencana - Panduan Menghadapi Banjir", body["answer"])
        self.assertIn("jangan masuk jika air masih menggenang", body["answer"])
        self.assertEqual(body["chartData"], [])
        self.assertTrue(any(reference["href"] == "/metode#formula-v1" for reference in body["references"]))
        self.assertNotIn("api_key", body)
        self.assertNotIn("prompt", body)

    async def test_validated_gemini_answer_keeps_data_and_safe_guidance(self):
        self.generator_mock.return_value = (
            "Untuk Balige (Kab. Toba), skor indeks banjir 9.66/100 (Rendah) dan "
            "tanah longsor 16.58/100 (Rendah). Skor adalah indeks kewaspadaan, bukan peluang kejadian.",
            "gemini",
        )
        with (
            patch("app.main.repository.list_risks", return_value=risk_rows()),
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
                },
            )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["answerSource"], "gemini")
        self.assertIn("9.66/100", body["answer"])
        self.assertIn("16.58/100", body["answer"])
        self.assertIn("rumah Anda bertingkat dan berbahan kayu", body["answer"])
        self.assertIn("Setelah bencana", body["answer"])
        self.assertTrue(body["answer"].endswith(FINAL_DISCLAIMER))

    async def test_free_conversation_uses_intent_history_region_and_personal_context(self):
        questions = (
            "apa saja kejadian yg bisa menaikkan resiko banjir di sibolga",
            "Apa arti istilah banjir bandang?",
            "Apa saja yang perlu disiapkan di tas darurat?",
            "terus saya harus apa?",
            "bagaimana kondisi Sibolga sekarang?",
        )
        conversation_history = [
            {
                "role": "user",
                "content": (
                    "Saya tinggal di Sibolga, di rumah 2 lantai berbahan kayu. "
                    "Apa pemicu banjir di sana?"
                ),
            },
            {
                "role": "assistant",
                "content": "Saya bisa menjelaskan pemicu umum dan kondisi setempat.",
            },
        ]
        generated = (
            "Secara umum, hujan deras dan saluran tersumbat dapat menjadi pemicu banjir, "
            "tetapi penjelasan ini bukan kondisi terverifikasi di lokasi."
        )
        calls = []

        def capture_generate(**kwargs):
            calls.append(kwargs)
            return generated, "gemini"

        self.generator_mock.side_effect = capture_generate
        rows = risk_rows("1271", "Kota Sibolga")
        for index, row in enumerate(rows):
            row["hazard_type"] = ("flood", "landslide")[index % 2]
            row["score"] = (12.5, 8.25)[index % 2]
        with (
            patch("app.main.repository.list_risks", return_value=rows),
            patch("app.main.assistant_rate_limiter", AssistantRateLimiter()),
        ):
            for index, question in enumerate(questions):
                response = await self.client.post(
                    "/assistant/chat",
                    json={
                        "question": question,
                        "history": conversation_history if index == 3 else [],
                    },
                )
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["answerSource"], "gemini")
                self.assertNotIn("Ringkasan kondisi SiagaSumut", response.json()["answer"])

        self.assertEqual([call["question"] for call in calls], list(questions))
        self.assertEqual(calls[0]["selected_region"]["region_code"], "1271")
        self.assertFalse(calls[0]["risk_facts_required"])
        self.assertFalse(calls[1]["risk_facts_required"])
        self.assertTrue(calls[2]["safety_guidance"])
        self.assertEqual(calls[3]["selected_region"]["region_code"], "1271")
        self.assertEqual(calls[3]["history"], conversation_history)
        self.assertEqual(calls[3]["personal_context"]["floor_count"], 2)
        self.assertEqual(calls[3]["personal_context"]["building_material"], "kayu")
        self.assertIn("rumah Anda bertingkat dan berbahan kayu", calls[3]["safety_guidance"])
        self.assertTrue(calls[4]["risk_facts_required"])
        self.assertEqual(calls[4]["risk_facts"][0]["region_name"], "Kota Sibolga")

    async def test_taput_percentage_question_uses_flood_fact_and_explains_score_scale(self):
        generated = (
            "Untuk Kab. Tapanuli Utara, indeks banjir adalah 9.66/100 (level Rendah). "
            "Skor ini indeks kewaspadaan, bukan persentase peluang kejadian."
        )
        self.generator_mock.return_value = (generated, "gemini")
        rows = risk_rows("1205", "Kab. Tapanuli Utara")
        with (
            patch("app.main.repository.list_risks", return_value=rows),
            patch("app.main.assistant_rate_limiter", AssistantRateLimiter()),
        ):
            response = await self.client.post(
                "/assistant/chat",
                json={
                    "question": (
                        "berapa kemungkinan banjir di taput saat ini, dalam bentuk presentase"
                    ),
                },
            )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["answerSource"], "gemini")
        self.assertEqual(body["region"]["code"], "1205")
        self.assertEqual([fact["hazardType"] for fact in body["riskFacts"]], ["flood"])
        self.assertIn("bukan persentase peluang kejadian", body["answer"])
        self.assertNotIn("Ringkasan Fakta Risiko", body["answer"])
        self.assertTrue(self.generator_mock.call_args.kwargs["risk_facts_required"])

    async def test_region_dependent_question_without_location_asks_for_clarification(self):
        response = await self.client.post(
            "/assistant/chat",
            json={"question": "Berapa kemungkinan banjir saat ini?"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "clarification")
        self.assertIn("Kabupaten/kota mana", response.json()["answer"])
        self.generator_mock.assert_not_called()

    async def test_all_region_rainfall_query_ranks_backend_data_for_all_33_regions(self):
        all_regions = [
            {"code": str(1200 + index), "name": f"Kab. Wilayah {index:02d}"}
            for index in range(1, 34)
        ]
        rows = []
        for index, region in enumerate(all_regions, start=1):
            region_rows = risk_rows(region["code"], region["name"])
            for row in region_rows:
                row["score"] = float(index + (10 if row["hazard_type"] == "flood" else 20))
                row["rainfall_3d_mm"] = float(index * 2)
                row["rainfall_7d_mm"] = float(index * 5)
                rows.append(row)
        answer = (
            "Data yang tersedia berupa akumulasi prakiraan hujan. Data ini tidak bisa membuktikan "
            "hujan turun berturut-turut atau sedang berlangsung; tabel membandingkan wilayah teratas."
        )
        calls = []

        def capture_generate(**kwargs):
            calls.append(kwargs)
            return answer, "gemini"

        self.generator_mock.side_effect = capture_generate
        with (
            patch("app.main.repository.list_regions", return_value=all_regions),
            patch("app.main.repository.list_risks", return_value=rows),
            patch("app.main.assistant_rate_limiter", AssistantRateLimiter()),
        ):
            response = await self.client.post(
                "/assistant/chat",
                json={
                    "question": (
                        "apa daerah yg sedang hujan 3 hari berturut turut sampai sekarang??"
                    ),
                },
            )

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["answerSource"], "gemini")
        self.assertEqual(body["dataStatus"], "live")
        self.assertEqual(len(body["regionRanking"]), 5)
        self.assertEqual(body["regionRanking"][0]["regionCode"], "1233")
        self.assertEqual(body["regionRanking"][0]["rainfall3dMm"], 66.0)
        self.assertEqual(body["regionRanking"][0]["rainfall7dMm"], 165.0)
        self.assertEqual(body["regionRanking"][0]["floodScore"], 43.0)
        self.assertEqual(body["regionRanking"][0]["landslideScore"], 53.0)
        self.assertEqual(len(calls[0]["risk_facts"]), 66)
        self.assertTrue(calls[0]["all_regions_weather"])
        self.assertFalse(calls[0]["risk_facts_required"])
        self.assertEqual(
            calls[0]["required_regions"],
            [row["regionName"] for row in body["regionRanking"][:3]],
        )
        self.assertNotIn("Ringkasan Fakta Risiko", body["answer"])

    async def test_history_question_sends_backend_dibi_records_to_gemini_context(self):
        response_text = (
            "Catatan DIBI membantu melihat laporan terdahulu, tetapi tidak membuktikan "
            "bahwa kejadian sedang berlangsung sekarang."
        )
        history_data = {
            "region_code": "1271",
            "region_name": "Kota Sibolga",
            "source": "DIBI",
            "record_count": 1,
            "events": [{"year": 2024, "hazard_type": "flood"}],
            "limitations": ["Catatan historis bukan pemantauan langsung."],
        }
        self.generator_mock.return_value = (response_text, "gemini")
        with (
            patch("app.main.repository.list_risks", return_value=risk_rows("1271", "Kota Sibolga")),
            patch("app.main.repository.get_region_history", return_value=history_data),
            patch("app.main.assistant_rate_limiter", AssistantRateLimiter()),
        ):
            response = await self.client.post(
                "/assistant/chat",
                json={
                    "question": "Apa riwayat banjir di Sibolga?",
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["answerSource"], "gemini")
        self.assertEqual(
            self.generator_mock.call_args.kwargs["region_history"],
            history_data,
        )

    async def test_oversized_question_gets_polite_structured_reply(self):
        response = await self.client.post(
            "/assistant/chat",
            json={"question": "Toba " * 250},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "too_long")
        self.assertIn("maksimal 1000 karakter", response.json()["answer"])

    async def test_oversized_emergency_question_still_obeys_question_limit(self):
        response = await self.client.post(
            "/assistant/chat",
            json={"question": "Air naik cepat dan saya terjebak banjir " * 30},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "too_long")

    async def test_rate_limit_returns_polite_message_and_retry_after(self):
        limiter = AssistantRateLimiter(limit=1, window_seconds=60)
        with (
            patch("app.main.assistant_rate_limiter", limiter),
            patch("app.main.repository.list_risks", return_value=risk_rows()),
        ):
            first = await self.client.post(
                "/assistant/chat",
                json={"question": "Apa kondisi Toba?"},
            )
            second = await self.client.post(
                "/assistant/chat",
                json={"question": "Apa risiko banjir?"},
            )

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 429)
        self.assertEqual(second.headers["retry-after"], "60")
        self.assertEqual(second.json()["status"], "rate_limited")
        self.assertIn("Tunggu sebentar", second.json()["answer"])

    async def test_unavailable_boundary_source_does_not_expose_internal_errors(self):
        with patch(
            "app.main.resolve_location",
            side_effect=ValueError("internal backend detail"),
        ):
            response = await self.client.post(
                "/assistant/chat",
                json={"question": "Kondisi Toba?"},
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "clarification")
        self.assertNotIn("internal backend detail", response.text)


if __name__ == "__main__":
    unittest.main()
