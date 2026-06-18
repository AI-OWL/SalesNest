"""Strict state machine for unified call sessions."""

from __future__ import annotations

from typing import FrozenSet

SessionState = str

LIVE = "LIVE"
PROCESSING = "PROCESSING"
PENDING_REP_REVIEW = "PENDING_REP_REVIEW"
RELEASED_TO_ADMIN = "RELEASED_TO_ADMIN"

ALL_STATES: FrozenSet[str] = frozenset({LIVE, PROCESSING, PENDING_REP_REVIEW, RELEASED_TO_ADMIN})

_TRANSITIONS: dict[str, FrozenSet[str]] = {
    LIVE: frozenset({PROCESSING}),
    PROCESSING: frozenset({PENDING_REP_REVIEW, PROCESSING}),
    PENDING_REP_REVIEW: frozenset({RELEASED_TO_ADMIN}),
    RELEASED_TO_ADMIN: frozenset(),
}


class InvalidSessionTransition(Exception):
    def __init__(self, current: str, target: str):
        super().__init__(f"Cannot transition {current} → {target}")
        self.current = current
        self.target = target


def can_transition(current: str, target: str) -> bool:
    return target in _TRANSITIONS.get(current, frozenset())


def assert_transition(current: str, target: str) -> None:
    if not can_transition(current, target):
        raise InvalidSessionTransition(current, target)


def rep_can_view(state: str, *, is_owner: bool, is_admin: bool) -> bool:
    if is_owner:
        return True
    if is_admin:
        return state in ALL_STATES
    return False


def admin_blocked_during_rep_review(state: str, *, is_owner: bool, is_admin: bool) -> bool:
    """Org admins may review rep calls before release for coaching oversight."""
    return False
