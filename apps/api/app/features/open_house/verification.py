"""The one listing-status decision. Every checkpoint calls this, then the feed."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID

from .catalog import LISTING_STATUSES
from .errors import OpenHouseError


@dataclass(frozen=True)
class StatusDecision:
    status: str
    open_house_authorized: bool
    verification_source: str
    raw: dict[str, Any] | None
    eligible: bool
    reason: str
    action_required: str | None
    verified_at: datetime


@dataclass(frozen=True)
class VerificationResult:
    eligible: bool
    reason: str
    action_required: str | None
    status: str
    open_house_authorized: bool
    verified_at: datetime


def decide_from_snapshot(snapshot: Any, *, now: datetime | None = None) -> StatusDecision:
    """Turn a feed response into a status write. None and 'unavailable' both block."""
    moment = now or datetime.now(timezone.utc)
    if snapshot is None or getattr(snapshot, "status", None) in (None, "unavailable"):
        return StatusDecision(
            status="unknown",
            open_house_authorized=False,
            verification_source="mls_feed",
            raw=getattr(snapshot, "raw", None) if snapshot is not None else None,
            eligible=False,
            reason="status_unverifiable",
            action_required="Ask an agent or admin to verify this listing in the MLS directly.",
            verified_at=moment,
        )

    raw_status = str(getattr(snapshot, "status", "unknown") or "unknown").lower()
    status = raw_status if raw_status in LISTING_STATUSES else "unknown"
    authorized = bool(getattr(snapshot, "open_house_authorized", False))
    if status != "active":
        authorized_for_event = False
        eligible = False
        reason = f"status_is_{status}"
        action = "Live practice is blocked until a feed confirms this source. Historical practice is available."
    elif not authorized:
        authorized_for_event = False
        eligible = False
        reason = "open_house_not_authorized"
        action = "Live practice is blocked until a feed confirms this source. Historical practice is available."
    else:
        authorized_for_event = True
        eligible = True
        reason = "eligible"
        action = None

    raw = getattr(snapshot, "raw", None)
    return StatusDecision(
        status=status,
        open_house_authorized=authorized_for_event,
        verification_source="mls_feed",
        raw=raw if isinstance(raw, dict) else {"payload": raw} if raw is not None else None,
        eligible=eligible,
        reason=reason,
        action_required=action,
        verified_at=moment,
    )


def admin_override_decision(
    *,
    actor_id: UUID | None,
    reason: str | None,
    status: str,
    open_house_authorized: bool,
    now: datetime | None = None,
) -> StatusDecision:
    """Logged admin override. Manual entry, a PDF, or a pasted link cannot call this."""
    if actor_id is None or not (reason or "").strip():
        raise OpenHouseError(
            422,
            "An admin override needs the admin's user id and a written reason.",
        )
    if status not in LISTING_STATUSES or status == "unknown":
        raise OpenHouseError(422, "Choose a real listing status for an admin override.")
    moment = now or datetime.now(timezone.utc)
    eligible = status == "active" and bool(open_house_authorized)
    return StatusDecision(
        status=status,
        open_house_authorized=bool(open_house_authorized) and status == "active",
        verification_source="manual_admin_override",
        raw={"override_reason": reason.strip()},
        eligible=eligible,
        reason="admin_override" if eligible else f"status_is_{status}",
        action_required=(
            None
            if eligible
            else "Live practice is blocked until a feed confirms this source. Historical practice is available."
        ),
        verified_at=moment,
    )


def apply_status(
    listing: Any, decision: StatusDecision, *, actor_id: UUID | None, reason: str | None
) -> None:
    """Only writer for status and open_house_authorized."""
    if decision.verification_source not in ("mls_feed", "manual_admin_override"):
        raise OpenHouseError(
            403,
            "Listing status cannot be set from manual, pasted, or PDF input.",
        )
    if decision.verification_source == "manual_admin_override":
        if actor_id is None or not (reason or "").strip():
            raise OpenHouseError(
                422,
                "An admin override needs the admin's user id and a written reason.",
            )
        listing.override_actor_id = actor_id
        listing.override_reason = reason.strip()
    listing.status = decision.status
    listing.open_house_authorized = decision.open_house_authorized
    listing.verification_source = decision.verification_source
    listing.last_verified_at = decision.verified_at
    listing.raw_feed_payload = decision.raw
    listing.updated_at = decision.verified_at


def assert_live_allowed(result: VerificationResult) -> None:
    """Live mode requires eligible=True from this call. A stored flag is not enough."""
    if not result.eligible:
        raise OpenHouseError(
            409,
            "Live practice needs a fresh feed check that shows this source is active and authorized.",
        )


def resolve_practice_mode(requested: str, result: VerificationResult) -> tuple[str, str | None]:
    """Ineligible listings fall back to a labeled historical session. They are not silent."""
    if requested == "live_open_house" and result.eligible:
        return "live_open_house", None
    return (
        "historical_practice",
        "Historical practice. This source is not cleared for a live session.",
    )


def to_result(decision: StatusDecision) -> VerificationResult:
    return VerificationResult(
        eligible=decision.eligible,
        reason=decision.reason,
        action_required=decision.action_required,
        status=decision.status,
        open_house_authorized=decision.open_house_authorized,
        verified_at=decision.verified_at,
    )


def due_for_recheck(
    *,
    last_verified_at: datetime | None,
    upcoming_open_house_at: datetime | None,
    now: datetime,
    interval: timedelta,
) -> bool:
    """Scheduled recheck only for listings that still have an upcoming open house."""
    if upcoming_open_house_at is None:
        return False
    event = upcoming_open_house_at
    if event.tzinfo is None:
        event = event.replace(tzinfo=timezone.utc)
    moment = now if now.tzinfo else now.replace(tzinfo=timezone.utc)
    if event < moment:
        return False
    if last_verified_at is None:
        return True
    checked = (
        last_verified_at
        if last_verified_at.tzinfo
        else last_verified_at.replace(tzinfo=timezone.utc)
    )
    return moment - checked >= interval


def prep_nudge_due(
    *,
    upcoming_open_house_at: datetime | None,
    prep_notified_at: datetime | None,
    now: datetime,
    window: timedelta,
) -> bool:
    if upcoming_open_house_at is None or prep_notified_at is not None:
        return False
    event = upcoming_open_house_at
    if event.tzinfo is None:
        event = event.replace(tzinfo=timezone.utc)
    moment = now if now.tzinfo else now.replace(tzinfo=timezone.utc)
    delta = event - moment
    return timedelta(0) <= delta <= window


def staleness_effects() -> dict[str, str | bool]:
    """Status changes flip the brief. They do not delete practice history."""
    return {
        "briefs": "mark_stale",
        "practice_sessions": "preserve",
        "delete_history": False,
    }
