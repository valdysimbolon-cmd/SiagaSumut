import json
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

import httpx

from app.chatbot_llm import (
    ChatbotAnswerGenerator,
    FINAL_DISCLAIMER,
    compose_generated_answer,
    validate_conversation_response,
    validate_summary,
)
from app.config import Settings


def settings(*, groq_api_key=None):
    return Settings(
        supabase_url=None,
        supabase_anon_key=None,
        supabase_service_role_key=None,
        admin_refresh_token=None,
        cors_origins=(),
        llm_provider="gemini",
        llm_api_key="gemini-secret-test",
        groq_api_key=groq_api_key,
        llm_model="gemini-3.8-flash",
        llm_timeout_seconds=1,
        llm_min_interval_seconds=0,
    )


def risk_facts():
    common = {
        "region_code": "1206",
        "region_name": "Kab. Toba",
        "administrative_scope": "Balige (Kab. Toba, level kabupaten/kota)",
        "forecast_date": "2026-12-24",
        "rainfall_mm": 2.0,
        "rainfall_3d_mm": 20.0,
        "rainfall_7d_mm": 60.4,
        "main_factors": ["Akumulasi hujan 3 hari 20.0 mm"],
        "weather_source": "Open-Meteo Forecast API",
        "data_status": "live",
        "generated_at": datetime(2026, 12, 24, 6, 35, tzinfo=timezone.utc),
    }
    return [
        {
            **common,
            "hazard_type": "flood",
            "score": 9.66,
            "level": "Rendah",
        },
        {
            **common,
            "hazard_type": "landslide",
            "score": 16.58,
            "level": "Rendah",
        },
    ]


def valid_answer():
    return (
        "Untuk Balige, data SiagaSumut merujuk pada Kab. Toba dan tersedia pada cakupan kabupaten/kota, "
        "bukan pengukuran khusus kecamatan atau desa. "
        "Pada 2026-12-24, indeks banjir di Kab. Toba adalah 9.66/100 berlevel Rendah, sedangkan "
        "indeks tanah longsor adalah 16.58/100 berlevel Rendah. Curah hujan 1, 3, dan 7 hari tercatat "
        "2.0, 20.0, dan 60.4 mm; faktor utama adalah Akumulasi hujan 3 hari 20.0 mm. "
        "Data berstatus Live, diperbarui 24 Desember 2026 pukul 13:35 WIB, dari Open-Meteo Forecast API. "
        "Skor adalah indeks kewaspadaan formula-v1, bukan probabilitas kejadian dan bukan peringatan resmi. "
        "Untuk peringatan dan arahan saat darurat, ikuti informasi BMKG, BNPB, dan BPBD setempat."
    )


class AssistantSummaryValidationTests(unittest.TestCase):
    def test_accepts_complete_grounded_summary(self):
        result = validate_summary(
            valid_answer(),
            required_regions=["Kab. Toba", "Balige"],
            allowed_hazards=["flood", "landslide"],
            risk_facts=risk_facts(),
            county_scope_required=True,
        )

        self.assertEqual(result, valid_answer())

    def test_rejects_unverified_numbers_regions_levels_and_certainty(self):
        invalid_answers = (
            valid_answer().replace("9.66/100", "99.66/100"),
            valid_answer().replace("Kab. Toba", "Kota Medan"),
            valid_answer().replace("berlevel Rendah", "berlevel Tinggi", 1),
            valid_answer().replace(
                "Skor adalah indeks kewaspadaan",
                "Banjir pasti terjadi. Skor adalah indeks kewaspadaan",
            ),
        )
        for answer in invalid_answers:
            with self.subTest(answer=answer):
                self.assertIsNone(validate_summary(
                    answer,
                    required_regions=["Kab. Toba", "Balige"],
                    allowed_hazards=["flood", "landslide"],
                    risk_facts=risk_facts(),
                    county_scope_required=True,
                ))

    def test_rejects_missing_hazard_and_missing_required_place(self):
        missing_landslide = valid_answer().replace(
            "sedangkan indeks tanah longsor adalah 16.58/100 berlevel Rendah. ",
            "",
        )
        missing_balige = valid_answer().replace("Untuk Balige, ", "Untuk wilayah ini, ")

        for answer in (missing_landslide, missing_balige):
            with self.subTest(answer=answer):
                self.assertIsNone(validate_summary(
                    answer,
                    required_regions=["Kab. Toba", "Balige"],
                    allowed_hazards=["flood", "landslide"],
                    risk_facts=risk_facts(),
                    county_scope_required=True,
                ))

    def test_generated_answer_keeps_deterministic_table_and_guidance(self):
        template = (
            "Template data\n\nRincian terstruktur:\n| Tanggal | Skor |\n| --- | ---: |\n"
            "| 2026-12-24 | 9.66 |\n\nSkor adalah template disclaimer."
        )
        result = compose_generated_answer(
            valid_answer(),
            template,
            safety_guidance="Saat bencana - jangan menerobos arus.",
            include_table=True,
            explain_levels=["Rendah"],
        )

        self.assertIn("| 2026-12-24 | 9.66 |", result)
        self.assertIn("jangan menerobos arus", result)
        self.assertIn("Rendah berarti kategori indeks kewaspadaan rendah", result)
        self.assertTrue(result.endswith(FINAL_DISCLAIMER))
        self.assertNotIn("Template data", result)


class AssistantProviderFallbackTests(unittest.TestCase):
    def setUp(self):
        self.arguments = {
            "question": "Bagaimana kondisi banjir dan longsor di Balige?",
            "history": [
                {"role": "user", "content": "Saya tinggal di Balige."},
            ],
            "risk_facts": risk_facts(),
            "safety_guidance": "",
            "required_regions": ["Kab. Toba", "Balige"],
            "allowed_hazards": ["flood", "landslide"],
            "county_scope_required": True,
            "selected_region": {
                "region_code": "1206",
                "region_name": "Kab. Toba",
                "matched_place": "Balige",
            },
            "location_candidates": [],
            "personal_context": {"floor_count": 2, "building_material": "kayu"},
            "region_history": None,
            "risk_facts_required": True,
            "all_regions_weather": False,
            "region_ranking": [],
            "table_requested": False,
            "chart_requested": False,
            "data_status": "live",
        }

    @staticmethod
    def conversational_payload(reply):
        return json.dumps({"reply": reply}, ensure_ascii=False)

    @staticmethod
    def gemini_response(text):
        return httpx.Response(
            200,
            json={"candidates": [{"content": {"parts": [{"text": text}]}}]},
        )

    @staticmethod
    def groq_response(text):
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": text}}]},
        )

    @patch("app.chatbot_llm.httpx.post")
    def test_gemini_success_uses_header_and_returns_validated_answer(self, post):
        expected = (
            "Untuk Balige (Kab. Toba), indeks banjir adalah 9.66/100 (level Rendah), "
            "sedangkan indeks tanah longsor adalah 16.58/100 (level Rendah). "
            "Data yang tersedia berskala kabupaten/kota, bukan pengukuran khusus Balige. "
            "Skor merupakan indeks kewaspadaan, bukan persentase peluang kejadian."
        )
        post.return_value = self.gemini_response(self.conversational_payload(expected))
        generator = ChatbotAnswerGenerator(settings())

        answer, source = generator.generate(
            **{
                **self.arguments,
                "safety_guidance": "PRIVATE SAFETY GUIDANCE",
            }
        )

        self.assertEqual((answer, source), (expected, "gemini"))
        kwargs = post.call_args.kwargs
        self.assertEqual(kwargs["headers"]["x-goog-api-key"], "gemini-secret-test")
        self.assertNotIn("key=", post.call_args.args[0])
        request = json.loads(kwargs["json"]["contents"][0]["parts"][0]["text"])
        self.assertEqual(
            request["trusted_safety_guidance"],
            "PRIVATE SAFETY GUIDANCE",
        )
        self.assertEqual(request["history"], self.arguments["history"])
        self.assertEqual(request["selected_region"], self.arguments["selected_region"])
        self.assertTrue(request["risk_facts_required"])
        system_instruction = kwargs["json"]["systemInstruction"]["parts"][0]["text"]
        self.assertIn("bukan persentase peluang", system_instruction)
        self.assertIn("langsung jelaskan maknanya secara sederhana", system_instruction)
        self.assertIn("angka skor persis dalam format N/100", system_instruction)
        self.assertIn("persentasenya tidak dapat diturunkan dari skor", system_instruction)
        self.assertIn(
            "tidak dapat membuktikan hujan turun pada setiap hari berturut-turut",
            system_instruction,
        )
        self.assertIn("bukan pengamatan hujan lampau", system_instruction)
        self.assertEqual(kwargs["json"]["generationConfig"]["responseMimeType"], "application/json")

    @patch("app.chatbot_llm.httpx.post")
    def test_free_response_is_accepted_without_forcing_risk_facts(self, post):
        reply = (
            "Secara umum, hujan deras atau saluran tersumbat dapat memicu banjir; "
            "penjelasan ini bukan kondisi terverifikasi di lokasi."
        )
        post.return_value = self.gemini_response(self.conversational_payload(reply))
        generator = ChatbotAnswerGenerator(settings())
        arguments = {
            **self.arguments,
            "question": "Apa pemicu banjir di Sibolga?",
            "required_regions": ["Kab. Toba"],
            "risk_facts_required": False,
            "county_scope_required": False,
        }

        answer, source = generator.generate(**arguments)

        self.assertEqual(source, "gemini")
        self.assertEqual(answer, reply)

    @patch("app.chatbot_llm.httpx.post")
    def test_conversational_validator_rejects_unverified_numbers_and_levels(self, post):
        invalid_replies = (
            "Risiko banjir di Kab. Toba mencapai 99.0/100, tetapi ini bukan laporan lokal.",
            "Risiko banjir di Kab. Toba berlevel Tinggi berdasarkan kondisi saat ini.",
            "Prakiraan banjir di Kab. Toba berlaku pada 25 Desember 2026.",
            "Prakiraan banjir di Kab. Toba berlaku pada 25/12/2026.",
            "Data hujan banjir di Kab. Toba diperbarui pukul 14:35 WIB.",
            "Data hujan banjir di Kab. Toba diperbarui pukul 14.35 WIB.",
            "Ringkasan Fakta Risiko Wilayah: Skor Banjir: 99.0/100.",
            "Peluang banjir di Kab. Toba adalah 23.08 persen.",
        )
        for reply in invalid_replies:
            with self.subTest(reply=reply):
                result = validate_conversation_response(
                    self.conversational_payload(reply),
                    required_regions=["Kab. Toba", "Balige"],
                    risk_facts=risk_facts(),
                    risk_facts_required=False,
                )
                self.assertIsNone(result)

    def test_conversational_validator_accepts_backend_date_and_update_time(self):
        reply = (
            "Prakiraan banjir di Kab. Toba berlaku pada 24/12/2026 dan data hujan "
            "diperbarui pukul 13:35 WIB."
        )
        result = validate_conversation_response(
            self.conversational_payload(reply),
            required_regions=["Kab. Toba", "Balige"],
            risk_facts=risk_facts(),
            risk_facts_required=False,
        )

        self.assertEqual(result, reply)

    def test_percentage_question_uses_backend_score_and_explains_it_is_not_probability(self):
        reply = (
            "Untuk Balige (Kab. Toba), indeks banjir adalah 9.66/100 (level Rendah). "
            "Skor ini indeks kewaspadaan, bukan persentase peluang kejadian."
        )
        valid = validate_conversation_response(
            self.conversational_payload(reply),
            required_regions=["Kab. Toba", "Balige"],
            risk_facts=[risk_facts()[0]],
            risk_facts_required=True,
        )

        self.assertEqual(valid, reply)

    def test_required_facts_must_be_named_in_natural_answer(self):
        reply = (
            "Untuk Balige (Kab. Toba), indeks banjir adalah 9.66/100 (level Rendah). "
            "Skor ini indeks kewaspadaan, bukan persentase peluang kejadian."
        )
        self.assertIsNone(
            validate_conversation_response(
                self.conversational_payload(reply),
                required_regions=["Kab. Toba", "Balige"],
                risk_facts=risk_facts(),
                risk_facts_required=True,
                county_scope_required=True,
            )
        )

    def test_all_region_rainfall_answer_must_disclose_accumulation_limits_without_numbers(self):
        reply = (
            "Data yang tersedia berupa akumulasi prakiraan hujan. Data ini tidak bisa membuktikan "
            "hujan turun berturut-turut atau sedang berlangsung; tabel membandingkan wilayah teratas."
        )
        self.assertEqual(
            validate_conversation_response(
                self.conversational_payload(reply),
                required_regions=[],
                risk_facts=risk_facts(),
                risk_facts_required=False,
                all_regions_weather=True,
            ),
            reply,
        )
        self.assertIsNone(
            validate_conversation_response(
                self.conversational_payload(reply + " Skor tertinggi 43/100."),
                required_regions=[],
                risk_facts=risk_facts(),
                risk_facts_required=False,
                all_regions_weather=True,
            )
        )

    def test_all_region_validator_allows_only_overlapping_canonical_region_name_matches(self):
        reply = (
            "Data kami tidak dapat membuktikan hujan turun setiap hari berturut-turut atau sedang "
            "berlangsung saat ini. Berdasarkan akumulasi prakiraan, wilayah teratas adalah "
            "Kab. Labuhanbatu, Kota Gunungsitoli, dan Kab. Nias Utara."
        )
        required_regions = [
            "Kab. Labuhanbatu",
            "Kota Gunungsitoli",
            "Kab. Nias Utara",
        ]
        valid = validate_conversation_response(
            self.conversational_payload(reply),
            required_regions=required_regions,
            risk_facts=[],
            risk_facts_required=False,
            all_regions_weather=True,
        )
        unsupported_region = reply.replace(
            "dan Kab. Nias Utara",
            "Kab. Nias dan Kab. Nias Utara",
        )
        invalid = validate_conversation_response(
            self.conversational_payload(unsupported_region),
            required_regions=required_regions,
            risk_facts=[],
            risk_facts_required=False,
            all_regions_weather=True,
        )

        self.assertEqual(valid, reply)
        self.assertIsNone(invalid)

    @patch("app.chatbot_llm.httpx.post")
    def test_provider_failure_falls_back_to_groq_without_logging_secret(self, post):
        post.side_effect = [
            httpx.TimeoutException("gemini-secret-test leaked in exception"),
            self.groq_response(self.conversational_payload(
                "Untuk Balige (Kab. Toba), indeks banjir adalah 9.66/100 (level Rendah), "
                "sedangkan indeks tanah longsor adalah 16.58/100 (level Rendah). "
                "Data yang tersedia berskala kabupaten/kota, bukan pengukuran khusus Balige."
            )),
        ]
        generator = ChatbotAnswerGenerator(settings(groq_api_key="groq-secret-test"))

        with patch("app.chatbot_llm.logger.warning") as warning:
            answer, source = generator.generate(**self.arguments)

        self.assertIn("9.66/100", answer)
        self.assertEqual(source, "groq")
        self.assertEqual(post.call_count, 2)
        self.assertTrue(all(
            "gemini-secret-test" not in repr(call)
            and "groq-secret-test" not in repr(call)
            for call in warning.call_args_list
        ))

    @patch("app.chatbot_llm.httpx.post")
    def test_http_429_and_validator_rejection_fall_back_to_template(self, post):
        post.side_effect = [
            httpx.Response(429, json={"error": {"message": "do not log this body"}}),
            self.gemini_response(
                self.conversational_payload(
                    "Risiko banjir di Kab. Toba level Tinggi, tetapi ini bukan kondisi yang tervalidasi."
                )
            ),
        ]
        generator = ChatbotAnswerGenerator(settings())

        with patch("app.chatbot_llm.logger.warning") as warning:
            answer, source = generator.generate(**self.arguments)

        self.assertIsNone(answer)
        self.assertEqual(source, "template")
        self.assertTrue(all(
            "do not log this body" not in repr(call)
            and "Kab. Toba aman" not in repr(call)
            for call in warning.call_args_list
        ))

    @patch("app.chatbot_llm.httpx.post")
    def test_malformed_provider_response_falls_back_without_leaking_details(self, post):
        post.return_value = httpx.Response(200, json={"candidates": []})
        generator = ChatbotAnswerGenerator(settings())

        with patch("app.chatbot_llm.logger.warning") as warning:
            answer, source = generator.generate(**self.arguments)

        self.assertIsNone(answer)
        self.assertEqual(source, "template")
        self.assertTrue(all("IndexError" in repr(call) for call in warning.call_args_list))


if __name__ == "__main__":
    unittest.main()
