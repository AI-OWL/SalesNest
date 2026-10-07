"""Keep every desk session on one listing in step with that listing's last verification."""

from __future__ import annotations

from typing import Any, Callable

from .catalog import next_session_status


def listing_eligible(listing: Any) -> bool:
    return getattr(listing, "status", None) == "active" and bool(
        getattr(listing, "open_house_authorized", False)
    )


def reconcile(session: Any, listing: Any) -> bool:
    """Move a settled session to the status the listing now supports. Returns True on change."""
    if session.status in ("draft", "verifying") or listing is None:
        return False
    target = next_session_status(session.status, eligible=listing_eligible(listing))
    if session.status == "historical" and target == "historical":
        return False
    if target == session.status:
        return False
    session.status = target
    return True


def sync_listing_sessions(
    sessions: list[Any],
    listing: Any,
    *,
    on_stale: Callable[[Any], None] | None = None,
) -> list[Any]:
    """Apply reconcile to all sessions on the listing. Archived sessions keep their history too."""
    changed = []
    for session in sessions:
        before = session.status
        if reconcile(session, listing):
            changed.append(session)
            if before == "ready" and session.status == "stale" and on_stale is not None:
                on_stale(session)
    return changed
