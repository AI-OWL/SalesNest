"""Alerts History — immutable trust ledger + summary strip metrics."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Optional
from uuid import uuid4

from .algorithms import (
    detect_recurrence,
    ensure_aware,
    parse_iso,
    resolution_summary,
    utcnow,
)
from .types import AlertOutcome, OwnerActionTaken


def _label_for_action(action: Optional[str]) -> str:
    mapping = {
        OwnerActionTaken.MESSAGED_MANAGER.value: "Messaged Manager",
        OwnerActionTaken.APPROVED_UPDATE.value: "Approved Update",
        OwnerActionTaken.SNOOZED.value: "Snoozed",
        OwnerActionTaken.DISMISSED.value: "Dismissed",
        OwnerActionTaken.MARKED_REVIEWED.value: "Marked Reviewed",
        OwnerActionTaken.NO_ACTION.value: "No Action",
    }
    return mapping.get(action or "", "No Action")


def _label_for_outcome(outcome: str) -> str:
    return {
        AlertOutcome.RESOLVED.value: "Resolved",
        AlertOutcome.STILL_OPEN.value: "Still open",
        AlertOutcome.EXPIRED_NO_ACTION.value: "Expired without action",
        AlertOutcome.RECURRED.value: "Recurred",
    }.get(outcome, outcome)


def build_history_record_from_digest_action(
    *,
    entry: dict[str, Any],
    owner_action: str,
    prior_history: list[dict[str, Any]],
) -> dict[str, Any]:
    """Create an immutable history row when the owner acts on a digest entry."""
    now = utcnow()
    raised = parse_iso(entry.get("timestamp")) or now
    days_open = max(0, (now.date() - ensure_aware(raised).date()).days)

    # Resolution definition (v1):
    # - dismiss / mark_reviewed → resolved (owner closed intentionally)
    # - messaged_manager / approved_update → still_open until follow-up cycle
    # - snooze → still_open (temporary)
    if owner_action in {
        OwnerActionTaken.DISMISSED.value,
        OwnerActionTaken.MARKED_REVIEWED.value,
    }:
        outcome = AlertOutcome.RESOLVED.value
        resolved_at = now
    elif owner_action == OwnerActionTaken.SNOOZED.value:
        outcome = AlertOutcome.STILL_OPEN.value
        resolved_at = None
    else:
        outcome = AlertOutcome.STILL_OPEN.value
        resolved_at = None

    recurred_from = detect_recurrence(
        prior_history,
        store_id=str(entry.get("store_id")),
        alert_type=str(entry.get("alert_type") or entry.get("topic_category")),
        raised_at=raised,
        get_store_id=lambda r: r.get("store_id"),
        get_alert_type=lambda r: r.get("alert_type"),
        get_date=lambda r: parse_iso(r.get("date")) or now,
        get_outcome=lambda r: str(r.get("outcome")),
        get_id=lambda r: r.get("id"),
    )
    if recurred_from and outcome == AlertOutcome.RESOLVED.value:
        # Mark this raise as a recurrence of a prior closed flag
        outcome = AlertOutcome.RECURRED.value

    timeline = [
        {
            "stage": "raised",
            "date": ensure_aware(raised).isoformat(),
            "label": f"Raised — {entry.get('alert_type') or 'Alert'}",
        },
        {
            "stage": "action_taken",
            "date": now.isoformat(),
            "label": _label_for_action(owner_action),
        },
    ]
    if resolved_at or outcome in {
        AlertOutcome.RESOLVED.value,
        AlertOutcome.RECURRED.value,
        AlertOutcome.EXPIRED_NO_ACTION.value,
    }:
        timeline.append(
            {
                "stage": "outcome",
                "date": (resolved_at or now).isoformat(),
                "label": _outcome_plain(outcome, days_open),
            }
        )

    return {
        "id": f"ah_{uuid4().hex[:16]}",
        "date": ensure_aware(raised).isoformat(),
        "store_id": str(entry.get("store_id")),
        "store_name": entry.get("store_name"),
        "alert_type": entry.get("alert_type") or "Alert",
        "owner_action_taken": owner_action,
        "outcome": outcome,
        "days_open": days_open,
        "resolved_at": resolved_at.isoformat() if resolved_at else None,
        "recurred_from_id": recurred_from,
        "timeline": timeline,
        "detail": {
            "headline": entry.get("headline"),
            "detail_line": entry.get("detail_line"),
            "trigger_explanation": entry.get("trigger_explanation"),
            "supporting_metric": entry.get("supporting_metric"),
            "source_object_ref": entry.get("source_object_ref"),
        },
    }


def build_history_record_from_action_decision(
    *,
    item: dict[str, Any],
    decision: str,
    prior_history: list[dict[str, Any]],
) -> dict[str, Any]:
    now = utcnow()
    owner_action = (
        OwnerActionTaken.APPROVED_UPDATE.value
        if decision == "approved"
        else OwnerActionTaken.DISMISSED.value
    )
    raised = parse_iso(item.get("expires_at"))
    # Approximate raise time as expires_at - typical TTL
    if raised:
        raised = ensure_aware(raised) - timedelta(days=7)
    else:
        raised = now - timedelta(days=3)
    days_open = max(0, (now.date() - raised.date()).days)
    outcome = (
        AlertOutcome.RESOLVED.value
        if decision == "approved"
        else AlertOutcome.RESOLVED.value
    )
    if decision == "declined":
        outcome = AlertOutcome.RESOLVED.value

    recurred_from = detect_recurrence(
        prior_history,
        store_id=str(item.get("store_id")),
        alert_type=str(item.get("alert_type") or item.get("request_type")),
        raised_at=raised,
        get_store_id=lambda r: r.get("store_id"),
        get_alert_type=lambda r: r.get("alert_type"),
        get_date=lambda r: parse_iso(r.get("date")) or now,
        get_outcome=lambda r: str(r.get("outcome")),
        get_id=lambda r: r.get("id"),
    )

    timeline = [
        {
            "stage": "raised",
            "date": raised.isoformat(),
            "label": f"Suggested — {item.get('request_type')}",
        },
        {
            "stage": "action_taken",
            "date": now.isoformat(),
            "label": "Approved Update" if decision == "approved" else "Declined",
        },
        {
            "stage": "outcome",
            "date": now.isoformat(),
            "label": _outcome_plain(outcome, days_open),
        },
    ]

    return {
        "id": f"ah_{uuid4().hex[:16]}",
        "date": raised.isoformat(),
        "store_id": str(item.get("store_id")),
        "store_name": item.get("store_name"),
        "alert_type": item.get("alert_type") or item.get("request_type"),
        "owner_action_taken": owner_action,
        "outcome": AlertOutcome.RECURRED.value if recurred_from else outcome,
        "days_open": days_open,
        "resolved_at": now.isoformat(),
        "recurred_from_id": recurred_from,
        "timeline": timeline,
        "detail": {
            "headline": item.get("headline"),
            "detail_line": item.get("reason_line"),
            "trigger_explanation": item.get("reason_line"),
            "impact_estimate": item.get("impact_estimate"),
        },
    }


def _outcome_plain(outcome: str, days_open: int) -> str:
    if outcome == AlertOutcome.RESOLVED.value:
        return f"Resolved in {days_open} day{'s' if days_open != 1 else ''}"
    if outcome == AlertOutcome.STILL_OPEN.value:
        return "Escalated — still open"
    if outcome == AlertOutcome.EXPIRED_NO_ACTION.value:
        return "No action — auto-expired"
    if outcome == AlertOutcome.RECURRED.value:
        return f"Recurred {days_open} days later" if days_open else "Recurred"
    return _label_for_outcome(outcome)


def synthesize_seed_history(
    *,
    digest_entries: list[dict[str, Any]],
    persisted: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    Merge immutable persisted history with open digest entries as still_open rows
    (so the ledger isn't empty on first visit). Persisted rows win on id collision.
    """
    now = utcnow()
    by_key: dict[str, dict[str, Any]] = {}
    for row in persisted:
        if isinstance(row, dict) and row.get("id"):
            by_key[str(row["id"])] = row

    # Also index by store+alert for open synthesis
    closed_keys = {
        (str(r.get("store_id")), str(r.get("alert_type")))
        for r in by_key.values()
        if str(r.get("outcome")) in {
            AlertOutcome.RESOLVED.value,
            AlertOutcome.EXPIRED_NO_ACTION.value,
            AlertOutcome.RECURRED.value,
        }
    }

    for entry in digest_entries:
        key = (str(entry.get("store_id")), str(entry.get("alert_type")))
        # Skip synthesizing if owner already closed this flavor recently
        if key in closed_keys and entry.get("read_status") == "read":
            continue
        syn_id = f"ah_open_{entry['id']}"
        if syn_id in by_key:
            continue
        raised = parse_iso(entry.get("timestamp")) or now
        days_open = max(0, (now.date() - ensure_aware(raised).date()).days)
        owner_action = entry.get("owner_action") or OwnerActionTaken.NO_ACTION.value
        by_key[syn_id] = {
            "id": syn_id,
            "date": ensure_aware(raised).isoformat(),
            "store_id": str(entry.get("store_id")),
            "store_name": entry.get("store_name"),
            "alert_type": entry.get("alert_type") or "Alert",
            "owner_action_taken": owner_action,
            "outcome": AlertOutcome.STILL_OPEN.value,
            "days_open": days_open,
            "resolved_at": None,
            "recurred_from_id": None,
            "timeline": [
                {
                    "stage": "raised",
                    "date": ensure_aware(raised).isoformat(),
                    "label": f"Raised — {entry.get('alert_type') or 'Alert'}",
                }
            ],
            "detail": {
                "headline": entry.get("headline"),
                "detail_line": entry.get("detail_line"),
                "trigger_explanation": entry.get("trigger_explanation"),
                "supporting_metric": entry.get("supporting_metric"),
            },
        }

    rows = list(by_key.values())
    rows.sort(key=lambda r: parse_iso(r.get("date")) or now, reverse=True)
    return rows


def history_summary_strip(records: list[dict[str, Any]]) -> dict[str, Any]:
    metrics = resolution_summary(
        records,
        get_outcome=lambda r: str(r.get("outcome")),
        get_days_open=lambda r: r.get("days_open"),
        get_resolved_at=lambda r: r.get("resolved_at"),
        within_days=14,
    )
    return {
        **metrics,
        "within_days": 14,
        "headline": (
            f"{metrics['resolution_rate_within_window']:.0f}% of flags resolved within 14 days"
            f" · average time-to-resolution: {metrics['avg_days_to_resolution']} days"
        ),
        "recurrence_headline": (
            f"{metrics['recurrence_rate']:.0f}% recurrence within 60 days"
        ),
    }
