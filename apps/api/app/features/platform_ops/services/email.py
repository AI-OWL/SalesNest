from __future__ import annotations

from typing import Optional

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.email_templates.invite import render_client_invite_email
from app.features.platform_ops.logging_bridge import get_logger
from app.features.platform_ops.settings_bridge import get_settings

logger = get_logger(__name__)


async def send_client_invite_email(
    db: AsyncSession,
    *,
    to_email: str,
    client_name: str,
    admin_name: str,
    username: str,
    password: str,
    template_slug: Optional[str] = None,
) -> tuple[bool, str, bool]:
    subject, html, _resolved_slug = await render_client_invite_email(
        db,
        template_slug=template_slug,
        admin_name=admin_name,
        org_name=client_name,
        username=username,
        temporary_password=password,
    )

    settings = get_settings()

    if not settings.resend_api_key:
        logger.warning(
            "invite_email_preview_only",
            to=to_email,
            client=client_name,
            username=username,
            template_slug=_resolved_slug,
        )
        return True, "RESEND_API_KEY not set — email logged only (preview mode).", True

    from_header = settings.email_from or "SalesNest Team <noreply@salesnest.ai>"

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {settings.resend_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "from": from_header,
                "to": [to_email],
                "subject": subject,
                "html": html,
            },
        )

    if response.status_code >= 400:
        logger.error("invite_email_failed", status=response.status_code, body=response.text)
        raise RuntimeError(f"Failed to send invite email: {response.text}")

    return True, "Invite email sent successfully.", False


async def send_onboarding_gap_email(
    *,
    to_email: str,
    subject: str,
    html: str,
) -> tuple[bool, str, bool]:
    settings = get_settings()

    if not settings.resend_api_key:
        logger.warning(
            "onboarding_gap_email_preview_only",
            to=to_email,
            subject=subject,
        )
        return True, "RESEND_API_KEY not set — email logged only (preview mode).", True

    from_header = settings.email_from or "SalesNest Team <noreply@salesnest.ai>"

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {settings.resend_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "from": from_header,
                "to": [to_email],
                "subject": subject,
                "html": html,
            },
        )

    if response.status_code >= 400:
        logger.error(
            "onboarding_gap_email_failed",
            status=response.status_code,
            body=response.text,
        )
        raise RuntimeError(f"Failed to send onboarding gap email: {response.text}")

    return True, "Onboarding follow-up email sent successfully.", False


def render_onboarding_approved_email(
    *,
    recipient_name: str,
    organization_name: str,
    organization_id: str,
    subject_override: Optional[str] = None,
    body_html_override: Optional[str] = None,
) -> tuple[str, str]:
    settings = get_settings()
    base = (settings.salesnest_app_url or "https://salesnest.org").strip().rstrip("/")
    org = organization_id.strip()
    login_url = f"{base}/auth/login?redirect=/onboarding/team/review%3Forg%3D{org}"
    review_url = f"{base}/onboarding/team/review?org={org}"
    org_label = organization_name or "your workspace"
    greeting = recipient_name or "there"

    subject = subject_override or f"You're ready to start using SalesNest — {org_label}"
    if body_html_override is not None:
        return subject, body_html_override

    html = f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
        <tr><td style="background:#111827;border-radius:12px 12px 0 0;padding:24px 32px;">
          <span style="font-size:18px;font-weight:700;color:#fff;">SalesNest</span>
        </td></tr>
        <tr><td style="background:#fff;padding:40px 32px;border:1px solid #e5e7eb;border-top:0;">
          <h1 style="margin:0 0 12px;font-size:24px;font-weight:700;color:#111827;">You're ready to start using SalesNest</h1>
          <p style="margin:0 0 16px;font-size:15px;color:#6b7280;line-height:1.6;">
            Hi {greeting},
          </p>
          <p style="margin:0 0 24px;font-size:15px;color:#6b7280;line-height:1.6;">
            Your onboarding for <strong style="color:#111827;">{org_label}</strong> is complete.
            SalesNest is ready for you — sign in to review your setup and start training your team.
          </p>
          <a href="{login_url}" style="display:inline-block;background:#2563eb;color:#fff;padding:14px 28px;border-radius:8px;font-size:15px;font-weight:600;text-decoration:none;">
            Go to SalesNest →
          </a>
          <p style="margin:24px 0 0;font-size:13px;color:#9ca3af;word-break:break-all;">
            Or review your workspace: {review_url}
          </p>
        </td></tr>
        <tr><td style="background:#f9fafb;border:1px solid #e5e7eb;border-top:0;border-radius:0 0 12px 12px;padding:20px 32px;">
          <p style="margin:0;font-size:12px;color:#9ca3af;">Reply if you need help getting started.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""
    return subject, html


async def send_onboarding_approved_email(
    *,
    to_email: str,
    recipient_name: str,
    organization_name: str,
    organization_id: str,
    subject_override: Optional[str] = None,
    body_html_override: Optional[str] = None,
) -> tuple[bool, str, bool]:
    subject, html = render_onboarding_approved_email(
        recipient_name=recipient_name,
        organization_name=organization_name,
        organization_id=organization_id,
        subject_override=subject_override,
        body_html_override=body_html_override,
    )

    settings = get_settings()

    if not settings.resend_api_key:
        logger.warning(
            "onboarding_approved_email_preview_only",
            to=to_email,
            org=organization_name,
        )
        return True, "RESEND_API_KEY not set — approval email logged only (preview mode).", True

    from_header = settings.email_from or "SalesNest Team <noreply@salesnest.ai>"

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {settings.resend_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "from": from_header,
                "to": [to_email],
                "subject": subject,
                "html": html,
            },
        )

    if response.status_code >= 400:
        logger.error(
            "onboarding_approved_email_failed",
            status=response.status_code,
            body=response.text,
        )
        raise RuntimeError(f"Failed to send onboarding approved email: {response.text}")

    return True, "Client notified that onboarding is complete.", False


def build_support_reply_html(message: str) -> str:
    escaped = (
        message.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace("\n", "<br />")
    )
    return f"""
<!DOCTYPE html>
<html>
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111; line-height: 1.6; max-width: 640px; margin: 0 auto; padding: 24px;">
    <p>{escaped}</p>
    <p style="margin-top: 32px; color: #555; font-size: 14px;">— SalesNest Support</p>
  </body>
</html>
"""


async def send_support_reply_email(
    to_email: str,
    subject: str,
    message: str,
) -> tuple[bool, str, bool, Optional[str]]:
    settings = get_settings()
    html = build_support_reply_html(message)

    if not settings.resend_api_key:
        logger.warning(
            "support_reply_preview_only",
            to=to_email,
            subject=subject,
        )
        return True, "RESEND_API_KEY not set — reply logged only (preview mode).", True, None

    from_header = settings.email_from or "SalesNest Support <support@salesnest.ai>"

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {settings.resend_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "from": from_header,
                "to": [to_email],
                "subject": subject,
                "html": html,
            },
        )

    if response.status_code >= 400:
        logger.error("support_reply_failed", status=response.status_code, body=response.text)
        raise RuntimeError(f"Failed to send support reply: {response.text}")

    provider_id = None
    try:
        provider_id = response.json().get("id")
    except Exception:
        provider_id = None

    return True, "Reply sent successfully.", False, provider_id
