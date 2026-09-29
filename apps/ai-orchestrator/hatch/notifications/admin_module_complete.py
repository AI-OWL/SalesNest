"""
Push module-completion notifications to org admins (profile notification inbox).
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.features.client_compat import notification_feed as nf

logger = logging.getLogger(__name__)


def _append_inbox_item(profile: Any, item: Dict[str, Any]) -> None:
    od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
    inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
    pushed: List[Dict[str, Any]] = list(inbox.get("pushed_items") or [])
    item_id = item.get("id")
    if item_id:
        pushed = [p for p in pushed if p.get("id") != item_id]
    pushed.append(item)
    inbox = {**inbox, "pushed_items": pushed[-50:]}
    profile.onboarding_data = {**od, nf.INBOX_KEY: inbox}


def notify_admins_module_completed(
    db: Any,
    *,
    organization_id: Any,
    rep_profile: Any,
    module_title: str,
    module_id: str,
    performance: Dict[str, Any],
) -> int:
    """
    Notify owner/admin profiles in the org when a rep completes a module (e.g. Company Information).
    Returns count of admins notified.
    """
    from app.models.profiles import Profile

    admins = (
        db.query(Profile)
        .filter(
            Profile.organization_id == organization_id,
            Profile.role.in_(["admin"]),
        )
        .all()
    )
    rep_name = (getattr(rep_profile, "full_name", None) or "A rep").strip()
    now = datetime.now(timezone.utc)
    score = performance.get("score")
    passed = performance.get("passed")
    summary = performance.get("summary") or performance.get("mentor_summary") or ""
    criteria = performance.get("criteria") or performance.get("rubric") or []

    body_parts = [f"{rep_name} completed «{module_title}»."]
    if score is not None:
        body_parts.append(f"Voice score: {score}.")
    if passed is not None:
        body_parts.append("Passed certification." if passed else "Did not pass certification yet.")
    if summary:
        body_parts.append(str(summary)[:500])
    if isinstance(criteria, list) and criteria:
        body_parts.append("Criteria: " + "; ".join(str(c) for c in criteria[:5]))

    notified = 0
    for admin in admins:
        if str(admin.id) == str(getattr(rep_profile, "id", "")):
            continue
        nid = f"module_complete_{module_id}_{rep_profile.id}"
        _append_inbox_item(
            admin,
            {
                "id": nid,
                "type": "module_completed",
                "title": f"Module completed: {module_title}",
                "body": " ".join(body_parts)[:1200],
                "created_at": now.isoformat(),
                "action_url": "/hatch/admin/monitoring",
                "action_label": "View team progress",
                "metadata": {
                    "module_id": module_id,
                    "rep_id": str(rep_profile.id),
                    "rep_name": rep_name,
                    "performance": performance,
                },
            },
        )
        notified += 1
    return notified


def performance_from_assessment(
    *,
    best_score: Optional[int],
    passing_score: int,
    mentor_summary: Optional[str] = None,
    rubric: Optional[List[str]] = None,
) -> Dict[str, Any]:
    passed = best_score is not None and int(best_score) >= int(passing_score)
    return {
        "score": best_score,
        "passing_score": passing_score,
        "passed": passed,
        "summary": mentor_summary,
        "criteria": rubric or [],
    }
