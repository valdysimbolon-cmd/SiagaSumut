import json
import tempfile
import threading
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

import httpx

from app.config import Settings
from app.explanation import ExplanationGenerator, _gemini_request, build_template, validate_output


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


def make_settings(provider="none", key=None, min_interval=0.0, model="test-model"):
    return Settings(
        supabase_url=None,
        supabase_anon_key=None,
        supabase_service_role_key=None,
        cors_origins=("http://localhost:5173",),
        llm_provider=provider,
        llm_api_key=key,
        llm_model=model,
        llm_timeout_seconds=12,
        llm_min_interval_seconds=min_interval,
        llm_explanations_enabled=True,
    )


def valid_output():
    return (
        "Kota Medan berstatus Tinggi dengan indeks 54.2/100 "
        "pada 2026-12-20 untuk banjir. Faktor utama adalah hujan "
        "hari target 54.2 mm. Ini estimasi formula, bukan peringatan resmi."
    )


class ExplanationTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.cache_path = Path(self.temporary_directory.name) / "llm-cache.json"

    def tearDown(self):
        self.temporary_directory.cleanup()

    def generator(self, provider="none", max_calls=None, min_interval=0.0):
        return ExplanationGenerator(
            make_settings(provider, "test-key" if provider != "none" else None, min_interval),
            max_calls=max_calls,
            cache_path=self.cache_path,
        )

    def test_template_preserves_facts_for_flood_and_landslide(self):
        for hazard in ("flood", "landslide"):
            explanation = build_template(make_facts(hazard))
            self.assertIn("Kota Medan", explanation)
            self.assertIn("54.2/100", explanation)
            self.assertIn("bukan probabilitas terkalibrasi", explanation)

    def test_validator_accepts_structured_output_and_rejects_certainty(self):
        facts = make_facts()
        valid = valid_output()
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
            "Kota Medan berstatus Tinggi dengan indeks 54.2/100 pada 2026-12-21 untuk banjir. "
            "Faktor utama adalah hujan hari target 54.2 mm. Ini bukan peringatan resmi.",
            "Kota Medan berstatus Tinggi dengan indeks 54.2/100 pada 2026-12-20 untuk tanah longsor. "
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

    def test_none_provider_returns_template_without_provider_calls(self):
        generator = self.generator()
        explanation, source = generator.generate(make_facts())
        self.assertEqual(source, "template")
        self.assertIn("Kota Medan", explanation)
        self.assertEqual(generator.stats()["calls"], 0)
        self.assertEqual(generator.stats()["templateOnly"], 1)

    def test_provider_failure_uses_template_and_counts_fallback(self):
        generator = self.generator("groq")
        with patch("app.explanation._groq_request", side_effect=httpx.RequestError("offline")):
            explanation, source = generator.generate(make_facts())
        self.assertEqual(source, "template")
        self.assertIn("estimasi formula", explanation)
        self.assertEqual(generator.stats()["calls"], 1)
        self.assertEqual(generator.stats()["fallbacks"], 1)

    def test_timeout_and_http_429_use_template_fallback(self):
        failures = (
            httpx.TimeoutException("provider timeout"),
            httpx.HTTPStatusError(
                "provider rate limit",
                request=httpx.Request("POST", "https://provider.example"),
                response=httpx.Response(429),
            ),
        )
        for failure in failures:
            with self.subTest(failure=type(failure).__name__):
                generator = self.generator("groq")
                with patch("app.explanation._groq_request", side_effect=failure):
                    explanation, source = generator.generate(make_facts())
                self.assertEqual(source, "template")
                self.assertIn("bukan probabilitas terkalibrasi", explanation)
                self.assertEqual(generator.stats()["fallbacks"], 1)

    def test_invalid_provider_output_is_counted_as_validator_rejection(self):
        generator = self.generator("groq")
        with patch("app.explanation._groq_request", return_value="Kota Medan pasti aman."):
            generator.generate(make_facts())
        self.assertEqual(generator.stats()["validatorRejections"], 1)
        self.assertEqual(generator.stats()["fallbacks"], 1)

    def test_cache_survives_new_generator_and_changes_for_new_facts_or_model(self):
        with patch("app.explanation._groq_request", return_value=valid_output()) as request:
            first = self.generator("groq")
            first.generate(make_facts())
            first.save_cache()

            restarted = self.generator("groq")
            _, source = restarted.generate(make_facts())
            self.assertEqual(source, "groq-llm")
            self.assertEqual(restarted.stats()["cacheHits"], 1)
            self.assertEqual(request.call_count, 1)

            changed_facts = {**make_facts(), "rainfall_mm": 63.0}
            restarted.generate(changed_facts)
            restarted.save_cache()
            changed_model = ExplanationGenerator(
                make_settings("groq", "test-key", model="other-model"),
                cache_path=self.cache_path,
            )
            changed_model.generate(make_facts())
            changed_model.save_cache()

        self.assertEqual(request.call_count, 3)
        saved = json.loads(self.cache_path.read_text(encoding="utf-8"))
        self.assertEqual(saved["schemaVersion"], 1)
        self.assertEqual(len(saved["entries"]), 3)

    def test_cached_text_is_revalidated_before_reuse(self):
        with patch("app.explanation._groq_request", return_value=valid_output()):
            generator = self.generator("groq")
            generator.generate(make_facts())
            generator.save_cache()

        payload = json.loads(self.cache_path.read_text(encoding="utf-8"))
        entry = next(iter(payload["entries"].values()))
        entry["explanation"] = "Kota Medan pasti aman."
        self.cache_path.write_text(json.dumps(payload), encoding="utf-8")

        with patch("app.explanation._groq_request", return_value=valid_output()) as request:
            restarted = self.generator("groq")
            _, source = restarted.generate(make_facts())

        self.assertEqual(source, "groq-llm")
        self.assertEqual(restarted.stats()["validatorRejections"], 1)
        self.assertEqual(request.call_count, 1)

    def test_limited_test_mode_makes_at_most_three_provider_calls(self):
        generator = self.generator("groq", max_calls=3)
        with patch("app.explanation._groq_request", return_value="invalid"):
            for index in range(4):
                facts = {
                    **make_facts(),
                    "forecast_date": f"2026-12-{20 + index:02d}",
                }
                generator.generate(facts)
        stats = generator.stats()
        self.assertEqual(stats["calls"], 3)
        self.assertEqual(stats["limited"], 1)
        self.assertEqual(stats["fallbacks"], 4)

    def test_calls_are_spaced_and_serialized(self):
        generator = self.generator("groq", min_interval=0.02)
        call_times = []
        active_calls = 0
        max_active_calls = 0
        active_lock = threading.Lock()

        def fake_request(prompt, settings):
            nonlocal active_calls, max_active_calls
            with active_lock:
                active_calls += 1
                max_active_calls = max(max_active_calls, active_calls)
            call_times.append(time.monotonic())
            time.sleep(0.01)
            with active_lock:
                active_calls -= 1
            return "invalid"

        with patch("app.explanation._groq_request", side_effect=fake_request):
            facts = [
                {**make_facts(), "rainfall_mm": float(55 + index)}
                for index in range(2)
            ]
            with ThreadPoolExecutor(max_workers=2) as executor:
                list(executor.map(generator.generate, facts))

        self.assertEqual(generator.stats()["calls"], 2)
        self.assertEqual(max_active_calls, 1)
        self.assertGreaterEqual(call_times[1] - call_times[0], 0.015)


class ExplanationSecurityTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.cache_path = Path(self.temporary_directory.name) / "llm-cache.json"

    def tearDown(self):
        self.temporary_directory.cleanup()

    def test_gemini_key_sent_as_header_never_in_url(self):
        settings = make_settings("gemini", "secret-test-key", model="gemini-test")
        captured = {}

        def fake_post(url, **kwargs):
            captured["url"] = url
            captured.update(kwargs)
            return httpx.Response(
                200,
                json={"candidates": [{"content": {"parts": [{"text": valid_output()}]}}]},
                request=httpx.Request("POST", url),
            )

        with patch("app.explanation.httpx.post", side_effect=fake_post):
            output = _gemini_request("prompt", settings)

        self.assertEqual(output, valid_output())
        self.assertNotIn("secret-test-key", captured["url"])
        self.assertNotIn("key=", captured["url"])
        self.assertNotIn("params", captured)
        self.assertEqual(captured["headers"]["x-goog-api-key"], "secret-test-key")

    def test_429_log_has_no_key_and_stops_further_calls(self):
        generator = ExplanationGenerator(
            make_settings("gemini", "secret-test-key", model="gemini-test"),
            cache_path=self.cache_path,
        )
        failure = httpx.HTTPStatusError(
            "Client error 429 for url 'https://generativelanguage.googleapis.com"
            "/v1beta/models/gemini-test:generateContent?key=secret-test-key'",
            request=httpx.Request("POST", "https://provider.example"),
            response=httpx.Response(429),
        )
        with patch("app.explanation._gemini_request", side_effect=failure) as request:
            with self.assertLogs("app.explanation", level="WARNING") as logs:
                _, first_source = generator.generate(make_facts())
                _, second_source = generator.generate(
                    {**make_facts(), "rainfall_mm": 63.0}
                )

        joined = "\n".join(logs.output)
        self.assertNotIn("secret-test-key", joined)
        self.assertNotIn("key=", joined)
        self.assertIn("429", joined)
        self.assertEqual((first_source, second_source), ("template", "template"))
        self.assertEqual(request.call_count, 1)
        self.assertEqual(generator.stats()["providerDisabled"], 1)

    def test_explanations_disabled_by_default_make_no_calls(self):
        settings = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            cors_origins=("http://localhost:5173",),
            llm_provider="gemini",
            llm_api_key="secret-test-key",
            llm_model="gemini-test",
        )
        self.assertFalse(settings.llm_explanations_enabled)
        generator = ExplanationGenerator(settings, cache_path=self.cache_path)
        with patch("app.explanation._gemini_request") as request:
            _, source = generator.generate(make_facts())
        self.assertEqual(source, "template")
        self.assertEqual(request.call_count, 0)
        self.assertEqual(generator.stats()["templateOnly"], 1)


if __name__ == "__main__":
    unittest.main()
