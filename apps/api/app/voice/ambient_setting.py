"""Resolve buyer location / ambient setting for practice calls.

Why this exists: reps practice through real noise (car, gym, office). The FE plays
a soft bed; the prompt tells the buyer they are in that place so interruptions
and short bursts stay in character.
"""

from __future__ import annotations

import re
from typing import Any, Mapping, Optional

AmbientSetting = str  # office | home | driving | gym | dealership | cafe | quiet

_VALID = frozenset({"office", "home", "driving", "gym", "dealership", "cafe", "quiet"})

_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("driving", re.compile(r"driv|\bcar\b|\bcommute\b|\btraffic\b", re.I)),
    ("gym", re.compile(r"\bgym\b|workout|treadmill|fitness", re.I)),
    ("dealership", re.compile(r"dealership|\blot\b|showroom|walk[- ]?in|test drive", re.I)),
    ("cafe", re.compile(r"\bcafe\b|coffee shop|\bcoffee\b", re.I)),
    ("office", re.compile(r"\boffice\b|\bdesk\b|meeting|open.?plan", re.I)),
    ("home", re.compile(r"\bhome\b|living room|kitchen|from home|remote", re.I)),
]

_LABELS = {
    "office": "an office (faint desk chatter, HVAC)",
    "home": "home (quiet domestic room)",
    "driving": "a car while driving (road noise, brief attention splits)",
    "gym": "a gym (music / machines in the background)",
    "dealership": "a dealership floor or lot (showroom energy)",
    "cafe": "a cafe (soft public noise)",
    "quiet": "a quiet place",
}


def resolve_ambient_setting(meta: Optional[Mapping[str, Any]]) -> AmbientSetting:
    meta = meta or {}
    explicit = (
        str(meta.get("ambient_setting") or meta.get("setting") or meta.get("location") or "")
        .strip()
        .lower()
    )
    if explicit in _VALID:
        return explicit

    hay = " ".join(
        str(meta.get(k) or "")
        for k in (
            "scenario_title",
            "title",
            "situation_brief",
            "opening_line",
            "card_description",
            "mode",
        )
    )
    for setting, pattern in _PATTERNS:
        if pattern.search(hay):
            return setting
    return "quiet"


def ambient_prompt_block(setting: AmbientSetting) -> str:
    label = _LABELS.get(setting, _LABELS["quiet"])
    return f"""## WHERE YOU ARE RIGHT NOW
You are taking this call from {label}.
- Stay aware of that setting in how you speak (shorter bursts if driving/gym; more settled if home/office).
- You may briefly reference the setting once if natural ("sorry, I'm in the car") — do not narrate every noise.
- NEVER write stage directions like [traffic] or [gym noise]. The app plays ambient audio separately; you only speak human words.
""".strip()
