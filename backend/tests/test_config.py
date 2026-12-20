import os
import unittest
from unittest.mock import patch

from app.config import Settings


class SupabaseSettingsTests(unittest.TestCase):
    def test_publishable_key_cannot_be_configured_as_the_server_write_key(self):
        environment = {
            "SUPABASE_URL": "https://example.supabase.co",
            "SUPABASE_ANON_KEY": "sb_publishable_public-key",
            "SUPABASE_SERVICE_ROLE_KEY": "sb_publishable_public-key",
            "CORS_ORIGINS": "http://localhost:5173",
        }
        with patch.dict(os.environ, environment, clear=False):
            with self.assertRaisesRegex(ValueError, "must be a secret key"):
                Settings.from_environment()


class LlmSettingsTests(unittest.TestCase):
    def test_provider_uses_provider_key_default_model_and_call_spacing(self):
        environment = {
            "LLM_PROVIDER": "groq",
            "GROQ_API_KEY": "test-key",
            "LLM_MODEL": "",
            "LLM_MIN_INTERVAL_SECONDS": "2",
        }
        with patch.dict(os.environ, environment, clear=True):
            settings = Settings.from_environment()

        self.assertEqual(settings.llm_provider, "groq")
        self.assertEqual(settings.llm_api_key, "test-key")
        self.assertEqual(settings.llm_model, "llama-3.3-70b-versatile")
        self.assertEqual(settings.llm_min_interval_seconds, 2)

    def test_rejects_call_interval_over_sixty_seconds(self):
        with patch.dict(
            os.environ,
            {"LLM_MIN_INTERVAL_SECONDS": "61"},
            clear=True,
        ):
            with self.assertRaisesRegex(ValueError, "between 0 and 60"):
                Settings.from_environment()
