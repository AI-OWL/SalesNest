"""Resolve ops email templates from the database or built-in defaults."""

from __future__ import annotations

from typing import Any, Dict, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.services.support import metrics, repository

DEFAULT_INVITE_TEMPLATE_SLUG = "welcome-onboarding"


def default_template_by_slug(slug: str) -> Optional[Dict[str, Any]]:
    for template in metrics.DEFAULT_TEMPLATES:
        if template["slug"] == slug:
            return dict(template)
    return None


async def resolve_email_template_by_slug(
    db: AsyncSession,
    slug: Optional[str],
) -> Dict[str, Any]:
    normalized = (slug or DEFAULT_INVITE_TEMPLATE_SLUG).strip() or DEFAULT_INVITE_TEMPLATE_SLUG

    row = await repository.fetch_email_template_by_slug(db, normalized)
    if row is not None:
        return row

    fallback = default_template_by_slug(normalized)
    if fallback is not None:
        return fallback

    welcome = default_template_by_slug(DEFAULT_INVITE_TEMPLATE_SLUG)
    if welcome is not None:
        return welcome

    raise ValueError(f"Email template '{normalized}' was not found")
