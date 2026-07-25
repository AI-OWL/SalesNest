"""
Build role-filtered, org-scoped RAG context for one support turn.

Sources (all filtered by AuthContext.org_id):
  - Company DNA (public vs full by role)
  - Tenant facts (own enrollments / org team / billing / integrations)
  - Product help articles (lexical retrieval)
"""

from __future__ import annotations

import logging
from collections import defaultdict
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.features.support_agent.policy import RoleName, can_use_pack
from app.features.support_agent.product_knowledge import HelpArticle, retrieve_help
from app.models.company_dna import CompanyDna
from app.models.crm_connections import CRMConnection
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.subscriptions import Subscription
from app.models.team_invitations import TeamInvitation
from app.models.workspace import WorkspaceConnection

logger = logging.getLogger(__name__)


@dataclass
class ContextChunk:
    source: str
    title: str
    text: str


def _trunc(text: str | None, n: int = 600) -> str:
    if not text:
        return ""
    t = " ".join(str(text).split())
    return t if len(t) <= n else t[: n - 1] + "…"


def _display_name(profile: Profile) -> str:
    return (profile.full_name or profile.email or str(profile.id)).strip()


def _dna_public(dna: CompanyDna) -> ContextChunk:
    parts = [
        f"Company: {dna.company_name or 'Unknown'}",
        f"Industry: {dna.industry or 'n/a'}",
        f"Website: {dna.company_website or 'n/a'}",
        f"Product: {_trunc(dna.product_description or dna.company_description, 400)}",
    ]
    return ContextChunk(source="company_dna", title="Company DNA (public)", text="\n".join(parts))


def _dna_full(dna: CompanyDna) -> ContextChunk:
    icp = dna.icp_profile if isinstance(dna.icp_profile, dict) else {}
    objections = dna.objections_profile if isinstance(dna.objections_profile, list) else []
    values = dna.value_propositions if isinstance(dna.value_propositions, list) else []
    health = dna.health_scores if isinstance(dna.health_scores, dict) else {}
    parts = [
        _dna_public(dna).text,
        f"Value props: {', '.join(str(v) for v in values[:6]) or 'n/a'}",
        f"ICP: {_trunc(str(icp)[:500], 400)}",
        f"Objections: {_trunc(str(objections)[:500], 400)}",
        f"Pricing context: {_trunc(dna.pricing_context, 300)}",
        f"Winning patterns: {_trunc(dna.winning_patterns, 300)}",
        f"DNA health (admin): overall={health.get('overall', 'n/a')}",
    ]
    return ContextChunk(source="company_dna", title="Company DNA (admin)", text="\n".join(parts))


def _own_enrollments(db: Session, org_id: UUID, user_id: UUID) -> ContextChunk:
    rows = (
        db.query(HatchEnrollment, HatchCourse)
        .join(HatchCourse, HatchCourse.id == HatchEnrollment.course_id)
        .filter(
            HatchEnrollment.organization_id == org_id,
            HatchEnrollment.user_id == user_id,
        )
        .limit(20)
        .all()
    )
    if not rows:
        text = "No Hatch course enrollments for this user in this organization."
    else:
        lines = []
        for enr, course in rows:
            lines.append(
                f"- {course.title} (status={getattr(course, 'status', 'n/a')}, "
                f"enrollment={getattr(enr, 'status', 'active')})"
            )
        text = "Assigned courses:\n" + "\n".join(lines)
    return ContextChunk(source="tenant", title="Your enrollments", text=text)


def _own_progress(db: Session, org_id: UUID, user_id: UUID) -> ContextChunk:
    enrollments = (
        db.query(HatchEnrollment, HatchCourse)
        .join(HatchCourse, HatchCourse.id == HatchEnrollment.course_id)
        .filter(
            HatchEnrollment.organization_id == org_id,
            HatchEnrollment.user_id == user_id,
        )
        .limit(20)
        .all()
    )
    if not enrollments:
        return ContextChunk(
            source="tenant",
            title="Your learning progress",
            text="No enrollment progress yet.",
        )
    lines: list[str] = []
    for enr, course in enrollments:
        completed = (
            db.query(func.count(HatchModuleProgress.id))
            .filter(
                HatchModuleProgress.enrollment_id == enr.id,
                HatchModuleProgress.status == "completed",
            )
            .scalar()
            or 0
        )
        total_modules = (
            db.query(func.count(HatchModule.id))
            .filter(HatchModule.course_id == course.id)
            .scalar()
            or 0
        )
        pct = int(round((completed / total_modules) * 100)) if total_modules else 0
        lines.append(
            f"- {course.title}: enrollment={enr.status}, "
            f"modules completed {completed}/{total_modules} ({pct}%)"
        )
    return ContextChunk(
        source="tenant",
        title="Your learning progress",
        text="\n".join(lines),
    )


def _org_team_summary(db: Session, org_id: UUID) -> ContextChunk:
    members = (
        db.query(Profile.role, func.count(Profile.id))
        .filter(Profile.organization_id == org_id)
        .group_by(Profile.role)
        .all()
    )
    by_role = {str(r or "unknown"): int(c) for r, c in members}
    admin_n = sum(c for r, c in by_role.items() if r.lower() in ("admin", "owner", "manager"))
    rep_n = sum(
        c
        for r, c in by_role.items()
        if r.lower() in ("salesrep", "rep", "sales_rep")
    )
    other_n = sum(by_role.values()) - admin_n - rep_n
    courses = (
        db.query(func.count(HatchCourse.id))
        .filter(HatchCourse.organization_id == org_id)
        .scalar()
        or 0
    )
    enrollments = (
        db.query(func.count(HatchEnrollment.id))
        .filter(HatchEnrollment.organization_id == org_id)
        .scalar()
        or 0
    )
    pending = (
        db.query(func.count(TeamInvitation.id))
        .filter(
            TeamInvitation.organization_id == org_id,
            TeamInvitation.status == "pending",
        )
        .scalar()
        or 0
    )
    return ContextChunk(
        source="tenant",
        title="Organization summary (admin)",
        text=(
            f"Team size: {sum(by_role.values())} "
            f"(admins={admin_n}, salesreps={rep_n}, other={other_n}). "
            f"Hatch courses: {courses}. Total enrollments: {enrollments}. "
            f"Pending invites: {pending}."
        ),
    )


def _org_team_roster(db: Session, org_id: UUID) -> ContextChunk:
    rows = (
        db.query(Profile)
        .filter(Profile.organization_id == org_id)
        .order_by(Profile.role.asc(), Profile.full_name.asc().nulls_last())
        .limit(50)
        .all()
    )
    if not rows:
        text = "No members found in this organization."
    else:
        lines = [
            f"- {_display_name(p)} | role={p.role or 'n/a'} | email={p.email or 'n/a'}"
            for p in rows
        ]
        text = "Team roster (this org only):\n" + "\n".join(lines)
        if len(rows) >= 50:
            text += "\n(Showing first 50 members.)"
    return ContextChunk(source="tenant", title="Team roster (admin)", text=text)


def _org_rep_progress(db: Session, org_id: UUID) -> ContextChunk:
    reps = (
        db.query(Profile)
        .filter(Profile.organization_id == org_id)
        .order_by(Profile.full_name.asc().nulls_last())
        .limit(40)
        .all()
    )
    if not reps:
        return ContextChunk(
            source="tenant",
            title="Sales rep status (admin)",
            text="No team members to report status for.",
        )

    enrollments = (
        db.query(HatchEnrollment, HatchCourse)
        .join(HatchCourse, HatchCourse.id == HatchEnrollment.course_id)
        .filter(HatchEnrollment.organization_id == org_id)
        .all()
    )
    by_user: dict[Any, list[tuple[HatchEnrollment, HatchCourse]]] = defaultdict(list)
    for enr, course in enrollments:
        by_user[enr.user_id].append((enr, course))

    course_ids = {course.id for _, course in enrollments}
    module_totals: dict[Any, int] = {}
    if course_ids:
        for course_id, cnt in (
            db.query(HatchModule.course_id, func.count(HatchModule.id))
            .filter(HatchModule.course_id.in_(course_ids))
            .group_by(HatchModule.course_id)
            .all()
        ):
            module_totals[course_id] = int(cnt)

    enrollment_ids = [enr.id for enr, _ in enrollments]
    completed_map: dict[Any, int] = defaultdict(int)
    if enrollment_ids:
        for enr_id, cnt in (
            db.query(HatchModuleProgress.enrollment_id, func.count(HatchModuleProgress.id))
            .filter(
                HatchModuleProgress.enrollment_id.in_(enrollment_ids),
                HatchModuleProgress.status == "completed",
            )
            .group_by(HatchModuleProgress.enrollment_id)
            .all()
        ):
            completed_map[enr_id] = int(cnt)

    lines: list[str] = []
    for p in reps:
        role = (p.role or "").lower()
        label = "salesrep" if role in ("salesrep", "rep", "sales_rep") else (p.role or "member")
        user_enrs = by_user.get(p.id, [])
        if not user_enrs:
            lines.append(f"- {_display_name(p)} ({label}): no course enrollments yet")
            continue
        parts = []
        for enr, course in user_enrs[:5]:
            total = module_totals.get(course.id, 0)
            done = completed_map.get(enr.id, 0)
            pct = int(round((done / total) * 100)) if total else 0
            parts.append(f"{course.title} [{enr.status}] {done}/{total} modules ({pct}%)")
        extra = f" (+{len(user_enrs) - 5} more)" if len(user_enrs) > 5 else ""
        lines.append(f"- {_display_name(p)} ({label}): " + "; ".join(parts) + extra)

    return ContextChunk(
        source="tenant",
        title="Sales rep status (admin)",
        text=(
            "Per-member training status for THIS organization. "
            "Answer the admin directly from these facts:\n" + "\n".join(lines)
        ),
    )


def _org_courses(db: Session, org_id: UUID) -> ContextChunk:
    rows = (
        db.query(HatchCourse.id, HatchCourse.title, HatchCourse.status)
        .filter(HatchCourse.organization_id == org_id)
        .order_by(HatchCourse.updated_at.desc())
        .limit(25)
        .all()
    )
    if not rows:
        text = "No Hatch courses in this organization yet."
    else:
        text = "Org courses:\n" + "\n".join(
            f"- {title} [{status}]" for _, title, status in rows
        )
    return ContextChunk(source="tenant", title="Org courses", text=text)


def _org_billing(db: Session, org_id: UUID, user_id: UUID) -> ContextChunk:
    """Plan + seat facts for this tenant. Never include Stripe IDs or secrets."""
    from app.features.invitations.service import PLAN_LIMITS, check_paywall

    paywall = check_paywall(db, org_id)
    plan_type = str(paywall.get("current_plan") or "free")
    status = str(paywall.get("subscription_status") or "active")
    seat_limit = int(paywall.get("team_member_limit") or PLAN_LIMITS.get(plan_type, 10))
    projected = int(paywall.get("team_member_count") or 0)

    member_count = (
        db.query(func.count(Profile.id))
        .filter(Profile.organization_id == org_id)
        .scalar()
        or 0
    )
    pending_count = (
        db.query(func.count(TeamInvitation.id))
        .filter(
            TeamInvitation.organization_id == org_id,
            TeamInvitation.status == "pending",
        )
        .scalar()
        or 0
    )
    salesrep_count = (
        db.query(func.count(Profile.id))
        .filter(
            Profile.organization_id == org_id,
            func.lower(Profile.role).in_(["salesrep", "rep", "sales_rep"]),
        )
        .scalar()
        or 0
    )
    admin_count = (
        db.query(func.count(Profile.id))
        .filter(
            Profile.organization_id == org_id,
            func.lower(Profile.role).in_(["admin", "owner", "manager", "superadmin"]),
        )
        .scalar()
        or 0
    )
    seats_remaining = max(seat_limit - projected, 0)

    org = db.query(Organization).filter(Organization.id == org_id).first()
    workspace_size_cap = getattr(org, "team_size", None) if org else None

    sub = db.query(Subscription).filter(Subscription.user_id == user_id).first()
    if not sub:
        admin_ids = [
            r[0]
            for r in db.query(Profile.id)
            .filter(
                Profile.organization_id == org_id,
                func.lower(Profile.role).in_(["admin", "owner", "manager", "superadmin"]),
            )
            .limit(20)
            .all()
        ]
        if admin_ids:
            sub = (
                db.query(Subscription)
                .filter(Subscription.user_id.in_(admin_ids))
                .order_by(Subscription.updated_at.desc().nullslast())
                .first()
            )
    period_end = (
        sub.current_period_end.isoformat()
        if sub is not None and getattr(sub, "current_period_end", None)
        else "n/a"
    )

    plan_catalog = ", ".join(f"{k}={v} seats" for k, v in PLAN_LIMITS.items())
    lines = [
        f"Plan type: {plan_type}.",
        f"Subscription status: {status}.",
        f"Seat limit (team members including admins): {seat_limit}.",
        f"Active members: {member_count} (admins={admin_count}, salesreps={salesrep_count}).",
        f"Pending invites: {pending_count}.",
        f"Seats used (members + pending): {projected} of {seat_limit}.",
        f"Seats remaining: {seats_remaining}.",
        f"Workspace size preference (team_size): {workspace_size_cap or 'n/a'}.",
        f"Current period end: {period_end}.",
        f"Plan catalog seat limits: {plan_catalog}.",
        "There is no separate salesrep-only seat quota — the seat limit applies to all team members.",
        "Answer seat/plan questions with these exact numbers. Do not invent Stripe IDs.",
    ]
    if paywall.get("requires_payment"):
        lines.append(
            "Seat limit reached or exceeded — upgrade plan or revoke invites to add more people."
        )
    return ContextChunk(source="tenant", title="Billing / plan / seats (admin)", text="\n".join(lines))



def _integrations_status(db: Session, org_id: UUID) -> ContextChunk:
    crm_rows = (
        db.query(CRMConnection.provider, CRMConnection.status, CRMConnection.last_sync_status)
        .filter(CRMConnection.organization_id == org_id)
        .all()
    )
    ws_rows = (
        db.query(
            WorkspaceConnection.provider,
            WorkspaceConnection.status,
            WorkspaceConnection.last_sync_status,
        )
        .filter(WorkspaceConnection.organization_id == org_id)
        .all()
    )
    lines: list[str] = []
    if crm_rows:
        lines.append("CRM:")
        for provider, status, last in crm_rows:
            lines.append(f"- {provider}: {status} (last_sync={last or 'n/a'})")
    else:
        lines.append("CRM: none connected.")
    if ws_rows:
        lines.append("Workspace apps:")
        for provider, status, last in ws_rows:
            lines.append(f"- {provider}: {status} (last_sync={last or 'n/a'})")
    else:
        lines.append("Workspace apps: none connected.")
    lines.append("Never reveal tokens or credentials.")
    return ContextChunk(
        source="tenant",
        title="Integrations status (admin)",
        text="\n".join(lines),
    )


def _nav_hints(role: RoleName) -> ContextChunk:
    if role == "admin":
        paths = (
            "/workspace",
            "/companydna",
            "/library",
            "/team",
            "/team/invite",
            "/analytics",
            "/settings/integrations",
            "/training",
        )
    else:
        paths = ("/home", "/home/programs", "/library", "/training", "/hatch/learn", "/profile")
    return ContextChunk(
        source="navigation",
        title="In-app paths",
        text="Useful paths for this role:\n" + "\n".join(f"- {p}" for p in paths),
    )


def build_context(
    db: Session,
    *,
    org_id: UUID,
    user_id: UUID,
    role: RoleName,
    query: str,
) -> list[ContextChunk]:
    chunks: list[ContextChunk] = []

    org = db.query(Organization).filter(Organization.id == org_id).first()
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if can_use_pack(role, "own_profile"):
        chunks.append(
            ContextChunk(
                source="tenant",
                title="Current user",
                text=(
                    f"Org: {getattr(org, 'name', org_id)}. "
                    f"User: {getattr(profile, 'full_name', None) or getattr(profile, 'email', user_id)}. "
                    f"Role: {role}. Email: {getattr(profile, 'email', 'n/a')}. "
                    "This user is authorized for the packs below."
                ),
            )
        )

    dna = db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first()
    if dna:
        if can_use_pack(role, "company_dna_full"):
            chunks.append(_dna_full(dna))
        elif can_use_pack(role, "company_dna_public"):
            chunks.append(_dna_public(dna))

    if can_use_pack(role, "own_enrollments"):
        chunks.append(_own_enrollments(db, org_id, user_id))
    if can_use_pack(role, "own_progress"):
        chunks.append(_own_progress(db, org_id, user_id))
    if can_use_pack(role, "org_team_summary"):
        chunks.append(_org_team_summary(db, org_id))
    if can_use_pack(role, "org_team_roster"):
        chunks.append(_org_team_roster(db, org_id))
    if can_use_pack(role, "org_rep_progress"):
        chunks.append(_org_rep_progress(db, org_id))
    if can_use_pack(role, "org_courses"):
        chunks.append(_org_courses(db, org_id))
    if can_use_pack(role, "org_billing"):
        chunks.append(_org_billing(db, org_id, user_id))
    if can_use_pack(role, "integrations_status"):
        chunks.append(_integrations_status(db, org_id))
    if can_use_pack(role, "navigation"):
        chunks.append(_nav_hints(role))

    if can_use_pack(role, "product_help"):
        articles: list[HelpArticle] = retrieve_help(query, role, top_k=4)
        for a in articles:
            hints = ", ".join(a.path_hints)
            chunks.append(
                ContextChunk(
                    source="product_help",
                    title=a.title,
                    text=f"{a.body}\nPaths: {hints}",
                )
            )

    return chunks


def format_context_for_prompt(chunks: list[ContextChunk], *, max_chars: int = 14000) -> str:
    parts: list[str] = []
    used = 0
    for c in chunks:
        block = f"### {c.title} [{c.source}]\n{c.text}\n"
        if used + len(block) > max_chars:
            break
        parts.append(block)
        used += len(block)
    return "\n".join(parts) if parts else "(no context retrieved)"
