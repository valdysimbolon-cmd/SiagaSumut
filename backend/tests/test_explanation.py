import os
import unittest
from unittest.mock import patch

import httpx

from app.config import Settings
from app.explanation import (
    _cached_explanation,
    build_template,
    generate_explanation,
    validate_output,
)


def make_facts(hazard="flood"):
    return {
        "region_name": "Kota Medan",
        "forecast_date": "2026-12-20",
        "hazard_type": hazard,
        "score": 54.2,
        "level": "Tinggi",
        "rainfall_mm": 54.2,
        "rainfall_3d_mm": 81.0,
        "rainfall_7d_mm": 120.0,
        "main_factors": ["Hujan hari target 54.2 mm"],
        "actions": ["Ikuti informasi resmi BMKG, BNPB, dan BPBD setempat."],
    }


def make_settings(provider="none", key=None):
    return Settings(
        supabase_url=None,
        supabase_anon_key=None,
        supabase_service_role_key=None,
        admin_refresh_token=None,
        cors_origins=("http://localhost:5173",),
        llm_provider=provider,
        llm_api_key=key,
        llm_model="test-model",
        llm_timeout_seconds=12,
    )


class ExplanationTests(unittest.TestCase):
    def setUp(self):
        _cached_explanation.cache_clear()

    def test_template_preserves_facts_for_flood_and_landslide(self):
        for hazard in ("flood", "landslide"):
            explanation = build_template(make_facts(hazard))
            self.assertIn("Kota Medan", explanation)
            self.assertIn("54.2/100", explanation)
            self.assertIn("bukan probabilitas terkalibrasi", explanation)

    def test_validator_accepts_structured_output_and_rejects_certainty(self):
        facts = make_facts()
        valid = (
            "Kota Medan berstatus Tinggi dengan indeks 54.2/100 pada 2026-12-20 untuk banjir. "
            "Faktor utama adalah hujan hari target 54.2 mm. "
            "Ini adalah estimasi formula, bukan peringatan resmi."
        )
        self.assertEqual(validate_output(valid, facts), valid)
        unsafe = (
            "Kota Medan pasti tinggi dengan indeks 54.2/100 pada 2026-12-20. "
            "Banjir pasti terjadi dan segera evakuasi sekarang."
        )
        with self.assertRaises(ValueError):
            validate_output(unsafe, facts)

    def test_validator_rejects_ungrounded_number_region_level_and_advice(self):
        facts = make_facts()
        invalid_outputs = [
            "Kota Binjai berstatus Tinggi dengan indeks 54.2/100 pada 2026-12-20 untuk banjir. "
            "Faktor utama adalah hujan hari target 54.2 mm. Ini bukan peringatan resmi.",
            "Kota Medan berstatus Sedang dengan indeks 54.2/100 pada 2026-12-20 untuk banjir. "
            "Faktor utama adalah hujan hari target 54.2 mm. Ini bukan peringatan resmi.",
            "Kota Medan berstatus Tinggi dengan indeks 54.2/100 pada 2026-12-20 untuk banjir. "
            "Curah hujan akan mencapai 200 mm. Ini bukan peringatan resmi.",
            "Kota Medan berstatus Tinggi dengan indeks 54.2/100 pada 2026-12-20 untuk banjir. "
            "Segera evakuasi ke tempat aman. Ini bukan peringatan resmi.",
            "Kota Medan berstatus Tinggi dengan indeks 54.2/100 pada 2026-12-20 untuk banjir. "
            "Warga diimbau mengungsi ke tempat aman. Ini bukan peringatan resmi.",
        ]
        for output in invalid_outputs:
            with self.subTest(output=output), self.assertRaises(ValueError):
                validate_output(output, facts)

    def test_none_provider_always_returns_template(self):
        explanation, source = generate_explanation(make_facts(), make_settings())
        self.assertEqual(source, "template")
        self.assertIn("Kota Medan", explanation)

    def test_groq_failure_returns_template_fallback(self):
        with (
            patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}),
            patch("app.explanation.httpx.post", side_effect=httpx.RequestError("offline")),
        ):
            explanation, source = generate_explanation(
                make_facts(),
                make_settings("groq", "test-key"),
            )
        self.assertEqual(source, "template")
        self.assertIn("estimasi formula", explanation)

    def test_groq_output_must_pass_validation(self):
        unsafe_response = httpx.Response(
            200,
            json={"choices": [{"message": {"content": "Kota Medan pasti banjir terjadi. Banjir akan terjadi pasti."}}]},
            request=httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions"),
        )
        with (
            patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}),
            patch("app.explanation.httpx.post", return_value=unsafe_response),
        ):
            explanation, source = generate_explanation(
                make_facts(),
                make_settings("groq", "test-key"),
            )
        self.assertEqual(source, "template")
        self.assertIn("Kota Medan", explanation)

    def test_cache_reuses_matching_facts_and_refreshes_when_rain_changes(self):
        response = httpx.Response(
            200,
            json={
                "choices": [{
                    "message": {
                        "content": (
                            "Kota Medan berstatus Tinggi dengan indeks 54.2/100 "
                            "pada 2026-12-20 untuk banjir. Faktor utama adalah hujan "
                            "hari target 54.2 mm. Ini estimasi formula, bukan peringatan resmi."
                        )
                    }
                }]
            },
            request=httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions"),
        )
        with (
            patch.dict(os.environ, {"GROQ_API_KEY": "test-key"}),
            patch("app.explanation.httpx.post", return_value=response) as post,
        ):
            facts = make_facts()
            generate_explanation(facts, make_settings("groq", "test-key"))
            generate_explanation(facts, make_settings("groq", "test-key"))
            changed_facts = {**facts, "rainfall_mm": 63.0}
            generate_explanation(changed_facts, make_settings("groq", "test-key"))

        self.assertEqual(post.call_count, 2)


if __name__ == "__main__":
    unittest.main()
