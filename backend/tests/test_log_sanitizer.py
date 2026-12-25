import unittest

import httpx

from app.log_sanitizer import safe_error_summary, sanitize_text


class LogSanitizerTests(unittest.TestCase):
    def test_sanitize_text_redacts_query_bearer_headers_and_known_keys(self):
        text = (
            "POST https://example.test/v1?key=abc123&x=1 "
            "Authorization: Bearer tokenvalue x-goog-api-key: headervalue "
            "plain secretvalue"
        )
        cleaned = sanitize_text(text, secrets=("secretvalue",))
        for leaked in ("abc123", "tokenvalue", "headervalue", "secretvalue"):
            self.assertNotIn(leaked, cleaned)
        self.assertIn("[redacted]", cleaned)

    def test_safe_error_summary_never_includes_http_url(self):
        error = httpx.HTTPStatusError(
            "429 for url 'https://generativelanguage.googleapis.com/v1beta"
            "/models/m:generateContent?key=secret-test-key'",
            request=httpx.Request("POST", "https://provider.example"),
            response=httpx.Response(429),
        )
        summary = safe_error_summary(error, model="m", secrets=("secret-test-key",))
        self.assertEqual(summary, "HTTPStatusError status=429 model=m")
        self.assertNotIn("secret-test-key", summary)


if __name__ == "__main__":
    unittest.main()
