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
    def test_gemini_default_uses_a_model_available_to_the_configured_api(self):
        environment = {
            "LLM_PROVIDER": "gemini",
            "GEMINI_API_KEY": "test-key",
            "CORS_ORIGINS": "http://localhost:5173",
        }
        with patch.dict(os.environ, environment, clear=True):
            settings = Settings.from_environment()

        self.assertEqual(settings.llm_model, "gemini-flash-latest")

    def test_retired_gemini_2_flash_setting_is_upgraded_without_editing_env(self):
        environment = {
            "LLM_PROVIDER": "gemini",
            "GEMINI_API_KEY": "test-key",
            "LLM_MODEL": "gemini-2.0-flash",
            "CORS_ORIGINS": "http://localhost:5173",
        }
        with patch.dict(os.environ, environment, clear=True):
            settings = Settings.from_environment()

        self.assertEqual(settings.llm_model, "gemini-flash-latest")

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

    def test_groq_key_is_available_for_gemini_provider_fallback(self):
        environment = {
            "LLM_PROVIDER": "gemini",
            "GEMINI_API_KEY": "test-gemini-key",
            "GROQ_API_KEY": "test-groq-key",
            "CORS_ORIGINS": "http://localhost:5173",
        }
        with patch.dict(os.environ, environment, clear=True):
            settings = Settings.from_environment()

        self.assertEqual(settings.llm_provider, "gemini")
        self.assertEqual(settings.groq_api_key, "test-groq-key")

    def test_rejects_call_interval_over_sixty_seconds(self):
        with patch.dict(
            os.environ,
            {"LLM_MIN_INTERVAL_SECONDS": "61"},
            clear=True,
        ):
            with self.assertRaisesRegex(ValueError, "between 0 and 60"):
                Settings.from_environment()


class NotificationSettingsTests(unittest.TestCase):
    def test_reads_official_channel_configuration_and_rate_limit(self):
        environment = {
            "CORS_ORIGINS": "http://localhost:5173",
            "NOTIFICATION_APP_URL": "https://siagasumut.example",
            "TELEGRAM_BOT_TOKEN": "test-token",
            "TELEGRAM_BOT_USERNAME": "@siagasumut_bot",
            "TELEGRAM_WEBHOOK_SECRET": "webhook-secret",
            "NOTIFICATION_MIN_INTERVAL_SECONDS": "2",
        }
        with patch.dict(os.environ, environment, clear=True):
            settings = Settings.from_environment()

        self.assertEqual(settings.telegram_bot_token, "test-token")
        self.assertEqual(settings.telegram_bot_username, "siagasumut_bot")
        self.assertEqual(settings.notification_min_interval_seconds, 2)
        self.assertFalse(settings.notifications_enabled)

    def test_notifications_require_an_explicit_true_feature_switch(self):
        with patch.dict(
            os.environ,
            {
                "CORS_ORIGINS": "http://localhost:5173",
                "NOTIFICATIONS_ENABLED": "true",
            },
            clear=True,
        ):
            settings = Settings.from_environment()
        self.assertTrue(settings.notifications_enabled)

    def test_rejects_non_https_public_notification_site(self):
        with patch.dict(
            os.environ,
            {
                "CORS_ORIGINS": "http://localhost:5173",
                "NOTIFICATION_APP_URL": "http://siagasumut.example",
            },
            clear=True,
        ):
            with self.assertRaisesRegex(ValueError, "must use HTTPS"):
                Settings.from_environment()

    def test_rejects_notification_rate_limit_over_sixty_seconds(self):
        with patch.dict(
            os.environ,
            {
                "CORS_ORIGINS": "http://localhost:5173",
                "NOTIFICATION_MIN_INTERVAL_SECONDS": "61",
            },
            clear=True,
        ):
            with self.assertRaisesRegex(ValueError, "between 0.1 and 60"):
                Settings.from_environment()
