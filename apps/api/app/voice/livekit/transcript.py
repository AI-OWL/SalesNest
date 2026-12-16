"""Helpers for LiveKit hang-up transcripts."""

from __future__ import annotations

import re

_USER_ROLES = {"user", "human", "rep", "learner", "salesrep"}
_AI_ROLES = {"assistant", "ai", "bot", "prospect", "persona"}

# STT often invents short fillers / punctuation from silence or room noise.
_STT_JUNK = re.compile(
    r"^(?:um+|uh+|hmm+|mm+|ah+|oh+|mhm+|huh+|okay|ok|yes|no|hi|hello|hey|"
    r"thanks|thank you|bye|\.+|…+\??|\?+)$",
    re.IGNORECASE,
)
# Greetings alone do not advance the conversation (spec P0 meaningful response).
_GREETING_ONLY = re.compile(
    r"^(?:"
    r"(?:hi|hello|hey|yo|hiya|howdy)(?:\s+(?:there|again|everyone|folks|team))?"
    r"|good\s+(?:morning|afternoon|evening)"
    r"|thanks?(?:\s+you)?(?:\s+(?:so\s+much|again))?"
    r"|bye|goodbye|see\s+ya|see\s+you"
    r")[.!?]*$",
    re.IGNORECASE,
)
_WORD_RE = re.compile(r"[A-Za-z']+")


def _entry_role(item: dict) -> str:
    return str(item.get("role") or item.get("speaker") or "").strip().lower()


def _entry_text(item: dict) -> str:
    return str(item.get("text") or item.get("content") or item.get("message") or "").strip()


def user_turn_is_meaningful(text: object) -> bool:
    """True when a rep line advances the conversation (not silence/filler/greeting/repeats)."""
    raw = str(text or "").strip()
    if len(raw) < 8:
        return False
    if _STT_JUNK.match(raw):
        return False
    if _GREETING_ONLY.match(raw):
        return False
    words = _WORD_RE.findall(raw)
    if len(words) < 2:
        return False
    lowered = [w.lower() for w in words]
    # Repeated words alone ("yeah yeah yeah") do not qualify.
    if len(set(lowered)) == 1:
        return False
    letter_chars = sum(len(w) for w in words)
    # Prefer 3+ words; allow 2 content words only when substantial.
    if len(words) < 3 and letter_chars < 12:
        return False
    return letter_chars >= 6


def transcript_has_speech(entries: object) -> bool:
    """True when the learner spoke at least one meaningful turn (not just AI / STT junk)."""
    if not isinstance(entries, list):
        return False
    for item in entries:
        if not isinstance(item, dict):
            continue
        if _entry_role(item) not in _USER_ROLES:
            continue
        if user_turn_is_meaningful(_entry_text(item)):
            return True
    return False


def learner_speech_summary(entries: object) -> dict[str, int]:
    """Counts for logging / scoring gates."""
    turns = 0
    meaningful = 0
    chars = 0
    if not isinstance(entries, list):
        return {"user_turns": 0, "meaningful_turns": 0, "user_chars": 0}
    for item in entries:
        if not isinstance(item, dict):
            continue
        if _entry_role(item) not in _USER_ROLES:
            continue
        text = _entry_text(item)
        if not text:
            continue
        turns += 1
        chars += len(text)
        if user_turn_is_meaningful(text):
            meaningful += 1
    return {"user_turns": turns, "meaningful_turns": meaningful, "user_chars": chars}


def transcript_speaker_quality(entries: object) -> tuple[bool, str]:
    """
    Validate that speaker attribution is usable for evidence-based grading.

    Returns (ok, reason). Empty transcripts are handled by gradeability separately.
    """
    if not isinstance(entries, list):
        return False, "corrupt_transcript"
    if not entries:
        return True, "empty"
    labeled = 0
    ambiguous = 0
    for item in entries:
        if not isinstance(item, dict):
            ambiguous += 1
            continue
        role = _entry_role(item)
        text = _entry_text(item)
        if not text:
            continue
        if role in _USER_ROLES or role in _AI_ROLES:
            labeled += 1
        else:
            ambiguous += 1
    if labeled == 0 and ambiguous > 0:
        return False, "unreliable_speakers"
    if ambiguous > labeled:
        return False, "unreliable_speakers"
    return True, "ok"
