import asyncio
import hashlib
import io
import json
import logging
import re
import time
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any
from uuid import UUID

import httpx
from PIL import Image, ImageOps, UnidentifiedImageError
from shapely.geometry import Point, shape
from shapely.geometry.base import BaseGeometry

from app.config import Settings
from app.log_sanitizer import sanitize_text

logger = logging.getLogger(__name__)
REPORT_BOUNDARIES_PATH = (
    Path(__file__).resolve().parents[2] / "public" / "data" / "sumut-kabkota.geojson"
)
REPORT_AREA_BOUNDARIES_DIRECTORY = (
    Path(__file__).resolve().parents[2] / "public" / "data" / "sumut-big"
)
REPORT_PHOTO_BUCKET = "citizen-report-photos"
MAX_REPORT_PHOTO_BYTES = 5 * 1024 * 1024
MAX_REPORT_PHOTO_PIXELS = 20_000_000
REPORT_SUBMISSION_LIMIT = 5
REPORT_SUBMISSION_WINDOW_SECONDS = 3600
REPORT_PUBLIC_RETENTION = timedelta(days=7)
REPORT_PUBLIC_PAGE_SIZE = 1000
REPORT_PUBLIC_CACHE_SECONDS = 20.0
REPORT_SIGNED_URL_CACHE_SECONDS = 45.0
REPORT_SIGNED_URL_CONCURRENCY = 8
REPORT_PUBLIC_COLUMNS = (
    "id,region_code,district_name,village_name,location_precision,"
    "latitude,longitude,hazard_type,occurred_at,description,photo_path,"
    "created_at,regions(name)"
)
ALLOWED_IMAGE_FORMATS = {"JPEG": ("image/jpeg", ".jpg"), "PNG": ("image/png", ".png")}


class ReportError(RuntimeError):
    def __init__(self, message: str, *, status_code: int = 503):
        super().__init__(message)
        self.status_code = status_code


def report_created_at(row: dict[str, Any]) -> datetime:
    value = row.get("created_at")
    try:
        created_at = (
            datetime.fromisoformat(value.replace("Z", "+00:00"))
            if isinstance(value, str)
            else value
        )
    except ValueError as error:
        raise ReportError("Waktu pembuatan laporan tidak valid.") from error
    if not isinstance(created_at, datetime):
        raise ReportError("Waktu pembuatan laporan tidak valid.")
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)
    return created_at.astimezone(timezone.utc)


# Pola keterangan yang jelas-jelas data uji tim (bukan laporan kejadian):
# keterangan satu huruf berulang ("aaaa...") atau tempelan kode program.
# Saringan ini sempit supaya laporan warga sungguhan tidak ikut tersembunyi;
# pembersihan permanennya lewat backend/supabase/cleanup_test_reports.sql.
_TEST_REPORT_CODE_MARKERS = ("printf(", "int main(", "i'm happy", "help me !")


def is_obvious_test_report(row: dict[str, Any]) -> bool:
    description = str(row.get("description") or "").strip().casefold()
    if any(marker in description for marker in _TEST_REPORT_CODE_MARKERS):
        return True
    keterangan = description.rsplit("keterangan:", 1)[-1].strip()
    compact = re.sub(r"\s+", "", keterangan)
    return len(compact) >= 8 and len(set(compact)) == 1


def report_is_public(row: dict[str, Any], now: datetime | None = None) -> bool:
    current_time = now or datetime.now(timezone.utc)
    return report_created_at(row) >= current_time - REPORT_PUBLIC_RETENTION


@lru_cache(maxsize=4)
def _report_area_index(region_code: str) -> tuple[dict[str, str], dict[str, tuple[str, str]]]:
    if not re.fullmatch(r"\d{4}", region_code):
        raise ReportError("Kode kabupaten/kota tidak valid.", status_code=422)
    path = REPORT_AREA_BOUNDARIES_DIRECTORY / f"{region_code}.geojson"
    try:
        collection = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        logger.warning("Could not read detailed report boundaries for %s: %s", region_code, type(error).__name__)
        raise ReportError(
            "Data wilayah kecamatan/desa tidak tersedia untuk validasi.",
            status_code=503,
        ) from error
    if (
        not isinstance(collection, dict)
        or collection.get("type") != "FeatureCollection"
        or not isinstance(collection.get("features"), list)
    ):
        raise ReportError("Data wilayah kecamatan/desa tidak valid.", status_code=503)

    districts: dict[str, str] = {}
    villages: dict[str, tuple[str, str]] = {}
    for feature in collection["features"]:
        properties = feature.get("properties") if isinstance(feature, dict) else None
        if not isinstance(properties, dict):
            raise ReportError("Data wilayah kecamatan/desa tidak valid.", status_code=503)
        if properties.get("level") == "kecamatan":
            code, name = properties.get("PUM_KEC_CODE"), properties.get("NAME_3")
            if isinstance(code, str) and isinstance(name, str):
                districts[code] = name
        elif properties.get("level") == "desa":
            code = properties.get("PUM_DESA_CODE")
            district_code = properties.get("PUM_KEC_CODE")
            name = properties.get("NAME_4")
            if all(isinstance(value, str) and value for value in (code, district_code, name)):
                villages[code] = (district_code, name)
    return districts, villages


def validate_report_areas(
    region_code: str,
    district_code: str | None,
    district_name: str | None,
    village_code: str | None,
    village_name: str | None,
) -> tuple[str | None, str | None, str | None, str | None]:
    if bool(district_code) != bool(district_name):
        raise ReportError("Pilih kecamatan dari daftar wilayah yang tersedia.", status_code=422)
    if bool(village_code) != bool(village_name):
        raise ReportError("Pilih desa/kelurahan dari daftar wilayah yang tersedia.", status_code=422)
    if village_code and not district_code:
        raise ReportError("Desa/kelurahan harus berada dalam kecamatan yang dipilih.", status_code=422)
    if not district_code:
        return None, None, None, None

    districts, villages = _report_area_index(region_code)
    expected_district = districts.get(district_code)
    if expected_district is None or expected_district != district_name:
        raise ReportError("Kecamatan tidak sesuai dengan kabupaten/kota yang dipilih.", status_code=422)
    if not village_code:
        return district_code, expected_district, None, None

    expected_village = villages.get(village_code)
    if expected_village is None or expected_village[0] != district_code:
        raise ReportError("Desa/kelurahan tidak sesuai dengan kecamatan yang dipilih.", status_code=422)
    if expected_village[1] != village_name:
        raise ReportError("Nama desa/kelurahan tidak sesuai dengan data wilayah.", status_code=422)
    return district_code, expected_district, village_code, expected_village[1]


@lru_cache(maxsize=1)
def _report_region_boundaries() -> tuple[dict[str, BaseGeometry], dict[str, str]]:
    try:
        collection = json.loads(REPORT_BOUNDARIES_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        logger.warning("Could not read the Sumatera Utara report boundaries: %s", type(error).__name__)
        raise ReportError(
            "Batas wilayah Sumatera Utara tidak tersedia untuk validasi lokasi.",
            status_code=503,
        ) from error

    if (
        not isinstance(collection, dict)
        or collection.get("type") != "FeatureCollection"
        or not isinstance(collection.get("features"), list)
    ):
        raise ReportError("Data batas wilayah untuk validasi lokasi tidak valid.", status_code=503)

    geometries: dict[str, BaseGeometry] = {}
    names: dict[str, str] = {}
    for feature in collection["features"]:
        if not isinstance(feature, dict):
            raise ReportError("Data batas wilayah memiliki fitur yang tidak valid.", status_code=503)
        properties = feature.get("properties") or {}
        if not isinstance(properties, dict):
            raise ReportError("Data batas wilayah memiliki properti yang tidak valid.", status_code=503)
        code = properties.get("CC_2")
        if not isinstance(code, str) or not code:
            raise ReportError("Data batas wilayah tidak memiliki kode kabupaten/kota.", status_code=503)
        if code in geometries:
            raise ReportError("Data batas wilayah memiliki kode kabupaten/kota duplikat.", status_code=503)
        try:
            geometry = shape(feature["geometry"])
        except (KeyError, TypeError, ValueError) as error:
            raise ReportError("Geometri batas wilayah tidak valid.", status_code=503) from error
        if (
            geometry.geom_type not in {"Polygon", "MultiPolygon"}
            or geometry.is_empty
            or not geometry.is_valid
        ):
            raise ReportError("Geometri batas wilayah tidak valid.", status_code=503)
        geometries[code] = geometry
        names[code] = str(properties.get("NAME_2") or code)

    if not geometries:
        raise ReportError("Data batas wilayah Sumatera Utara kosong.", status_code=503)
    return geometries, names


def validate_report_location(region_code: str, latitude: float, longitude: float) -> None:
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise ReportError("Koordinat lokasi tidak valid.", status_code=422)

    geometries, names = _report_region_boundaries()
    selected_geometry = geometries.get(region_code)
    if selected_geometry is None:
        raise ReportError("Wilayah laporan tidak memiliki batas yang dapat divalidasi.", status_code=422)

    point = Point(longitude, latitude)
    if selected_geometry.covers(point):
        return

    actual_region = next(
        (code for code, geometry in geometries.items() if geometry.covers(point)),
        None,
    )
    if actual_region:
        raise ReportError(
            f"Pin berada di {names[actual_region]}, bukan di {names[region_code]}.",
            status_code=422,
        )
    raise ReportError(
        "Pin berada di luar wilayah Sumatera Utara. Pilih titik di dalam batas provinsi.",
        status_code=422,
    )


def sanitize_report_image(data: bytes, content_type: str) -> tuple[bytes, str, str]:
    if not data:
        raise ReportError("Pilih foto yang tidak kosong.", status_code=422)
    if len(data) > MAX_REPORT_PHOTO_BYTES:
        raise ReportError("Ukuran foto maksimal 5 MiB.", status_code=413)
    if content_type not in {"image/jpeg", "image/png"}:
        raise ReportError("Format foto harus JPEG atau PNG.", status_code=415)

    try:
        with Image.open(io.BytesIO(data)) as source:
            if source.format not in ALLOWED_IMAGE_FORMATS:
                raise ReportError("Isi file bukan gambar JPEG atau PNG.", status_code=415)
            expected_type, extension = ALLOWED_IMAGE_FORMATS[source.format]
            if content_type != expected_type:
                raise ReportError("Tipe file tidak cocok dengan isi foto.", status_code=415)
            if source.width * source.height > MAX_REPORT_PHOTO_PIXELS:
                raise ReportError("Resolusi foto melebihi batas 20 megapiksel.", status_code=413)
            if getattr(source, "n_frames", 1) != 1:
                raise ReportError("Foto animasi tidak didukung.", status_code=415)
            source.load()
            image = ImageOps.exif_transpose(source)
            output = io.BytesIO()
            if source.format == "JPEG":
                image.convert("RGB").save(output, format="JPEG", quality=88, optimize=True)
            else:
                image.save(output, format="PNG", optimize=True)
            sanitized = output.getvalue()
    except ReportError:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise ReportError("File foto rusak atau tidak dapat diproses.", status_code=422) from error

    if len(sanitized) > MAX_REPORT_PHOTO_BYTES:
        raise ReportError("Hasil pemrosesan foto melebihi batas 5 MiB.", status_code=413)
    return sanitized, expected_type, extension



def _safe_supabase_error(response: httpx.Response) -> str:
    """Extract Supabase/PostgREST error code+message for logs, without secrets/PII.

    Only the structured code/message/details/hint fields are used, truncated;
    request headers, keys, and submitted report content are never logged.
    """
    try:
        payload = response.json()
    except ValueError:
        return f"status={response.status_code} body=<non-json>"
    if not isinstance(payload, dict):
        return f"status={response.status_code} body=<non-object>"
    parts = [f"status={response.status_code}"]
    for field in ("code", "message", "details", "hint", "error"):
        value = payload.get(field)
        if isinstance(value, str) and value:
            cleaned = sanitize_text(re.sub(r"\s+", " ", value).strip())[:300]
            parts.append(f"{field}={cleaned!r}")
    return " ".join(parts)

class ReportRateLimiter:
    def __init__(self):
        self._submissions: dict[str, list[float]] = {}
        self._lock = asyncio.Lock()

    async def check(self, client_address: str, now: float) -> None:
        key = hashlib.sha256(client_address.encode("utf-8")).hexdigest()
        async with self._lock:
            recent = [
                timestamp for timestamp in self._submissions.get(key, [])
                if now - timestamp < REPORT_SUBMISSION_WINDOW_SECONDS
            ]
            if len(recent) >= REPORT_SUBMISSION_LIMIT:
                self._submissions[key] = recent
                raise ReportError(
                    "Maaf, batas laporan tercapai. Silakan coba lagi setelah satu jam.",
                    status_code=429,
                )
            recent.append(now)
            self._submissions[key] = recent
            if len(self._submissions) > 10_000:
                self._submissions = {
                    item_key: values
                    for item_key, values in self._submissions.items()
                    if values and now - values[-1] < REPORT_SUBMISSION_WINDOW_SECONDS
                }


report_rate_limiter = ReportRateLimiter()


class ReportStore:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._public_reports_cache: tuple[float, list[dict[str, Any]]] | None = None
        self._public_reports_lock = asyncio.Lock()
        self._signed_url_cache: dict[str, tuple[float, str]] = {}

    def invalidate_public_reports_cache(self) -> None:
        self._public_reports_cache = None

    def require_database(self) -> tuple[str, str]:
        if not self.settings.supabase_url or not self.settings.supabase_service_role_key:
            raise ReportError(
                "Laporan memerlukan SUPABASE_URL dan backend-only SUPABASE_SERVICE_ROLE_KEY."
            )
        return self.settings.supabase_url, self.settings.supabase_service_role_key

    async def request(
        self,
        method: str,
        path: str,
        *,
        params: list[tuple[str, str]] | None = None,
        payload: Any = None,
        prefer: str | None = None,
    ) -> list[dict[str, Any]]:
        base_url, key = self.require_database()
        headers = {"apikey": key, "Content-Type": "application/json"}
        if not key.startswith("sb_secret_"):
            headers["Authorization"] = f"Bearer {key}"
        if prefer:
            headers["Prefer"] = prefer
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.request(
                    method,
                    f"{base_url}/rest/v1/{path}",
                    params=params,
                    headers=headers,
                    json=payload,
                )
                response.raise_for_status()
        except httpx.HTTPStatusError as error:
            logger.warning(
                "Citizen report storage request failed: %s %s %s",
                method,
                path,
                _safe_supabase_error(error.response),
            )
            if error.response.status_code == 409:
                raise ReportError("Laporan serupa sudah pernah dikirim.", status_code=409) from error
            raise ReportError("Penyimpanan laporan belum tersedia.") from error
        except httpx.RequestError as error:
            logger.warning(
                "Citizen report storage request failed: %s %s network=%s",
                method,
                path,
                type(error).__name__,
            )
            raise ReportError("Penyimpanan laporan belum tersedia.") from error
        if not response.content:
            return []
        try:
            result = response.json()
        except ValueError as error:
            raise ReportError("Penyimpanan laporan mengembalikan respons tidak valid.") from error
        if not isinstance(result, list):
            raise ReportError("Penyimpanan laporan mengembalikan respons tidak valid.")
        return result

    async def _storage_request(
        self,
        method: str,
        path: str,
        *,
        data: bytes | None = None,
        content_type: str | None = None,
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        base_url, key = self.require_database()
        headers = {"apikey": key}
        if not key.startswith("sb_secret_"):
            headers["Authorization"] = f"Bearer {key}"
        if content_type:
            headers["Content-Type"] = content_type
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                response = await client.request(
                    method,
                    f"{base_url}/storage/v1/{path}",
                    headers=headers,
                    content=data,
                    json=payload,
                )
                response.raise_for_status()
        except httpx.HTTPStatusError as error:
            logger.warning(
                "Citizen report photo storage request failed: %s %s %s",
                method,
                path,
                _safe_supabase_error(error.response),
            )
            raise ReportError("Penyimpanan foto laporan belum tersedia.") from error
        except httpx.RequestError as error:
            logger.warning(
                "Citizen report photo storage request failed: %s %s network=%s",
                method,
                path,
                type(error).__name__,
            )
            raise ReportError("Penyimpanan foto laporan belum tersedia.") from error
        if not response.content or method.upper() == "DELETE":
            return {}
        try:
            result = response.json()
        except ValueError as error:
            raise ReportError("Penyimpanan foto mengembalikan respons tidak valid.") from error
        if not isinstance(result, dict):
            raise ReportError("Penyimpanan foto mengembalikan respons tidak valid.")
        return result

    @staticmethod
    def _safe_object_path(path: str) -> str:
        try:
            parsed = UUID(path.split("/", 1)[0])
        except (ValueError, AttributeError) as error:
            raise ReportError("Referensi foto tidak valid.", status_code=404) from error
        filename = path.split("/", 1)[1] if "/" in path else ""
        if filename not in {"photo.jpg", "photo.png"}:
            raise ReportError("Referensi foto tidak valid.", status_code=404)
        return f"{parsed}/{filename}"

    async def upload_photo(self, report_id: str, content: bytes, content_type: str) -> str:
        sanitized, safe_content_type, extension = sanitize_report_image(content, content_type)
        object_path = f"{report_id}/photo{extension}"
        await self._storage_request(
            "POST",
            f"object/{REPORT_PHOTO_BUCKET}/{object_path}",
            data=sanitized,
            content_type=safe_content_type,
        )
        return object_path

    async def delete_photo(self, object_path: str) -> None:
        safe_path = self._safe_object_path(object_path)
        await self._storage_request(
            "DELETE",
            f"object/{REPORT_PHOTO_BUCKET}",
            payload={"prefixes": [safe_path]},
        )

    async def signed_photo_url(self, object_path: str, expires_in: int = 60) -> str:
        safe_path = self._safe_object_path(object_path)
        result = await self._storage_request(
            "POST",
            f"object/sign/{REPORT_PHOTO_BUCKET}/{safe_path}",
            payload={"expiresIn": expires_in},
        )
        signed_path = result.get("signedURL")
        if not isinstance(signed_path, str) or not signed_path.startswith("/object/sign/"):
            raise ReportError("Penyimpanan foto mengembalikan tautan sementara tidak valid.")
        base_url, _ = self.require_database()
        return f"{base_url}/storage/v1{signed_path}"

    async def signed_photo_urls(
        self, photo_paths: list[str]
    ) -> dict[str, str | None]:
        """Sign many photo URLs in parallel; one failure yields None for that photo."""
        unique_paths = list(dict.fromkeys(photo_paths))
        now = time.monotonic()
        results: dict[str, str | None] = {}
        pending = []
        for path in unique_paths:
            cached = self._signed_url_cache.get(path)
            if cached and cached[0] > now:
                results[path] = cached[1]
            else:
                pending.append(path)
        semaphore = asyncio.Semaphore(REPORT_SIGNED_URL_CONCURRENCY)

        async def sign(path: str) -> str:
            async with semaphore:
                return await self.signed_photo_url(path)

        signed = await asyncio.gather(
            *(sign(path) for path in pending), return_exceptions=True
        )
        for path, outcome in zip(pending, signed):
            if isinstance(outcome, BaseException):
                logger.warning("Could not sign one citizen report photo URL")
                results[path] = None
            else:
                results[path] = outcome
                self._signed_url_cache[path] = (
                    time.monotonic() + REPORT_SIGNED_URL_CACHE_SECONDS,
                    outcome,
                )
        return results

    @staticmethod
    def _dedupe_key(payload: dict[str, Any]) -> str:
        description = re.sub(r"\s+", " ", payload["description"].strip()).casefold()
        occurred_at = payload["occurred_at"].astimezone(timezone.utc).replace(
            minute=0, second=0, microsecond=0,
        )
        location = f"{payload['latitude']:.3f},{payload['longitude']:.3f}"
        fingerprint = "|".join((
            payload["region_code"],
            payload.get("district_code") or "",
            payload.get("village_code") or "",
            payload["hazard_type"],
            occurred_at.isoformat(),
            location,
            description,
        ))
        return hashlib.sha256(fingerprint.encode("utf-8")).hexdigest()

    async def create_report(
        self,
        payload: dict[str, Any],
        *,
        report_id: str,
        photo_path: str | None,
    ) -> dict[str, Any]:
        record = {
            "id": report_id,
            "region_code": payload["region_code"],
            "district_code": payload.get("district_code"),
            "district_name": payload.get("district_name"),
            "village_code": payload.get("village_code"),
            "village_name": payload.get("village_name"),
            "location_precision": payload.get("location_precision", "approximate"),
            "hazard_type": payload["hazard_type"],
            "occurred_at": payload["occurred_at"].isoformat(),
            "description": payload["description"].strip(),
            "latitude": payload["latitude"],
            "longitude": payload["longitude"],
            "photo_path": photo_path,
            "dedupe_key": self._dedupe_key(payload),
            "status": "pending",
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        rows = await self.request(
            "POST",
            "citizen_reports",
            payload=record,
            prefer="return=representation",
        )
        if not rows:
            raise ReportError("Laporan tidak berhasil disimpan.")
        self.invalidate_public_reports_cache()
        return rows[0]

    async def list_public_reports(self) -> list[dict[str, Any]]:
        now = time.monotonic()
        cached = self._public_reports_cache
        if cached and cached[0] > now:
            return [dict(row) for row in cached[1]]
        async with self._public_reports_lock:
            now = time.monotonic()
            cached = self._public_reports_cache
            if cached and cached[0] > now:
                return [dict(row) for row in cached[1]]
            cutoff = (datetime.now(timezone.utc) - REPORT_PUBLIC_RETENTION).isoformat()
            reports = []
            offset = 0
            while True:
                page = await self.request(
                    "GET",
                    "citizen_reports",
                    params=[
                        ("select", REPORT_PUBLIC_COLUMNS),
                        ("created_at", f"gte.{cutoff}"),
                        ("order", "created_at.desc,id.desc"),
                        ("limit", str(REPORT_PUBLIC_PAGE_SIZE)),
                        ("offset", str(offset)),
                    ],
                )
                reports.extend(row for row in page if not is_obvious_test_report(row))
                if len(page) < REPORT_PUBLIC_PAGE_SIZE:
                    break
                offset += len(page)
            self._public_reports_cache = (
                time.monotonic() + REPORT_PUBLIC_CACHE_SECONDS,
                [dict(row) for row in reports],
            )
            return reports

    async def get_report(self, report_id: str) -> dict[str, Any] | None:
        rows = await self.request(
            "GET",
            "citizen_reports",
            params=[
                ("select", "*,regions(name)"),
                ("id", f"eq.{report_id}"),
                ("limit", "1"),
            ],
        )
        return rows[0] if rows else None
