"""Onboarding gap follow-up email rendering from ops templates."""

from __future__ import annotations

from typing import List, Optional, Tuple

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.email_templates.onboarding_gap import (
    build_gap_variables,
    render_onboarding_gap_email_from_template,
)
from app.features.platform_ops.email_templates.resolver import resolve_email_template_by_slug

DEFAULT_GAP_TEMPLATE_SLUG = "onboarding-gap-follow-up"


async def render_onboarding_gap_follow_up_email(
    db: AsyncSession,
    *,
    template_slug: Optional[str],
    admin_name: str,
    org_name: str,
    progress_pct: int,
    dna_score: int,
    checklist_pct: int,
    gap_items: List[dict[str, str]],
    resume_url: str,
) -> Tuple[str, str, str]:
    template = await resolve_email_template_by_slug(
        db,
        (template_slug or DEFAULT_GAP_TEMPLATE_SLUG).strip() or DEFAULT_GAP_TEMPLATE_SLUG,
    )
    resolved_slug = template["slug"]
    variables = build_gap_variables(
        admin_name=admin_name,
        org_name=org_name,
        progress_pct=progress_pct,
        dna_score=dna_score,
        checklist_pct=checklist_pct,
        gap_items=gap_items,
        resume_url=resume_url,
    )
    subject, html = render_onboarding_gap_email_from_template(
        subject_template=template["subject"],
        body_template=template["body_html"],
        variables=variables,
    )
    return subject, html, resolved_slug
