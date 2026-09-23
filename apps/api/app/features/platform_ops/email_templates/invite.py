"""Client welcome invite email rendering."""

from __future__ import annotations

from typing import Optional, Tuple
from urllib.parse import quote

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.email_templates.renderer import render_template
from app.features.platform_ops.email_templates.resolver import resolve_email_template_by_slug
from app.features.platform_ops.settings_bridge import get_settings


def build_login_url() -> str:
    settings = get_settings()
    base = (settings.salesnest_app_url or "https://salesnest.org").strip().rstrip("/")
    if not base:
        return ""
    redirect = quote("/onboarding/team", safe="")
    return f"{base}/auth/login?redirect={redirect}"


def build_invite_variables(
    *,
    admin_name: str,
    org_name: str,
    username: str,
    temporary_password: str,
) -> dict[str, str]:
    return {
        "admin_name": admin_name or "there",
        "org_name": org_name or "your organization",
        "username": username,
        "temporary_password": temporary_password,
        "login_url": build_login_url(),
    }


async def render_client_invite_email(
    db: AsyncSession,
    *,
    template_slug: Optional[str],
    admin_name: str,
    org_name: str,
    username: str,
    temporary_password: str,
) -> Tuple[str, str, str]:
    """Render subject + HTML for a client invite. Returns (subject, html, resolved_slug)."""
    template = await resolve_email_template_by_slug(db, template_slug)
    resolved_slug = template["slug"]
    variables = build_invite_variables(
        admin_name=admin_name,
        org_name=org_name,
        username=username,
        temporary_password=temporary_password,
    )
    subject = render_template(template["subject"], variables)
    html = render_template(template["body_html"], variables)
    return subject, html, resolved_slug
