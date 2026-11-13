"""Deterministic performance suggestion groups (+ optional AI labels)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from .picker import _METRICS_CTE
from .schemas import SuggestionGroupOut


def _now() -> datetime:
    return datetime.now(timezone.utc)


def build_deterministic_groups(db: Session, org_id: UUID) -> list[dict[str, Any]]:
    sql = text(
        f"""
        {_METRICS_CTE}
        SELECT * FROM rep_base
        """
    )
    rows = list(db.execute(sql, {"org_id": org_id}).mappings().all())
    now = _now()
    cutoff_new = now - timedelta(days=30)
    cutoff_inactive = now - timedelta(days=14)

    needs_help: list[UUID] = []
    top: list[UUID] = []
    new_joiners: list[UUID] = []
    inactive: list[UUID] = []

    for r in rows:
        uid = r["user_id"]
        overall = r["overall_pct"]
        joined = r["account_joined_at"] or r["hatch_enrolled_at"]
        last = r["last_practice_at"]

        if overall is not None and float(overall) < 60:
            needs_help.append(uid)
        if overall is not None and float(overall) >= 85:
            top.append(uid)
        if joined is not None and joined >= cutoff_new:
            new_joiners.append(uid)
        if last is None or last < cutoff_inactive:
            inactive.append(uid)

    return [
        {
            "key": "needs_help",
            "template_name": "Needs coaching",
            "template_rationale": "Reps with overall score under 60%.",
            "user_ids": needs_help,
            "aggregates": {"count": len(needs_help), "threshold": 60},
        },
        {
            "key": "top_performers",
            "template_name": "Top performers",
            "template_rationale": "Reps averaging 85%+ overall.",
            "user_ids": top,
            "aggregates": {"count": len(top), "threshold": 85},
        },
        {
            "key": "new_joiners_30d",
            "template_name": "New joiners (30 days)",
            "template_rationale": "Joined in the last 30 days.",
            "user_ids": new_joiners,
            "aggregates": {"count": len(new_joiners), "days": 30},
        },
        {
            "key": "inactive_14d",
            "template_name": "Inactive 14+ days",
            "template_rationale": "No completed practice in 14+ days.",
            "user_ids": inactive,
            "aggregates": {"count": len(inactive), "days": 14},
        },
    ]


def apply_labels(
    groups: list[dict[str, Any]],
    ai_labels: Optional[dict[str, dict[str, str]]] = None,
) -> list[SuggestionGroupOut]:
    out: list[SuggestionGroupOut] = []
    for g in groups:
        labeled = bool(ai_labels and g["key"] in ai_labels)
        name = g["template_name"]
        rationale = g["template_rationale"]
        if labeled:
            name = ai_labels[g["key"]].get("name") or name  # type: ignore[index]
            rationale = ai_labels[g["key"]].get("rationale") or rationale  # type: ignore[index]
        ids = list(g["user_ids"])
        out.append(
            SuggestionGroupOut(
                key=g["key"],
                name=name,
                rationale=rationale,
                user_ids=ids,
                count=len(ids),
                ai_labeled=labeled,
            )
        )
    return out
