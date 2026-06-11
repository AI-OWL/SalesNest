"""
Persistent customer-role traits for training voice (session-scoped).

Updates lightly from each rep turn; injects a small system suffix so the LLM stays
spoken, non-assistant, and non-repetitive without rewriting the whole prompt each time.
"""

from __future__ import annotations

import random
from typing import TYPE_CHECKING, Any, Dict

from app.voice.config import voice_settings

if TYPE_CHECKING:
    from app.voice.core.session import ConversationSession


def _ensure_state(session: "ConversationSession") -> Dict[str, Any]:
    st = getattr(session, "_customer_realism", None)
    if st is None:
        ocean = getattr(session, "ocean", {}) or {}
        st = {
            "patience": max(0.2, min(1.0, 1.0 - float(ocean.get("N", 40)) / 140.0)),
            "assertiveness": max(0.2, min(1.0, float(ocean.get("E", 50)) / 100.0)),
            "trust": 0.45,
            "humor_tolerance": max(0.2, min(1.0, float(ocean.get("A", 55)) / 110.0)),
            "confusion": 0.0,
            "last_follow_up_turn": -10,
        }
        session._customer_realism = st  # type: ignore[attr-defined]
    return st  # type: ignore[return-value]


def update_from_turn(session: "ConversationSession", user_text: str, sentiment: str) -> None:
    if not voice_settings.CUSTOMER_REALISM_LAYER_ENABLED:
        return
    st = _ensure_state(session)
    t = (user_text or "").lower()
    rng = random.Random(hash((session.session_id, len(t))) % (2**32))

    if any(x in t for x in ("sorry", "my mistake", "you're right", "fair point")):
        st["trust"] = min(1.0, st["trust"] + 0.06)
        st["patience"] = min(1.0, st["patience"] + 0.03)
    if any(x in t for x in ("trust me", "guarantee", "always", "never")) and "?" not in t:
        st["trust"] = max(0.0, st["trust"] - 0.04)
    if sentiment in ("frustrated", "confused"):
        st["patience"] = max(0.1, st["patience"] - 0.05)
        st["confusion"] = min(1.0, st["confusion"] + 0.08)
    elif sentiment == "positive":
        st["confusion"] = max(0.0, st["confusion"] - 0.06)

    # Occasional nudge toward a follow-up question (natural customer behavior)
    turn = int(getattr(session, "turn_count", 0) or 0)
    if turn - int(st["last_follow_up_turn"]) > 4 and rng.random() < 0.22:
        st["ask_follow_up_soon"] = True
        st["last_follow_up_turn"] = turn
    else:
        st["ask_follow_up_soon"] = st.get("ask_follow_up_soon", False) and rng.random() < 0.5


def build_system_suffix(session: "ConversationSession") -> str:
    if not voice_settings.CUSTOMER_REALISM_LAYER_ENABLED:
        return ""
    st = _ensure_state(session)
    parts = [
        "## Customer posture (this turn)",
        f"- Patience: {st['patience']:.2f} — shorter replies if low.",
        f"- Trust in this rep: {st['trust']:.2f}.",
        f"- Assertiveness: {st['assertiveness']:.2f}.",
        f"- Humor tolerance: {st['humor_tolerance']:.2f} — light laugh only if they earned it.",
    ]
    if st.get("confusion", 0) > 0.35:
        parts.append(
            "- You are a bit lost — ask ONE short clarifying question before agreeing to anything."
        )
    if st.get("ask_follow_up_soon"):
        parts.append(
            "- Natural follow-up: ask one concrete question about what they just said (not a generic checklist)."
        )
        st["ask_follow_up_soon"] = False
    parts.append(
        "- Sound like a real customer on the phone: fragments, interruptions, hesitation — not a polished essay."
    )
    return "\n\n" + "\n".join(parts)
