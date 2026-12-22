"""Curated multi-voice pool & per-call rotation for SalesNest training buyers.

Features:
- Multi-voice pools per (gender, style) bucket using Cartesia Sonic (sonic-3 / sonic-3.6 via env)
  and curated realistic everyday Inworld TTS-2 voices — zero robotic Deepgram Aura-2 or
  theatrical/fantasy character voices.
- Optional env-gated provider voice catalog sync/cache (`VOICE_POOL_CATALOG_PATH` or
  `VOICE_POOL_CATALOG_URL`) so 50-100+ verified voice IDs can be loaded without hardcoding,
  always falling back safely to the curated static pool.
- Per-call (NOT per-turn) deterministic randomization seeded by `voice_seed` / `session_id`,
  avoiding both in-process recent voices AND the user's recent Supabase `recent_voice_ids`.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import time
from collections import deque
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path

logger = logging.getLogger("salesnest-voice")

_RECENT: deque[str] = deque(maxlen=24)
_OWNER: dict[str, str] = {}

# Rejected robotic/theatrical voice markers — never re-introduced even via external catalog sync.
_REJECTED_PROVIDERS = frozenset({"deepgram", "deepgram/aura-2", "aura", "aura-2"})
_REJECTED_NAMES = frozenset(
    {
        "dominus",
        "pixie",
        "julia",
        "hades",
        "mortimer",
        "rupert",
        "hamish",
        "vinny",
        "lucian",
        "conrad",
        "cedric",
        "gareth",
        "pippa",
        "loretta",
        "darlene",
        "marlene",
    }
)

_CARTESIA_MODEL = (os.getenv("CARTESIA_TTS_MODEL") or "cartesia/sonic-3").strip()
_INWORLD_MODEL = (os.getenv("INWORLD_TTS_MODEL") or "inworld/inworld-tts-2").strip()

_CATALOG_CACHE: dict[str, object] = {"loaded_at": 0.0, "voices": None}
_CATALOG_TTL_SEC = 300.0


@dataclass(frozen=True)
class LiveKitVoice:
    model: str
    voice: str
    gender: str
    label: str
    style: str = "neutral"  # warm | neutral | calm | assertive | analytical

    @property
    def key(self) -> str:
        return f"{self.model}:{self.voice}"

    @property
    def provider(self) -> str:
        return self.model.split("/", 1)[0] if "/" in self.model else self.model


def _inworld(name: str, gender: str, style: str = "neutral") -> LiveKitVoice:
    return LiveKitVoice(_INWORLD_MODEL, name, gender, f"inworld-{name}", style)


def _cartesia(
    voice_id: str, gender: str, label: str, style: str = "neutral"
) -> LiveKitVoice:
    return LiveKitVoice(_CARTESIA_MODEL, voice_id, gender, label, style)


# Cartesia Sonic — natural conversational phone quality
_CARTESIA: tuple[LiveKitVoice, ...] = (
    _cartesia(
        "f786b574-daa5-4673-aa0c-cbe3e8534c02", "female", "cartesia-katie", "warm"
    ),
    _cartesia(
        "db6b0ed5-d5d3-463d-ae85-518a07d3c2b4", "female", "cartesia-skylar", "neutral"
    ),
    _cartesia(
        "62ae83ad-4f6a-430b-af41-a9bede9286ca", "female", "cartesia-gemma", "calm"
    ),
    _cartesia(
        "9626c31c-bec5-4cca-baa8-f8ba9e84c8bc",
        "female",
        "cartesia-jacqueline",
        "assertive",
    ),
    _cartesia(
        "f31cc6a7-c1e8-4764-980c-60a361443dd1", "female", "cartesia-robyn", "analytical"
    ),
    _cartesia(
        "a5136bf9-224c-4d76-b823-52bd5efcffcc", "male", "cartesia-jameson", "neutral"
    ),
    _cartesia(
        "ef191366-f52f-447a-a398-ed8c0f2943a1", "male", "cartesia-archie", "warm"
    ),
    _cartesia(
        "a167e0f3-df7e-4d52-a9c3-f949145efdab", "male", "cartesia-blake", "assertive"
    ),
)

# Curated realistic everyday Inworld TTS-2 voices (excluding fantasy/theatrical voices)
_INWORLD_CURATED: tuple[LiveKitVoice, ...] = (
    # Female — warm
    _inworld("Ashley", "female", "warm"),
    _inworld("Sarah", "female", "warm"),
    _inworld("Olivia", "female", "warm"),
    _inworld("Chloe", "female", "warm"),
    _inworld("Sophie", "female", "warm"),
    # Female — neutral / everyday
    _inworld("Lauren", "female", "neutral"),
    _inworld("Jessica", "female", "neutral"),
    _inworld("Kelsey", "female", "neutral"),
    _inworld("Priya", "female", "neutral"),
    _inworld("Nadia", "female", "neutral"),
    _inworld("Mia", "female", "neutral"),
    # Female — calm / introverted
    _inworld("Claire", "female", "calm"),
    _inworld("Hana", "female", "calm"),
    _inworld("Naomi", "female", "calm"),
    _inworld("Eleanor", "female", "calm"),
    _inworld("Serena", "female", "calm"),
    # Female — assertive / aggressive / time-pressed / skeptical
    _inworld("Victoria", "female", "assertive"),
    _inworld("Veronica", "female", "assertive"),
    _inworld("Miranda", "female", "assertive"),
    _inworld("Deborah", "female", "assertive"),
    _inworld("Bianca", "female", "assertive"),
    # Female — analytical / price-sensitive
    _inworld("Elizabeth", "female", "analytical"),
    _inworld("Evelyn", "female", "analytical"),
    _inworld("Amina", "female", "analytical"),
    _inworld("Anjali", "female", "analytical"),
    # Male — warm
    _inworld("Liam", "male", "warm"),
    _inworld("Ethan", "male", "warm"),
    _inworld("Oliver", "male", "warm"),
    _inworld("Nate", "male", "warm"),
    _inworld("Tyler", "male", "warm"),
    # Male — neutral / everyday
    _inworld("Alex", "male", "neutral"),
    _inworld("James", "male", "neutral"),
    _inworld("Jason", "male", "neutral"),
    _inworld("Brian", "male", "neutral"),
    _inworld("Arjun", "male", "neutral"),
    _inworld("Brandon", "male", "neutral"),
    # Male — calm / introverted
    _inworld("Elliot", "male", "calm"),
    _inworld("Simon", "male", "calm"),
    _inworld("Evan", "male", "calm"),
    _inworld("Jonah", "male", "calm"),
    _inworld("Levi", "male", "calm"),
    # Male — assertive / aggressive / time-pressed / skeptical
    _inworld("Marcus", "male", "assertive"),
    _inworld("Derek", "male", "assertive"),
    _inworld("Craig", "male", "assertive"),
    _inworld("Grant", "male", "assertive"),
    _inworld("Victor", "male", "assertive"),
    _inworld("Damon", "male", "assertive"),
    # Male — analytical / price-sensitive
    _inworld("Malcolm", "male", "analytical"),
    _inworld("Sebastian", "male", "analytical"),
    _inworld("Reed", "male", "analytical"),
    _inworld("Edward", "male", "analytical"),
    _inworld("Trevor", "male", "analytical"),
)

VOICES: tuple[LiveKitVoice, ...] = _CARTESIA + _INWORLD_CURATED

_PERSONALITY_TO_STYLE = {
    "kind": "warm",
    "generic": "neutral",
    "introvert": "calm",
    "aggressive": "assertive",
    "analytical": "analytical",
    "skeptical": "assertive",
    "time_pressed": "assertive",
    "price_sensitive": "analytical",
}


def _is_rejected_voice(model: str, voice: str, label: str = "") -> bool:
    m = (model or "").strip().lower()
    v = (voice or "").strip().lower()
    lbl = (label or "").strip().lower()
    provider = m.split("/", 1)[0] if "/" in m else m
    if provider in _REJECTED_PROVIDERS or m in _REJECTED_PROVIDERS:
        return True
    if v in _REJECTED_NAMES or lbl in _REJECTED_NAMES:
        return True
    return False


def _parse_catalog_rows(raw: object) -> list[LiveKitVoice]:
    if not isinstance(raw, list):
        return []
    out: list[LiveKitVoice] = []
    seen_keys: set[str] = set()
    for row in raw:
        if not isinstance(row, dict):
            continue
        model = str(row.get("model") or "").strip()
        voice = str(row.get("voice") or row.get("voice_id") or "").strip()
        gender = str(row.get("gender") or "neutral").strip().lower()
        style = str(row.get("style") or "neutral").strip().lower()
        label = str(row.get("label") or f"{model.split('/')[0]}-{voice[:12]}").strip()
        if not model or not voice:
            continue
        if gender not in ("male", "female", "neutral"):
            gender = "neutral"
        if style not in ("warm", "neutral", "calm", "assertive", "analytical"):
            style = "neutral"
        if _is_rejected_voice(model, voice, label):
            continue
        item = LiveKitVoice(
            model=model, voice=voice, gender=gender, label=label, style=style
        )
        if item.key not in seen_keys:
            seen_keys.add(item.key)
            out.append(item)
    return out


def get_voice_catalog() -> tuple[LiveKitVoice, ...]:
    """Return active voice pool: static curated voices + optional env-gated synced catalog."""
    catalog_path = (os.getenv("VOICE_POOL_CATALOG_PATH") or "").strip()
    catalog_url = (os.getenv("VOICE_POOL_CATALOG_URL") or "").strip()
    if not catalog_path and not catalog_url:
        return VOICES

    now = time.monotonic()
    cached = _CATALOG_CACHE.get("voices")
    loaded_at = float(_CATALOG_CACHE.get("loaded_at") or 0.0)
    if isinstance(cached, tuple) and (now - loaded_at) < _CATALOG_TTL_SEC:
        return cached

    extras: list[LiveKitVoice] = []
    if catalog_path:
        try:
            data = json.loads(Path(catalog_path).read_text(encoding="utf-8"))
            extras.extend(_parse_catalog_rows(data))
        except Exception as exc:
            logger.warning(
                "voice_pool_catalog_path_fallback path=%s err=%s", catalog_path, exc
            )
    elif catalog_url:
        try:
            import httpx

            r = httpx.get(catalog_url, timeout=4.0, follow_redirects=True)
            r.raise_for_status()
            extras.extend(_parse_catalog_rows(r.json()))
        except Exception as exc:
            logger.warning(
                "voice_pool_catalog_url_fallback url=%s err=%s", catalog_url, exc
            )

    if not extras:
        return VOICES

    merged: list[LiveKitVoice] = list(VOICES)
    existing = {v.key for v in merged}
    for item in extras:
        if item.key not in existing:
            existing.add(item.key)
            merged.append(item)
    result = tuple(merged)
    _CATALOG_CACHE["voices"] = result
    _CATALOG_CACHE["loaded_at"] = now
    return result


def reset_recent_voices() -> None:
    _RECENT.clear()
    _OWNER.clear()
    _CATALOG_CACHE["voices"] = None
    _CATALOG_CACHE["loaded_at"] = 0.0


def _remember(choice: LiveKitVoice, session_id: str) -> LiveKitVoice:
    if choice.key not in _RECENT:
        _RECENT.append(choice.key)
    _OWNER[choice.key] = session_id
    return choice


def assign_voice(
    session_id: str,
    gender: str,
    personality_style: str = "neutral",
    *,
    recent_voice_ids: Iterable[str] | None = None,
    voice_seed: str | None = None,
    customer_personality: str | None = None,
    customer_mood: str | None = None,
) -> LiveKitVoice:
    """Pick one realistic, gender+personality-matched voice ONCE per session.

    Avoids both in-process recent voices AND recent Supabase `recent_voice_ids`
    used by this user/org whenever alternatives exist in the pool.
    """
    catalog = get_voice_catalog()
    wanted_gender = (gender or "").strip().lower()
    if wanted_gender in ("any", "auto", ""):
        wanted_gender = "neutral"

    if customer_personality:
        derived_style = _PERSONALITY_TO_STYLE.get(
            customer_personality.strip().lower(), personality_style or "neutral"
        )
    else:
        derived_style = (personality_style or "neutral").strip().lower()
    wanted_style = derived_style

    gender_pool = [
        item
        for item in catalog
        if wanted_gender not in ("male", "female") or item.gender == wanted_gender
    ] or list(catalog)

    style_pool = [item for item in gender_pool if item.style == wanted_style]
    pool = style_pool if style_pool else gender_pool

    avoid_ids: set[str] = set()
    if recent_voice_ids:
        for vid in recent_voice_ids:
            s = str(vid or "").strip()
            if s:
                avoid_ids.add(s)

    def _is_avoided(item: LiveKitVoice) -> bool:
        if item.voice in avoid_ids or item.key in avoid_ids or item.label in avoid_ids:
            return True
        if item.key in _RECENT and _OWNER.get(item.key) != session_id:
            return True
        return False

    seed_material = f"{voice_seed or session_id}:{wanted_gender}:{wanted_style}:{(customer_mood or '').strip().lower()}"
    digest = hashlib.sha256(seed_material.encode("utf-8")).hexdigest()
    start = int(digest[:8], 16) % len(pool)

    # First pass: strictly match (gender, style) AND avoid recent user/process voices.
    for step in range(len(pool)):
        candidate = pool[(start + step) % len(pool)]
        if not _is_avoided(candidate):
            return _remember(candidate, session_id)

    # Second pass: widen within same gender before reusing a recent voice.
    if len(gender_pool) > len(pool):
        g_start = int(digest[8:16], 16) % len(gender_pool)
        for step in range(len(gender_pool)):
            candidate = gender_pool[(g_start + step) % len(gender_pool)]
            if not _is_avoided(candidate):
                return _remember(candidate, session_id)

    # Fallback: deterministic choice in primary style pool when every option was recently played.
    return _remember(pool[start], session_id)
