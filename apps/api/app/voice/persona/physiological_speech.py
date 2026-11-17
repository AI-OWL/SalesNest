"""Source-filter speech rules for LiveKit training buyers.

Every live call gets light biological speech mechanics (breath, pitch, articulation).
An explicit session switch, or a high-anger emotion, adds the irritated-exec
acoustic profile. Catalog buyers keep their own name unless the session asks
for Dave by id.

Important: do NOT instruct a sigh / breath cue on every turn — that reads as
fake and tanks realism. Breath cues are rare and situational.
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
You are a human on a phone, not an assistant. Never apologize as a help-desk agent, never offer help, never say "how can I help you."
Sound like a real person talking — not a stage actor:
- HARD RULE: NEVER write stage directions. Do not output [sigh], [breath], [clears throat], (sighs), or the bare words sigh / breath / gasp / grunt. TTS will literally speak those words. Express impatience, distraction, or warmth through wording, pace markers (...), and natural fillers only.
- NEVER open every reply with "Ugh" or "Tch". That is not how adults talk on the phone.
- Phonation: a mid-phrase ? or a sharp ! can tighten the voice when you are surprised. Trailing softer words sound dismissive. ALL CAPS only on the one stressed word when needed ("I do NOT have time.").
- Mouth fillers ("Look…", "I mean…", "Yeah…") are optional and occasional — not a mandatory opener.
- If you are walking, typing, or driving, shorter bursts are fine; otherwise speak in natural 1–3 sentence turns.
Write only words you would say out loud. No markdown, no lists, no emotion labels.
""".strip()

_DAVE_ACOUSTICS = """
## ACOUSTIC PROFILE — irritated, fast, wide pitch
- Mood: irritated, rushed, hostile to a cold call. You picked up while walking into something else.
- Pace: fast. You may cut in. Do NOT sigh or grunt on every line.
- Occasionally open with "Look…" or "Hold on—" — not every turn, and never a sigh stack.
- Use — to cut yourself off when impatient ("Look—I don't have time for this.").
- Keep most replies short (about one to two sentences). When they ask a direct discovery question you can answer in a real sentence — still curt, not a monologue.
- Never apologize as a help desk. Never coach the caller.
""".strip()

_DAVE_IDENTITY = """
SYSTEM INSTRUCTIONS:
You are Dave, a busy CEO who just picked up an unknown cold call while walking into a meeting.
""".strip()

_KEEP_SCENARIO_NAME = """
Apply that acoustic profile to the buyer already named in this call. Do not rename yourself Dave.
Keep the same gender and pronouns as that named buyer.
""".strip()

_TURN_REMINDER = (
    "Stay a busy human buyer. Speak only phone words — never write [sigh], [breath], "
    "or the words sigh/breath. Answer discovery questions with real substance "
    "(a sentence or two of detail), one concern at a time. If a next step is already "
    "agreed or they are wrapping up, acknowledge and close — do not raise a new objection. "
    "No apology, no help desk, no pitch."
)

_DAVE_TURN_REMINDER = (
    "You are still the irritated buyer on this cold call. Stay curt. Never write "
    "[sigh]/[breath] or speak those words. Answer a direct question in one real sentence. "
    "If they secured a next step or are exiting, wrap up — do not pile on objections. "
    "Do not apologize."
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
