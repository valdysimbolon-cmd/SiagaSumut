import unittest
from datetime import datetime, timezone
from unittest.mock import AsyncMock

from app.config import Settings
from app.reports import ReportError, ReportStore


class ReportStoreTests(unittest.TestCase):
    def setUp(self):
        self.settings = Settings(
            supabase_url="https://example.supabase.co",
            supabase_anon_key="anon-key",
            supabase_service_role_key="sb_secret_test",
            admin_refresh_token="admin-token",
            cors_origins=("http://localhost:5173",),
        )
        self.store = ReportStore(self.settings)

    def test_duplicate_report_is_rejected(self):
        self.store.request = AsyncMock(return_value=[{
            "id": "existing",
            "status": "pending",
            "description": "Air menggenangi jalan utama.",
        }])
        payload = {
            "region_code": "1275",
            "hazard_type": "flood",
            "occurred_at": datetime(2026, 12, 22, 10, 0, tzinfo=timezone.utc),
            "description": "Air menggenangi jalan utama.",
            "latitude": 3.5952,
            "longitude": 98.6722,
            "photo_url": None,
        }
        with self.assertRaises(ReportError):
            import asyncio
            asyncio.run(self.store.create_report(payload))

    def test_moderation_updates_status_and_reason(self):
        self.store.request = AsyncMock(return_value=[{
            "id": "report-id",
            "status": "approved",
            "moderation_reason": "Lokasi dan foto telah diverifikasi.",
        }])
        import asyncio
        row = asyncio.run(
            self.store.moderate_report(
                "report-id",
                "approved",
                "Lokasi dan foto telah diverifikasi.",
            )
        )
        self.assertEqual(row["status"], "approved")


if __name__ == "__main__":
    unittest.main()
