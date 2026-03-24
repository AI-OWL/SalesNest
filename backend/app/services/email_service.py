"""
Transactional email service (Resend). Used for team invite emails.
When RESEND_API_KEY is not set, emails are logged only (dev mode).
"""

import logging
from email.utils import parseaddr
from typing import Optional

from app.config import settings

logger = logging.getLogger(__name__)

# Default expiry text for template
DEFAULT_EXPIRY_DAYS = 7


def _html_escape(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def _normalize_email_address(raw: str) -> str:
    """Return bare email from 'Name <user@domain.com>' or 'user@domain.com'."""
    raw = (raw or "").strip()
    if not raw:
        return ""
    _name, addr = parseaddr(raw)
    out = (addr or raw).strip().lower()
    return out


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


def _integration_request_email_html(
    *,
    requester_email: str,
    requester_name: str,
    crm_name: str,
    website: Optional[str],
    use_case: Optional[str],
) -> str:
    safe_crm = _html_escape(crm_name)
    safe_name = _html_escape(requester_name) if requester_name else ""
    safe_email = _html_escape(requester_email)
    website_row = (
        f"<tr><td style='padding:8px 0;font-weight:600;vertical-align:top;width:140px;'>Website</td>"
        f"<td style='padding:8px 0;'>{_html_escape(website)}</td></tr>"
        if website
        else ""
    )
    use_case_row = (
        f"<tr><td style='padding:8px 0;font-weight:600;vertical-align:top;'>How they'd use it</td>"
        f"<td style='padding:8px 0;white-space:pre-wrap;'>{_html_escape(use_case)}</td></tr>"
        if use_case
        else ""
    )
    return f"""
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>CRM integration request</title></head>
<body style="font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="font-size: 18px; margin: 0 0 16px;">New CRM integration request</h1>
  <table style="width:100%; border-collapse: collapse; font-size: 15px;">
    <tr><td style="padding:8px 0;font-weight:600;vertical-align:top;width:140px;">CRM system</td><td style="padding:8px 0;">{safe_crm}</td></tr>
    {website_row}
    {use_case_row}
    <tr><td style="padding:8px 0;font-weight:600;vertical-align:top;">Submitted by</td><td style="padding:8px 0;">{safe_name or "&#8212;"}</td></tr>
    <tr><td style="padding:8px 0;font-weight:600;vertical-align:top;">Email</td><td style="padding:8px 0;"><a href="mailto:{safe_email}">{safe_email}</a></td></tr>
  </table>
  <p style="font-size: 12px; color: #999; margin-top: 24px;">This message was sent from the SalesNest CRM integrations page.</p>
</body>
</html>
"""


def send_integration_request_email(
    *,
    to_email: str,
    requester_email: str,
    requester_name: str,
    crm_name: str,
    website: Optional[str],
    use_case: Optional[str],
) -> Optional[str]:
    """
    Notify the team about a new CRM integration request via Resend.
    Returns None on success, or an error message on failure.
    If RESEND_API_KEY is not set, logs the payload and returns None.
    """
    if not settings.RESEND_API_KEY:
        logger.info(
            "Integration request email (not sent - RESEND_API_KEY unset): to=%s crm=%s by=%s <%s>",
            to_email,
            crm_name,
            requester_name,
            requester_email,
        )
        return None

    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "Invalid integration request recipient (INTEGRATION_REQUEST_TO_EMAIL)"

    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _integration_request_email_html(
            requester_email=requester_email,
            requester_name=requester_name,
            crm_name=crm_name,
            website=website,
            use_case=use_case,
        )
        params = {
            "from": settings.EMAIL_FROM,
            "to": [to_addr],
            "subject": f"[SalesNest] CRM integration request: {crm_name}",
            "html": html,
        }
        resend.Emails.send(params)
        return None
    except Exception as e:
        logger.exception("Failed to send integration request email to %s: %s", to_email, e)
        return str(e)
