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
