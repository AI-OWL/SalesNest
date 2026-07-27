"""Lightweight intent detection (no extra LLM round-trip)."""

from __future__ import annotations

import re
from typing import Literal

Intent = Literal["question", "ticket", "navigation", "greeting"]


_TICKET_RE = re.compile(
    r"\b(create|open|raise|file|submit)\b.*\b(ticket|issue|bug|incident)\b"
    r"|\b(ticket|bug report|report a bug|escalat)\b",
    re.I,
)
_NAV_RE = re.compile(
    r"\b(where|how do i|how to|navigate|find|go to|open the)\b",
    re.I,
)
_GREET_RE = re.compile(r"^\s*(hi|hello|hey|good (morning|afternoon|evening))\b", re.I)


def detect_intent(message: str, *, force_ticket: bool = False) -> Intent:
    if force_ticket or _TICKET_RE.search(message):
        return "ticket"
    if _GREET_RE.match(message) and len(message) < 40:
        return "greeting"
    if _NAV_RE.search(message):
        return "navigation"
    return "question"


def suggest_priority(message: str) -> str:
    m = message.lower()
    if any(
        w in m for w in ("down", "outage", "cannot login", "can't login", "data leak", "security")
    ):
        return "P0"
    if any(w in m for w in ("voice", "call failed", "cannot assign", "can't assign", "broken")):
        return "P1"
    if any(w in m for w in ("slow", "confusing", "ui", "typo")):
        return "P3"
    return "P2"
