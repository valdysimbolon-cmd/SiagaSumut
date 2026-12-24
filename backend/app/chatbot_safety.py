import json
from functools import lru_cache
from pathlib import Path
from typing import Any


GUIDANCE_PATH = Path(__file__).resolve().parents[2] / "src" / "data" / "mitigationGuidance.json"
GUIDE_PHASES = ("before", "during", "after")
PHASE_LABELS = {
    "before": "Sebelum bencana",
    "during": "Saat bencana",
    "after": "Setelah bencana",
}


@lru_cache(maxsize=1)
def _guidance_data() -> dict[str, Any]:
    try:
        payload = json.loads(GUIDANCE_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise ValueError("Shared mitigation guidance is unavailable or invalid.") from error
    guides = payload.get("GUIDES") if isinstance(payload, dict) else None
    if not isinstance(guides, dict) or set(guides) != {"flood", "landslide"}:
        raise ValueError("Shared mitigation guidance must contain flood and landslide guides.")
    for guide in guides.values():
        if not isinstance(guide, dict) or any(
            not isinstance(guide.get(phase), list)
            or not all(isinstance(item, str) for item in guide[phase])
            for phase in GUIDE_PHASES
        ):
            raise ValueError("Shared mitigation guidance contains an invalid phase.")
    return payload


def build_safety_guidance(
    hazards: list[str],
    phases: list[str],
    personal_context: dict[str, Any],
    *,
    emergency: bool = False,
) -> str:
    guidance = _guidance_data()["GUIDES"]
    selected_hazards = [
        hazard for hazard in ("flood", "landslide")
        if hazard in hazards
    ] or ["flood"]
    selected_phases = [phase for phase in GUIDE_PHASES if phase in phases]
    if not selected_phases:
        selected_phases = ["during"] if emergency else list(GUIDE_PHASES)
    if not emergency and "flood" in selected_hazards and "during" in selected_phases:
        selected_phases = list(GUIDE_PHASES)

    sections = []
    for hazard in selected_hazards:
        guide = guidance[hazard]
        for phase in selected_phases:
            items = list(guide[phase])
            if hazard == "flood" and phase == "during":
                if personal_context.get("floor_count") and personal_context.get("building_material") == "kayu":
                    items.insert(
                        0,
                        "Karena rumah Anda bertingkat dan berbahan kayu, arus, benturan benda, atau pengikisan pondasi dapat melemahkan bangunan; keluar lebih awal melalui jalur kering yang aman bila air cepat naik. Jika jalur keluar sudah tidak aman, gunakan lantai atas hanya bila strukturnya masih kokoh.",
                    )
                elif personal_context.get("floor_count"):
                    items.insert(
                        0,
                        "Bila jalur keluar sudah tidak aman, lantai atas hanya dapat menjadi pilihan sementara jika bagian bangunan tersebut masih kokoh; ikuti arahan petugas.",
                    )
                elif personal_context.get("building_material") == "kayu":
                    items.insert(
                        0,
                        "Rumah berbahan kayu dapat rentan terhadap arus, benturan benda, dan pondasi terkikis; keluar lebih awal melalui jalur aman jika bangunan goyah atau rusak.",
                    )
            sections.append(
                        f"{PHASE_LABELS[phase]} - {guide['title']}:\n"
                + "\n".join(f"{index}. {item}" for index, item in enumerate(items, start=1))
            )
    if not emergency:
        sections.append(
            "Jika bencana sedang terjadi, hubungi petugas setempat dan jangan menunggu aplikasi."
        )
    return "\n\n".join(sections)
