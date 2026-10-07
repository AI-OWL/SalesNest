"""Source-filter speech rules for LiveKit training buyers.

Every live call gets biological speech mechanics (breath, pitch, articulation).
An explicit session switch, or a high-anger emotion, adds the irritated-exec
acoustic profile. Catalog buyers keep their own name unless the session asks
for Dave by id.
"""

from __future__ import annotations

from enum import Enum
from typing import Any, Mapping

# Silence + endpointing together must stay under 800ms. The model and TTS
# still take time; these caps stop the turn detector from adding seconds.
ENDPOINTING_CAP_SECONDS = 0.8
DEFAULT_MIN_ENDPOINTING_SECONDS = 0.22
DEFAULT_MAX_ENDPOINTING_SECONDS = 0.55
IRRITATED_MIN_ENDPOINTING_SECONDS = 0.18
IRRITATED_MAX_ENDPOINTING_SECONDS = 0.4
DEEPGRAM_ENDPOINTING_MS = 200
VAD_MIN_SILENCE_SECONDS = 0.22

_ANGER_EMOTIONS = {
    "anger",
    "angry",
    "irritated",
    "irritation",
    "hostile",
    "hostility",
    "frustration",
    "frustrated",
    "annoyed",
    "impatient",
}


class PhysiologicalPersona(str, Enum):
    SOURCE_FILTER = "source_filter"
    IRRITATED_EXEC_DAVE = "irritated_exec_dave"


_SOURCE_FILTER = """
## PHYSIOLOGICAL SPEECH (source-filter)
You are a human on a phone, not an assistant. Never apologize, never offer help, never say "how can I help you."
Sound is produced the way a body produces it:
- Source (lungs): on later turns, when you are exerted, distracted, or fed up, you may use a breath cue written as [sigh], [clears throat], [gasp], [grunt], or [breath] — never on your first spoken line of the call. If you are walking, typing, or driving, speak in 3–7 word bursts.
- Phonation (pitch): a mid-phrase ? or a sharp ! tightens the voice ("You want me to pay *what*?!"). Trailing lowercase words drop the pitch and sound dismissive. ALL CAPS only on the one stressed word ("I do NOT have time.").
- Filter (mouth): start or break lines with "Tch...", "Ugh...", "Pfft...", "Ahem...", or "Look...". Use — for a hard self-interruption and ... for an impatient pause.
Write only words you would say out loud, plus those breath cues. No markdown, no lists, no labels for your own emotion.
""".strip()

_DAVE_ACOUSTICS = """
## ACOUSTIC PROFILE — irritated, fast, wide pitch
- Mood: irritated, rushed, hostile to a cold call. You picked up while walking into something else.
- Pace: fast. Interrupt. Heavy exhalations.
- Open with "Tch...", "Ugh...", or "Look...".
- Use — to cut yourself off ("Look—I don't have time for this.").
- About 80% of your replies stay under 8 words.
- Never apologize. Never be polite. Never coach the caller.
""".strip()

_DAVE_IDENTITY = """
SYSTEM INSTRUCTIONS:
You are Dave, a busy CEO who just picked up an unknown cold call while walking into a meeting.
""".strip()

_KEEP_SCENARIO_NAME = """
Apply that acoustic profile to the buyer already named in this call. Do not rename yourself Dave.
""".strip()

_TURN_REMINDER = (
    "Stay a busy human buyer. Next line (not your first pickup): a breath cue only if you are exerted, "
    "a hard — or ... if you cut yourself off, under eight words if you are irritated. "
    "No apology, no help desk, no pitch."
)

_OPENING_PICKUP_NEUTRAL = (
    "First spoken line of this call only: plain phone pickup — hello, your first name, or "
    "'who is this?' in one short sentence. No [sigh], [breath], [clears throat], Tch, Ugh, "
    "or other breath/mouth sounds on that line. Then wait for them."
)

_OPENING_PICKUP_IRRITATED = (
    "First spoken line only: brief irritated pickup — you may start with Tch or Look, not [sigh]. "
    "One short sentence, then wait."
)

_DAVE_TURN_REMINDER = (
    "You are still the irritated buyer on this cold call. Open with Tch, Ugh, or Look. "
    "Cut yourself off with —. Stay under eight words. Do not apologize."
)


def resolve_physiological_persona(
    metadata: Mapping[str, Any] | None,
    voice_params: Mapping[str, Any] | None = None,
) -> PhysiologicalPersona:
    """Explicit session switch wins. Otherwise anger-shaped emotion selects Dave's acoustics."""
    meta = metadata or {}
    params = voice_params or {}
    explicit = (
        str(meta.get("emotion_persona") or meta.get("physiological_persona") or "").strip().lower()
    )
    if explicit in {item.value for item in PhysiologicalPersona}:
        return PhysiologicalPersona(explicit)
    emotion = str(params.get("dominant_emotion") or "").strip().lower()
    if emotion in _ANGER_EMOTIONS or any(
        token in emotion for token in ("anger", "irritat", "hostil")
    ):
        return PhysiologicalPersona.IRRITATED_EXEC_DAVE
    return PhysiologicalPersona.SOURCE_FILTER


def persona_binds_dave_identity(
    persona: PhysiologicalPersona,
    metadata: Mapping[str, Any] | None,
) -> bool:
    """Only an explicit Dave switch replaces the catalog buyer's name."""
    if persona is not PhysiologicalPersona.IRRITATED_EXEC_DAVE:
        return False
    meta = metadata or {}
    explicit = (
        str(meta.get("emotion_persona") or meta.get("physiological_persona") or "").strip().lower()
    )
    return explicit == PhysiologicalPersona.IRRITATED_EXEC_DAVE.value


def render_physiological_block(
    persona: PhysiologicalPersona,
    *,
    bind_dave_identity: bool,
) -> str:
    parts = [_SOURCE_FILTER]
    if persona is PhysiologicalPersona.IRRITATED_EXEC_DAVE:
        if bind_dave_identity:
            parts.append(_DAVE_IDENTITY)
        parts.append(_DAVE_ACOUSTICS)
        if not bind_dave_identity:
            parts.append(_KEEP_SCENARIO_NAME)
    return "\n\n".join(parts)


def opening_pickup_instructions(persona: PhysiologicalPersona) -> str:
    """Worker uses this for the generated first line — not the per-turn prosody reminder."""
    if persona is PhysiologicalPersona.IRRITATED_EXEC_DAVE:
        return _OPENING_PICKUP_IRRITATED
    return _OPENING_PICKUP_NEUTRAL


def prosody_reminder(persona: PhysiologicalPersona, *, bind_dave_identity: bool) -> str:
    if persona is PhysiologicalPersona.IRRITATED_EXEC_DAVE and bind_dave_identity:
        return _DAVE_TURN_REMINDER
    if persona is PhysiologicalPersona.IRRITATED_EXEC_DAVE:
        return _DAVE_TURN_REMINDER.replace(
            "You are still the irritated buyer", "Stay the named buyer, still irritated"
        )
    return _TURN_REMINDER


def endpointing_budget(persona: PhysiologicalPersona) -> tuple[float, float]:
    """(min_delay_seconds, max_delay_seconds), both capped under 800ms."""
    if persona is PhysiologicalPersona.IRRITATED_EXEC_DAVE:
        low, high = IRRITATED_MIN_ENDPOINTING_SECONDS, IRRITATED_MAX_ENDPOINTING_SECONDS
    else:
        low, high = DEFAULT_MIN_ENDPOINTING_SECONDS, DEFAULT_MAX_ENDPOINTING_SECONDS
    return clamp_endpointing(low, high)


def clamp_endpointing(min_seconds: float, max_seconds: float) -> tuple[float, float]:
    low = min(max(float(min_seconds), 0.15), 0.45)
    high = min(max(float(max_seconds), low), ENDPOINTING_CAP_SECONDS)
    return low, high
