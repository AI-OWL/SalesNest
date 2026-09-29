from __future__ import annotations

import logging
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.exc import ProgrammingError, SQLAlchemyError
from sqlalchemy.orm import Session

log = logging.getLogger(__name__)

from app.features.auth.context import AuthContext
from app.features.client_compat import notification_feed as nf
from app.models.organizations import Organization
from app.models.owner_portfolio import OwnerAnnouncement
from app.models.profiles import Profile

from . import aggregates
from . import briefing as briefing_mod
from . import coaching_actions as coaching_actions_agg
from . import cost_analysis as cost_analysis_agg
from . import overview as overview_agg
from . import people_readiness as people_readiness_agg
from . import settings_admin as settings_admin_mod
from . import training_dna as training_dna_mod
from .schemas import (
    ActionDecideIn,
    AgentBriefingOut,
    AnnouncementIn,
    BriefingUnreadOut,
    BulkApproveIn,
    BulkUsersIn,
    CoachingActionsOut,
    ConnectIntegrationIn,
    CostAnalysisOut,
    CreateDealershipIn,
    CreateStoreIn,
    DeactivateUserIn,
    DealershipOut,
    DigestActIn,
    DisconnectIntegrationIn,
    DismissRiskIn,
    DnaDiffIn,
    DnaDiffOut,
    DnaRestoreIn,
    FallbackAnalyticsOut,
    FingerprintOut,
    InviteUserIn,
    MergeRegionsIn,
    MessageManagerIn,
    ObjectionCellDetailOut,
    OwnerAssignStoreDnaIn,
    OwnerDashboardOut,
    OwnerInvitationOut,
    OwnerInvitationsOut,
    OwnerOnboardingCommitIn,
    OwnerOnboardingCommitOut,
    PeopleReadinessOut,
    PortfolioOverviewOut,
    PortfolioRiskOut,
    RemindStoresIn,
    RenameRegionIn,
    SettingsAdminOut,
    StoreReportOut,
    TrainingDnaOut,
    UpdateMappingsIn,
    UpdateNotificationsIn,
    UpdateStoreIn,
    UpdateUserIn,
)
from .tenancy import (
    adopt_owner_dealerships,
    is_shared_onboarding_placeholder,
    is_unit_in_group,
    list_child_dealerships,
    other_owner_shares_org,
    provision_unique_owner_group,
    scope_units,
    selected_unit_id,
)


def _group_org(db: Session, auth: AuthContext) -> Organization:
    """
    Private group for this owner.

    New users share a signup placeholder org. The first owner who added a second
    store used to reparent that placeholder under their group, so every later
    owner still on the placeholder inherited that portfolio via parent_id.
    """
    profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if not profile:
        raise HTTPException(status_code=400, detail="Organization not found")

    org_id = profile.organization_id or auth.home_org_id or auth.org_id
    if is_shared_onboarding_placeholder(org_id) or not org_id:
        return provision_unique_owner_group(db, profile)

    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org or is_shared_onboarding_placeholder(org.id):
        return provision_unique_owner_group(db, profile)

    if org.parent_id:
        parent = db.query(Organization).filter(Organization.id == org.parent_id).first()
        if parent and not is_shared_onboarding_placeholder(parent.id):
            if other_owner_shares_org(db, parent.id, auth.user_id):
                return provision_unique_owner_group(db, profile)
            return parent

    if other_owner_shares_org(db, org.id, auth.user_id):
        return provision_unique_owner_group(db, profile)

    return org


def ensure_group(db: Session, auth: AuthContext) -> Organization:
    """Group org for this owner. A lone store is listed as itself until a second store is added."""
    profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
    before = profile.organization_id if profile else None
    active_before = profile.active_unit_id if profile else None
    group = _group_org(db, auth)
    if profile:
        db.refresh(profile)
        adopt_owner_dealerships(
            db,
            profile,
            group,
            previous_org_id=before,
            previous_active_id=active_before,
        )
    after = profile.organization_id if profile else None
    if db.new or db.dirty:
        db.commit()
        db.refresh(group)
    elif after and after != before:
        db.commit()
        db.refresh(group)
    return group


def list_dealerships(db: Session, auth: AuthContext):
    group = ensure_group(db, auth)
    active = selected_unit_id(db, auth, group.id)
    return aggregates.dealerships_out(db, group.id, active)


def create_dealership(db: Session, auth: AuthContext, payload: CreateDealershipIn) -> Organization:
    home = _group_org(db, auth)
    if is_shared_onboarding_placeholder(home.id):
        profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
        if not profile:
            raise HTTPException(status_code=400, detail="Organization not found")
        home = provision_unique_owner_group(db, profile)
    children = db.query(Organization).filter(Organization.parent_id == home.id).all()
    group = home
    if (
        not children
        and (home.kind or "dealership") != "group"
        and not is_shared_onboarding_placeholder(home.id)
    ):
        group = Organization(
            id=uuid4(),
            name=f"{home.name} Group",
            kind="group",
            industry=home.industry,
            hatch_enabled=home.hatch_enabled,
        )
        db.add(group)
        db.flush()
        home.parent_id = group.id
        home.kind = "dealership"
        if not home.location_name:
            home.location_name = home.name
        profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
        if profile:
            profile.organization_id = group.id
            profile.active_unit_id = home.id
        db.flush()

    child = Organization(
        id=uuid4(),
        name=payload.name.strip(),
        kind="dealership",
        parent_id=group.id,
        brand=(payload.brand or "").strip() or None,
        location_city=(payload.location_city or "").strip() or None,
        location_region=(payload.location_region or "").strip() or None,
        location_name=(payload.location_name or payload.name).strip(),
        industry=group.industry,
        hatch_enabled=True,
    )
    db.add(child)
    db.flush()
    profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if profile:
        profile.active_unit_id = child.id
    db.flush()
    return child


def _dealership_to_out(org: Organization, *, is_active: bool = False) -> DealershipOut:
    settings = org.settings if isinstance(org.settings, dict) else {}
    complete = bool(org.dna_completed_at) or (org.dna_setup_mode or "") == "done"
    return DealershipOut(
        id=org.id,
        name=org.name,
        brand=org.brand,
        location_name=org.location_name,
        location_city=org.location_city,
        location_region=org.location_region,
        contact_name=(settings.get("contact_name") or None),
        contact_email=(settings.get("contact_email") or None),
        kind=org.kind or "dealership",
        is_active=is_active,
        dna_setup_mode=org.dna_setup_mode,
        dna_assignee_email=org.dna_assignee_email,
        dna_completed_at=org.dna_completed_at,
        dna_complete=complete,
    )


def _complete_owner_account(profile: Profile) -> None:
    profile.onboarding_completed = True
    profile.onboarding_path = "owner"
    profile.account_type = profile.account_type or "team"
    od = dict(profile.onboarding_data) if isinstance(profile.onboarding_data, dict) else {}
    od["dna_review_pending"] = False
    profile.onboarding_data = od


def assign_store_dna(
    db: Session, auth: AuthContext, payload: OwnerAssignStoreDnaIn
) -> DealershipOut:
    from app.features.invitations.service import create_email_invitation

    from .store_dna import apply_store_dna_assignment

    group = ensure_group(db, auth)
    if not is_unit_in_group(db, group.id, payload.organization_id):
        raise HTTPException(status_code=404, detail="Store not found")
    org = db.query(Organization).filter(Organization.id == payload.organization_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Store not found")
    mode = (payload.dna_setup_mode or "later").strip().lower()
    email = (payload.manager_email or "").strip().lower() or None
    if mode == "invite" and not email:
        raise HTTPException(status_code=400, detail="Manager email is required to invite")
    apply_store_dna_assignment(org, mode=mode, assignee_email=email)
    if mode == "invite" and email:
        create_email_invitation(db, org.id, auth.user_id, email, "admin")
    db.flush()
    return _dealership_to_out(org, is_active=True)


def commit_owner_onboarding(
    db: Session, auth: AuthContext, payload: OwnerOnboardingCommitIn
) -> OwnerOnboardingCommitOut:
    from app.features.invitations.service import create_email_invitation

    from .store_dna import apply_store_dna_assignment

    outs: list[DealershipOut] = []
    self_ids: list[UUID] = []
    reused_home = False
    for row in payload.stores:
        org: Organization | None = None
        if row.organization_id:
            group = ensure_group(db, auth)
            if not is_unit_in_group(db, group.id, row.organization_id):
                raise HTTPException(status_code=404, detail="Store not found")
            org = db.query(Organization).filter(Organization.id == row.organization_id).first()
        if org is None and not reused_home:
            home = _group_org(db, auth)
            children = db.query(Organization).filter(Organization.parent_id == home.id).all()
            if not children and (home.kind or "dealership") != "group":
                name = (row.name or "").strip()
                if len(name) < 2:
                    raise HTTPException(status_code=400, detail="Store name is required")
                home.name = name
                home.location_name = home.location_name or name
                org = home
                reused_home = True
        if org is None:
            name = (row.name or "").strip()
            if len(name) < 2:
                raise HTTPException(status_code=400, detail="Store name is required")
            org = create_dealership(db, auth, CreateDealershipIn(name=name, location_name=name))
        mode = (row.dna_setup_mode or "later").strip().lower()
        email = (row.manager_email or "").strip().lower() or None
        if mode == "invite" and not email:
            raise HTTPException(status_code=400, detail="Manager email is required to invite")
        apply_store_dna_assignment(org, mode=mode, assignee_email=email)
        if mode == "invite" and email:
            create_email_invitation(db, org.id, auth.user_id, email, "admin")
        if mode == "self":
            self_ids.append(org.id)
        outs.append(_dealership_to_out(org, is_active=False))

    profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if profile:
        _complete_owner_account(profile)
        if self_ids:
            profile.active_unit_id = self_ids[0]
    db.flush()
    return OwnerOnboardingCommitOut(
        stores=outs,
        self_unit_ids=self_ids,
        onboarding_completed=True,
    )


def select_dealership(db: Session, auth: AuthContext, unit_id: UUID | None) -> UUID | None:
    """Select a child dealership, or clear selection (``unit_id=None``) for portfolio-wide view."""
    group = ensure_group(db, auth)
    profile = db.query(Profile).filter(Profile.id == auth.user_id).first()
    if unit_id is None:
        if profile:
            profile.active_unit_id = None
        db.flush()
        return None
    if not is_unit_in_group(db, group.id, unit_id):
        raise HTTPException(status_code=403, detail="That location is not in your group")
    if profile:
        profile.active_unit_id = unit_id
    db.flush()
    return unit_id


def _safe_extra(db: Session, label: str, fn):
    try:
        return fn()
    except (ProgrammingError, SQLAlchemyError) as exc:
        log.warning("owner dashboard %s skipped: %s", label, exc)
        db.rollback()
        return None


def dashboard(db: Session, auth: AuthContext, *, portfolio: bool = False) -> OwnerDashboardOut:
    group = ensure_group(db, auth)
    all_units = list_child_dealerships(db, group.id)
    active = None if portfolio else selected_unit_id(db, auth, group.id)
    units = scope_units(all_units, active)
    stores = aggregates.build_store_rows(db, units)
    manager_lag = (
        _safe_extra(db, "manager_lag", lambda: aggregates.build_manager_lag(db, units)) or []
    )
    announcements = (
        _safe_extra(db, "announcements", lambda: aggregates.list_announcements(db, group.id)) or []
    )
    fingerprints = _safe_extra(
        db,
        "fingerprints",
        lambda: aggregates.build_fingerprints(db, units, stores, manager_lag),
    ) or FingerprintOut(rep_readiness=[], manager_friction=[], product_gaps=[])
    bottlenecks = (
        _safe_extra(db, "bottlenecks", lambda: aggregates.build_bottlenecks(db, units)) or []
    )
    fallback = _safe_extra(
        db, "fallback", lambda: aggregates.build_fallback(db, units, stores)
    ) or FallbackAnalyticsOut(
        video_stores_completion_pct=0,
        fallback_stores_completion_pct=0,
        note="Lesson comparison is not available yet.",
    )
    return OwnerDashboardOut(
        group_name=group.name,
        active_unit_id=active,
        dealerships=aggregates.dealerships_out(db, group.id, active),
        macro=aggregates.build_macro(stores),
        stores=stores,
        bottlenecks=bottlenecks,
        correlations=aggregates.build_correlations(stores),
        fallback=fallback,
        manager_lag=manager_lag,
        announcements=announcements,
        fingerprints=fingerprints,
    )


def list_managers(db: Session, auth: AuthContext, *, portfolio: bool = False) -> list[dict]:
    """Return store admins with live Hatch/coaching activity for the selected branch."""
    from app.models.hatch_courses import HatchCourse
    from app.models.hatch_enrollments import HatchEnrollment
    from app.models.team_invitations import TeamInvitation
    from app.models.workspace_coaching import WorkspaceCoachingAlert

    group = ensure_group(db, auth)
    units = list_child_dealerships(db, group.id)
    selected = None if portfolio else selected_unit_id(db, auth, group.id)
    scoped = scope_units(units, selected)
    unit_ids = [u.id for u in scoped]
    unit_id_set = set(unit_ids)
    all_org_ids = unit_ids if selected else unit_ids + [group.id]
    if not all_org_ids:
        return []
    name_by_org = {u.id: u.name for u in scoped}
    if not selected:
        name_by_org[group.id] = group.name

    admin_invites = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.organization_id.in_(all_org_ids),
            TeamInvitation.role.in_(["admin", "manager"]),
            TeamInvitation.status.in_(["accepted", "pending"]),
        )
        .all()
    )
    invite_store_by_user: dict[UUID, UUID] = {}
    invite_store_by_email: dict[str, UUID] = {}
    for inv in admin_invites:
        store_id = inv.organization_id
        if store_id not in unit_id_set and store_id != group.id:
            continue
        if store_id == group.id and len(unit_ids) == 1:
            store_id = unit_ids[0]
        if inv.accepted_by_id:
            invite_store_by_user[inv.accepted_by_id] = store_id
        em = (inv.email or "").strip().lower()
        if em:
            invite_store_by_email[em] = store_id

    extra_emails = set(invite_store_by_email.keys())
    extra_user_ids = set(invite_store_by_user.keys())
    clauses = []
    if all_org_ids:
        clauses.append(Profile.organization_id.in_(all_org_ids))
    if unit_ids:
        clauses.append(Profile.active_unit_id.in_(unit_ids))
    if extra_user_ids:
        clauses.append(Profile.id.in_(extra_user_ids))
    if extra_emails:
        clauses.append(func.lower(func.trim(Profile.email)).in_(extra_emails))
    if not clauses:
        return []
    raw_profiles = (
        db.query(Profile)
        .filter(Profile.id != auth.user_id, Profile.role.in_(["admin", "manager"]), or_(*clauses))
        .all()
    )
    profiles: list[Profile] = []
    seen_pids: set[UUID] = set()
    for p in raw_profiles:
        email_key = (p.email or "").strip().lower()
        store_id = None
        if p.organization_id in unit_id_set:
            store_id = p.organization_id
        elif p.active_unit_id in unit_id_set:
            store_id = p.active_unit_id
        elif p.id in invite_store_by_user:
            store_id = invite_store_by_user[p.id]
        elif email_key in extra_emails:
            store_id = invite_store_by_email[email_key]
        elif p.organization_id == group.id and len(unit_ids) == 1:
            store_id = unit_ids[0]
        if store_id is None or p.id in seen_pids:
            continue
        seen_pids.add(p.id)
        setattr(p, "_owner_store_id", store_id)
        profiles.append(p)

    if not profiles:
        return []

    now = datetime.now(timezone.utc)
    week_ago = now - timedelta(days=7)
    pids = [p.id for p in profiles]
    org_ids = list(
        {
            getattr(p, "_owner_store_id", None) or p.organization_id
            for p in profiles
            if getattr(p, "_owner_store_id", None) or p.organization_id
        }
    )

    courses: list[HatchCourse] = []
    try:
        if pids:
            courses = db.query(HatchCourse).filter(HatchCourse.created_by.in_(pids)).all()
    except Exception:
        db.rollback()
        courses = []

    by_creator: dict[UUID, list[HatchCourse]] = defaultdict(list)
    course_ids: list[UUID] = []
    for course in courses:
        if course.created_by:
            by_creator[course.created_by].append(course)
            course_ids.append(course.id)

    enroll_this_week: dict[UUID, int] = defaultdict(int)
    try:
        if course_ids:
            rows = (
                db.query(HatchEnrollment.course_id)
                .filter(
                    HatchEnrollment.course_id.in_(course_ids),
                    HatchEnrollment.enrolled_at >= week_ago,
                )
                .all()
            )
            creator_of = {c.id: c.created_by for c in courses if c.created_by}
            for (cid,) in rows:
                creator = creator_of.get(cid)
                if creator:
                    enroll_this_week[creator] += 1
    except Exception:
        db.rollback()

    pending_by_org: dict[UUID, int] = defaultdict(int)
    oldest_by_org: dict[UUID, datetime] = {}
    try:
        if org_ids:
            alerts = (
                db.query(WorkspaceCoachingAlert)
                .filter(
                    WorkspaceCoachingAlert.organization_id.in_(org_ids),
                    WorkspaceCoachingAlert.status == "pending",
                )
                .all()
            )
            for alert in alerts:
                oid = alert.organization_id
                pending_by_org[oid] += 1
                created = alert.created_at
                if created is None:
                    continue
                if created.tzinfo is None:
                    created = created.replace(tzinfo=timezone.utc)
                prev = oldest_by_org.get(oid)
                if prev is None or created < prev:
                    oldest_by_org[oid] = created
    except Exception:
        db.rollback()

    out: list[dict] = []
    for p in profiles:
        theirs = by_creator.get(p.id, [])
        created_week = [
            c
            for c in theirs
            if c.created_at
            and (
                c.created_at.replace(tzinfo=timezone.utc)
                if c.created_at.tzinfo is None
                else c.created_at
            )
            >= week_ago
        ]
        published = sum(1 for c in theirs if (c.status or "") == "published")
        last_course = None
        for c in theirs:
            ts = c.updated_at or c.created_at
            if ts is None:
                continue
            if ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            if last_course is None or ts > last_course:
                last_course = ts
        store_id = getattr(p, "_owner_store_id", None) or p.organization_id
        pending = pending_by_org.get(store_id, 0) if store_id else 0
        oldest = oldest_by_org.get(store_id) if store_id else None
        if pending > 0:
            focus = f"Clearing {pending} coaching flag{'s' if pending != 1 else ''}"
        elif created_week:
            focus = f"Building {len(created_week)} course{'s' if len(created_week) != 1 else ''} this week"
        elif theirs:
            focus = "Maintaining the course library"
        else:
            focus = "No Hatch activity this week"

        out.append(
            {
                "id": str(p.id),
                "full_name": p.full_name,
                "email": p.email or "",
                "role": p.role,
                "organization_id": str(store_id) if store_id else None,
                "dealership_name": (name_by_org.get(store_id) if store_id else None),
                "courses_created": len(theirs),
                "courses_published": published,
                "courses_this_week": len(created_week),
                "enrollments_this_week": enroll_this_week.get(p.id, 0),
                "pending_reviews": pending,
                "oldest_pending_hours": (
                    round((now - oldest).total_seconds() / 3600, 1) if oldest else None
                ),
                "last_course_at": last_course.isoformat() if last_course else None,
                "focus": focus,
            }
        )
    out.sort(key=lambda row: (-row["pending_reviews"], -row["courses_this_week"], row["email"]))
    return out


def list_owner_invitations(db: Session, auth: AuthContext) -> OwnerInvitationsOut:
    """Email invites across every rooftop in the owner's group, newest first."""
    from app.features.invitations.service import is_invite_pending, sync_expired_invitations
    from app.models.team_invitations import TeamInvitation

    group = ensure_group(db, auth)
    units = list_child_dealerships(db, group.id)
    if not units:
        units = [group]
    org_ids = [u.id for u in units]
    name_by_org = {u.id: u.name for u in units}

    expired_n = 0
    for oid in org_ids:
        expired_n += sync_expired_invitations(db, org_id=oid)
    if expired_n:
        db.commit()

    rows = (
        db.query(TeamInvitation)
        .filter(TeamInvitation.organization_id.in_(org_ids))
        .order_by(TeamInvitation.created_at.desc())
        .all()
    )
    inviter_ids = {r.invited_by_id for r in rows if r.invited_by_id}
    inviters = (
        {p.id: p.full_name for p in db.query(Profile).filter(Profile.id.in_(inviter_ids)).all()}
        if inviter_ids
        else {}
    )

    invitations: list[OwnerInvitationOut] = []
    pending_count = 0
    accepted_count = 0
    for row in rows:
        pending = is_invite_pending(row)
        if pending:
            status = "pending"
            pending_count += 1
        elif row.status == "pending":
            status = "expired"
        else:
            status = row.status or "pending"
        if status == "accepted":
            accepted_count += 1
        invitations.append(
            OwnerInvitationOut(
                id=row.id,
                email=row.email,
                role=row.role,
                status=status,
                organization_id=row.organization_id,
                dealership_name=name_by_org.get(row.organization_id) or "Unknown store",
                inviter_name=inviters.get(row.invited_by_id),
                created_at=row.created_at,
                expires_at=row.expires_at,
                accepted_at=row.accepted_at,
            )
        )
    return OwnerInvitationsOut(
        invitations=invitations,
        pending_count=pending_count,
        accepted_count=accepted_count,
    )


def revoke_owner_invitation(
    db: Session, auth: AuthContext, invitation_id: UUID
) -> OwnerInvitationsOut:
    from app.models.team_invitations import TeamInvitation

    group = ensure_group(db, auth)
    units = list_child_dealerships(db, group.id)
    org_ids = [u.id for u in units] or [group.id]
    invitation = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.id == invitation_id,
            TeamInvitation.organization_id.in_(org_ids),
        )
        .first()
    )
    if not invitation:
        raise HTTPException(status_code=404, detail="Invitation not found")
    if invitation.status != "pending":
        raise HTTPException(status_code=400, detail="Only pending invitations can be revoked")
    invitation.status = "cancelled"
    db.commit()
    return list_owner_invitations(db, auth)


def get_fingerprints(db: Session, auth: AuthContext) -> FingerprintOut:
    group = ensure_group(db, auth)
    all_units = list_child_dealerships(db, group.id)
    units = scope_units(all_units, selected_unit_id(db, auth, group.id))
    stores = aggregates.build_store_rows(db, units)
    manager_lag = aggregates.build_manager_lag(db, units)
    return aggregates.build_fingerprints(db, units, stores, manager_lag)


def get_people_readiness(db: Session, auth: AuthContext) -> PeopleReadinessOut:
    group = ensure_group(db, auth)
    all_units = list_child_dealerships(db, group.id)
    active = selected_unit_id(db, auth, group.id)
    units = scope_units(all_units, active)
    return people_readiness_agg.build_people_readiness(db, group, units, active)


def get_coaching_actions(db: Session, auth: AuthContext) -> CoachingActionsOut:
    group = ensure_group(db, auth)
    all_units = list_child_dealerships(db, group.id)
    active = selected_unit_id(db, auth, group.id)
    units = scope_units(all_units, active)
    return coaching_actions_agg.build_coaching_actions(db, group, units, active)


def cost_analysis(db: Session, auth: AuthContext) -> CostAnalysisOut:
    return cost_analysis_agg.build_cost_analysis(db, auth)


def portfolio_overview(
    db: Session,
    auth: AuthContext,
    *,
    include_resolved_risks: bool = False,
    trend_range: str = "90d",
    compare_yoy: bool = False,
) -> PortfolioOverviewOut:
    group = ensure_group(db, auth)
    all_units = list_child_dealerships(db, group.id)
    active = selected_unit_id(db, auth, group.id)
    # Portfolio stays group-wide until a branch is chosen; then filter to that rooftop.
    units = scope_units(all_units, active)
    # One KPI load shared by store rows + overview snapshots (avoids duplicate query).
    kpi_map = overview_agg.load_kpi_map(db, units)
    stores = aggregates.build_store_rows(db, units, kpi_map=kpi_map)
    manager_lag = (
        _safe_extra(db, "manager_lag", lambda: aggregates.build_manager_lag(db, units)) or []
    )
    # Overview risks are driven by store rows + manager lag. Skip heavy fingerprint
    # joins (rep readiness / friction / product gaps) — those stay on store report & briefing.
    fingerprints = FingerprintOut(rep_readiness=[], manager_friction=[], product_gaps=[])
    range_key = trend_range if trend_range in {"90d", "6m", "12m"} else "90d"
    payload = overview_agg.build_portfolio_overview(
        db,
        group,
        units,
        stores,
        manager_lag,
        fingerprints,
        include_resolved_risks=include_resolved_risks,
        trend_range=range_key,  # type: ignore[arg-type]
        compare_yoy=compare_yoy,
        kpi_map=kpi_map,
    )
    try:
        from app.features.owner_portfolio.notifications.dispatcher import (
            dispatch_owner_notifications,
        )

        dispatch_owner_notifications(db, group)
    except Exception:
        log.exception("Owner notification dispatch failed")
    return payload


def store_report(db: Session, auth: AuthContext, dealership_id: UUID) -> StoreReportOut:
    group = ensure_group(db, auth)
    if not is_unit_in_group(db, group.id, dealership_id):
        raise HTTPException(status_code=403, detail="That location is not in your group")
    unit = db.query(Organization).filter(Organization.id == dealership_id).first()
    if not unit:
        raise HTTPException(status_code=404, detail="Store not found")
    stores = aggregates.build_store_rows(db, [unit])
    if not stores:
        raise HTTPException(status_code=404, detail="No store metrics available")
    manager_lag = aggregates.build_manager_lag(db, [unit])
    fingerprints = aggregates.build_fingerprints(db, [unit], stores, manager_lag)
    return overview_agg.build_store_report(db, group, unit, stores[0], manager_lag, fingerprints)


def dismiss_portfolio_risk(
    db: Session, auth: AuthContext, payload: DismissRiskIn
) -> PortfolioRiskOut:
    group = ensure_group(db, auth)
    units = list_child_dealerships(db, group.id)
    stores = aggregates.build_store_rows(db, units)
    manager_lag = aggregates.build_manager_lag(db, units)
    # Dismissal matching only needs store/manager-lag risks; skip fingerprint rebuild.
    fingerprints = FingerprintOut(rep_readiness=[], manager_friction=[], product_gaps=[])
    open_risks = overview_agg.build_portfolio_risks(
        stores, units, manager_lag, fingerprints, group, include_resolved=False
    )
    match = next((r for r in open_risks if r.id == payload.risk_id), None)
    if not match:
        raise HTTPException(status_code=404, detail="Risk not found or already dismissed")
    overview_agg.save_risk_dismissal(
        db,
        group,
        payload.risk_id,
        {
            "store": match.store_name,
            "risk_type": match.risk_type,
            "priority_score": match.priority_score,
            "root_cause": match.root_cause,
        },
    )
    return match.model_copy(update={"status": "resolved", "dismissed_at": overview_agg._now()})


def message_store_manager(db: Session, auth: AuthContext, payload: MessageManagerIn) -> dict:
    """Push an inbox nudge to the store's admin/manager."""
    group = ensure_group(db, auth)
    if not is_unit_in_group(db, group.id, payload.dealership_id):
        raise HTTPException(status_code=403, detail="That location is not in your group")
    mgr = overview_agg.resolve_manager_for_store(db, payload.dealership_id)
    if not mgr:
        raise HTTPException(status_code=404, detail="No manager found for that store")
    note = (payload.note or "").strip() or (
        "Group leadership flagged a portfolio risk at your store. Please review this week."
    )
    item = {
        "id": f"owner_risk_nudge:{uuid4()}",
        "type": "owner_nudge",
        "title": "Owner check-in on portfolio risk",
        "body": note,
        "risk_id": payload.risk_id,
    }
    od = mgr.onboarding_data if isinstance(mgr.onboarding_data, dict) else {}
    inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
    pushed = list(inbox.get("pushed_items") or [])
    pushed.append(item)
    mgr.onboarding_data = {**od, nf.INBOX_KEY: {**inbox, "pushed_items": pushed[-50:]}}
    db.add(mgr)
    db.flush()
    return {"notified": 1, "manager_id": str(mgr.id)}


def create_announcement(
    db: Session, auth: AuthContext, payload: AnnouncementIn
) -> OwnerAnnouncement:
    group = ensure_group(db, auth)
    row = OwnerAnnouncement(
        group_id=group.id,
        created_by_id=auth.user_id,
        title=payload.title.strip(),
        body=payload.body.strip(),
    )
    db.add(row)
    db.flush()
    units = list_child_dealerships(db, group.id)
    admins = (
        db.query(Profile)
        .filter(
            Profile.organization_id.in_([u.id for u in units] or [group.id]),
            Profile.role.in_(["admin", "manager"]),
        )
        .all()
    )
    item = {
        "id": f"owner_announcement:{row.id}",
        "type": "owner_announcement",
        "title": row.title,
        "body": row.body,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }
    for admin in admins:
        od = admin.onboarding_data if isinstance(admin.onboarding_data, dict) else {}
        inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
        pushed = list(inbox.get("pushed_items") or [])
        pushed.append(item)
        admin.onboarding_data = {**od, nf.INBOX_KEY: {**inbox, "pushed_items": pushed[-50:]}}
    return row


def remind_slow_stores(db: Session, auth: AuthContext, payload: RemindStoresIn) -> dict:
    group = ensure_group(db, auth)
    units = list_child_dealerships(db, group.id)
    stores = aggregates.build_store_rows(db, units)
    admins = aggregates.group_admins(
        db, [u.id for u in units], payload.below_completion_pct, stores
    )
    item = {
        "id": f"owner_nudge:{uuid4()}",
        "type": "owner_nudge",
        "title": "Onboarding is behind",
        "body": (
            f"Group leadership asked for a push — completion is under "
            f"{int(payload.below_completion_pct)}% at your store."
        ),
    }
    for admin in admins:
        od = admin.onboarding_data if isinstance(admin.onboarding_data, dict) else {}
        inbox = od.get(nf.INBOX_KEY) if isinstance(od.get(nf.INBOX_KEY), dict) else {}
        pushed = list(inbox.get("pushed_items") or [])
        pushed.append(item)
        admin.onboarding_data = {**od, nf.INBOX_KEY: {**inbox, "pushed_items": pushed[-50:]}}
    return {"notified": len(admins)}


# ─── Agent Briefing ─────────────────────────────────────────────────────────


def agent_briefing(db: Session, auth: AuthContext) -> AgentBriefingOut:
    return AgentBriefingOut.model_validate(briefing_mod.briefing_payload(db, auth))


def agent_briefing_unread(db: Session, auth: AuthContext) -> BriefingUnreadOut:
    return BriefingUnreadOut.model_validate(briefing_mod.unread_count(db, auth))


def dispatch_owner_alerts(db: Session, auth: AuthContext) -> dict[str, Any]:
    group = ensure_group(db, auth)
    from app.features.owner_portfolio.notifications.dispatcher import dispatch_owner_notifications

    return dispatch_owner_notifications(db, group)


def agent_briefing_act(
    db: Session, auth: AuthContext, entry_id: str, payload: DigestActIn
) -> AgentBriefingOut:
    return AgentBriefingOut.model_validate(
        briefing_mod.act_on_digest_entry(
            db, auth, entry_id, action=payload.action, note=payload.note
        )
    )


def agent_briefing_decide(
    db: Session, auth: AuthContext, action_id: str, payload: ActionDecideIn
) -> AgentBriefingOut:
    return AgentBriefingOut.model_validate(
        briefing_mod.decide_action_item(
            db, auth, action_id, decision=payload.decision, note=payload.note
        )
    )


def agent_briefing_bulk_approve(
    db: Session, auth: AuthContext, payload: BulkApproveIn
) -> AgentBriefingOut:
    return AgentBriefingOut.model_validate(
        briefing_mod.bulk_approve_actions(db, auth, payload.action_ids)
    )


# ─── Training & Company Information ─────────────────────────────────────────────────


def training_dna(db: Session, auth: AuthContext) -> TrainingDnaOut:
    return TrainingDnaOut.model_validate(training_dna_mod.training_dna_payload(db, auth))


def training_dna_restore(
    db: Session, auth: AuthContext, item_id: str, payload: DnaRestoreIn
) -> TrainingDnaOut:
    return TrainingDnaOut.model_validate(
        training_dna_mod.restore_dna_version(
            db,
            auth,
            item_id,
            version_id=payload.version_id,
            confirmed=payload.confirmed,
        )
    )


def training_dna_diff(
    db: Session, auth: AuthContext, item_id: str, payload: DnaDiffIn
) -> DnaDiffOut:
    return DnaDiffOut.model_validate(
        training_dna_mod.dna_version_diff(
            db,
            auth,
            item_id,
            from_version_id=payload.from_version_id,
            to_version_id=payload.to_version_id,
        )
    )


def training_dna_objection_cell(
    db: Session, auth: AuthContext, category_id: str, store_id: str
) -> ObjectionCellDetailOut:
    return ObjectionCellDetailOut.model_validate(
        training_dna_mod.objection_cell(db, auth, category_id, store_id)
    )


# ─── Settings & Admin ───────────────────────────────────────────────────────


def settings_admin(db: Session, auth: AuthContext) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(settings_admin_mod.settings_admin_payload(db, auth))


def settings_invite_user(db: Session, auth: AuthContext, payload: InviteUserIn) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(
        settings_admin_mod.invite_user(
            db,
            auth,
            email=payload.email,
            role=payload.role,
            store_ids=payload.store_ids,
            name=payload.name,
        )
    )


def settings_update_user(
    db: Session, auth: AuthContext, user_id: str, payload: UpdateUserIn
) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(
        settings_admin_mod.update_user(
            db,
            auth,
            user_id,
            role=payload.role,
            store_ids=payload.store_ids,
            phone=payload.phone,
            confirmed=payload.confirmed,
        )
    )


def settings_deactivate_user(
    db: Session, auth: AuthContext, user_id: str, payload: DeactivateUserIn
) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(
        settings_admin_mod.deactivate_user(db, auth, user_id, confirmed=payload.confirmed)
    )


def settings_bulk_users(db: Session, auth: AuthContext, payload: BulkUsersIn) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(
        settings_admin_mod.bulk_users(
            db,
            auth,
            user_ids=payload.user_ids,
            action=payload.action,
            store_ids=payload.store_ids,
            confirmed=payload.confirmed,
        )
    )


def settings_resend_invite(db: Session, auth: AuthContext, user_id: str) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(settings_admin_mod.resend_invite(db, auth, user_id))


def settings_create_store(
    db: Session, auth: AuthContext, payload: CreateStoreIn
) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(
        settings_admin_mod.create_store(
            db,
            auth,
            name=payload.name,
            address=payload.address,
            region_id=payload.region_id,
            region_name=payload.region_name,
            admin_ids=payload.admin_ids,
            franchise_tags=payload.franchise_tags,
        )
    )


def settings_update_store(
    db: Session, auth: AuthContext, store_id: str, payload: UpdateStoreIn
) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(
        settings_admin_mod.update_store(
            db,
            auth,
            store_id,
            name=payload.name,
            address=payload.address,
            region_id=payload.region_id,
            franchise_tags=payload.franchise_tags,
            admin_ids=payload.admin_ids,
            status=payload.status,
            confirmed=payload.confirmed,
        )
    )


def settings_rename_region(
    db: Session, auth: AuthContext, region_id: str, payload: RenameRegionIn
) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(
        settings_admin_mod.rename_region(db, auth, region_id, name=payload.name)
    )


def settings_merge_regions(
    db: Session, auth: AuthContext, payload: MergeRegionsIn
) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(
        settings_admin_mod.merge_regions(
            db,
            auth,
            source_region_id=payload.source_region_id,
            target_region_id=payload.target_region_id,
            confirmed=payload.confirmed,
        )
    )


def settings_update_notifications(
    db: Session, auth: AuthContext, payload: UpdateNotificationsIn
) -> SettingsAdminOut:
    triggers = None
    if payload.triggers is not None:
        triggers = [t.model_dump() for t in payload.triggers]
    global_settings = None
    if payload.global_settings is not None:
        global_settings = payload.global_settings.model_dump(mode="json")
    return SettingsAdminOut.model_validate(
        settings_admin_mod.update_notifications(
            db, auth, triggers=triggers, global_settings=global_settings
        )
    )


def settings_connect_integration(
    db: Session, auth: AuthContext, payload: ConnectIntegrationIn
) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(
        settings_admin_mod.connect_integration(db, auth, name=payload.name)
    )


def settings_disconnect_integration(
    db: Session,
    auth: AuthContext,
    integration_id: str,
    payload: DisconnectIntegrationIn,
) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(
        settings_admin_mod.disconnect_integration(
            db, auth, integration_id, confirmed=payload.confirmed
        )
    )


def settings_update_mappings(
    db: Session,
    auth: AuthContext,
    integration_id: str,
    payload: UpdateMappingsIn,
) -> SettingsAdminOut:
    return SettingsAdminOut.model_validate(
        settings_admin_mod.update_field_mappings(
            db,
            auth,
            integration_id,
            field_mappings=[m.model_dump() for m in payload.field_mappings],
        )
    )
