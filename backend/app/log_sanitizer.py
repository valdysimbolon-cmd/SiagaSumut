"""Sanitasi log: rahasia tidak boleh pernah tampil di log/error.

Semua titik log yang menyertakan pesan error eksternal wajib melewati
fungsi di sini. URL dengan query rahasia, header otorisasi, dan nilai
rahasia yang dikenal diganti ``[redacted]``.
"""

from __future__ import annotations

import re
from typing import Iterable

import httpx

_SENSITIVE_QUERY = re.compile(
    r"([?&](?:key|api[_-]?key|access[_-]?token|token|auth|authorization|"
    r"secret|password|signature|sig)=)[^&\s'\"]+",
    re.IGNORECASE,
)
_BEARER = re.compile(r"\bBearer\s+[A-Za-z0-9._\-+/=]+", re.IGNORECASE)
_HEADER_VALUE = re.compile(
    r"((?:x-goog-api-key|authorization|apikey|x-refresh-key)\s*[:=]\s*)[^\s,'\"]+",
    re.IGNORECASE,
)
# Pola kunci API Google/Groq yang umum, sebagai jaring pengaman terakhir.
_KNOWN_KEY_SHAPES = re.compile(
    r"\b(?:AIza[0-9A-Za-z_\-]{10,}|AQ\.[0-9A-Za-z_\-]{10,}|gsk_[0-9A-Za-z]{10,})\b"
)


def sanitize_text(value: object, secrets: Iterable[str | None] = ()) -> str:
    text = str(value)
    for secret in secrets:
        if secret:
            text = text.replace(secret, "[redacted]")
    text = _SENSITIVE_QUERY.sub(r"\1[redacted]", text)
    text = _BEARER.sub("Bearer [redacted]", text)
    text = _HEADER_VALUE.sub(r"\1[redacted]", text)
    text = _KNOWN_KEY_SHAPES.sub("[redacted]", text)
    return text


def safe_error_summary(
    error: BaseException,
    *,
    model: str | None = None,
    secrets: Iterable[str | None] = (),
) -> str:
    """Ringkasan error aman untuk log: kelas + status HTTP + model.

    Pesan mentah error HTTP tidak pernah disertakan karena httpx
    menyematkan URL lengkap (yang bisa memuat query rahasia) di dalamnya.
    """
    parts = [type(error).__name__]
    if isinstance(error, httpx.HTTPStatusError):
        parts.append(f"status={error.response.status_code}")
    elif isinstance(error, ValueError):
        # Pesan validasi internal bersifat tetap dan tidak memuat rahasia,
        # tetapi tetap disanitasi sebagai jaring pengaman.
        parts.append(sanitize_text(error, secrets))
    if model:
        parts.append(f"model={model}")
    return " ".join(parts)
