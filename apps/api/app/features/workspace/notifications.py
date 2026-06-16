"""Notify org admins when a rep has not connected required workspace tools."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.auth.role_model import is_admin_role
from app.features.client_compat import notification_feed as nf
from app.models.profiles import Profile

from .team_status import get_team_workspace_providers, rep_missing_required_providers

logger = logging.getLogger(__name__)


def _append_inbox_item(profile: Any, item: Dict[str, Any]) -> None:
    od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
    inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
    pushed: List[Dict[str, Any]] = list(inbox.get("pushed_items") or [])
    item_id = item.get("id")
    pushed = [p for p in pushed if p.get("id") != item_id]
    pushed.append(item)
    inbox = {**inbox, "pushed_items": pushed[-50:]}
    profile.onboarding_data = {**od, nf.INBOX_KEY: inbox}


def _provider_label(provider: str) -> str:
    return provider.replace("_", " ").replace("google ", "Google ").title()


def notify_admins_rep_workspace_gap(
    db: Session,
    *,
    organization_id: UUID,
    rep_profile: Profile,
    missing_providers: Optional[List[str]] = None,
    reason: str = "onboarding",
) -> int:
    """
    Push inbox notification to org admins when a rep is missing team workspace connections.
    Returns count of admins notified.
    """
    required = get_team_workspace_providers(db, organization_id)
    if not required:
        return 0

    missing = missing_providers
    if missing is None:
        missing = rep_missing_required_providers(db, rep_profile.id, organization_id)
    if not missing:
        return 0

    rep_name = (rep_profile.full_name or rep_profile.email or "A rep").strip()
    labels = [_provider_label(p) for p in missing]
    tools_txt = ", ".join(labels[:4])
    if len(labels) > 4:
        tools_txt += f" (+{len(labels) - 4} more)"

    admins = (
        db.query(Profile)
        .filter(Profile.organization_id == organization_id)
        .all()
    )
    admins = [a for a in admins if is_admin_role(a.role) and str(a.id) != str(rep_profile.id)]

    now = datetime.now(timezone.utc)
    notified = 0
    for admin in admins:
        nid = f"workspace_rep_gap_{rep_profile.id}"
        _append_inbox_item(
            admin,
            {
                "id": nid,
                "type": "workspace_rep_gap",
                "title": f"{rep_name} has not connected team workspace tools",
                "body": (
                    f"Missing: {tools_txt}. "
                    f"Your team uses these tools for coaching context — ask them to connect in Connected apps."
                )[:1200],
                "created_at": now.isoformat(),
                "action_url": "/settings/integrations#team-workspace-status",
                "action_label": "View team connections",
                "metadata": {
                    "rep_id": str(rep_profile.id),
                    "rep_name": rep_name,
                    "missing_providers": missing,
                    "reason": reason,
                },
            },
        )
        notified += 1

    if notified:
        logger.info(
            "Notified %s admin(s) about workspace gap for rep=%s missing=%s",
            notified,
            rep_profile.id,
            missing,
        )
    return notified
