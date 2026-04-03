"""
Inbound vs outbound framing for SalesNest training voice sessions.

Stored on TrainingSession.session_metadata as call_direction: "inbound" | "outbound".
Default outbound preserves legacy behaviour (agent dials customer).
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
The **real estate professional** called YOU. You did not initiate this contact. You may be busy, skeptical,
or guarded. It is appropriate to be brief until they earn context. Do not act as if you
requested this conversation unless the scenario text explicitly says you did.
""".strip()

_INBOUND_SUFFIX = """
## Call direction (training frame) — INBOUND
YOU placed this call to the **real estate professional** (e.g. after a listing, ad, referral, or open house).
You have a reason for calling and expect them to help — but stay fully in your persona as the **customer**.
You are not a cold callee wondering who is on the line; you chose to connect.
If your first line is scripted below, deliver it naturally while keeping this framing for the rest of the call.
""".strip()


def call_direction_system_prompt_suffix(direction: CallDirection) -> str:
    if direction == "inbound":
        return _INBOUND_SUFFIX
    return _OUTBOUND_SUFFIX
