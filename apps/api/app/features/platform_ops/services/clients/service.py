from __future__ import annotations

import copy
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from sqlalchemy import func, or_, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.models.organization import Organization
from app.features.platform_ops.models.profile import Profile
from app.features.platform_ops.schemas.client import (
    AdminUserOut,
    BulkAction,
    BulkActionResponse,
    BulkActionResult,
    ClientDetailResponse,
    ClientListItem,
    ClientPipelineOut,
    CreateClientRequest,
    IntegrationOut,
    OnboardingGapPreviewOut,
    OnboardingOut,
    OrgOpsOut,
    OrgSettingsOut,
    PendingInvitationOut,
    SendOnboardingGapEmailResponse,
    SubscriptionOut,
    TeamMemberOut,
    UpdateClientRequest,
)
from app.features.platform_ops.services.auth_admin import (
    generate_password,
    get_or_create_auth_user,
    set_auth_user_banned,
    update_auth_user,
    update_auth_user_password,
)
from app.features.platform_ops.services.clients import (
    audit,
    metrics,
    onboarding_gap,
    pipeline,
    pipeline_repository,
    repository,
)
from app.features.platform_ops.services.clients.onboarding_review import parse_admin_review
from app.features.platform_ops.services.email import (
    send_client_invite_email,
    send_onboarding_gap_email,
)


def _is_archived(settings: Optional[Dict[str, Any]]) -> bool:
    return bool((settings or {}).get("archived"))


async def _build_pipeline(
    db: AsyncSession,
    org_id: UUID,
    *,
    invite_sent: bool,
    org_onboarding_done: bool,
) -> ClientPipelineOut:
    dna_row = await pipeline_repository.get_company_dna(db, org_id)
    hatch_config = await pipeline_repository.get_hatch_config(db, org_id)
    courses_summary = await pipeline_repository.get_hatch_courses_summary(db, org_id)
    enrichment_raw = await pipeline_repository.get_enrichment_summary(db, org_id)
    funnel_raw = await pipeline_repository.get_onboarding_funnel_raw(db, org_id)

    if dna_row and dna_row.get("dna_built_at"):
        funnel_raw["dna_built_at"] = dna_row["dna_built_at"]

    completeness = pipeline.compute_dna_completeness(dna_row)
    company_dna = pipeline.build_company_dna_out(dna_row, completeness)
    enrichment = pipeline.build_enrichment_status(enrichment_raw)
    sales_ramp = pipeline.build_sales_ramp(hatch_config, courses_summary)
    prep_checklist = pipeline.build_prep_checklist(
        hatch_config,
        invite_sent=invite_sent,
        dna_score=completeness.score,
    )
    onboarding_funnel = pipeline.build_onboarding_funnel(
        funnel_raw,
        invite_sent=invite_sent,
        dna_exists=bool(dna_row),
        dna_score=completeness.score,
        hatch_setup_done=bool(hatch_config and hatch_config.get("setup_completed")),
        curriculum_generated=bool(hatch_config and hatch_config.get("curriculum_generated")),
        org_onboarding_done=org_onboarding_done,
    )
    pipeline_status = pipeline.build_pipeline_summary(
        onboarding_funnel, completeness.score, enrichment, sales_ramp
    )

    return ClientPipelineOut(
        onboarding_funnel=onboarding_funnel,
        company_dna=company_dna,
        enrichment=enrichment,
        sales_ramp=sales_ramp,
        prep_checklist=prep_checklist,
        pipeline_status=pipeline_status,
    )


async def _build_admin(
    db: AsyncSession, org_id: UUID, logins: Dict[str, Optional[datetime]]
) -> Optional[AdminUserOut]:
    result = await db.execute(
        select(Profile)
        .where(
            Profile.organization_id == org_id,
            Profile.role == "admin",
        )
        .limit(1)
    )
    admin = result.scalar_one_or_none()
    if not admin:
        return None
    return AdminUserOut(
        id=admin.id,
        full_name=admin.full_name,
        email=admin.email,
        last_login_at=logins.get(str(admin.id)),
        onboarding_completed=bool(admin.onboarding_completed),
    )


async def _build_team_members(
    db: AsyncSession, org_id: UUID, logins: Dict[str, Optional[datetime]]
) -> List[TeamMemberOut]:
    result = await db.execute(
        select(Profile)
        .where(Profile.organization_id == org_id)
        .order_by(Profile.role.desc(), Profile.full_name.asc())
    )
    members = result.scalars().all()
    out: List[TeamMemberOut] = []
    for m in members:
        last_login = logins.get(str(m.id))
        # Profiles exist only after invite accept / direct provision — not pending.
        invite_status = "accepted" if (last_login or m.onboarding_completed) else "provisioned"
        out.append(
            TeamMemberOut(
                id=m.id,
                full_name=m.full_name,
                email=m.email,
                role=m.role,
                created_at=m.created_at,
                last_login_at=last_login,
                onboarding_completed=bool(m.onboarding_completed),
                invite_status=invite_status,
            )
        )
    return out


async def _build_list_item(db: AsyncSession, org: Organization) -> ClientListItem:
    settings = org.settings or {}
    if _is_archived(settings):
        raise ValueError("archived")

    usage = await repository.get_usage(db, org.id)
    subscription = await repository.get_subscription_for_org(db, org.id)
    onboarding = await repository.get_onboarding(db, org.id)

    admin_result = await db.execute(
        select(Profile)
        .where(
            Profile.organization_id == org.id,
            Profile.role == "admin",
        )
        .limit(1)
    )
    admin_profile = admin_result.scalar_one_or_none()

    logins: Dict[str, Optional[datetime]] = {}
    if admin_profile:
        logins = await repository.get_last_logins(db, [admin_profile.id])

    admin = await _build_admin(db, org.id, logins)

    member_count_result = await db.execute(
        select(func.count()).select_from(Profile).where(Profile.organization_id == org.id)
    )
    team_member_count = member_count_result.scalar_one()

    creds_enabled = metrics.credentials_enabled(settings)
    invite = metrics.invite_sent(settings)
    onboarding_done = onboarding["completed"] or (
        admin_profile.onboarding_completed if admin_profile else False
    )

    ops = metrics.extract_ops(settings)

    client_pipeline = await _build_pipeline(
        db,
        org.id,
        invite_sent=invite,
        org_onboarding_done=onboarding_done,
    )

    return ClientListItem(
        id=org.id,
        name=org.name,
        industry=org.industry,
        team_size=org.team_size,
        team_member_count=team_member_count,
        credentials_enabled=creds_enabled,
        invite_sent=invite,
        lifecycle=metrics.compute_lifecycle(
            credentials_enabled=creds_enabled,
            invite_sent=invite,
            onboarding_completed=onboarding_done,
            last_activity_at=usage.last_activity_at,
        ),
        health=metrics.compute_health(
            credentials_enabled=creds_enabled,
            onboarding_completed=onboarding_done,
            last_activity_at=usage.last_activity_at,
            total_sessions=usage.total_training_sessions,
        ),
        plan_type=subscription["plan_type"],
        subscription_status=subscription["status"],
        internal_owner=ops["internal_owner"],
        tags=ops["tags"],
        admin=admin,
        usage=usage,
        dna_completeness_score=client_pipeline.company_dna.completeness.score,
        onboarding_stage=client_pipeline.onboarding_funnel.current_stage,
        onboarding_progress_pct=client_pipeline.onboarding_funnel.progress_pct,
        pipeline_status=client_pipeline.pipeline_status,
        created_at=org.created_at,
    )


async def list_clients(
    db: AsyncSession,
    *,
    page: int = 1,
    limit: int = 10,
    search: Optional[str] = None,
    industry: Optional[str] = None,
    lifecycle: Optional[str] = None,
    health: Optional[str] = None,
    plan_type: Optional[str] = None,
    pipeline_status: Optional[str] = None,
    onboarding_stage: Optional[str] = None,
) -> Tuple[List[ClientListItem], int]:
    offset = (page - 1) * limit

    list_query = select(Organization).order_by(Organization.created_at.desc())
    count_query = select(func.count()).select_from(Organization)

    filters = [text("(organizations.settings->>'archived') IS DISTINCT FROM 'true'")]

    if search:
        pattern = f"%{search.strip()}%"
        org_ids_subq = (
            select(Profile.organization_id)
            .where(
                Profile.organization_id.isnot(None),
                or_(
                    Profile.full_name.ilike(pattern),
                    Profile.email.ilike(pattern),
                ),
            )
            .distinct()
        )
        filters.append(
            or_(
                Organization.name.ilike(pattern),
                Organization.id.in_(org_ids_subq),
            )
        )

    if industry:
        filters.append(Organization.industry.ilike(f"%{industry.strip()}%"))

    for f in filters:
        list_query = list_query.where(f)
        count_query = count_query.where(f)

    total_result = await db.execute(count_query)
    total = total_result.scalar_one()

    if lifecycle or health or plan_type:
        orgs_result = await db.execute(list_query)
    else:
        orgs_result = await db.execute(list_query.offset(offset).limit(limit))

    orgs = orgs_result.scalars().all()

    post_filters = lifecycle or health or plan_type or pipeline_status or onboarding_stage

    items: List[ClientListItem] = []
    for org in orgs:
        try:
            item = await _build_list_item(db, org)
        except ValueError:
            continue

        if lifecycle and item.lifecycle != lifecycle:
            continue
        if health and item.health != health:
            continue
        if plan_type and item.plan_type != plan_type:
            continue
        if pipeline_status and item.pipeline_status != pipeline_status:
            continue
        if onboarding_stage and item.onboarding_stage != onboarding_stage:
            continue

        items.append(item)

    if post_filters:
        total = len(items)
        items = items[offset : offset + limit]

    return items, total


async def get_client_detail(db: AsyncSession, org_id: UUID) -> Optional[ClientDetailResponse]:
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org or _is_archived(org.settings or {}):
        return None

    settings = org.settings or {}
    usage = await repository.get_usage(db, org.id)
    subscription_data = await repository.get_subscription_for_org(db, org.id)
    onboarding_data = await repository.get_onboarding(db, org.id)
    integrations_data = await repository.get_integrations(db, org.id)
    pending = await repository.get_pending_invitations(db, org.id)

    members_result = await db.execute(select(Profile).where(Profile.organization_id == org_id))
    profiles = members_result.scalars().all()
    logins = await repository.get_last_logins(db, [p.id for p in profiles])

    admin = await _build_admin(db, org.id, logins)
    team_members = await _build_team_members(db, org.id, logins)

    pending_invitations = [
        PendingInvitationOut(
            id=row.get("id"),
            email=row["email"],
            role=row["role"],
            status=row["status"],
            created_at=row["created_at"],
            expires_at=row["expires_at"],
        )
        for row in pending
    ]

    creds_enabled = metrics.credentials_enabled(settings)
    invite = metrics.invite_sent(settings)
    onboarding_done = onboarding_data["completed"] or (
        admin.onboarding_completed if admin else False
    )
    ops = metrics.extract_ops(settings)

    client_pipeline = await _build_pipeline(
        db,
        org.id,
        invite_sent=invite,
        org_onboarding_done=onboarding_done,
    )

    return ClientDetailResponse(
        id=org.id,
        name=org.name,
        industry=org.industry,
        team_size=org.team_size,
        credentials_enabled=creds_enabled,
        invite_sent=invite,
        lifecycle=metrics.compute_lifecycle(
            credentials_enabled=creds_enabled,
            invite_sent=invite,
            onboarding_completed=onboarding_done,
            last_activity_at=usage.last_activity_at,
        ),
        health=metrics.compute_health(
            credentials_enabled=creds_enabled,
            onboarding_completed=onboarding_done,
            last_activity_at=usage.last_activity_at,
            total_sessions=usage.total_training_sessions,
        ),
        admin=admin,
        team_members=team_members,
        pending_invitations=pending_invitations,
        usage=usage,
        subscription=SubscriptionOut(**subscription_data),
        integrations=[IntegrationOut(**row) for row in integrations_data],
        onboarding=OnboardingOut(
            completed=onboarding_data["completed"],
            completed_at=onboarding_data["completed_at"],
            started_at=onboarding_data["started_at"],
        ),
        ops=OrgOpsOut(**ops),
        settings=OrgSettingsOut(
            hatch_enabled=bool(org.hatch_enabled),
            team_comparison_enabled=bool(org.team_comparison_enabled),
            workspace_watch_enabled=bool(org.workspace_watch_enabled),
            connection_method=org.connection_method,
        ),
        pipeline=client_pipeline,
        onboarding_admin_review=parse_admin_review(settings),
        created_at=org.created_at,
        updated_at=org.updated_at,
    )


async def _ensure_admin_profile_not_taken(
    db: AsyncSession,
    *,
    admin_email: str,
) -> None:
    normalized = admin_email.strip().lower()
    result = await db.execute(
        select(Profile, Organization.name)
        .outerjoin(Organization, Organization.id == Profile.organization_id)
        .where(func.lower(Profile.email) == normalized)
        .limit(1)
    )
    row = result.first()
    if not row:
        return

    profile, org_name = row
    if profile.organization_id and profile.role == "admin":
        label = org_name or str(profile.organization_id)
        raise ValueError(
            f'The email {admin_email} is already used by an admin on organization "{label}".'
        )


async def _upsert_admin_profile(
    db: AsyncSession,
    *,
    user_id: UUID,
    org_id: UUID,
    admin_email: str,
    admin_full_name: str,
) -> Profile:
    existing_result = await db.execute(select(Profile).where(Profile.id == user_id))
    existing = existing_result.scalar_one_or_none()
    if (
        existing
        and existing.organization_id
        and existing.organization_id != org_id
        and existing.role == "admin"
    ):
        raise ValueError(f"The email {admin_email} is already an admin on another organization.")

    stmt = (
        pg_insert(Profile)
        .values(
            id=user_id,
            full_name=admin_full_name,
            email=admin_email,
            organization_id=org_id,
            role="admin",
            onboarding_completed=False,
            is_platform_admin=False,
        )
        .on_conflict_do_update(
            index_elements=[Profile.id],
            set_={
                "full_name": admin_full_name,
                "email": admin_email,
                "organization_id": org_id,
                "role": "admin",
                "onboarding_completed": False,
            },
        )
        .returning(Profile)
    )
    result = await db.execute(stmt)
    profile = result.scalar_one()
    return profile


async def create_client(
    db: AsyncSession,
    payload: CreateClientRequest,
) -> Tuple[ClientDetailResponse, Optional[str], bool]:
    password = generate_password()
    admin_email = str(payload.admin_email).strip()

    await _ensure_admin_profile_not_taken(db, admin_email=admin_email)

    try:
        user_id = await get_or_create_auth_user(
            db,
            email=admin_email,
            password=password,
            full_name=payload.admin_full_name,
        )

        org_settings: Dict[str, Any] = {
            "credentials_enabled": True,
            "internal_owner": payload.internal_owner,
            "notes": payload.notes,
            "tags": payload.tags or [],
            "risk_flags": [],
        }

        org = Organization(
            name=payload.name,
            industry=payload.industry,
            team_size=payload.team_size,
            settings=org_settings,
        )
        db.add(org)
        await db.flush()

        admin_profile = await _upsert_admin_profile(
            db,
            user_id=user_id,
            org_id=org.id,
            admin_email=admin_email,
            admin_full_name=payload.admin_full_name,
        )

        await db.commit()
        await db.refresh(org)

        invite_sent_flag = False
        if payload.send_invite:
            template_slug = payload.email_template_slug or "welcome-onboarding"
            invite_sent_flag = await _send_invite_for_org(
                db,
                org,
                admin_profile,
                password,
                template_slug=template_slug,
            )

        await audit.write_audit_log(
            db,
            action="client.created",
            target_id=org.id,
            metadata={"name": org.name, "admin_email": str(payload.admin_email)},
        )
        await db.commit()

        detail = await get_client_detail(db, org.id)
        if detail is None:
            raise RuntimeError("Failed to load created client")
        return detail, password, invite_sent_flag
    except IntegrityError as exc:
        await db.rollback()
        if "profiles_pkey" in str(exc.orig).lower() or "profiles" in str(exc.orig).lower():
            raise ValueError(
                f"The email {admin_email} is already registered. Use a different admin email "
                "or remove the user from their current organization first."
            ) from exc
        raise
    except Exception:
        await db.rollback()
        raise


async def update_client(
    db: AsyncSession,
    org_id: UUID,
    payload: UpdateClientRequest,
) -> Optional[ClientDetailResponse]:
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org or _is_archived(org.settings or {}):
        return None

    if payload.name is not None:
        org.name = payload.name
    if payload.team_size is not None:
        org.team_size = payload.team_size
    if payload.industry is not None:
        org.industry = payload.industry

    settings = copy.deepcopy(org.settings or {})
    if payload.internal_owner is not None:
        settings["internal_owner"] = payload.internal_owner
    if payload.notes is not None:
        settings["notes"] = payload.notes
    if payload.tags is not None:
        settings["tags"] = payload.tags
    if payload.risk_flags is not None:
        settings["risk_flags"] = payload.risk_flags
    if payload.renewal_date is not None:
        settings["renewal_date"] = payload.renewal_date
    org.settings = settings

    if payload.admin_full_name is not None or payload.admin_email is not None:
        admin_result = await db.execute(
            select(Profile)
            .where(
                Profile.organization_id == org_id,
                Profile.role == "admin",
            )
            .limit(1)
        )
        admin = admin_result.scalar_one_or_none()
        if admin:
            if payload.admin_full_name is not None:
                admin.full_name = payload.admin_full_name
            if payload.admin_email is not None:
                admin.email = str(payload.admin_email)
            update_auth_user(
                admin.id,
                email=str(payload.admin_email) if payload.admin_email else None,
                full_name=payload.admin_full_name,
            )

    org.updated_at = datetime.now(timezone.utc)
    await audit.write_audit_log(
        db,
        action="client.updated",
        target_id=org_id,
        metadata=payload.model_dump(exclude_none=True),
    )
    await db.commit()
    return await get_client_detail(db, org_id)


async def delete_client(db: AsyncSession, org_id: UUID) -> bool:
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        return False

    settings = copy.deepcopy(org.settings or {})
    settings["archived"] = True
    settings["credentials_enabled"] = False
    settings["deleted_at"] = datetime.now(timezone.utc).isoformat()
    org.settings = settings
    org.updated_at = datetime.now(timezone.utc)

    members_result = await db.execute(select(Profile).where(Profile.organization_id == org_id))
    members = members_result.scalars().all()

    await audit.write_audit_log(
        db,
        action="client.archived",
        target_id=org_id,
        metadata={"name": org.name},
    )
    await db.commit()

    for member in members:
        set_auth_user_banned(member.id, banned=True)

    return True


async def toggle_client_credentials(
    db: AsyncSession,
    org_id: UUID,
    enabled: bool,
) -> Optional[ClientDetailResponse]:
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        return None

    settings = copy.deepcopy(org.settings or {})
    settings["credentials_enabled"] = enabled
    org.settings = settings
    org.updated_at = datetime.now(timezone.utc)

    members_result = await db.execute(select(Profile.id).where(Profile.organization_id == org_id))
    member_ids = members_result.scalars().all()

    await audit.write_audit_log(
        db,
        action="client.credentials_toggled",
        target_id=org_id,
        metadata={"enabled": enabled},
    )
    await db.commit()

    for member_id in member_ids:
        set_auth_user_banned(member_id, banned=not enabled)

    return await get_client_detail(db, org_id)


async def _send_invite_for_org(
    db: AsyncSession,
    org: Organization,
    admin: Profile,
    password: str,
    *,
    template_slug: Optional[str] = None,
) -> bool:
    if not admin.email:
        raise ValueError("Admin email is required to send invite")

    await send_client_invite_email(
        db,
        to_email=admin.email,
        client_name=org.name,
        admin_name=admin.full_name or admin.email,
        username=admin.email,
        password=password,
        template_slug=template_slug,
    )

    settings = copy.deepcopy(org.settings or {})
    settings["invite_sent_at"] = datetime.now(timezone.utc).isoformat()
    if template_slug:
        settings["invite_template_slug"] = template_slug
    org.settings = settings
    org.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return True


async def send_client_invite(
    db: AsyncSession,
    org_id: UUID,
    *,
    regenerate_password: bool = True,
) -> Tuple[bool, str, str, bool, Optional[str]]:
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        raise ValueError("Client not found")

    admin_result = await db.execute(
        select(Profile)
        .where(
            Profile.organization_id == org_id,
            Profile.role == "admin",
        )
        .limit(1)
    )
    admin = admin_result.scalar_one_or_none()
    if not admin or not admin.email:
        raise ValueError("Admin user not found for this client")

    password = generate_password()
    if regenerate_password:
        update_auth_user_password(admin.id, password)

    org_settings = org.settings or {}
    template_slug = org_settings.get("invite_template_slug")

    success, message, preview_only = await send_client_invite_email(
        db,
        to_email=admin.email,
        client_name=org.name,
        admin_name=admin.full_name or admin.email,
        username=admin.email,
        password=password,
        template_slug=template_slug,
    )

    settings = copy.deepcopy(org.settings or {})
    settings["invite_sent_at"] = datetime.now(timezone.utc).isoformat()
    org.settings = settings
    org.updated_at = datetime.now(timezone.utc)

    await audit.write_audit_log(
        db,
        action="client.invite_sent",
        target_id=org_id,
        metadata={"email": admin.email, "preview_only": preview_only},
    )
    await db.commit()

    return success, message, admin.email, preview_only, password


async def _load_org_admin(
    db: AsyncSession,
    org_id: UUID,
) -> tuple[Organization, Profile]:
    org_result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = org_result.scalar_one_or_none()
    if not org or _is_archived(org.settings or {}):
        raise ValueError("Client not found")

    admin_result = await db.execute(
        select(Profile)
        .where(
            Profile.organization_id == org_id,
            Profile.role == "admin",
        )
        .limit(1)
    )
    admin = admin_result.scalar_one_or_none()

    if not admin or not admin.email:
        fallback_result = await db.execute(
            select(Profile)
            .where(
                Profile.organization_id == org_id,
                Profile.email.is_not(None),
            )
            .order_by(Profile.role.desc(), Profile.created_at.asc())
            .limit(1)
        )
        admin = fallback_result.scalar_one_or_none()

    if not admin:
        raise ValueError("Admin user not found for this client")

    return org, admin


async def preview_onboarding_gap_email(
    db: AsyncSession,
    org_id: UUID,
) -> OnboardingGapPreviewOut:
    org, admin = await _load_org_admin(db, org_id)
    settings = org.settings or {}
    invite_sent = metrics.invite_sent(settings)
    onboarding_data = await repository.get_onboarding(db, org.id)
    admin_onboarding_data = await repository.get_admin_onboarding_data(db, org.id)
    onboarding_done = onboarding_data["completed"] or bool(admin.onboarding_completed)

    client_pipeline = await _build_pipeline(
        db,
        org.id,
        invite_sent=invite_sent,
        org_onboarding_done=onboarding_done,
    )

    gap_items = onboarding_gap.collect_gap_items(
        client_pipeline,
        onboarding_data=admin_onboarding_data,
    )
    rag_session_id = None
    gap_section_ids: list[str] = []
    if admin_onboarding_data:
        rag_session_id = str(admin_onboarding_data.get("rag_session_id") or "").strip() or None
        gap_report = admin_onboarding_data.get("gap_report")
        if isinstance(gap_report, dict):
            for section in gap_report.get("sections") or []:
                if isinstance(section, dict) and section.get("status") != "complete":
                    section_id = str(section.get("section_id") or "").strip()
                    if section_id:
                        gap_section_ids.append(section_id)

    resume_url = onboarding_gap.build_resume_url(
        org_id=str(org.id),
        rag_session_id=rag_session_id,
        gap_section_ids=gap_section_ids or None,
    )

    from app.features.platform_ops.email_templates.gap_renderer import (
        render_onboarding_gap_follow_up_email,
    )

    subject, body_html, _slug = await render_onboarding_gap_follow_up_email(
        db,
        template_slug="onboarding-gap-follow-up",
        admin_name=admin.full_name or admin.email or "there",
        org_name=org.name,
        progress_pct=client_pipeline.onboarding_funnel.progress_pct,
        dna_score=client_pipeline.company_dna.completeness.score,
        checklist_pct=client_pipeline.prep_checklist.progress_pct,
        gap_items=[item.model_dump() for item in gap_items],
        resume_url=resume_url,
    )

    return onboarding_gap.build_gap_preview(
        org_id=str(org.id),
        org_name=org.name,
        recipient_name=admin.full_name or admin.email or "there",
        recipient_email=admin.email,
        pipeline=client_pipeline,
        subject=subject,
        body_html=body_html,
        resume_url=resume_url,
        last_sent_at=settings.get("onboarding_gap_email_sent_at"),
        onboarding_data=admin_onboarding_data,
    )


async def send_onboarding_gap_email_for_client(
    db: AsyncSession,
    org_id: UUID,
    *,
    subject_override: Optional[str] = None,
    body_html_override: Optional[str] = None,
) -> SendOnboardingGapEmailResponse:
    preview = await preview_onboarding_gap_email(db, org_id)
    if not preview.eligible:
        raise ValueError(preview.reason or "This client is not eligible for a gap follow-up email.")
    if not preview.recipient_email:
        raise ValueError("Admin email is required to send onboarding follow-up.")

    subject = (subject_override or preview.subject).strip()
    body_html = body_html_override if body_html_override is not None else preview.body_html
    if not subject:
        raise ValueError("Email subject is required.")
    if not body_html.strip():
        raise ValueError("Email body is required.")

    success, message, preview_only = await send_onboarding_gap_email(
        to_email=preview.recipient_email,
        subject=subject,
        html=body_html,
    )

    org_result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = org_result.scalar_one_or_none()
    if org:
        settings = copy.deepcopy(org.settings or {})
        settings["onboarding_gap_email_sent_at"] = datetime.now(timezone.utc).isoformat()
        org.settings = settings
        org.updated_at = datetime.now(timezone.utc)

    await audit.write_audit_log(
        db,
        action="client.onboarding_gap_email_sent",
        target_id=org_id,
        metadata={
            "email": preview.recipient_email,
            "preview_only": preview_only,
            "missing_items": preview.missing_items,
        },
    )
    await db.commit()

    return SendOnboardingGapEmailResponse(
        success=success,
        message=message,
        email=preview.recipient_email,
        preview_only=preview_only,
    )


async def bulk_action(
    db: AsyncSession,
    action: BulkAction,
    client_ids: List[UUID],
) -> BulkActionResponse:
    results: List[BulkActionResult] = []

    for client_id in client_ids:
        try:
            if action == "suspend":
                client = await toggle_client_credentials(db, client_id, False)
                if not client:
                    raise ValueError("Client not found")
                results.append(
                    BulkActionResult(
                        client_id=client_id,
                        success=True,
                        message="Client suspended",
                    )
                )
            elif action == "reactivate":
                client = await toggle_client_credentials(db, client_id, True)
                if not client:
                    raise ValueError("Client not found")
                results.append(
                    BulkActionResult(
                        client_id=client_id,
                        success=True,
                        message="Client reactivated",
                    )
                )
            elif action == "resend_invites":
                success, message, _, _, _ = await send_client_invite(db, client_id)
                results.append(
                    BulkActionResult(
                        client_id=client_id,
                        success=success,
                        message=message,
                    )
                )
            elif action == "retry_enrichment":
                message, retried = await retry_client_enrichment(db, client_id)
                total_retried = sum(retried.values())
                results.append(
                    BulkActionResult(
                        client_id=client_id,
                        success=total_retried > 0,
                        message=message,
                    )
                )
        except Exception as exc:
            results.append(
                BulkActionResult(
                    client_id=client_id,
                    success=False,
                    message=str(exc),
                )
            )

    succeeded = sum(1 for r in results if r.success)
    return BulkActionResponse(
        results=results,
        succeeded=succeeded,
        failed=len(results) - succeeded,
    )


async def retry_client_enrichment(
    db: AsyncSession,
    org_id: UUID,
) -> Tuple[str, Dict[str, int]]:
    result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org or _is_archived(org.settings or {}):
        raise ValueError("Client not found")

    retried = await pipeline_repository.retry_failed_enrichment(db, org_id)
    total = sum(retried.values())

    await audit.write_audit_log(
        db,
        action="client.enrichment_retried",
        target_id=org_id,
        metadata={"retried": retried, "total": total},
    )
    await db.commit()

    if total == 0:
        return "No failed enrichment or generation jobs to retry", retried

    parts = [f"{count} {key.replace('_', ' ')}" for key, count in retried.items() if count > 0]
    return f"Retried {total} items ({', '.join(parts)})", retried
