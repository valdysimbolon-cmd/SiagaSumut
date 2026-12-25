import hashlib
import json
import logging
import os
import re
import threading
import time
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

import httpx

from app.config import Settings
from app.log_sanitizer import safe_error_summary

logger = logging.getLogger(__name__)
EXPLANATION_CACHE_PATH = (
    Path(__file__).resolve().parents[1] / "data" / "cache" / "llm-explanations.json"
)
EXPLANATION_CACHE_LIMIT = 2048
NUMBER_PATTERN = re.compile(r"(?<![\w])\d+(?:[.,]\d+)*(?![\w])")
EXPLANATION_CACHE_VERSION = 1
ADVICE_PATTERN = re.compile(
    r"\b(?:ikuti|pantau|hindari|hindarlah|waspadai|waspada|evakuasi|hubungi|"
    r"lakukan|siapkan|segera|segeralah|harus|perlu|jangan|sebaiknya|hendaknya|"
    r"diimbau|imbau|disarankan|direkomendasikan|diharapkan|pastikan|tinggalkan|"
    r"menjauh|jauhi|pindah|berlindung|amankan|periksa|gunakan|matikan|angkat|"
    r"bawa|tutup|batasi|jaga|tetap)\b",
    re.IGNORECASE,
)


def _numbers(value: str) -> set[Decimal]:
    result = set()
    for token in NUMBER_PATTERN.findall(value):
        try:
            result.add(Decimal(token.replace(",", ".")))
        except InvalidOperation:
            continue
    return result


def build_template(facts: dict[str, Any]) -> str:
    hazard = "banjir" if facts["hazard_type"] == "flood" else "tanah longsor"
    return (
        f"Indeks {hazard} di {facts['region_name']} berstatus {facts['level'].lower()} "
        f"({facts['score']:.1f}/100) pada {facts['forecast_date']}."
        f" Faktor utama: {'; '.join(facts['main_factors'])}."
        " Angka ini adalah estimasi formula dari prakiraan cuaca dan data wilayah, "
        "bukan probabilitas terkalibrasi atau peringatan resmi."
    )


def validate_output(output: str, facts: dict[str, Any]) -> str:
    if not isinstance(output, str):
        raise ValueError("LLM explanation must be text.")
    text = " ".join(output.strip().split())
    if len(text) < 50 or len(text) > 600:
        raise ValueError("LLM explanation length is outside 50-600 characters.")
    sentences = [
        item
        for item in re.split(r"(?:(?<!\d)[.!?]+(?!\d))", text)
        if item.strip()
    ]
    if len(sentences) < 2 or len(sentences) > 4:
        raise ValueError("LLM explanation must contain 2-4 sentences.")
    lower = text.lower()
    forbidden = (
        "pasti terjadi",
        "dipastikan terjadi",
        "akan terjadi pasti",
        "segera evakuasi",
        "evakuasi sekarang",
    )
    if any(phrase in lower for phrase in forbidden):
        raise ValueError("LLM explanation contains an unsafe certainty or evacuation claim.")
    if facts["region_name"].lower() not in lower:
        raise ValueError("LLM explanation does not preserve the region name.")
    if facts["level"].lower() not in lower:
        raise ValueError("LLM explanation does not preserve the risk level.")
    observed_levels = re.findall(r"\b(?:sangat tinggi|tinggi|sedang|rendah)\b", lower)
    if any(level != facts["level"].lower() for level in observed_levels):
        raise ValueError("LLM explanation contains a risk level that conflicts with the facts.")
    score_text = f"{facts['score']:.1f}"
    if score_text not in text:
        raise ValueError("LLM explanation does not preserve the score.")
    hazard = "banjir" if facts["hazard_type"] == "flood" else "tanah longsor"
    if hazard not in lower:
        raise ValueError("LLM explanation does not preserve the hazard type.")
    if facts["forecast_date"] not in text:
        raise ValueError("LLM explanation does not preserve the forecast date.")

    grounded_text = " ".join(
        [
            facts["forecast_date"],
            f"{facts['score']:.1f}",
            "100",
            f"{facts['rainfall_mm']:.1f}",
            f"{facts['rainfall_3d_mm']:.1f}",
            f"{facts['rainfall_7d_mm']:.1f}",
            *facts["main_factors"],
            *facts["actions"],
        ]
    )
    unexpected_numbers = _numbers(text) - _numbers(grounded_text)
    if unexpected_numbers:
        raise ValueError(
            "LLM explanation contains numbers that are absent from structured facts."
        )

    approved_actions = {" ".join(action.lower().split()) for action in facts["actions"]}
    for sentence in sentences:
        normalized_sentence = " ".join(sentence.lower().split())
        if ADVICE_PATTERN.search(sentence) and normalized_sentence not in approved_actions:
            raise ValueError(
                "LLM explanation contains advice not present in the structured actions."
            )
    return text


def _prompt(facts: dict[str, Any]) -> str:
    hazard = "banjir" if facts["hazard_type"] == "flood" else "tanah longsor"
    facts_json = (
        f"Wilayah: {facts['region_name']}; tanggal: {facts['forecast_date']}; bahaya: {hazard}; "
        f"skor: {facts['score']:.1f}/100; level: {facts['level']}; "
        f"hujan hari target: {facts['rainfall_mm']:.1f} mm; "
        f"akumulasi 3 hari: {facts['rainfall_3d_mm']:.1f} mm; "
        f"akumulasi 7 hari: {facts['rainfall_7d_mm']:.1f} mm; "
        f"faktor: {'; '.join(facts['main_factors'])}; "
        f"saran resmi yang diperbolehkan: {'; '.join(facts['actions'])}."
    )
    return (
        "Buat penjelasan awam berbahasa Indonesia 2-4 kalimat yang memakai hanya fakta berikut. "
        "Cantumkan nama wilayah, tanggal, jenis bahaya, level, dan skor persis. "
        "Jangan menambahkan angka yang tidak ada pada fakta. Jangan menyatakan kejadian pasti terjadi. "
        "Jangan memberi saran/tindakan apa pun; tindakan resmi ditampilkan terpisah dari data terstruktur. "
        "Akhiri dengan batasan bahwa ini adalah estimasi formula dan bukan peringatan resmi. "
        f"Fakta: {facts_json}"
    )


def _groq_request(prompt: str, settings: Settings) -> str:
    response = httpx.post(
        "https://api.groq.com/openai/v1/chat/completions",
        headers={"Authorization": f"Bearer {settings.llm_api_key}", "Content-Type": "application/json"},
        json={
            "model": settings.llm_model,
            "messages": [
                {"role": "system", "content": "Anda adalah penulis penjelasan risiko kebencanaan yang konservatif dan faktual."},
                {"role": "user", "content": prompt},
            ],
            "temperature": 0.2,
            "max_tokens": 220,
        },
        timeout=settings.llm_timeout_seconds,
    )
    response.raise_for_status()
    payload = response.json()
    return payload["choices"][0]["message"]["content"]


def _gemini_request(prompt: str, settings: Settings) -> str:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.llm_model}:generateContent"
    response = httpx.post(
        url,
        # API key lewat header, TIDAK PERNAH query parameter URL:
        # URL lengkap bisa tampil di log error httpx.
        headers={"x-goog-api-key": settings.llm_api_key or ""},
        json={
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 220},
        },
        timeout=settings.llm_timeout_seconds,
    )
    response.raise_for_status()
    payload = response.json()
    return payload["candidates"][0]["content"]["parts"][0]["text"]


class ExplanationGenerator:
    def __init__(
        self,
        settings: Settings,
        max_calls: int | None = None,
        cache_path: Path | None = None,
        enabled: bool | None = None,
    ):
        if max_calls is not None and max_calls < 1:
            raise ValueError("max_calls must be at least 1.")
        self.settings = settings
        # Bawaan mati untuk pipeline (LLM_EXPLANATIONS_ENABLED); pemanggil
        # uji terbatas boleh menyalakan eksplisit lewat enabled=True.
        self.enabled = (
            settings.llm_explanations_enabled if enabled is None else enabled
        )
        self.max_calls = (
            max_calls
            if max_calls is not None
            else settings.llm_explanations_max_calls
        )
        self._provider_disabled = False
        self.cache_path = cache_path or EXPLANATION_CACHE_PATH
        self._lock = threading.Lock()
        self._last_call_started: float | None = None
        self._dirty = False
        self._entries = self._load_cache()
        self._stats = {
            "calls": 0,
            "cacheHits": 0,
            "fallbacks": 0,
            "validatorRejections": 0,
            "limited": 0,
            "templateOnly": 0,
            "providerDisabled": 0,
            "callDurationSeconds": 0.0,
        }

    def _load_cache(self) -> dict[str, dict[str, str]]:
        if not self.cache_path.exists():
            return {}
        payload = json.loads(self.cache_path.read_text(encoding="utf-8"))
        if not isinstance(payload, dict) or payload.get("schemaVersion") != 1:
            raise ValueError("LLM explanation cache has an unsupported schema.")
        entries = payload.get("entries")
        if not isinstance(entries, dict):
            raise ValueError("LLM explanation cache must contain an entries object.")
        validated: dict[str, dict[str, str]] = {}
        for key, entry in entries.items():
            if (
                not isinstance(key, str)
                or not isinstance(entry, dict)
                or not isinstance(entry.get("explanation"), str)
                or entry.get("explanationSource") not in {"groq-llm", "gemini-llm"}
            ):
                raise ValueError("LLM explanation cache contains an invalid entry.")
            validated[key] = {
                "explanation": entry["explanation"],
                "explanationSource": entry["explanationSource"],
            }
        return validated

    def _cache_key(self, facts: dict[str, Any]) -> str:
        canonical = json.dumps(
            {
                "facts": facts,
                "provider": self.settings.llm_provider,
                "model": self.settings.llm_model,
                "validatorVersion": EXPLANATION_CACHE_VERSION,
            },
            ensure_ascii=False,
            sort_keys=True,
            separators=(",", ":"),
        )
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def _fallback(self, facts: dict[str, Any], limited: bool = False) -> tuple[str, str]:
        self._stats["fallbacks"] += 1
        if limited:
            self._stats["limited"] += 1
        return build_template(facts), "template"

    def generate(self, facts: dict[str, Any]) -> tuple[str, str]:
        with self._lock:
            if self.settings.llm_provider == "none":
                self._stats["templateOnly"] += 1
                return build_template(facts), "template"

            key = self._cache_key(facts)
            cached = self._entries.get(key)
            if cached is not None:
                try:
                    validate_output(cached["explanation"], facts)
                except ValueError as error:
                    self._entries.pop(key)
                    self._dirty = True
                    self._stats["validatorRejections"] += 1
                    logger.warning(
                        "Cached LLM explanation rejected: %s",
                        safe_error_summary(error),
                    )
                else:
                    self._entries.pop(key)
                    self._entries[key] = cached
                    self._dirty = True
                    self._stats["cacheHits"] += 1
                    return cached["explanation"], cached["explanationSource"]

            if not self.enabled:
                self._stats["templateOnly"] += 1
                return build_template(facts), "template"
            if self._provider_disabled:
                # Sesudah 429/401/403 pertama, berhenti memukul API:
                # sisa record memakai template, refresh tetap sukses.
                self._stats["providerDisabled"] += 1
                return self._fallback(facts, limited=True)
            if self._stats["calls"] >= self.max_calls:
                return self._fallback(facts, limited=True)

            if self._last_call_started is not None:
                elapsed = time.monotonic() - self._last_call_started
                delay = self.settings.llm_min_interval_seconds - elapsed
                if delay > 0:
                    time.sleep(delay)

            self._last_call_started = time.monotonic()
            call_started = self._last_call_started
            self._stats["calls"] += 1
            try:
                output = (
                    _groq_request(_prompt(facts), self.settings)
                    if self.settings.llm_provider == "groq"
                    else _gemini_request(_prompt(facts), self.settings)
                )
            except (
                httpx.RequestError,
                httpx.HTTPStatusError,
                KeyError,
                IndexError,
                ValueError,
                TypeError,
            ) as error:
                self._stats["callDurationSeconds"] += time.monotonic() - call_started
                if isinstance(error, httpx.HTTPStatusError) and (
                    error.response.status_code in {401, 403, 429}
                ):
                    self._provider_disabled = True
                logger.warning(
                    "LLM explanation failed; using template fallback: %s",
                    safe_error_summary(
                        error,
                        model=self.settings.llm_model or None,
                        secrets=(self.settings.llm_api_key,),
                    ),
                )
                return self._fallback(facts)

            self._stats["callDurationSeconds"] += time.monotonic() - call_started
            try:
                validated = validate_output(output, facts)
            except ValueError as error:
                self._stats["validatorRejections"] += 1
                logger.warning(
                    "LLM explanation rejected; using template fallback: %s",
                    safe_error_summary(error),
                )
                return self._fallback(facts)

            source = f"{self.settings.llm_provider}-llm"
            self._entries[key] = {
                "explanation": validated,
                "explanationSource": source,
            }
            self._dirty = True
            return validated, source

    def save_cache(self) -> None:
        if not self._dirty:
            return
        while len(self._entries) > EXPLANATION_CACHE_LIMIT:
            self._entries.pop(next(iter(self._entries)))
        self.cache_path.parent.mkdir(parents=True, exist_ok=True)
        payload = {"schemaVersion": 1, "entries": self._entries}
        temporary_path = self.cache_path.with_name(
            f"{self.cache_path.name}.{os.getpid()}.tmp"
        )
        temporary_path.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        temporary_path.replace(self.cache_path)
        self._dirty = False

    def stats(self) -> dict[str, int | float]:
        return {
            **self._stats,
            "callDurationSeconds": round(self._stats["callDurationSeconds"], 3),
        }
