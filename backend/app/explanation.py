from decimal import Decimal, InvalidOperation
import logging
import re
from functools import lru_cache
from typing import Any

import httpx

from app.config import Settings

logger = logging.getLogger(__name__)
NUMBER_PATTERN = re.compile(r"(?<![\w])\d+(?:[.,]\d+)*(?![\w])")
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
        params={"key": settings.llm_api_key},
        json={
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 220},
        },
        timeout=settings.llm_timeout_seconds,
    )
    response.raise_for_status()
    payload = response.json()
    return payload["candidates"][0]["content"]["parts"][0]["text"]


@lru_cache(maxsize=512)
def _cached_explanation(
    facts_key: tuple[tuple[str, Any], ...],
    provider: str,
    model: str,
    timeout: float,
) -> tuple[str, str]:
    facts = dict(facts_key)
    settings = Settings(
        supabase_url=None,
        supabase_anon_key=None,
        supabase_service_role_key=None,
        admin_refresh_token=None,
        cors_origins=("http://localhost:5173",),
        llm_provider=provider,
        llm_api_key=__import__("os").getenv("GROQ_API_KEY" if provider == "groq" else "GEMINI_API_KEY"),
        llm_model=model,
        llm_timeout_seconds=timeout,
    )
    fallback = build_template(facts)
    if provider == "none":
        return fallback, "template"
    try:
        output = _groq_request(_prompt(facts), settings) if provider == "groq" else _gemini_request(_prompt(facts), settings)
        validated = validate_output(output, facts)
        return validated, f"{provider}-llm"
    except (httpx.RequestError, httpx.HTTPStatusError, KeyError, IndexError, ValueError, TypeError) as error:
        logger.warning("LLM explanation failed; using template fallback: %s", error)
        return fallback, "template"


def generate_explanation(facts: dict[str, Any], settings: Settings) -> tuple[str, str]:
    allowed = (
        "region_name",
        "forecast_date",
        "hazard_type",
        "score",
        "level",
        "rainfall_mm",
        "rainfall_3d_mm",
        "rainfall_7d_mm",
        "main_factors",
        "actions",
    )
    facts_key = tuple(
        (key, tuple(value) if isinstance(value, list) else value)
        for key, value in facts.items()
        if key in allowed
    )
    return _cached_explanation(
        facts_key,
        settings.llm_provider,
        settings.llm_model,
        settings.llm_timeout_seconds,
    )
