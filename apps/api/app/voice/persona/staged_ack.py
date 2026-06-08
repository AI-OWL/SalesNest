"""
Short reactive acknowledgments for voice realism.

Modes (see voice_settings.STAGED_ACK_MODE):
  - prompt: inject LLM instruction only (no extra TTS API call — lowest latency).
  - tts: optional short template line spoken before the streamed reply (extra round-trip).
"""

from __future__ import annotations

import random
import re
from typing import TYPE_CHECKING, Optional

from app.voice.config import voice_settings

if TYPE_CHECKING:
    from app.voice.core.session import ConversationSession

_JOKE_HINT = re.compile(r"\b(joke|funny|haha|lol|laugh|kidding|just kidding)\b", re.I)
_GOOD_NEWS = re.compile(r"\b(great|awesome|good news|perfect|exactly|love it)\b", re.I)

_ACK_POOL_NEUTRAL = [
    "Yeah—",
    "Okay—",
    "Right—",
    "Sure—",
    "Mm-hmm—",
]
_ACK_POOL_POS = [
    "Oh, nice—",
    "Okay, good—",
    "Yeah, that helps—",
    "Right, I see—",
]
_ACK_POOL_AMUSED = [
    "Ha— okay—",
    "Heh— fair—",
    "That's funny—",
]


def should_inject_prompt_ack(session: "ConversationSession", user_transcript: str) -> bool:
    if not voice_settings.STAGED_ACK_ENABLED:
        return False
    if getattr(voice_settings, "STAGED_ACK_MODE", "prompt") != "prompt":
        return False
    t = (user_transcript or "").strip()
    if len(t) < 8:
        return False
    n = int(getattr(session, "turn_count", 0) or 0)
    last = int(getattr(session, "_staged_ack_last_turn", -99) or -99)
    if n - last < int(getattr(voice_settings, "STAGED_ACK_MIN_TURNS_BETWEEN", 2) or 2):
        return False
    return True


def build_prompt_ack_suffix(session: "ConversationSession", user_transcript: str) -> str:
    """
    Instruction-only: model leads with a brief reactive fragment, then continues.
    Does not add a second TTS call.
    """
    t = (user_transcript or "").strip()
    if _JOKE_HINT.search(t):
        opener = random.choice(_ACK_POOL_AMUSED)
    elif _GOOD_NEWS.search(t):
        opener = random.choice(_ACK_POOL_POS)
    else:
        opener = random.choice(_ACK_POOL_NEUTRAL)
    max_c = int(voice_settings.STAGED_ACK_MAX_CHARS)
    opener = opener[: max_c // 2]
    session._staged_ack_last_turn = int(getattr(session, "turn_count", 0) or 0)  # type: ignore[attr-defined]
    return (
        f"\n\n## Reactive lead-in (this turn only)\n"
        f"Start your spoken reply with a very short fragment like «{opener.strip('—')}» "
        f"(or a natural equivalent in your character's voice), comma or dash, then continue. "
        f"Keep that opener under ~6 words. Do not repeat your previous turn's opening phrase."
    )


def should_offer_tts_ack(session: "ConversationSession", user_transcript: str) -> bool:
    if not voice_settings.STAGED_ACK_ENABLED:
        return False
    if getattr(voice_settings, "STAGED_ACK_MODE", "prompt") != "tts":
        return False
    t = (user_transcript or "").strip()
    if len(t) < 8:
        return False
    n = int(getattr(session, "turn_count", 0) or 0)
    last = int(getattr(session, "_staged_ack_last_turn", -99) or -99)
    if n - last < int(getattr(voice_settings, "STAGED_ACK_MIN_TURNS_BETWEEN", 2) or 2):
        return False
    return True


def pick_tts_ack_line(session: "ConversationSession", user_transcript: str) -> Optional[str]:
    """One short line for STAGED_ACK_MODE=tts — no trailing punctuation overload."""
    if not should_offer_tts_ack(session, user_transcript):
        return None
    t = (user_transcript or "").strip()
    if _JOKE_HINT.search(t):
        line = random.choice(["Ha, okay.", "That's funny.", "Fair enough."])
    elif _GOOD_NEWS.search(t):
        line = random.choice(["Okay, good.", "Nice.", "Got it."])
    else:
        line = random.choice(["Yeah.", "Okay.", "Right.", "Mm-hmm."])
    session._staged_ack_last_turn = int(getattr(session, "turn_count", 0) or 0)  # type: ignore[attr-defined]
    return line[:80]
