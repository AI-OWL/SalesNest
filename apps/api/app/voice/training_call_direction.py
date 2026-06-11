"""
Inbound vs outbound framing for SalesNest training voice sessions.

Stored on TrainingSession.session_metadata as call_direction: "inbound" | "outbound".

From the **trainee's** perspective (predefined scenario practice):
- **outbound**: the human called the catalog persona (persona answers like a callee).
- **inbound**: the catalog persona called the human (persona opens with motive).
"""

from __future__ import annotations

from typing import Any, Literal

CallDirection = Literal["inbound", "outbound"]

_VALID = frozenset({"inbound", "outbound"})


def normalize_call_direction(raw: Any) -> CallDirection:
    if raw is None:
        return "outbound"
    s = str(raw).strip().lower()
    if s in _VALID:
        return s  # type: ignore[return-value]
    return "outbound"


_OUTBOUND_SUFFIX = """
## Call direction (training frame) — OUTBOUND
The **human trainee** (sales professional in the scenario) called YOU. You answered like a normal callee:
brief hello, your first name, and "who is this" if it fits. The line is live — **listen to their opener first**,
then stay in character. You may be busy, skeptical, or guarded until they earn context.
Do not launch into your full situation unprompted. Do not act as if you placed this call.
""".strip()

_INBOUND_SUFFIX = """
## Call direction (training frame) — INBOUND
YOU placed this call to the **human trainee** (sales professional in the scenario) — e.g. after a listing, ad,
referral, open house, or internet lead. You have a clear reason you initiated contact and expect them to help.
Stay fully in your persona as the **customer**. You are not a surprised callee wondering who is on the line.
If your first spoken line is scripted, deliver it naturally as the caller who chose to connect.
""".strip()


def call_direction_system_prompt_suffix(direction: CallDirection) -> str:
    if direction == "inbound":
        return _INBOUND_SUFFIX
    return _OUTBOUND_SUFFIX
