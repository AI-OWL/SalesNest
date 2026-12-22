"""Resolve buyer location / ambient setting for practice calls.

Why this exists: reps practice through real noise (car, gym, office). The FE plays
a soft bed; the prompt tells the buyer they are in that place so interruptions
and short bursts stay in character.
"""

from __future__ import annotations

import re
from typing import Any, Mapping, Optional

AmbientSetting = str  # office | home | driving | gym | dealership | cafe | airport | rushed | quiet

_VALID = frozenset(
    {"office", "home", "driving", "gym", "dealership", "cafe", "airport", "rushed", "quiet"}
)

_ALIASES = {
    "work": "office",
    "at_work": "office",
    "at work": "office",
    "busy": "rushed",
    "stressed": "rushed",
    "in_a_rush": "rushed",
    "commuting": "driving",
    "car": "driving",
    "coffee": "cafe",
    "coffee_shop": "cafe",
    "coffee shop": "cafe",
    "at_home": "home",
    "at home": "home",
    "relaxed": "home",
    "calm": "quiet",
    "terminal": "airport",
    "flight": "airport",
}

_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("driving", re.compile(r"driv|\bcar\b|\bcommute\b|\btraffic\b", re.I)),
    ("airport", re.compile(r"\bairport\b|\bterminal\b|\bboarding\b|\bgate\b", re.I)),
    ("gym", re.compile(r"\bgym\b|workout|treadmill|fitness", re.I)),
    ("dealership", re.compile(r"dealership|\blot\b|showroom|walk[- ]?in|test drive", re.I)),
    ("cafe", re.compile(r"\bcafe\b|coffee shop|\bcoffee\b", re.I)),
    ("office", re.compile(r"\boffice\b|\bdesk\b|meeting|open.?plan", re.I)),
    ("home", re.compile(r"\bhome\b|living room|kitchen|from home|remote", re.I)),
]

_LABELS = {
    "office": "an office at work (faint desk chatter, keyboard clacks, back-to-back tasks)",
    "home": "home (quiet domestic room, relaxed setting)",
    "driving": "a car while driving (road hum, turn signals, hands-free speakerphone, brief attention splits)",
    "gym": "a gym (workout energy, weight clinks, music in the background)",
    "dealership": "a dealership floor or lot (showroom energy)",
    "cafe": "a busy coffee shop (espresso hiss, soft public chatter)",
    "airport": "an airport terminal (soft traveler murmur, boarding PA chimes, tight clock)",
    "rushed": "between back-to-back meetings (rushed, distracted, checking the clock)",
    "quiet": "a quiet place (focused, undistracted)",
}


def resolve_ambient_setting(meta: Optional[Mapping[str, Any]]) -> AmbientSetting:
    meta = meta or {}
    nested = meta.get("call_setup") if isinstance(meta.get("call_setup"), Mapping) else {}
    explicit = (
        str(
            nested.get("situation")
            or meta.get("situation")
            or meta.get("ambient_setting")
            or meta.get("emotion_mode")
            or meta.get("setting")
            or meta.get("location")
            or ""
        )
        .strip()
        .lower()
    )
    explicit = _ALIASES.get(explicit, explicit)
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
