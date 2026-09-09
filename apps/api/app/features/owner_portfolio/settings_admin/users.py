"""Build Users & Roles tab payload from profiles + invitations + overrides."""

from __future__ import annotations

from datetime import timedelta
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.team_invitations import TeamInvitation

from .algorithms import is_inactive, normalize_role, permission_summary, summarize_users, utcnow
from .types import UserRole, UserStatus


def _store_name_map(units: list[Organization]) -> dict[str, str]:
    return {str(u.id): u.name for u in units}


def _activity_from_override(ov: dict[str, Any]) -> list[dict[str, Any]]:
    raw = ov.get("activity_log") if isinstance(ov, dict) else None
    if not isinstance(raw, list):
        return []
    return [a for a in raw if isinstance(a, dict)][-20:]


def _seed_activity(role: str, name: str, now) -> list[dict[str, Any]]:
    """Lightweight placeholder activity when no override log exists."""
    if role == UserRole.OWNER.value:
        return [
            {
                "timestamp": (now - timedelta(days=2)).isoformat(),
                "action": "Reviewed portfolio overview",
                "detail": "Checked store health bands",
            }
        ]
    if role == UserRole.ADMIN.value:
        return [
            {
                "timestamp": (now - timedelta(days=7)).isoformat(),
                "action": "Approved DNA update",
                "detail": f"{name} confirmed a Company DNA change",
            },
            {
                "timestamp": (now - timedelta(days=12)).isoformat(),
                "action": "Invited salesreps",
                "detail": "Sent 2 invites",
            },
        ]
    return [
        {
            "timestamp": (now - timedelta(days=3)).isoformat(),
            "action": "Completed Hatch module",
            "detail": "Finished a required training module",
        }
    ]


def build_users(
    db: Session,
    *,
    group: Organization,
    units: list[Organization],
    state: dict[str, Any],
) -> list[dict[str, Any]]:
    now = utcnow()
    unit_ids = [u.id for u in units]
    all_org_ids = unit_ids + [group.id]
    name_map = _store_name_map(units)
    suspended = {str(x) for x in (state.get("suspended_user_ids") or [])}
    overrides: dict[str, Any] = state.get("user_overrides") or {}

    profiles = db.query(Profile).filter(Profile.organization_id.in_(all_org_ids)).all()

    users: list[dict[str, Any]] = []
    seen_emails: set[str] = set()

    for p in profiles:
        email = (p.email or "").strip().lower()
        if email:
            seen_emails.add(email)
        pid = str(p.id)
        ov = overrides.get(pid) if isinstance(overrides.get(pid), dict) else {}
        role = normalize_role(ov.get("role") or p.role)
        org_id = str(p.organization_id) if p.organization_id else None

        if role == UserRole.OWNER.value:
            store_ids: list[str] = []
        elif isinstance(ov.get("assigned_store_ids"), list) and ov.get("assigned_store_ids"):
            store_ids = [str(x) for x in ov["assigned_store_ids"]]
        elif org_id and org_id in name_map:
            store_ids = [org_id]
        else:
            store_ids = []

        if pid in suspended or (
            isinstance(ov.get("status"), str) and ov["status"] == UserStatus.SUSPENDED.value
        ):
            status = UserStatus.SUSPENDED.value
        else:
            status = UserStatus.ACTIVE.value

        last_login = None
        if isinstance(ov.get("last_login_at"), str):
            last_login = ov["last_login_at"]
        elif p.updated_at:
            # profiles lack last_login; use updated_at as a weak proxy for activity
            last_login = p.updated_at.isoformat() if hasattr(p.updated_at, "isoformat") else None

        activity = _activity_from_override(ov) or _seed_activity(
            role, p.full_name or email or "User", now
        )
        missing_store = role in {UserRole.ADMIN.value, UserRole.SALESREP.value} and not store_ids

        users.append(
            {
                "id": pid,
                "name": (ov.get("name") or p.full_name or email or "Unnamed").strip(),
                "email": p.email or "",
                "phone": ov.get("phone"),
                "role": role,
                "assigned_store_ids": store_ids,
                "assigned_store_names": [name_map[s] for s in store_ids if s in name_map],
                "status": status,
                "last_login_at": last_login,
                "activity_log": activity,
                "permission_summary": permission_summary(role),
                "missing_store_assignment": missing_store,
                "is_inactive_30d": is_inactive(
                    p.updated_at if hasattr(p, "updated_at") else None,
                    status=status,
                    now=now,
                ),
                "source": "profile",
            }
        )

    # Pending invitations from DB
    try:
        invites = (
            db.query(TeamInvitation)
            .filter(
                TeamInvitation.organization_id.in_(all_org_ids),
                TeamInvitation.status == "pending",
            )
            .all()
        )
    except Exception:
        invites = []

    for inv in invites:
        email = (inv.email or "").strip().lower()
        if email in seen_emails:
            continue
        seen_emails.add(email)
        role = normalize_role(inv.role)
        org_id = str(inv.organization_id)
        store_ids = [org_id] if org_id in name_map else []
        if role == UserRole.OWNER.value:
            store_ids = []
        users.append(
            {
                "id": f"invite:{inv.id}",
                "name": email.split("@")[0].replace(".", " ").title(),
                "email": inv.email or "",
                "phone": None,
                "role": role,
                "assigned_store_ids": store_ids,
                "assigned_store_names": [name_map[s] for s in store_ids if s in name_map],
                "status": UserStatus.INVITED.value,
                "last_login_at": None,
                "activity_log": [
                    {
                        "timestamp": (
                            inv.created_at.isoformat()
                            if inv.created_at and hasattr(inv.created_at, "isoformat")
                            else now.isoformat()
                        ),
                        "action": "Invitation sent",
                        "detail": f"Pending invite as {role}",
                    }
                ],
                "permission_summary": permission_summary(role),
                "missing_store_assignment": role in {UserRole.ADMIN.value, UserRole.SALESREP.value}
                and not store_ids,
                "is_inactive_30d": False,
                "source": "invitation",
                "invite_id": str(inv.id),
            }
        )

    # Synthetic pending invites from settings state
    for inv in state.get("pending_invites") or []:
        if not isinstance(inv, dict):
            continue
        if inv.get("status") and inv["status"] != UserStatus.INVITED.value:
            continue
        email = str(inv.get("email") or "").strip().lower()
        if not email or email in seen_emails:
            continue
        seen_emails.add(email)
        role = normalize_role(inv.get("role"))
        store_ids = [str(x) for x in (inv.get("assigned_store_ids") or [])]
        users.append(
            {
                "id": str(inv.get("id") or f"pending:{email}"),
                "name": str(inv.get("name") or email.split("@")[0].title()),
                "email": email,
                "phone": inv.get("phone"),
                "role": role,
                "assigned_store_ids": store_ids,
                "assigned_store_names": [name_map[s] for s in store_ids if s in name_map],
                "status": UserStatus.INVITED.value,
                "last_login_at": None,
                "activity_log": [
                    {
                        "timestamp": inv.get("created_at") or now.isoformat(),
                        "action": "Invitation sent",
                        "detail": f"Pending invite as {role}",
                    }
                ],
                "permission_summary": permission_summary(role),
                "missing_store_assignment": role in {UserRole.ADMIN.value, UserRole.SALESREP.value}
                and not store_ids,
                "is_inactive_30d": False,
                "source": "pending",
            }
        )

    return users


def users_tab_payload(
    db: Session,
    *,
    group: Organization,
    units: list[Organization],
    state: dict[str, Any],
) -> dict[str, Any]:
    users = build_users(db, group=group, units=units, state=state)
    summary = summarize_users(users)
    return {
        "summary": summary,
        "users": users,
        "stores": [{"id": str(u.id), "name": u.name} for u in units],
    }
