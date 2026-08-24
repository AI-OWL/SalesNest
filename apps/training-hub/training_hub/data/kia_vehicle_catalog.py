"""
OEM-agnostic vehicle catalog shape for dealership hidden-buyer randomization.

Shape per entry: category, model, display_name, persona_cues, powertrains.
Powertrain lists are the only valid options for that catalog row.

Note: Available model years and trims vary by dealership inventory. Kia is currently
advertising the redesigned 2027 Telluride / Telluride Hybrid — treat year/trim as a
future config knob rather than hardcoding inventory truth here.
"""

from __future__ import annotations

from typing import TypedDict


class VehicleCatalogEntry(TypedDict):
    category: str
    model: str
    display_name: str
    persona_cues: list[str]
    powertrains: list[str]


# Uniform over these 13 rows unless a future weight map is added.
KIA_VEHICLE_CATALOG: list[VehicleCatalogEntry] = [
    {
        "category": "Sedan",
        "model": "K4",
        "display_name": "Kia K4",
        "persona_cues": ["affordable commuter", "first-time buyer"],
        "powertrains": ["Gas"],
    },
    {
        "category": "Sedan",
        "model": "K5",
        "display_name": "Kia K5",
        "persona_cues": ["sportier midsize sedan", "more power or features"],
        "powertrains": ["Gas"],
    },
    {
        "category": "Compact crossover",
        "model": "Soul",
        "display_name": "Kia Soul",
        "persona_cues": ["practical", "affordable", "distinctive styling"],
        "powertrains": ["Gas"],
    },
    {
        "category": "Small SUV",
        "model": "Seltos",
        "display_name": "Kia Seltos",
        "persona_cues": ["smaller SUV", "available AWD"],
        "powertrains": ["Gas"],
    },
    {
        "category": "Compact SUV",
        "model": "Sportage",
        "display_name": "Kia Sportage",
        "persona_cues": ["cargo space", "daily driving", "small family"],
        "powertrains": ["Gas", "Hybrid", "Plug-in Hybrid"],
    },
    {
        "category": "3-row SUV",
        "model": "Sorento",
        "display_name": "Kia Sorento",
        "persona_cues": ["growing family", "occasional third-row use"],
        "powertrains": ["Gas", "Hybrid", "Plug-in Hybrid"],
    },
    {
        "category": "Large 3-row SUV",
        "model": "Telluride",
        "display_name": "Kia Telluride",
        "persona_cues": ["space", "comfort", "passengers", "towing"],
        "powertrains": ["Gas", "Hybrid"],
    },
    {
        "category": "Minivan / MPV",
        "model": "Carnival",
        "display_name": "Kia Carnival",
        "persona_cues": ["maximum passenger and family practicality"],
        "powertrains": ["Gas", "Hybrid"],
    },
    {
        "category": "Hybrid crossover",
        "model": "Niro Hybrid",
        "display_name": "Kia Niro Hybrid",
        "persona_cues": ["fuel savings without routine charging"],
        "powertrains": ["Hybrid"],
    },
    {
        "category": "Plug-in hybrid",
        "model": "Niro PHEV",
        "display_name": "Kia Niro PHEV",
        "persona_cues": ["electric local trips with gas backup"],
        "powertrains": ["Plug-in Hybrid"],
    },
    {
        "category": "Electric crossover",
        "model": "EV6",
        "display_name": "Kia EV6",
        "persona_cues": ["performance", "technology", "fast charging"],
        "powertrains": ["EV"],
    },
    {
        "category": "Electric crossover",
        "model": "Niro EV",
        "display_name": "Kia Niro EV",
        "persona_cues": ["practical smaller electric vehicle"],
        "powertrains": ["EV"],
    },
    {
        "category": "Electric 3-row SUV",
        "model": "EV9",
        "display_name": "Kia EV9",
        "persona_cues": ["large-family electric SUV"],
        "powertrains": ["EV"],
    },
]


def catalog_entry_for_display_name(display_name: str) -> VehicleCatalogEntry | None:
    needle = (display_name or "").strip().lower()
    for entry in KIA_VEHICLE_CATALOG:
        if entry["display_name"].lower() == needle:
            return entry
    return None
