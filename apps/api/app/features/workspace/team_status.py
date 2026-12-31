"""Team-wide workspace connection compliance for admins."""

from __future__ import annotations

from typing import Dict, List, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.auth.role_model import is_admin_role
from app.features.invitations.service import normalize_invite_role
from app.features.team.org_rep_roster import invited_accepted_rep_clause
from app.models import Profile, WorkspaceConnection, WorkspaceUserConnection

from .user_data import CRM_PROVIDERS


def get_team_workspace_providers(db: Session, organization_id: UUID) -> List[str]:
    """Providers the team uses — org-level workspace connections, with admin user fallback."""
    org_rows = (
        db.query(WorkspaceConnection.provider)
        .filter(
            WorkspaceConnection.organization_id == organization_id,
            WorkspaceConnection.connection_kind == "workspace",
            WorkspaceConnection.status.in_(("connected", "error")),
            ~WorkspaceConnection.provider.in_(tuple(CRM_PROVIDERS)),
        )
        .all()
    )
    providers = {r[0] for r in org_rows}

    if not providers:
        admin_profiles = db.query(Profile).filter(Profile.organization_id == organization_id).all()
        admin_ids = [p.id for p in admin_profiles if is_admin_role(p.role)]
        if admin_ids:
            user_rows = (
                db.query(WorkspaceUserConnection.provider, WorkspaceUserConnection.metadata_)
                .filter(
                    WorkspaceUserConnection.profile_id.in_(admin_ids),
                    WorkspaceUserConnection.status.in_(("connected", "error")),
                )
                .all()
            )
            # An admin's personal Kota connection doesn't oblige reps to connect.
            providers = {p for p, meta in user_rows if "access" not in (meta or {})}

    return sorted(providers)


def _provider_label(provider: str) -> str:
    return provider.replace("_", " ").replace("google ", "Google ").title()


def build_team_connection_status(db: Session, organization_id: UUID) -> dict:
    required = get_team_workspace_providers(db, organization_id)

    profiles = (
        db.query(Profile)
        .filter(invited_accepted_rep_clause(organization_id))
        .order_by(Profile.created_at.asc())
        .all()
    )

    user_rows = (
        db.query(WorkspaceUserConnection)
        .filter(WorkspaceUserConnection.organization_id == organization_id)
        .all()
    )
    by_profile: Dict[str, Dict[str, WorkspaceUserConnection]] = {}
    for row in user_rows:
        by_profile.setdefault(str(row.profile_id), {})[row.provider] = row

    members: List[dict] = []
    rep_count = 0
    fully_connected = 0
    partial = 0
    none_connected = 0

    for profile in profiles:
        role = normalize_invite_role(profile.role)
        if role != "salesrep":
            continue

        rep_count += 1
        pid = str(profile.id)
        conn_map = by_profile.get(pid, {})
        provider_status: Dict[str, dict] = {}
        connected_n = 0

        for prov in required:
            row = conn_map.get(prov)
            status = row.status if row else "disconnected"
            if status in ("connected", "error"):
                connected_n += 1
            provider_status[prov] = {
                "status": status,
                "last_sync_at": row.last_sync_at.isoformat() if row and row.last_sync_at else None,
                "label": _provider_label(prov),
            }

        missing = [
            p
            for p in required
            if provider_status.get(p, {}).get("status") not in ("connected", "error")
        ]
        is_full = len(required) == 0 or len(missing) == 0

        if len(required) == 0:
            bucket = "n/a"
        elif is_full:
            fully_connected += 1
            bucket = "full"
        elif connected_n == 0:
            none_connected += 1
            bucket = "none"
        else:
            partial += 1
            bucket = "partial"

        members.append(
            {
                "profile_id": pid,
                "full_name": (profile.full_name or "").strip() or "Team member",
                "email": (profile.email or "").strip(),
                "role": role,
                "providers": provider_status,
                "connected_count": connected_n,
                "missing_count": len(missing),
                "missing_providers": missing,
                "is_fully_connected": is_full,
                "connection_bucket": bucket,
            }
        )

    return {
        "required_providers": required,
        "required_provider_labels": [_provider_label(p) for p in required],
        "members": members,
        "summary": {
            "total_reps": rep_count,
            "fully_connected": fully_connected,
            "partial": partial,
            "none_connected": none_connected,
            "required_count": len(required),
        },
    }


def rep_missing_required_providers(
    db: Session, profile_id: UUID, organization_id: UUID
) -> List[str]:
    required = get_team_workspace_providers(db, organization_id)
    if not required:
        return []

    connected = (
        db.query(WorkspaceUserConnection.provider)
        .filter(
            WorkspaceUserConnection.profile_id == profile_id,
            WorkspaceUserConnection.organization_id == organization_id,
            WorkspaceUserConnection.status.in_(("connected", "error")),
        )
        .all()
    )
    connected_set = {r[0] for r in connected}
    return [p for p in required if p not in connected_set]
