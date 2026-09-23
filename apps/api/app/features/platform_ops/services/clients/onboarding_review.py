"""Onboarding admin review queue and approval."""

from __future__ import annotations

import copy
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.models.organization import Organization
from app.features.platform_ops.models.profile import Profile
from app.features.platform_ops.schemas.client import (
    ApproveOnboardingResponse,
    OnboardingAdminReviewOut,
    OnboardingReviewFieldOut,
    OnboardingReviewSectionOut,
    OnboardingSubmissionReviewPreviewOut,
)
from app.features.platform_ops.services.clients import (
    audit,
    metrics,
    onboarding_gap,
    pipeline_repository,
    repository,
)
from app.features.platform_ops.services.clients.onboarding_submission_review import (
    build_review_sections,
    has_submission_data,
    sections_have_answers,
)
from app.features.platform_ops.services.email import (
    render_onboarding_approved_email,
    send_onboarding_approved_email,
    send_onboarding_gap_email,
)


def parse_admin_review(settings: Optional[Dict[str, Any]]) -> OnboardingAdminReviewOut:
    raw = (settings or {}).get("onboarding_admin_review")
    if not isinstance(raw, dict):
        return OnboardingAdminReviewOut(status="none")

    submitted_at = raw.get("submitted_at")
    approved_at = raw.get("approved_at")
    return OnboardingAdminReviewOut(
        status=str(raw.get("status") or "none"),
        submitted_at=submitted_at if isinstance(submitted_at, str) else None,
        approved_at=approved_at if isinstance(approved_at, str) else None,
        approved_by=raw.get("approved_by") if isinstance(raw.get("approved_by"), str) else None,
        admin_email=raw.get("admin_email") if isinstance(raw.get("admin_email"), str) else None,
        admin_name=raw.get("admin_name") if isinstance(raw.get("admin_name"), str) else None,
        rag_session_id=(
            raw.get("rag_session_id") if isinstance(raw.get("rag_session_id"), str) else None
        ),
    )


async def _build_review_notification_email(
    db: AsyncSession,
    *,
    org: Organization,
    admin: Profile,
    admin_onboarding_data: Optional[Dict[str, Any]],
    subject_override: Optional[str] = None,
    body_html_override: Optional[str] = None,
) -> Dict[str, Any]:
    from app.features.platform_ops.email_templates.gap_renderer import (
        render_onboarding_gap_follow_up_email,
    )
    from app.features.platform_ops.services.clients.service import _build_pipeline

    settings = org.settings or {}
    invite_sent = metrics.invite_sent(settings)
    onboarding_data = await repository.get_onboarding(db, org.id)
    onboarding_done = onboarding_data["completed"] or bool(admin.onboarding_completed)
    client_pipeline = await _build_pipeline(
        db,
        org.id,
        invite_sent=invite_sent,
        org_onboarding_done=onboarding_done,
    )

    dna_score = client_pipeline.company_dna.completeness.score
    progress_pct = client_pipeline.onboarding_funnel.progress_pct
    checklist_pct = client_pipeline.prep_checklist.progress_pct
    recipient_name = admin.full_name or admin.email or "there"

    if dna_score >= onboarding_gap.ONBOARDING_GAP_THRESHOLD:
        subject, body_html = render_onboarding_approved_email(
            recipient_name=recipient_name,
            organization_name=org.name,
            organization_id=str(org.id),
            subject_override=subject_override,
            body_html_override=body_html_override,
        )
        return {
            "email_type": "ready",
            "subject": subject,
            "body_html": body_html,
            "dna_score": dna_score,
            "progress_pct": progress_pct,
            "checklist_pct": checklist_pct,
            "gap_items": [],
            "send_via": "approved",
        }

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
    subject, body_html, _slug = await render_onboarding_gap_follow_up_email(
        db,
        template_slug="onboarding-gap-follow-up",
        admin_name=recipient_name,
        org_name=org.name,
        progress_pct=progress_pct,
        dna_score=dna_score,
        checklist_pct=checklist_pct,
        gap_items=[item.model_dump() for item in gap_items],
        resume_url=resume_url,
    )
    if subject_override:
        subject = subject_override.strip()
    if body_html_override is not None:
        body_html = body_html_override

    return {
        "email_type": "gap_follow_up",
        "subject": subject,
        "body_html": body_html,
        "dna_score": dna_score,
        "progress_pct": progress_pct,
        "checklist_pct": checklist_pct,
        "gap_items": gap_items,
        "send_via": "gap",
    }


async def preview_onboarding_submission_review(
    db: AsyncSession,
    org_id: UUID,
) -> OnboardingSubmissionReviewPreviewOut:
    org_result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = org_result.scalar_one_or_none()
    if not org:
        raise ValueError("Client not found")

    settings = org.settings or {}
    review = parse_admin_review(settings)
    admin_onboarding_data = await repository.get_admin_onboarding_data(db, org_id)
    dna_row = await pipeline_repository.get_company_dna(db, org_id)

    admin_result = await db.execute(
        select(Profile).where(Profile.organization_id == org_id, Profile.role == "admin").limit(1)
    )
    admin = admin_result.scalar_one_or_none()
    if not admin or not admin.email:
        fallback = await db.execute(
            select(Profile)
            .where(Profile.organization_id == org_id, Profile.email.is_not(None))
            .order_by(Profile.role.desc(), Profile.created_at.asc())
            .limit(1)
        )
        admin = fallback.scalar_one_or_none()

    recipient_name = (admin.full_name if admin else None) or review.admin_name or "there"
    recipient_email = (admin.email if admin else None) or review.admin_email

    sections_raw, closing_notes = build_review_sections(
        onboarding_data=admin_onboarding_data,
        dna_row=dna_row,
    )
    sections = [
        OnboardingReviewSectionOut(
            title=section["title"],
            fields=[OnboardingReviewFieldOut(**field) for field in section["fields"]],
        )
        for section in sections_raw
    ]

    if not admin:
        raise ValueError("Admin user not found for this client")

    notification = await _build_review_notification_email(
        db,
        org=org,
        admin=admin,
        admin_onboarding_data=admin_onboarding_data,
    )

    admin_onboarding_done = bool(admin and admin.onboarding_completed)
    has_answers = sections_have_answers(sections_raw)
    has_submission = has_submission_data(admin_onboarding_data) or has_answers

    if review.status == "approved":
        eligible = False
        reason = "Onboarding was already approved for this client."
    elif review.status == "pending":
        eligible = True
        reason = None
    elif has_submission and (admin_onboarding_done or has_answers):
        eligible = True
        reason = None
    else:
        eligible = False
        reason = (
            "No submitted onboarding answers found yet. "
            "The client must finish team onboarding in SalesNest before you can review and approve."
        )

    return OnboardingSubmissionReviewPreviewOut(
        eligible=eligible,
        reason=reason,
        recipient_email=recipient_email,
        recipient_name=recipient_name,
        org_name=org.name,
        submitted_at=review.submitted_at,
        submitter_name=review.admin_name,
        sections=sections,
        closing_notes=closing_notes,
        subject=notification["subject"],
        body_html=notification["body_html"],
        email_type=notification["email_type"],
        dna_score=notification["dna_score"],
        progress_pct=notification["progress_pct"],
        checklist_pct=notification["checklist_pct"],
        gap_items=notification["gap_items"],
        onboarding_admin_review=review,
    )


async def approve_onboarding_submission(
    db: AsyncSession,
    org_id: UUID,
    *,
    approved_by: str = "platform_admin",
    subject_override: Optional[str] = None,
    body_html_override: Optional[str] = None,
) -> ApproveOnboardingResponse:
    org_result = await db.execute(select(Organization).where(Organization.id == org_id))
    org = org_result.scalar_one_or_none()
    if not org:
        raise ValueError("Client not found")

    settings = copy.deepcopy(org.settings or {})
    review_raw = settings.get("onboarding_admin_review")
    review = dict(review_raw) if isinstance(review_raw, dict) else {}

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
        fallback = await db.execute(
            select(Profile)
            .where(Profile.organization_id == org_id, Profile.email.is_not(None))
            .order_by(Profile.role.desc(), Profile.created_at.asc())
            .limit(1)
        )
        admin = fallback.scalar_one_or_none()
    if not admin or not admin.email:
        raise ValueError("Admin email is required to notify the client.")

    if review.get("status") == "approved":
        raise ValueError("Onboarding was already approved for this client.")

    admin_onboarding_data = await repository.get_admin_onboarding_data(db, org_id)
    if review.get("status") != "pending":
        if not has_submission_data(admin_onboarding_data) and not bool(admin.onboarding_completed):
            raise ValueError(
                "This client does not have a pending onboarding submission to approve."
            )
        now_pending = datetime.now(timezone.utc).isoformat()
        review = {
            "status": "pending",
            "submitted_at": review.get("submitted_at") or now_pending,
            "admin_email": review.get("admin_email") or admin.email,
            "admin_name": review.get("admin_name") or admin.full_name or admin.email,
            "rag_session_id": review.get("rag_session_id")
            or (
                str(admin_onboarding_data.get("rag_session_id") or "").strip()
                if admin_onboarding_data
                else None
            )
            or None,
        }
        settings["onboarding_admin_review"] = review

    now = datetime.now(timezone.utc).isoformat()
    review["status"] = "approved"
    review["approved_at"] = now
    review["approved_by"] = approved_by
    settings["onboarding_admin_review"] = review
    org.settings = settings
    org.updated_at = datetime.now(timezone.utc)

    notification = await _build_review_notification_email(
        db,
        org=org,
        admin=admin,
        admin_onboarding_data=admin_onboarding_data,
        subject_override=subject_override,
        body_html_override=body_html_override,
    )

    if notification["email_type"] == "ready":
        await db.execute(
            text(
                """
                UPDATE profiles
                SET onboarding_data = jsonb_set(
                    COALESCE(onboarding_data, '{}'::jsonb),
                    '{dna_review_pending}',
                    'true'::jsonb,
                    true
                ),
                updated_at = timezone('utc', now())
                WHERE id = :profile_id
                """
            ),
            {"profile_id": str(admin.id)},
        )

    if notification["send_via"] == "gap":
        success, message, preview_only = await send_onboarding_gap_email(
            to_email=admin.email,
            subject=notification["subject"],
            html=notification["body_html"],
        )
        if success and not preview_only:
            settings["onboarding_gap_email_sent_at"] = now
            org.settings = settings
    else:
        success, message, preview_only = await send_onboarding_approved_email(
            to_email=admin.email,
            recipient_name=admin.full_name or admin.email,
            organization_name=org.name,
            organization_id=str(org.id),
            subject_override=notification["subject"],
            body_html_override=notification["body_html"],
        )

    await audit.write_audit_log(
        db,
        action="client.onboarding_admin_approved",
        target_id=org_id,
        metadata={
            "email": admin.email,
            "preview_only": preview_only,
            "email_type": notification["email_type"],
            "dna_score": notification["dna_score"],
        },
    )
    await db.commit()

    return ApproveOnboardingResponse(
        success=success,
        message=message,
        email=admin.email,
        preview_only=preview_only,
        email_type=notification["email_type"],
        onboarding_admin_review=parse_admin_review(settings),
    )
