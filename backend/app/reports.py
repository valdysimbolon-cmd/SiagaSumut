import logging
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

import httpx

from app.config import Settings

logger = logging.getLogger(__name__)


class ReportError(RuntimeError):
    pass


class ReportStore:
    def __init__(self, settings: Settings):
        self.settings = settings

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
        except (httpx.RequestError, httpx.HTTPStatusError) as error:
            logger.warning("Citizen report storage request failed")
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

    async def create_report(self, payload: dict[str, Any]) -> dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        duplicate_rows = await self.request(
            "GET",
            "citizen_reports",
            params=[
                ("select", "id,status,description"),
                ("region_code", f"eq.{payload['region_code']}"),
                ("hazard_type", f"eq.{payload['hazard_type']}"),
                ("occurred_at", f"eq.{payload['occurred_at'].isoformat()}"),
                ("latitude", f"eq.{payload['latitude']}"),
                ("longitude", f"eq.{payload['longitude']}"),
                ("limit", "10"),
            ],
        )
        if any(
            row.get("description") == payload["description"].strip()
            for row in duplicate_rows
        ):
            raise ReportError("Laporan serupa sudah pernah dikirim.")
        record = {
            "id": str(uuid4()),
            "region_code": payload["region_code"],
            "hazard_type": payload["hazard_type"],
            "occurred_at": payload["occurred_at"].isoformat(),
            "description": payload["description"].strip(),
            "latitude": payload["latitude"],
            "longitude": payload["longitude"],
            "photo_url": payload.get("photo_url"),
            "status": "pending",
            "moderation_reason": None,
            "moderated_at": None,
            "created_at": now,
        }
        rows = await self.request(
            "POST",
            "citizen_reports",
            payload=record,
            prefer="return=representation",
        )
        if not rows:
            raise ReportError("Laporan tidak berhasil disimpan.")
        return rows[0]

    async def list_public_reports(self) -> list[dict[str, Any]]:
        return await self.request(
            "GET",
            "citizen_reports",
            params=[
                ("select", "*,regions(name)"),
                ("status", "eq.approved"),
                ("order", "occurred_at.desc"),
                ("limit", "200"),
            ],
        )

    async def list_pending_reports(self) -> list[dict[str, Any]]:
        return await self.request(
            "GET",
            "citizen_reports",
            params=[
                ("select", "*,regions(name)"),
                ("status", "in.(pending,needs_revision)"),
                ("order", "created_at.asc"),
                ("limit", "500"),
            ],
        )

    async def moderate_report(
        self,
        report_id: str,
        status: str,
        reason: str,
    ) -> dict[str, Any]:
        rows = await self.request(
            "PATCH",
            "citizen_reports",
            params=[("id", f"eq.{report_id}")],
            payload={
                "status": status,
                "moderation_reason": reason.strip(),
                "moderated_at": datetime.now(timezone.utc).isoformat(),
            },
            prefer="return=representation",
        )
        if not rows:
            raise ReportError("Laporan tidak ditemukan.")
        return rows[0]
