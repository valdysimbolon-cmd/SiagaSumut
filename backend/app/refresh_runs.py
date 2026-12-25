"""Catatan persisten tiap run refresh data (JSON Lines, tanpa rahasia).

Satu baris JSON per run di ``backend/data/cache/refresh-runs.jsonl``
(diabaikan Git), atau path dari ``REFRESH_RUN_LOG_PATH``. Saat publikasi
Supabase aktif, catatan yang sama juga dimasukkan ke tabel
``forecast_refresh_runs`` oleh pipeline agar bukti run tidak hilang di
lingkungan ephemeral seperti GitHub Actions.
"""

import json
import os
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_RUN_LOG_PATH = BACKEND_DIR / "data" / "cache" / "refresh-runs.jsonl"

# Field yang boleh tercatat. Nilai rahasia (kunci API, token) tidak pernah
# masuk catatan run.
RUN_FIELDS = (
    "runId",
    "trigger",
    "startedAt",
    "finishedAt",
    "durationSeconds",
    "source",
    "regionsSucceeded",
    "regionsTotal",
    "dataStatus",
    "status",
    "published",
    "runRecordPublished",
    "forecastDates",
    "generatedAt",
    "notifications",
    "error",
)


def run_log_path() -> Path:
    configured = os.getenv("REFRESH_RUN_LOG_PATH", "").strip()
    return Path(configured) if configured else DEFAULT_RUN_LOG_PATH


def sanitize_record(record: dict[str, Any]) -> dict[str, Any]:
    clean = {field: record.get(field) for field in RUN_FIELDS}
    error = clean.get("error")
    if isinstance(error, str):
        clean["error"] = error[:500]
    return clean


def append_run_record(record: dict[str, Any], path: Path | None = None) -> dict[str, Any]:
    clean = sanitize_record(record)
    target = path or run_log_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(clean, ensure_ascii=False) + "\n")
    return clean


def read_run_records(limit: int = 20, path: Path | None = None) -> list[dict[str, Any]]:
    target = path or run_log_path()
    if not target.exists():
        return []
    records: list[dict[str, Any]] = []
    for line in target.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            parsed = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, dict):
            records.append(sanitize_record(parsed))
    return records[-limit:]
