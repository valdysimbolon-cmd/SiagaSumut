import unittest

from app.web_search import search_web

DDG_PAGE = """
<html><body>
<div class="result results_links">
  <a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fbanjir-sibolga&amp;rut=x">
    Banjir <b>Sibolga</b> surut dua hari
  </a>
  <a class="result__snippet" href="#">Air mulai surut &amp; warga kembali.</a>
</div>
<div class="result results_links">
  <a class="result__a" href="https://bnpb.go.id/berita/banjir-sibolga">
    BNPB: penanganan banjir Sibolga
  </a>
  <a class="result__snippet" href="#">Hujan ekstrem memicu luapan sungai.</a>
</div>
<div class="result results_links">
  <a class="result__a" href="javascript:alert(1)">Jahat</a>
  <a class="result__snippet" href="#">x</a>
</div>
</body></html>
"""

BING_RSS = """<?xml version="1.0"?>
<rss><channel>
<item><title>Banjir Taput</title><link>https://bpbd.sumutprov.go.id/banjir</link>
<description>Luapan sungai &lt;b&gt;besar&lt;/b&gt;.</description></item>
</channel></rss>
"""


GNEWS_RSS = """<?xml version="1.0"?>
<rss><channel>
<item>
  <title>Wali Kota Sibolga Tinjau Lokasi Penyebab Banjir - sibolgakota.go.id</title>
  <link>https://news.google.com/rss/articles/ABC</link>
  <pubDate>Sat, 05 Dec 2026 08:51:24 GMT</pubDate>
  <description>&lt;a href="x"&gt;Wali Kota Sibolga Tinjau Lokasi Penyebab Banjir&lt;/a&gt;</description>
  <source url="https://sibolgakota.go.id">sibolgakota.go.id</source>
</item>
<item>
  <title>Banjir Sibolga surut - Contoh News</title>
  <link>https://news.google.com/rss/articles/DEF</link>
  <pubDate>Sun, 06 Dec 2026 01:00:00 GMT</pubDate>
  <description>Genangan surut dua hari.</description>
  <source url="https://contohnews.example">Contoh News</source>
</item>
</channel></rss>
"""


class WebSearchTests(unittest.TestCase):
    def test_google_news_primary_with_publisher_and_official_first(self):
        result = search_web("penyebab banjir Sibolga", fetcher=lambda url: GNEWS_RSS)
        self.assertTrue(result["available"])
        self.assertEqual(result["provider"], "google_news")
        self.assertEqual(result["results"][0]["source_domain"], "sibolgakota.go.id")
        self.assertTrue(result["results"][0]["official_source"])
        self.assertEqual(result["results"][0]["publisher"], "sibolgakota.go.id")
        self.assertIn("2026", result["results"][0]["published_at"])
    def test_duckduckgo_parsed_sanitized_official_first(self):
        result = search_web("banjir sibolga", fetcher=lambda url: DDG_PAGE)
        self.assertTrue(result["available"])
        self.assertEqual(len(result["results"]), 2)
        # Sumber resmi pemerintah didahulukan.
        self.assertEqual(result["results"][0]["source_domain"], "bnpb.go.id")
        self.assertTrue(result["results"][0]["official_source"])
        # Redirect DuckDuckGo dibuka ke URL asli, HTML dibersihkan.
        self.assertEqual(
            result["results"][1]["url"], "https://example.com/banjir-sibolga"
        )
        self.assertEqual(result["results"][1]["title"], "Banjir Sibolga surut dua hari")
        self.assertIn("surut & warga", result["results"][1]["snippet"])

    def test_bing_rss_fallback_when_earlier_providers_fail(self):
        def fetcher(url):
            if "duckduckgo" in url or "news.google" in url:
                raise ConnectionError("down")
            return BING_RSS

        result = search_web("banjir taput", fetcher=fetcher)
        self.assertTrue(result["available"])
        self.assertEqual(result["provider"], "bing")
        self.assertEqual(result["results"][0]["source_domain"], "bpbd.sumutprov.go.id")
        self.assertTrue(result["results"][0]["official_source"])

    def test_all_providers_down_returns_unavailable_not_exception(self):
        def fetcher(url):
            raise TimeoutError("slow")

        result = search_web("banjir", fetcher=fetcher)
        self.assertFalse(result["available"])
        self.assertEqual(result["results"], [])
        self.assertIn("pengetahuan umum", result["note"])


if __name__ == "__main__":
    unittest.main()
