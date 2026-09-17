"""
Fast turn assessor: UP / DOWN / HOLD for buyer emotional-state transitions.

Uses a small OpenAI model with structured JSON. Falls back to a cheap heuristic
if the LLM call fails or times out — so voice turns never hang indefinitely.
"""

from __future__ import annotations

import json
import logging
import re
import time
from typing import Any, Optional, Sequence

from openai import AsyncOpenAI

from app.voice.emotion.buyer_emotional_state import (
    SIGNAL_BUSINESS_VALUE,
    SIGNAL_CALLBACK_REF,
    SIGNAL_CANNED,
    SIGNAL_DATA_PROOF,
    SIGNAL_DISCOVERY,
    SIGNAL_OBJECTION_ACK,
    SIGNAL_OBJECTION_DISMISS,
    SIGNAL_PAIN_POINT,
    SIGNAL_PITCH,
    SIGNAL_PREMATURE_PUSH,
    SIGNAL_QUESTION_FLOOD,
    SIGNAL_SOCIAL_PROOF,
    SIGNAL_TRANSACTIONAL,
    EmotionalState,
    TransitionDirection,
    TurnAssessment,
    normalize_state,
)

log = logging.getLogger(__name__)

_ASSESS_SYSTEM = """You classify ONE sales-rep utterance for how it should move a buyer's emotional state.

Return JSON only:
{"direction":"up"|"down"|"hold","reason":"short phrase","signals":["..."]}

UP signals (toward ENGAGED): pain_point (named a specific buyer pain), discovery (real question not pitch),
objection_ack (acknowledged objection without immediately countering), callback_ref (referenced earlier buyer words),
social_proof (industry/role-relevant proof), data_proof (concrete data/ROI/numbers), business_value (clear ROI/outcome).

DOWN signals: pitch (launched into pitch without discovery), objection_dismiss (talked over/dismissed objection),
question_flood (stacked many questions), canned ("I totally understand"/"great question"/"absolutely"),
premature_push (asked for next step while buyer still guarded/neutral), transactional (cold/robotic).

HOLD: normal exchange that neither builds nor breaks trust.

Rules:
- Prefer HOLD when unsure.
- direction must match the dominant signal set.
- reason max 12 words.
- signals: 0-4 items from the lists above.
"""


_CANNED_RE = re.compile(
    r"\b(i totally understand|great question|absolutely|that'?s a great point|"
    r"i hear you|makes sense|fair enough)\b",
    re.I,
)
_PITCH_RE = re.compile(
    r"\b(our (platform|solution|product|company)|we (help|offer|provide)|"
    r"what we do is|let me (tell|show|walk) you)\b",
    re.I,
)
_DISCOVERY_RE = re.compile(
    r"\b(what|how|why|when|where|who|tell me|curious|walk me through)\b",
    re.I,
)
_PUSH_RE = re.compile(
    r"\b(book|schedule|calendar|demo|next step|sign up|get started|are you free|"
    r"can we (meet|set up)|pencil (you|us) in)\b",
    re.I,
)
_PROOF_RE = re.compile(
    r"\b(\d+\s*%|roi|case study|benchmark|data shows|according to|proof|"
    r"customers? like you|similar (companies|teams))\b",
    re.I,
)
_VALUE_RE = re.compile(
    r"\b(save|reduce|increase|revenue|margin|efficiency|timeline|implementation|"
    r"bottom line|payback)\b",
    re.I,
)
_OBJECTION_ACK_RE = re.compile(
    r"\b(i (get|understand) (that|why)|fair|valid concern|makes sense that|"
    r"before i (answer|respond)|tell me more about)\b",
    re.I,
)
# Specific buyer problem references — not canned empathy ("I understand your pain").
_PAIN_POINT_RE = re.compile(
    r"(?:"
    r"struggl(?:e|ing)\s+with\b|"
    r"challenge(?:s)?\s+with\b|"
    r"problem(?:s)?\s+with\b|"
    r"taking\s+too\s+long\s+to\b|"
    r"losing\s+deals\s+because\b|"
    r"your\s+team\s+is\s+(?:falling|missing|struggling|behind|losing|under)\b|"
    r"\b(?:ramp\s+time|quota\s+miss(?:es|ing)?|turnover|coverage\s+gap)\b"
    r")",
    re.I,
)
_CANNED_PAIN_RE = re.compile(
    r"\b(i understand your pain|feel your pain|know how painful|"
    r"i feel your pain)\b",
    re.I,
)
_OBJECTION_DISMISS_RE = re.compile(
    r"\b("
    r"but actually|"
    r"no,?\s+what i mean|"
    r"the thing is|"
    r"you don'?t need to worry|"
    r"that'?s not really an issue|"
    r"that'?s not (really )?(an )?issue|"
    r"we handle that|"
    r"don'?t worry about (that|it)"
    r")\b",
    re.I,
)
# Same markers as mark_buyer_objection — pending objection from last buyer turn.
_BUYER_OBJECTION_MARKERS = (
    "not interested",
    "too expensive",
    "no budget",
    "send me",
    "already have",
    "not a good time",
    "don't need",
    "happy with",
    "call me later",
    "not sure",
    "concern",
    "worried",
    "skeptical",
)


def _buyer_raised_objection(buyer_text: str) -> bool:
    t = (buyer_text or "").lower()
    return bool(t) and any(m in t for m in _BUYER_OBJECTION_MARKERS)


def heuristic_assess_turn(
    *,
    user_text: str,
    emotional_state: EmotionalState | str,
    recent_buyer_text: str = "",
) -> TurnAssessment:
    text = (user_text or "").strip()
    if not text:
        return TurnAssessment(TransitionDirection.HOLD, "empty utterance", [])

    state = normalize_state(emotional_state)
    signals: list[str] = []
    lower = text.lower()
    qmarks = text.count("?")
    word_count = len(text.split())

    if _CANNED_RE.search(text):
        signals.append(SIGNAL_CANNED)
    if _PITCH_RE.search(text) and not _DISCOVERY_RE.search(text):
        signals.append(SIGNAL_PITCH)
    if qmarks >= 2 or (
        qmarks >= 1 and len(re.findall(r"\?", text)) + lower.count(" and ") >= 2 and qmarks > 1
    ):
        # Two or more questions in one turn
        if qmarks >= 2:
            signals.append(SIGNAL_QUESTION_FLOOD)
    if _PUSH_RE.search(text) and state in (EmotionalState.GUARDED, EmotionalState.NEUTRAL):
        signals.append(SIGNAL_PREMATURE_PUSH)
    if _PROOF_RE.search(text):
        signals.append(SIGNAL_DATA_PROOF)
        signals.append(SIGNAL_SOCIAL_PROOF)
    if _VALUE_RE.search(text):
        signals.append(SIGNAL_BUSINESS_VALUE)
    if _DISCOVERY_RE.search(text) and "?" in text and SIGNAL_PITCH not in signals:
        signals.append(SIGNAL_DISCOVERY)
    if _OBJECTION_ACK_RE.search(text):
        signals.append(SIGNAL_OBJECTION_ACK)
    if (
        _PAIN_POINT_RE.search(text)
        and not _CANNED_PAIN_RE.search(text)
        and SIGNAL_CANNED not in signals
    ):
        signals.append(SIGNAL_PAIN_POINT)
    pending_objection = _buyer_raised_objection(recent_buyer_text)
    if pending_objection and SIGNAL_OBJECTION_ACK not in signals:
        if _OBJECTION_DISMISS_RE.search(text) or word_count < 8:
            signals.append(SIGNAL_OBJECTION_DISMISS)
    if recent_buyer_text:
        # crude callback: shared content word ≥5 chars
        buyer_words = {w for w in re.findall(r"[a-z]{5,}", recent_buyer_text.lower())}
        rep_words = {w for w in re.findall(r"[a-z]{5,}", lower)}
        if buyer_words & rep_words:
            signals.append(SIGNAL_CALLBACK_REF)
    if SIGNAL_PITCH in signals and SIGNAL_DISCOVERY not in signals:
        signals.append(SIGNAL_TRANSACTIONAL)

    down_signals = {
        SIGNAL_PITCH,
        SIGNAL_CANNED,
        SIGNAL_PREMATURE_PUSH,
        SIGNAL_QUESTION_FLOOD,
        SIGNAL_OBJECTION_DISMISS,
        SIGNAL_TRANSACTIONAL,
    }
    up_signals = {
        SIGNAL_DISCOVERY,
        SIGNAL_OBJECTION_ACK,
        SIGNAL_CALLBACK_REF,
        SIGNAL_SOCIAL_PROOF,
        SIGNAL_DATA_PROOF,
        SIGNAL_BUSINESS_VALUE,
        SIGNAL_PAIN_POINT,
    }

    down_hit = [s for s in signals if s in down_signals]
    up_hit = [s for s in signals if s in up_signals]

    if down_hit and not up_hit:
        return TurnAssessment(
            TransitionDirection.DOWN,
            f"rep signals: {', '.join(down_hit[:3])}",
            signals[:4],
        )
    if up_hit and not down_hit:
        return TurnAssessment(
            TransitionDirection.UP,
            f"rep signals: {', '.join(up_hit[:3])}",
            signals[:4],
        )
    if up_hit and down_hit:
        # Mixed — prefer HOLD unless pitch-heavy
        if SIGNAL_PITCH in down_hit or SIGNAL_PREMATURE_PUSH in down_hit:
            return TurnAssessment(
                TransitionDirection.DOWN, "pitch/push outweighed positives", signals[:4]
            )
        return TurnAssessment(TransitionDirection.HOLD, "mixed signals", signals[:4])
    return TurnAssessment(TransitionDirection.HOLD, "normal exchange", signals[:4])


async def llm_assess_turn(
    *,
    user_text: str,
    emotional_state: EmotionalState | str,
    disc_type: str = "S",
    recent_history: Sequence[dict[str, str]] | None = None,
    openai_api_key: str = "",
    model: str = "gpt-4o-mini",
    timeout_sec: float = 1.2,
) -> TurnAssessment:
    """
    Small-model structured assessment. On failure/timeout → heuristic.

    Latency tradeoff: callers should prefer awaiting this with a short timeout
    before the buyer reply when possible; otherwise apply one turn behind.
    """
    started = time.perf_counter()
    state = normalize_state(emotional_state)
    text = (user_text or "").strip()
    if not text:
        return TurnAssessment(TransitionDirection.HOLD, "empty utterance", [])

    fallback = heuristic_assess_turn(
        user_text=text,
        emotional_state=state,
        recent_buyer_text=_last_buyer(recent_history),
    )

    if not openai_api_key:
        return fallback

    hist_lines: list[str] = []
    for row in list(recent_history or [])[-6:]:
        role = "Rep" if row.get("role") == "user" else "Buyer"
        content = str(row.get("content") or "").strip()
        if content:
            hist_lines.append(f"{role}: {content[:240]}")

    user_prompt = (
        f"Current buyer state: {state.value}\n"
        f"Buyer DISC: {disc_type}\n"
        f"Recent context:\n" + ("\n".join(hist_lines) or "(none)") + "\n\n"
        f"Latest REP utterance:\n{text[:800]}\n"
    )

    try:
        client = AsyncOpenAI(api_key=openai_api_key, timeout=timeout_sec)
        resp = await client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": _ASSESS_SYSTEM},
                {"role": "user", "content": user_prompt},
            ],
            response_format={"type": "json_object"},
            max_tokens=120,
            temperature=0,
        )
        raw = (resp.choices[0].message.content or "").strip()
        data = json.loads(raw) if raw else {}
        direction = str(data.get("direction") or "hold").strip().lower()
        if direction not in ("up", "down", "hold"):
            direction = "hold"
        reason = str(data.get("reason") or "llm assessment").strip()[:120]
        signals = [str(s).strip() for s in (data.get("signals") or []) if str(s).strip()][:4]
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        log.info(
            "emotion_assess_llm direction=%s elapsed_ms=%s reason=%s",
            direction,
            elapsed_ms,
            reason,
        )
        return TurnAssessment(
            direction=TransitionDirection(direction),
            reason=reason or "llm assessment",
            signals=signals,
        )
    except Exception as exc:
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        log.warning(
            "emotion_assess_fallback elapsed_ms=%s error=%s",
            elapsed_ms,
            exc,
        )
        return fallback


def _last_buyer(history: Sequence[dict[str, str]] | None) -> str:
    if not history:
        return ""
    for row in reversed(list(history)):
        if row.get("role") in ("assistant", "ai", "bot"):
            return str(row.get("content") or "")
    return ""


def assessment_from_dict(data: Any) -> TurnAssessment:
    if not isinstance(data, dict):
        return TurnAssessment(TransitionDirection.HOLD, "invalid", [])
    direction = str(data.get("direction") or "hold").lower()
    if direction not in ("up", "down", "hold"):
        direction = "hold"
    return TurnAssessment(
        direction=TransitionDirection(direction),
        reason=str(data.get("reason") or "")[:200],
        signals=[str(s) for s in (data.get("signals") or [])][:6],
    )
