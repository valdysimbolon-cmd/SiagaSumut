import asyncio
import io
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch
from uuid import uuid4

from PIL import Image

from app.config import Settings
from app.main import app
from app.reports import (
    MAX_REPORT_PHOTO_BYTES,
    REPORT_PUBLIC_PAGE_SIZE,
    REPORT_SUBMISSION_LIMIT,
    ReportError,
    ReportRateLimiter,
    ReportStore,
    report_rate_limiter,
    report_created_at,
    report_is_public,
    sanitize_report_image,
    validate_report_location,
)
from httpx import ASGITransport, AsyncClient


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
        payload = {
            "region_code": "1275",
            "hazard_type": "flood",
            "occurred_at": datetime(2026, 12, 22, 10, 0, tzinfo=timezone.utc),
            "description": "Air menggenangi jalan utama.",
            "latitude": 3.5952,
            "longitude": 98.6722,
        }
        self.store.request = AsyncMock(side_effect=ReportError("duplicate", status_code=409))
        with self.assertRaises(ReportError):
            asyncio.run(self.store.create_report(payload, report_id=str(uuid4()), photo_path=None))

    def test_public_report_query_uses_recent_creation_time_without_status_filter(self):
        self.store.request = AsyncMock(return_value=[])
        asyncio.run(self.store.list_public_reports())
        params = dict(self.store.request.await_args.kwargs["params"])
        self.assertIn("created_at", params)
        self.assertTrue(params["created_at"].startswith("gte."))
        self.assertNotIn("status", params)
        self.assertEqual(params["order"], "created_at.desc,id.desc")

    def test_public_report_query_fetches_all_pages(self):
        first_page = [{"id": str(index)} for index in range(REPORT_PUBLIC_PAGE_SIZE)]
        final_page = [{"id": "last"}]
        self.store.request = AsyncMock(side_effect=[first_page, final_page])
        rows = asyncio.run(self.store.list_public_reports())
        self.assertEqual(len(rows), REPORT_PUBLIC_PAGE_SIZE + 1)
        offsets = [
            dict(call.kwargs["params"])["offset"]
            for call in self.store.request.await_args_list
        ]
        self.assertEqual(offsets, ["0", str(REPORT_PUBLIC_PAGE_SIZE)])

    def test_exact_seven_day_boundary_is_included_and_older_report_is_excluded(self):
        now = datetime(2026, 12, 29, 12, 0, tzinfo=timezone.utc)
        exact_cutoff = {"created_at": (now - timedelta(days=7)).isoformat()}
        one_microsecond_older = {
            "created_at": (now - timedelta(days=7, microseconds=1)).isoformat(),
        }
        self.assertEqual(report_created_at(exact_cutoff), now - timedelta(days=7))
        self.assertTrue(report_is_public(exact_cutoff, now))
        self.assertFalse(report_is_public(one_microsecond_older, now))

    def test_moderation_updates_status_and_reason(self):
        self.store.get_report = AsyncMock(return_value={
            "id": "report-id",
            "region_code": "1275",
            "latitude": 3.5952,
            "longitude": 98.6722,
        })
        self.store.request = AsyncMock(return_value=[{
            "id": "report-id",
            "status": "approved",
            "moderation_reason": "Lokasi dan foto telah diverifikasi.",
        }])
        row = asyncio.run(
            self.store.moderate_report(
                "report-id",
                "approved",
                "Lokasi dan foto telah diverifikasi.",
            )
        )
        self.assertEqual(row["status"], "approved")

    def test_approval_rejects_pin_in_a_different_region(self):
        self.store.get_report = AsyncMock(return_value={
            "id": "report-id",
            "region_code": "1275",
            "latitude": 3.763311,
            "longitude": 98.177587,
        })
        self.store.request = AsyncMock()
        with self.assertRaises(ReportError) as invalid_location:
            asyncio.run(
                self.store.moderate_report(
                    "report-id",
                    "approved",
                    "Tinjau lokasi laporan.",
                )
            )
        self.assertIn("Kab. Langkat", str(invalid_location.exception))
        self.store.request.assert_not_awaited()

    def test_report_location_must_be_inside_the_selected_sumut_region(self):
        validate_report_location("1213", 3.763311, 98.177587)
        with self.assertRaises(ReportError) as outside_sumut:
            validate_report_location("1213", 0, 0)
        self.assertIn("di luar wilayah Sumatera Utara", str(outside_sumut.exception))
        with self.assertRaises(ReportError) as wrong_region:
            validate_report_location("1275", 3.763311, 98.177587)
        self.assertIn("Kab. Langkat", str(wrong_region.exception))

    def test_storage_delete_accepts_successful_non_object_response(self):
        response = unittest.mock.Mock()
        response.content = b'[{"name":"removed-object"}]'
        response.raise_for_status = unittest.mock.Mock()
        client = AsyncMock()
        client.__aenter__.return_value = client
        client.__aexit__.return_value = None
        client.request.return_value = response
        with patch("app.reports.httpx.AsyncClient", return_value=client):
            result = asyncio.run(
                self.store._storage_request(
                    "DELETE",
                    "object/citizen-report-photos",
                    payload={"prefixes": ["report-id/photo.jpg"]},
                )
            )
        self.assertEqual(result, {})

    def test_reencoded_image_drops_exif_metadata(self):
        image = Image.new("RGB", (4, 3), "red")
        exif = Image.Exif()
        exif[271] = "private camera model"
        gps_ifd = exif.get_ifd(34853)
        gps_ifd[1] = "N"
        gps_ifd[2] = (1, 2, 3)
        source = io.BytesIO()
        image.save(source, format="JPEG", exif=exif)

        sanitized, content_type, extension = sanitize_report_image(
            source.getvalue(),
            "image/jpeg",
        )
        with Image.open(io.BytesIO(sanitized)) as output:
            self.assertEqual(output.getexif(), {})
        self.assertEqual(content_type, "image/jpeg")
        self.assertEqual(extension, ".jpg")

    def test_rejects_mime_mismatch_invalid_file_and_oversized_file(self):
        with self.assertRaises(ReportError) as invalid:
            sanitize_report_image(b"not an image", "image/jpeg")
        self.assertEqual(invalid.exception.status_code, 422)

        png = io.BytesIO()
        Image.new("RGB", (1, 1)).save(png, format="PNG")
        with self.assertRaises(ReportError) as mismatch:
            sanitize_report_image(png.getvalue(), "image/jpeg")
        self.assertEqual(mismatch.exception.status_code, 415)

        with self.assertRaises(ReportError) as oversized:
            sanitize_report_image(b"x" * (MAX_REPORT_PHOTO_BYTES + 1), "image/jpeg")
        self.assertEqual(oversized.exception.status_code, 413)

    def test_rate_limiter_rejects_sixth_report_within_one_hour(self):
        limiter = ReportRateLimiter()
        for index in range(REPORT_SUBMISSION_LIMIT):
            asyncio.run(limiter.check("192.0.2.15", 1000 + index))
        with self.assertRaises(ReportError) as limited:
            asyncio.run(limiter.check("192.0.2.15", 1006))
        self.assertEqual(limited.exception.status_code, 429)


class ReportEndpointE2ETests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        report_rate_limiter._submissions.clear()
        self.store = self.InMemoryReportStore()
        self.settings = Settings(
            supabase_url=None,
            supabase_anon_key=None,
            supabase_service_role_key=None,
            admin_refresh_token="test-admin-token",
            cors_origins=("http://localhost:5173",),
        )
        self.settings_patcher = patch("app.main.settings", self.settings)
        self.store_patcher = patch("app.main.report_store", self.store)
        self.settings_patcher.start()
        self.store_patcher.start()
        self.client = AsyncClient(transport=ASGITransport(app=app), base_url="http://test")

    async def asyncTearDown(self):
        await self.client.aclose()
        self.store_patcher.stop()
        self.settings_patcher.stop()

    @staticmethod
    def form_data(description="Air menggenangi jalan utama.", occurred_at="2026-12-20T05:30:00Z"):
        return {
            "regionCode": "1275",
            "hazardType": "flood",
            "occurredAt": occurred_at,
            "description": description,
            "latitude": "3.5952",
            "longitude": "98.6722",
        }

    @staticmethod
    def jpeg_with_exif():
        image = Image.new("RGB", (10, 10), "blue")
        exif = Image.Exif()
        exif[271] = "private camera model"
        gps_ifd = exif.get_ifd(34853)
        gps_ifd[1] = "N"
        gps_ifd[2] = (1, 2, 3)
        output = io.BytesIO()
        image.save(output, format="JPEG", exif=exif)
        return output.getvalue()

    async def submit(self, description, occurred_at, photo=True):
        files = None
        if photo:
            files = {"photo": ("original-name.jpg", self.jpeg_with_exif(), "image/jpeg")}
        return await self.client.post(
            "/reports",
            data=self.form_data(description, occurred_at),
            files=files,
        )

    async def test_report_without_token_is_visible_immediately_and_removable(self):
        response = await self.submit("Air menutup jalan dekat pasar.", "2026-12-20T05:30:00Z")
        self.assertEqual(response.status_code, 201, response.text)
        report = response.json()
        self.assertEqual(report["status"], "pending")
        self.assertTrue(report["photoAvailable"])
        self.assertIsNone(report["photoUrl"])
        report_id = report["id"]

        public_before = await self.client.get("/reports")
        self.assertEqual(public_before.status_code, 200)
        self.assertEqual([item["id"] for item in public_before.json()], [report_id])
        self.assertTrue(public_before.json()[0]["photoUrl"].startswith("https://storage.example/"))
        public_photo = await self.client.get(f"/reports/{report_id}/photo")
        self.assertEqual(public_photo.status_code, 200)
        self.assertTrue(public_photo.json()["photoUrl"].startswith("https://storage.example/"))
        unauthorized = await self.client.get("/admin/reports")
        self.assertEqual(unauthorized.status_code, 403)

        admin_headers = {"X-Admin-Token": "test-admin-token"}
        admin_photo = await self.client.get(
            f"/admin/reports/{report_id}/photo",
            headers=admin_headers,
        )
        self.assertEqual(admin_photo.status_code, 200, admin_photo.text)
        self.assertTrue(admin_photo.json()["photoUrl"].startswith("https://storage.example/"))
        self.assertEqual(admin_photo.json()["expiresIn"], 300)
        approved = await self.client.patch(
            f"/admin/reports/{report_id}",
            headers=admin_headers,
            json={"status": "approved", "reason": "Lokasi dan foto telah diperiksa."},
        )
        self.assertEqual(approved.status_code, 200, approved.text)
        public_after = await self.client.get("/reports")
        self.assertEqual([item["id"] for item in public_after.json()], [report_id])
        self.assertTrue(public_after.json()[0]["photoUrl"].startswith("https://storage.example/"))
        signed = await self.client.get(f"/reports/{report_id}/photo")
        self.assertEqual(signed.status_code, 200)
        self.assertTrue(signed.json()["photoUrl"].startswith("https://storage.example/"))
        self.assertEqual(signed.json()["expiresIn"], 60)
        with Image.open(io.BytesIO(self.store.photos[report["id"]])) as stored_photo:
            self.assertEqual(stored_photo.getexif(), {})

        deleted = await self.client.delete(
            f"/admin/reports/{report_id}",
            headers=admin_headers,
        )
        self.assertEqual(deleted.status_code, 204)
        self.assertEqual((await self.client.get("/reports")).json(), [])
        self.assertNotIn(report_id, self.store.photos)
        self.assertNotIn(report_id, self.store.reports)

    async def test_report_remains_public_even_if_legacy_moderation_changes_its_status(self):
        response = await self.submit("Genangan terjadi di ruas utama.", "2026-12-20T06:30:00Z")
        report_id = response.json()["id"]
        headers = {"X-Admin-Token": "test-admin-token"}
        rejected = await self.client.patch(
            f"/admin/reports/{report_id}",
            headers=headers,
            json={"status": "rejected", "reason": "Bukti tidak sesuai lokasi."},
        )
        self.assertEqual(rejected.status_code, 200)
        self.assertEqual([item["id"] for item in (await self.client.get("/reports")).json()], [report_id])
        self.assertEqual((await self.client.get(f"/reports/{report_id}/photo")).status_code, 200)

    async def test_public_list_includes_recent_records_and_excludes_older_records(self):
        now = datetime.now(timezone.utc)
        exact_id = str(uuid4())
        old_id = str(uuid4())
        shared = {
            "region_code": "1275",
            "regions": {"name": "Kota Medan"},
            "hazard_type": "flood",
            "occurred_at": now.isoformat(),
            "description": "Laporan uji dengan keterangan yang cukup.",
            "latitude": 3.5952,
            "longitude": 98.6722,
            "photo_path": None,
            "status": "pending",
        }
        self.store.reports[exact_id] = {
            **shared,
            "id": exact_id,
            "created_at": (now - timedelta(days=7) + timedelta(seconds=1)).isoformat(),
        }
        self.store.reports[old_id] = {
            **shared,
            "id": old_id,
            "created_at": (now - timedelta(days=7, seconds=1)).isoformat(),
        }

        response = await self.client.get("/reports")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual([report["id"] for report in response.json()], [exact_id])

    async def test_invalid_large_duplicate_spam_and_admin_permissions(self):
        invalid = await self.client.post(
            "/reports",
            data=self.form_data("Banjir sedang terjadi di jalan."),
            files={"photo": ("fake.jpg", b"not-an-image", "image/jpeg")},
        )
        self.assertEqual(invalid.status_code, 422)

        large_photo = b"x" * (MAX_REPORT_PHOTO_BYTES + 1)
        oversized = await self.client.post(
            "/reports",
            data=self.form_data("Banjir terjadi di kawasan pasar."),
            files={"photo": ("large.jpg", large_photo, "image/jpeg")},
        )
        self.assertEqual(oversized.status_code, 413)

        first = await self.client.post(
            "/reports",
            data=self.form_data("Kawasan banjir dekat sekolah."),
            files={"photo": ("first.jpg", self.jpeg_with_exif(), "image/jpeg")},
        )
        duplicate = await self.client.post(
            "/reports",
            data=self.form_data("  kawasan   banjir dekat sekolah. "),
            files={"photo": ("duplicate.jpg", self.jpeg_with_exif(), "image/jpeg")},
        )
        self.assertEqual(first.status_code, 201, first.text)
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(len(self.store.photos), 1)

        headers = {"X-Admin-Token": "wrong-token"}
        report_id = first.json()["id"]
        self.assertEqual((await self.client.get("/admin/reports", headers=headers)).status_code, 403)
        self.assertEqual((
            await self.client.patch(
                f"/admin/reports/{report_id}",
                headers=headers,
                json={"status": "approved", "reason": "Tidak sah"},
            )
        ).status_code, 403)
        self.assertEqual((await self.client.delete(f"/admin/reports/{report_id}", headers=headers)).status_code, 403)
        self.assertEqual((
            await self.client.get(f"/admin/reports/{report_id}/photo", headers=headers)
        ).status_code, 403)

        report_rate_limiter._submissions.clear()
        for index in range(REPORT_SUBMISSION_LIMIT):
            hour = index + 7
            response = await self.client.post(
                "/reports",
                data=self.form_data(
                    f"Banjir berbeda laporan uji {index}.",
                    f"2026-12-20T{hour:02d}:30:00Z",
                ),
            )
            self.assertEqual(response.status_code, 201, response.text)
        limited = await self.client.post(
            "/reports",
            data=self.form_data("Spam laporan keenam.", "2026-12-20T13:30:00Z"),
        )
        self.assertEqual(limited.status_code, 429)

    async def test_report_rejects_pin_outside_sumut_or_selected_region(self):
        outside = self.form_data("Air menggenangi jalan utama.")
        outside["latitude"] = "0"
        outside["longitude"] = "0"
        response = await self.client.post("/reports", data=outside)
        self.assertEqual(response.status_code, 422)
        self.assertIn("di luar wilayah Sumatera Utara", response.json()["detail"])

        mismatch = self.form_data("Banjir dilaporkan dekat batas kota.")
        mismatch["latitude"] = "3.763311"
        mismatch["longitude"] = "98.177587"
        response = await self.client.post("/reports", data=mismatch)
        self.assertEqual(response.status_code, 422)
        self.assertIn("Kab. Langkat", response.json()["detail"])

    class InMemoryReportStore:
        def __init__(self):
            self.reports = {}
            self.photos = {}

        async def upload_photo(self, report_id, content, content_type):
            safe_content, _, extension = sanitize_report_image(content, content_type)
            self.photos[report_id] = safe_content
            return f"{report_id}/photo{extension}"

        async def create_report(self, payload, *, report_id, photo_path):
            dedupe_key = ReportStore._dedupe_key(payload)
            if any(row["dedupe_key"] == dedupe_key for row in self.reports.values()):
                raise ReportError("Laporan serupa sudah pernah dikirim.", status_code=409)
            row = {
                "id": report_id,
                "region_code": payload["region_code"],
                "regions": {"name": "Kota Medan"},
                "hazard_type": payload["hazard_type"],
                "occurred_at": payload["occurred_at"].isoformat(),
                "description": payload["description"].strip(),
                "latitude": payload["latitude"],
                "longitude": payload["longitude"],
                "photo_path": photo_path,
                "dedupe_key": dedupe_key,
                "status": "pending",
                "moderation_reason": None,
                "moderated_at": None,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
            self.reports[report_id] = row
            return row

        async def list_public_reports(self):
            return sorted(
                (row for row in self.reports.values() if report_is_public(row)),
                key=lambda row: row["created_at"],
                reverse=True,
            )

        async def list_pending_reports(self):
            return [
                row for row in self.reports.values()
                if row["status"] in {"pending", "needs_revision"}
            ]

        async def get_report(self, report_id):
            return self.reports.get(report_id)

        async def signed_photo_url(self, photo_path, expires_in=60):
            return f"https://storage.example/{photo_path}?ttl={expires_in}"

        async def moderate_report(self, report_id, status, reason):
            row = self.reports.get(report_id)
            if not row:
                raise ReportError("Laporan tidak ditemukan.", status_code=404)
            row["status"] = status
            row["moderation_reason"] = reason
            row["moderated_at"] = datetime.now(timezone.utc).isoformat()
            return row

        async def delete_photo(self, photo_path):
            report_id = photo_path.split("/", 1)[0]
            self.photos.pop(report_id, None)

        async def delete_report(self, report_id):
            row = self.reports.pop(report_id, None)
            if not row:
                raise ReportError("Laporan tidak ditemukan.", status_code=404)
            await self.delete_photo(row["photo_path"])
            return row


if __name__ == "__main__":
    unittest.main()
