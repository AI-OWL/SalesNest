"""
Transactional email service (Resend). Used for team invite emails.
When RESEND_API_KEY is not set, emails are logged only (dev mode).
"""

import logging
from typing import Optional

from app.config import settings

logger = logging.getLogger(__name__)

# Default expiry text for template
DEFAULT_EXPIRY_DAYS = 7


def _invite_email_html(
    inviter_name: str,
    org_name: str,
    role: str,
    invite_url: str,
    expiry_days: int = DEFAULT_EXPIRY_DAYS,
    hatch_required: bool = False,
) -> str:
    role_label = "Manager" if role == "manager" else "Sales Rep"
    hatch_note = (
        " You will also be asked to complete Hatch onboarding before accessing SalesNest."
        if hatch_required
        else ""
    )
    return f"""
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Team Invitation</title></head>
<body style="font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <p>{inviter_name} has invited you to join <strong>{org_name}</strong> on SalesNest as a <strong>{role_label}</strong>.</p>
  <p>Click the link below to accept the invitation. This link expires in {expiry_days} days.</p>
  <p><a href="{invite_url}" style="display: inline-block; background: #2563eb; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 8px;">Accept invitation</a></p>
  <p style="word-break: break-all; font-size: 14px; color: #666;">Or copy this link: {invite_url}</p>
  <p style="font-size: 14px; color: #666;">{hatch_note}</p>
  <p style="font-size: 12px; color: #999;">If you did not expect this email, you can ignore it.</p>
</body>
</html>
"""


def send_invite_email(
    to_email: str,
    inviter_name: str,
    org_name: str,
    invite_url: str,
    role: str,
    expiry_days: int = DEFAULT_EXPIRY_DAYS,
    hatch_required: bool = False,
) -> Optional[str]:
    """
    Send a team invitation email via Resend. Returns None on success, or an error message on failure.
    If RESEND_API_KEY is not set, logs the email and returns None (no error).
    """
    if not settings.RESEND_API_KEY:
        logger.info(
            "Invite email (not sent - RESEND_API_KEY unset): to=%s org=%s role=%s url=%s",
            to_email,
            org_name,
            role,
            invite_url,
        )
        return None

    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _invite_email_html(
            inviter_name=inviter_name,
            org_name=org_name,
            role=role,
            invite_url=invite_url,
            expiry_days=expiry_days,
            hatch_required=hatch_required,
        )
        params = {
            "from": settings.EMAIL_FROM,
            "to": [to_email],
            "subject": f"You're invited to join {org_name} on SalesNest",
            "html": html,
        }
        resend.Emails.send(params)
        return None
    except Exception as e:
        logger.exception("Failed to send invite email to %s: %s", to_email, e)
        return str(e)
