"""
Transactional email service (Resend). Used for team invite emails.
When RESEND_API_KEY is not set, emails are logged only (dev mode).
"""

import logging
from email.utils import parseaddr
from typing import List, Optional, Tuple
from urllib.parse import quote, urlparse

from app.config import settings

logger = logging.getLogger(__name__)


def _public_app_label() -> str:
    return (settings.PUBLIC_APP_DISPLAY_NAME or "SalesNest").strip() or "SalesNest"


def _practice_url() -> str:
    base = (settings.FRONTEND_URL or "").strip().rstrip("/")
    return f"{base}/training" if base else "/training"


DEFAULT_EXPIRY_DAYS = 7


def _html_escape(text: str) -> str:
    return (
        text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
    )


def _normalize_email_address(raw: str) -> str:
    """Return bare email from 'Name <user@domain.com>' or 'user@domain.com'."""
    raw = (raw or "").strip()
    if not raw:
        return ""
    _name, addr = parseaddr(raw)
    out = (addr or raw).strip().lower()
    return out


def _resend_configured() -> bool:
    return bool((settings.RESEND_API_KEY or "").strip())


# ── Shared email chrome ────────────────────────────────────────


def _email_wrapper(body_html: str, app_label: str) -> str:
    """Wrap body HTML in a clean, consistent email shell."""
    safe_app = _html_escape(app_label)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{safe_app}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
          <!-- Header -->
          <tr>
            <td style="background:#111827;border-radius:12px 12px 0 0;padding:20px 28px;">
              <span style="font-size:17px;font-weight:700;color:#fff;letter-spacing:-0.02em;">{safe_app}</span>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="background:#ffffff;padding:32px 28px;border-left:1px solid #e5e7eb;border-right:1px solid #e5e7eb;">
              {body_html}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background:#f9fafb;border:1px solid #e5e7eb;border-top:0;border-radius:0 0 12px 12px;padding:16px 28px;">
              <p style="margin:0;font-size:12px;color:#9ca3af;line-height:1.5;">
                You received this email from {safe_app}. If you didn't expect it, you can safely ignore it.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _btn(label: str, url: str, bg: str = "#2563eb") -> str:
    return (
        f'<a href="{_html_escape(url)}" style="display:inline-block;background:{bg};color:#fff;'
        f"padding:12px 24px;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;"
        f'margin:4px 0;">{_html_escape(label)}</a>'
    )


def _info_box(rows: list[tuple[str, str]], *, raw_values: Optional[set[str]] = None) -> str:
    """Render a key-value info box. Values listed in raw_values are not HTML-escaped."""
    raw_values = raw_values or set()
    inner = "".join(
        f'<tr><td style="padding:6px 0;font-weight:600;color:#374151;width:140px;vertical-align:top;">'
        f"{_html_escape(k)}</td>"
        f'<td style="padding:6px 0;color:#111827;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;'
        f'font-size:13px;letter-spacing:0.02em;">'
        f"{v if k in raw_values else _html_escape(v)}</td></tr>"
        for k, v in rows
    )
    return (
        f'<table style="width:100%;border-collapse:collapse;font-size:14px;'
        f'background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:4px 12px;">'
        f"{inner}</table>"
    )


# ── 1. Team invite email ──────────────────────────────────────


def _invite_role_label(role: str) -> str:
    labels = {
        "manager": "Manager",
        "admin": "Admin",
        "owner": "Owner",
        "salesrep": "Sales Rep",
        "rep": "Sales Rep",
    }
    return labels.get((role or "").strip().lower(), "Team Member")


def _inviter_title_label(role: str) -> str:
    labels = {
        "manager": "Team Manager",
        "admin": "Team Admin",
        "owner": "Organization Owner",
        "salesrep": "Sales Rep",
        "rep": "Sales Rep",
    }
    return labels.get((role or "").strip().lower(), "Team Admin")


def _display_name_from_email(email: str) -> str:
    local = ((email or "").split("@")[0] or "there").strip()
    cleaned = local.replace(".", " ").replace("_", " ").replace("-", " ")
    cleaned = "".join(ch for ch in cleaned if not ch.isdigit())
    cleaned = " ".join(cleaned.split())
    return cleaned.title() or "there"


def _invite_email_subject(org_name: str, invitee_name: str) -> str:
    client = (org_name or "your").strip() or "your"
    name = (invitee_name or "there").strip() or "there"
    return f"Let's crush it! Welcome to the {client} Team, {name}!"


def _invite_email_html(
    inviter_name: str,
    org_name: str,
    role: str,
    invite_url: str,
    invited_email: str,
    expiry_days: int = DEFAULT_EXPIRY_DAYS,
    temporary_password: Optional[str] = None,
    invitee_name: Optional[str] = None,
    inviter_title: Optional[str] = None,
) -> str:
    app = _public_app_label()
    role_label = _invite_role_label(role)
    recipient_name = (invitee_name or _display_name_from_email(invited_email)).strip() or "there"
    safe_recipient = _html_escape(recipient_name)
    safe_org = _html_escape(org_name or "your team")
    safe_inviter = _html_escape(inviter_name or "Your team")
    safe_title = _html_escape((inviter_title or _inviter_title_label(role)).strip())

    if temporary_password:
        password_value = temporary_password
        password_note = (
            '<p style="font-size:13px;color:#6b7280;margin:12px 0 0;line-height:1.6;">'
            "This is a temporary password. After signing in, you&apos;ll choose a new password, "
            "accept your invitation, and connect your workspace tools."
            "</p>"
        )
        invite_info_rows = [
            ("Email", invited_email),
            ("Temporary password", password_value),
        ]
        info_box = _info_box(invite_info_rows, raw_values={"Temporary password"})
    else:
        password_note = (
            '<p style="font-size:13px;color:#6b7280;margin:12px 0 0;line-height:1.6;">'
            "You already have a SalesNest account. Sign in with your existing password. "
            "If you forgot it, use <strong>Forgot password</strong> on the login page."
            "</p>"
        )
        invite_info_rows = [("Email", invited_email)]
        info_box = _info_box(invite_info_rows)

    body = f"""
      <p style="margin:0 0 16px;font-size:15px;color:#374151;line-height:1.7;">
        Hi {safe_recipient},
      </p>
      <p style="margin:0 0 16px;font-size:15px;color:#6b7280;line-height:1.7;">
        The wait is over. Welcome to the team! We are incredibly excited to have you join us as a
        <strong style="color:#111827;">{role_label}</strong>.
      </p>
      <p style="margin:0 0 20px;font-size:15px;color:#6b7280;line-height:1.7;">
        To get you rolling, {safe_inviter} has sent your invite to the
        <strong style="color:#111827;">{_html_escape(app)}</strong> portal for
        <strong style="color:#111827;">{safe_org}</strong>.
        Use the credentials below to sign in, accept your invitation, set your custom password,
        and take a look around. We can&apos;t wait to see you hit the ground running!
      </p>

      <p style="margin:0 0 10px;font-size:13px;font-weight:600;color:#374151;text-transform:uppercase;letter-spacing:0.04em;">
        Your login credentials
      </p>
      {info_box}
      {password_note}

      <div style="margin:28px 0 20px;">
        {_btn("Accept invitation", invite_url)}
      </div>

      <p style="font-size:13px;color:#6b7280;margin:0 0 8px;line-height:1.6;">
        Open the link above, click <strong>Accept invitation</strong>, then sign in with the credentials
        in this email to finish setup.
      </p>

      <p style="font-size:13px;color:#6b7280;margin:0 0 24px;line-height:1.6;">
        This invitation link expires in <strong>{expiry_days} days</strong>.
      </p>

      <p style="margin:0 0 4px;font-size:15px;color:#374151;line-height:1.7;">
        Welcome to the family,
      </p>
      <p style="margin:0;font-size:15px;color:#111827;line-height:1.7;">
        <strong>{safe_inviter}</strong><br />
        <span style="color:#6b7280;">{safe_title}</span>
      </p>

      <p style="font-size:12px;color:#9ca3af;margin-top:24px;word-break:break-all;line-height:1.5;">
        Or paste this invitation link: {_html_escape(invite_url)}
      </p>
    """
    return _email_wrapper(body, app)


def send_invite_email(
    to_email: str,
    inviter_name: str,
    org_name: str,
    invite_url: str,
    role: str,
    expiry_days: int = DEFAULT_EXPIRY_DAYS,
    temporary_password: Optional[str] = None,
    invitee_name: Optional[str] = None,
    inviter_title: Optional[str] = None,
) -> Optional[str]:
    """
    Send a team invitation email via Resend.
    Returns None on success, error string on failure.
    Logs only (no error) when RESEND_API_KEY is unset.
    """
    if not _resend_configured():
        logger.warning(
            "Invite email NOT sent (RESEND_API_KEY unset): to=%s org=%s role=%s url=%s",
            to_email,
            org_name,
            role,
            invite_url,
        )
        return None

    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        recipient_name = (invitee_name or _display_name_from_email(to_email)).strip()
        html = _invite_email_html(
            inviter_name=inviter_name,
            org_name=org_name,
            role=role,
            invite_url=invite_url,
            invited_email=to_email,
            expiry_days=expiry_days,
            temporary_password=temporary_password,
            invitee_name=recipient_name,
            inviter_title=inviter_title,
        )
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_email],
                "subject": _invite_email_subject(org_name, recipient_name),
                "html": html,
            }
        )
        logger.info("Invite email sent to %s", to_email)
        return None
    except Exception as e:
        logger.exception("Failed to send invite email to %s: %s", to_email, e)
        return str(e)


# ── 1b. Org admin welcome (backend-provisioned workspace) ─────


def _org_admin_welcome_email_html(
    *,
    org_name: str,
    admin_email: str,
    temporary_password: str,
    login_url: str,
    app_label: str,
    recipient_name: str,
) -> str:
    safe_org = _html_escape(org_name or "your workspace")
    safe_name = _html_escape(recipient_name or "there")
    login_info = _info_box(
        [
            ("Your email", admin_email),
            ("Temporary password", temporary_password),
        ],
        raw_values={"Temporary password"},
    )
    body = f"""
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;letter-spacing:-0.02em;">
        Welcome to { _html_escape(app_label) }!
      </h1>
      <p style="margin:0 0 16px;font-size:15px;color:#6b7280;">
        Hi {safe_name} — your workspace for <strong style="color:#111827;">{safe_org}</strong>
        is ready to set up.
      </p>
      <p style="margin:0 0 20px;font-size:15px;color:#6b7280;">
        Sign in with the credentials below. You&apos;ll choose a new password on first login,
        then walk through team onboarding to upload company documents and configure your workspace.
      </p>

      <div style="margin-bottom:20px;">
        {login_info}
      </div>

      <p style="font-size:13px;color:#6b7280;margin:0 0 20px;">
        This is a temporary password. After signing in, you&apos;ll be asked to choose a new
        password before continuing.
      </p>

      <div style="margin-bottom:8px;">
        {_btn("Sign in to SalesNest →", login_url)}
      </div>
    """
    return _email_wrapper(body, app_label)


def send_org_admin_welcome_email(
    *,
    to_email: str,
    org_name: str,
    temporary_password: str,
    recipient_name: str = "",
) -> Optional[str]:
    """
    Welcome email for backend-provisioned org admins (temp password + login link).
    Returns None on success, error string on failure.
    """
    if not _resend_configured():
        logger.warning(
            "Org admin welcome email NOT sent (RESEND_API_KEY unset): to=%s org=%s",
            to_email,
            org_name,
        )
        return None

    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "Invalid recipient email for org admin welcome email"
    if not (temporary_password or "").strip():
        return "Temporary password is required for org admin welcome email"

    app_label = _public_app_label()
    login_url = (
        f"{(settings.FRONTEND_URL or '').rstrip('/')}/auth/login"
        f"?redirect={quote('/onboarding/team', safe='')}"
    )

    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _org_admin_welcome_email_html(
            org_name=org_name,
            admin_email=to_addr,
            temporary_password=temporary_password.strip(),
            login_url=login_url,
            app_label=app_label,
            recipient_name=recipient_name,
        )
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"Welcome to {app_label} — your workspace is ready",
                "html": html,
            }
        )
        logger.info("Org admin welcome email sent to %s (org=%s)", to_addr, org_name)
        return None
    except Exception as e:
        logger.exception("Failed to send org admin welcome email to %s: %s", to_addr, e)
        return str(e)


# ── 1c. Password reset (SalesNest-branded via Resend) ─────────


def _password_reset_email_html(
    *,
    recipient_name: str,
    reset_url: str,
    app_label: str,
) -> str:
    safe_name = _html_escape(recipient_name or "there")
    body = f"""
      <p style="font-size:15px;color:#374151;line-height:1.6;margin-top:0;">
        Hi {safe_name},
      </p>
      <p style="font-size:15px;color:#374151;line-height:1.6;">
        We received a request to reset your {app_label} password. Click the button below to choose a new one.
      </p>
      <div style="margin:28px 0;text-align:center;">
        {_btn("Reset password", reset_url)}
      </div>
      <p style="font-size:13px;color:#6b7280;line-height:1.5;">
        This link expires soon. If you did not request a password reset, you can safely ignore this email.
      </p>
      <p style="font-size:12px;color:#9ca3af;margin-top:24px;word-break:break-all;line-height:1.5;">
        Or paste this link: {_html_escape(reset_url)}
      </p>
    """
    return _email_wrapper(body, app_label)


def send_password_reset_email(
    *,
    to_email: str,
    reset_url: str,
    recipient_name: str = "",
) -> Optional[str]:
    """
    Send a SalesNest-branded password reset email via Resend.
    Returns None on success, error string on failure.
    Logs only when RESEND_API_KEY is unset.
    """
    if not _resend_configured():
        logger.warning(
            "Password reset email NOT sent (RESEND_API_KEY unset): to=%s url=%s",
            to_email,
            reset_url,
        )
        return None

    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "Invalid recipient email for password reset"
    if not (reset_url or "").strip():
        return "Reset link is required for password reset email"

    app_label = _public_app_label()
    display_name = (recipient_name or _display_name_from_email(to_addr)).strip() or "there"

    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _password_reset_email_html(
            recipient_name=display_name,
            reset_url=reset_url.strip(),
            app_label=app_label,
        )
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"Reset your {app_label} password",
                "html": html,
            }
        )
        logger.info("Password reset email sent to %s", to_addr)
        return None
    except Exception as e:
        logger.exception("Failed to send password reset email to %s: %s", to_addr, e)
        return str(e)


# ── 2. Welcome email (on invite acceptance) ───────────────────


def _welcome_email_html(
    *,
    rep_name: str,
    org_name: str,
    role: str,
    login_url: str,
    app_label: str,
) -> str:
    role_label = "Manager" if role == "manager" else "Sales Rep"
    safe_name = _html_escape(rep_name or "there")
    safe_org = _html_escape(org_name or "your organization")

    body = f"""
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;letter-spacing:-0.02em;">
        Welcome aboard, {safe_name}! 🎉
      </h1>
      <p style="margin:0 0 24px;font-size:15px;color:#6b7280;">
        You've joined <strong style="color:#111827;">{safe_org}</strong> as a
        <strong style="color:#111827;">{role_label}</strong>. Here's how to get started:
      </p>

      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:20px 20px 16px;margin-bottom:24px;">
        <ol style="margin:0;padding-left:20px;color:#374151;font-size:14px;line-height:1.8;">
          <li>Log in with your email and password</li>
          <li>Complete your onboarding setup</li>
          <li>Start your assigned training courses</li>
        </ol>
      </div>

      <div style="margin-bottom:8px;">
        {_btn("Get started →", login_url)}
      </div>
    """
    return _email_wrapper(body, app_label)


def send_welcome_email(
    *,
    to_email: str,
    rep_name: str,
    org_name: str,
    role: str,
) -> Optional[str]:
    """
    Send a welcome email when a rep accepts a team invitation.
    Returns None on success, error string on failure.

    Call from: invitations/service.py → accept_invitation()
    after profile.organization_id is set and db.flush() is called.
    """
    if not _resend_configured():
        logger.info(
            "Welcome email (not sent - RESEND_API_KEY unset): to=%s org=%s role=%s",
            to_email,
            org_name,
            role,
        )
        return None

    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "Invalid recipient email for welcome email"

    app_label = _public_app_label()
    login_url = f"{(settings.FRONTEND_URL or '').rstrip('/')}/auth/login"

    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _welcome_email_html(
            rep_name=rep_name,
            org_name=org_name,
            role=role,
            login_url=login_url,
            app_label=app_label,
        )
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"Welcome to {app_label}! 🎉",
                "html": html,
            }
        )
        logger.info("Welcome email sent to %s", to_addr)
        return None
    except Exception as e:
        logger.exception("Failed to send welcome email to %s: %s", to_addr, e)
        return str(e)


# ── 3. Course assigned email ──────────────────────────────────


def _course_assigned_email_html(
    *,
    rep_name: str,
    course_title: str,
    course_description: str,
    assigned_by_name: str,
    course_url: str,
    app_label: str,
    module_count: int,
    est_minutes: int,
) -> str:
    safe_name = _html_escape(rep_name or "there")
    safe_course = _html_escape(course_title)
    safe_desc = _html_escape(course_description or "")
    safe_by = _html_escape(assigned_by_name or "Your admin")
    est_str = (
        f"{est_minutes} min"
        if est_minutes < 60
        else (
            f"{est_minutes // 60}h {est_minutes % 60}m"
            if est_minutes % 60
            else f"{est_minutes // 60}h"
        )
    )

    desc_row = (
        f'<p style="margin:6px 0 0;font-size:13px;color:#6b7280;">{safe_desc}</p>'
        if safe_desc
        else ""
    )

    body = f"""
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;letter-spacing:-0.02em;">
        New course assigned 📚
      </h1>
      <p style="margin:0 0 24px;font-size:15px;color:#6b7280;">
        Hi {safe_name}, <strong style="color:#111827;">{safe_by}</strong> has assigned you a
        new training course.
      </p>

      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:20px;margin-bottom:24px;">
        <p style="margin:0 0 4px;font-size:17px;font-weight:700;color:#111827;">{safe_course}</p>
        {desc_row}
        <div style="margin-top:12px;display:flex;gap:16px;">
          <span style="font-size:13px;color:#6b7280;">📖 {module_count} module{'s' if module_count != 1 else ''}</span>
          &nbsp;&nbsp;
          <span style="font-size:13px;color:#6b7280;">⏱ ~{est_str} estimated</span>
        </div>
      </div>

      <div style="margin-bottom:8px;">
        {_btn("View course →", course_url)}
      </div>
    """
    return _email_wrapper(body, app_label)


def send_course_assigned_email(
    *,
    to_email: str,
    rep_name: str,
    course_title: str,
    course_description: str = "",
    assigned_by_name: str = "",
    course_id: str,
    module_count: int = 0,
    est_minutes: int = 0,
) -> Optional[str]:
    """
    Send a course assignment notification to a rep.
    Returns None on success, error string on failure.

    Call from: hatch_admin/routes.py → enroll_profiles_in_hatch_course()
    for each successfully enrolled profile.
    """
    if not _resend_configured():
        logger.info(
            "Course assigned email (not sent - RESEND_API_KEY unset): to=%s course=%s",
            to_email,
            course_title,
        )
        return None

    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "Invalid recipient email for course assigned email"

    app_label = _public_app_label()
    frontend = (settings.FRONTEND_URL or "").rstrip("/")
    course_url = f"{frontend}/hatch/learn?course_id={course_id}"

    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _course_assigned_email_html(
            rep_name=rep_name,
            course_title=course_title,
            course_description=course_description,
            assigned_by_name=assigned_by_name,
            course_url=course_url,
            app_label=app_label,
            module_count=module_count,
            est_minutes=est_minutes,
        )
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"New course assigned: {course_title}",
                "html": html,
            }
        )
        logger.info("Course assigned email sent to %s for course %s", to_addr, course_title)
        return None
    except Exception as e:
        logger.exception("Failed to send course assigned email to %s: %s", to_addr, e)
        return str(e)


# ── 4. CRM integration request email ─────────────────────────


def _integration_request_email_html(
    *,
    requester_email: str,
    requester_name: str,
    crm_name: str,
    website: Optional[str],
    use_case: Optional[str],
) -> str:
    app = _public_app_label()
    rows = [("CRM system", crm_name)]
    if website:
        rows.append(("Website", website))
    if use_case:
        rows.append(("How they'd use it", use_case))
    rows.append(("Submitted by", requester_name or "—"))
    rows.append(("Email", requester_email))

    body = f"""
      <h1 style="margin:0 0 16px;font-size:18px;font-weight:700;color:#111827;">
        New CRM integration request
      </h1>
      {_info_box(rows)}
      <p style="font-size:12px;color:#9ca3af;margin-top:20px;">
        Sent from the {_html_escape(app)} CRM integrations page.
      </p>
    """
    return _email_wrapper(body, app)


def send_integration_request_email(
    *,
    to_email: str,
    requester_email: str,
    requester_name: str,
    crm_name: str,
    website: Optional[str],
    use_case: Optional[str],
) -> Optional[str]:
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
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"[{_public_app_label()}] CRM integration request: {crm_name}",
                "html": html,
            }
        )
        return None
    except Exception as e:
        logger.exception("Failed to send integration request email to %s: %s", to_email, e)
        return str(e)


# ── 5. Post-call notify email ─────────────────────────────────


def _post_call_notify_html(
    *,
    session_id: str,
    user_email: str,
    user_name: str,
    duration_seconds: int,
    persona_name: str,
    scenario_title: str,
    skipped_feedback: bool,
    feedback_lines: Optional[List[Tuple[str, str]]] = None,
) -> str:
    app = _public_app_label()
    mode = "Skipped feedback form" if skipped_feedback else "Submitted feedback"
    rows = [
        ("Session ID", session_id),
        ("Duration", f"{int(duration_seconds)} seconds"),
        ("Scenario", scenario_title or "—"),
        ("Persona", persona_name or "—"),
        ("User", user_name or "—"),
        ("User email", user_email),
    ]
    if feedback_lines:
        rows.extend(feedback_lines)

    body = f"""
      <h1 style="margin:0 0 16px;font-size:18px;font-weight:700;color:#111827;">
        Training post-call — {_html_escape(mode)}
      </h1>
      {_info_box(rows)}
      <p style="font-size:12px;color:#9ca3af;margin-top:20px;">
        Sent from {_html_escape(app)} training post-call flow.
      </p>
    """
    return _email_wrapper(body, app)


def send_post_call_notify_email(
    *,
    to_email: str,
    session_id: str,
    user_email: str,
    user_name: str,
    duration_seconds: int,
    persona_name: str,
    scenario_title: str,
    skipped_feedback: bool,
    feedback_lines: Optional[List[Tuple[str, str]]] = None,
) -> Optional[str]:
    if not settings.RESEND_API_KEY:
        logger.info(
            "Post-call notify (not sent - RESEND_API_KEY unset): session=%s skipped=%s user=%s",
            session_id,
            skipped_feedback,
            user_email,
        )
        return None

    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "Invalid POST_CALL_NOTIFY_EMAIL"

    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _post_call_notify_html(
            session_id=session_id,
            user_email=user_email,
            user_name=user_name,
            duration_seconds=duration_seconds,
            persona_name=persona_name,
            scenario_title=scenario_title,
            skipped_feedback=skipped_feedback,
            feedback_lines=feedback_lines,
        )
        subj = f"[{_public_app_label()}] Post-call {'skip' if skipped_feedback else 'feedback'} — {session_id[:8]}…"
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": subj,
                "html": html,
            }
        )
        return None
    except Exception as e:
        logger.exception("Failed post-call notify email: %s", e)
        return str(e)


# ── 6. Onboarding gap-result emails (steps 8a / 8b) ───────────


def _onboarding_workspace_ready_html(
    *,
    recipient_name: str,
    organization_name: str,
    review_url: str,
    app_label: str,
) -> str:
    safe_name = _html_escape(recipient_name or "there")
    safe_org = _html_escape(organization_name or "your workspace")
    body = f"""
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;letter-spacing:-0.02em;">
        Your workspace is ready
      </h1>
      <p style="margin:0 0 24px;font-size:15px;color:#6b7280;line-height:1.6;">
        Hi {safe_name}, we finished processing your documents for
        <strong style="color:#111827;">{safe_org}</strong> on
        <strong style="color:#111827;">{_html_escape(app_label)}</strong>.
        Review what we extracted and confirm everything looks right before you dive in.
      </p>
      <div style="margin-bottom:16px;">
        {_btn("Review your workspace →", review_url)}
      </div>
      <p style="font-size:12px;color:#9ca3af;word-break:break-all;">
        Or copy this link: {_html_escape(review_url)}
      </p>
    """
    return _email_wrapper(body, app_label)


def send_onboarding_workspace_ready_email(
    *,
    to_email: str,
    recipient_name: str,
    organization_name: str,
    review_url: str,
) -> Optional[str]:
    """Step 8a — all sections complete."""
    if not _resend_configured():
        logger.info(
            "Onboarding workspace ready email (not sent - RESEND_API_KEY unset): to=%s org=%s",
            to_email,
            organization_name,
        )
        return None

    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "Invalid recipient email for workspace ready email"

    app_label = _public_app_label()
    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _onboarding_workspace_ready_html(
            recipient_name=recipient_name,
            organization_name=organization_name,
            review_url=review_url,
            app_label=app_label,
        )
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"Your {organization_name or 'workspace'} is ready to review",
                "html": html,
            }
        )
        logger.info("Onboarding workspace ready email sent to %s", to_addr)
        return None
    except Exception as e:
        logger.exception("Failed onboarding workspace ready email to %s: %s", to_addr, e)
        return str(e)


def _onboarding_gaps_found_html(
    *,
    recipient_name: str,
    organization_name: str,
    resume_url: str,
    gap_sections: List[dict],
    app_label: str,
    include_support_line: bool = False,
) -> str:
    safe_name = _html_escape(recipient_name or "there")
    safe_org = _html_escape(organization_name or "your workspace")

    section_labels = [
        _html_escape(str(section.get("label") or "Section")) for section in gap_sections
    ]
    if section_labels:
        if len(section_labels) == 1:
            sections_phrase = f'<strong style="color:#111827;">{section_labels[0]}</strong>'
        elif len(section_labels) == 2:
            sections_phrase = (
                f'<strong style="color:#111827;">{section_labels[0]}</strong>'
                f' and <strong style="color:#111827;">{section_labels[1]}</strong>'
            )
        else:
            joined = ", ".join(
                f'<strong style="color:#111827;">{label}</strong>' for label in section_labels[:-1]
            )
            sections_phrase = (
                f'{joined}, and <strong style="color:#111827;">{section_labels[-1]}</strong>'
            )
    else:
        sections_phrase = "one or more sections"

    support_html = (
        '<p style="margin:0 0 16px;font-size:14px;color:#6b7280;line-height:1.6;">'
        "Having trouble? Reply to this email and we&apos;ll help you get set up."
        "</p>"
        if include_support_line
        else ""
    )

    body = f"""
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;letter-spacing:-0.02em;">
        Uploads still needed
      </h1>
      <p style="margin:0 0 20px;font-size:15px;color:#6b7280;line-height:1.6;">
        Hi {safe_name}, we couldn&apos;t find documents for the following sections for
        <strong style="color:#111827;">{safe_org}</strong>:
        {sections_phrase}.
      </p>
      <p style="margin:0 0 24px;font-size:15px;color:#6b7280;line-height:1.6;">
        Please log back in and upload at least one document for each missing section so we can
        finish setting up your workspace.
      </p>
      <div style="margin-bottom:16px;">
        {_btn("Upload missing documents →", resume_url)}
      </div>
      {support_html}
      <p style="font-size:12px;color:#9ca3af;word-break:break-all;">
        Or copy this link: {_html_escape(resume_url)}
      </p>
    """
    return _email_wrapper(body, app_label)


def send_onboarding_gaps_found_email(
    *,
    to_email: str,
    recipient_name: str,
    organization_name: str,
    resume_url: str,
    gap_sections: List[dict],
    include_support_line: bool = False,
) -> Optional[str]:
    """Step 8b — one or more upload sections incomplete."""
    if not _resend_configured():
        logger.info(
            "Onboarding gaps email (not sent - RESEND_API_KEY unset): to=%s org=%s gaps=%s",
            to_email,
            organization_name,
            len(gap_sections),
        )
        return None

    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "Invalid recipient email for gaps email"

    app_label = _public_app_label()
    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _onboarding_gaps_found_html(
            recipient_name=recipient_name,
            organization_name=organization_name,
            resume_url=resume_url,
            gap_sections=gap_sections,
            app_label=app_label,
            include_support_line=include_support_line,
        )
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"Upload needed: {organization_name or 'workspace'} setup",
                "html": html,
            }
        )
        logger.info("Onboarding gaps email sent to %s", to_addr)
        return None
    except Exception as e:
        logger.exception("Failed onboarding gaps email to %s: %s", to_addr, e)
        return str(e)


# ── 7. Onboarding submission ops notify ───────────────────────


def _ops_notify_recipient() -> str:
    addr = (settings.ONBOARDING_OPS_NOTIFY_EMAIL or settings.POST_CALL_NOTIFY_EMAIL or "").strip()
    return _normalize_email_address(addr)


def _onboarding_submission_ops_html(
    *,
    organization_id: str,
    organization_name: str,
    admin_email: str,
    admin_name: str,
    rag_session_id: Optional[str],
    upload_sections: list[tuple[str, str]],
    qa_rows: list[dict[str, str]],
) -> str:
    app_label = _public_app_label()
    summary_rows = [
        ("Organization", organization_name or "—"),
        ("Org ID", organization_id),
        ("Submitted by", admin_name or "—"),
        ("Admin email", admin_email or "—"),
    ]
    if rag_session_id:
        summary_rows.append(("RAG session", rag_session_id))

    upload_html = ""
    if upload_sections:
        upload_html = (
            '<h2 style="margin:28px 0 12px;font-size:16px;font-weight:700;color:#111827;">'
            "Document uploads</h2>" + _info_box(upload_sections)
        )

    qa_html = ""
    if qa_rows:
        current_group = None
        blocks: list[str] = []
        for row in qa_rows:
            group = row.get("group") or "Other"
            if group != current_group:
                if current_group is not None:
                    blocks.append("</table>")
                current_group = group
                blocks.append(
                    f'<p style="margin:20px 0 8px;font-size:13px;font-weight:700;color:#374151;'
                    f'text-transform:uppercase;letter-spacing:0.05em;">{_html_escape(group)}</p>'
                    f'<table style="width:100%;border-collapse:collapse;font-size:13px;'
                    f'border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">'
                )
            answer = row.get("answer") or "—"
            status = row.get("status") or "—"
            confidence = row.get("confidence") or ""
            meta = status if not confidence else f"{status} · {confidence} confidence"
            blocks.append(
                "<tr>"
                f'<td style="padding:12px 14px;border-top:1px solid #e5e7eb;width:34%;vertical-align:top;'
                f'font-weight:600;color:#374151;">{_html_escape(row.get("question") or "Question")}</td>'
                f'<td style="padding:12px 14px;border-top:1px solid #e5e7eb;color:#111827;'
                f'white-space:pre-wrap;line-height:1.55;">{_html_escape(answer)}</td>'
                f'<td style="padding:12px 14px;border-top:1px solid #e5e7eb;width:22%;vertical-align:top;'
                f'color:#6b7280;font-size:12px;">{_html_escape(meta)}</td>'
                "</tr>"
            )
        if current_group is not None:
            blocks.append("</table>")
        qa_html = (
            '<h2 style="margin:28px 0 12px;font-size:16px;font-weight:700;color:#111827;">'
            "Autofill questions & answers</h2>" + "".join(blocks)
        )
    elif not upload_sections:
        qa_html = (
            '<p style="margin:20px 0 0;font-size:14px;color:#6b7280;">'
            "No autofill map was available for this submission."
            "</p>"
        )

    body = f"""
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;letter-spacing:-0.02em;">
        New onboarding submission
      </h1>
      <p style="margin:0 0 20px;font-size:15px;color:#6b7280;line-height:1.6;">
        <strong style="color:#111827;">{_html_escape(organization_name or "A workspace")}</strong>
        submitted team onboarding documents and completed setup.
      </p>
      {_info_box(summary_rows)}
      {upload_html}
      {qa_html}
      <p style="font-size:12px;color:#9ca3af;margin-top:24px;">
        Review this client in the admin dashboard Clients tab.
      </p>
    """
    return _email_wrapper(body, app_label)


def send_onboarding_submission_ops_email(
    *,
    organization_id: str,
    organization_name: str,
    admin_email: str,
    admin_name: str,
    rag_session_id: Optional[str],
    upload_sections: list[tuple[str, str]],
    qa_rows: list[dict[str, str]],
) -> Optional[str]:
    """Notify internal ops that a client submitted onboarding documents."""
    to_addr = _ops_notify_recipient()
    if not to_addr:
        logger.info(
            "Onboarding ops email skipped — ONBOARDING_OPS_NOTIFY_EMAIL unset org=%s",
            organization_id,
        )
        return None

    if not _resend_configured():
        logger.info(
            "Onboarding ops email (not sent - RESEND_API_KEY unset): to=%s org=%s admin=%s qa=%s",
            to_addr,
            organization_name,
            admin_email,
            len(qa_rows),
        )
        return None

    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _onboarding_submission_ops_html(
            organization_id=organization_id,
            organization_name=organization_name,
            admin_email=admin_email,
            admin_name=admin_name,
            rag_session_id=rag_session_id,
            upload_sections=upload_sections,
            qa_rows=qa_rows,
        )
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"[Ops] Onboarding submitted — {organization_name or 'New client'}",
                "html": html,
            }
        )
        logger.info(
            "Onboarding ops submission email sent to %s for org=%s",
            to_addr,
            organization_id,
        )
        return None
    except Exception as e:
        logger.exception(
            "Failed onboarding ops submission email to %s org=%s: %s",
            to_addr,
            organization_id,
            e,
        )
        return str(e)


# ── 8. Streak at-risk email ───────────────────────────────────


def _streak_at_risk_email_html(*, streak_days: int, practice_url: str) -> str:
    app = _public_app_label()
    body = f"""
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;">
        🔥 Your streak ends at midnight UTC
      </h1>
      <p style="margin:0 0 24px;font-size:15px;color:#6b7280;">
        You have a <strong style="color:#111827;">{int(streak_days)}-day</strong> voice practice
        streak on <strong style="color:#111827;">{_html_escape(app)}</strong>. Complete a scored
        practice session before <strong style="color:#111827;">midnight UTC</strong> today to keep it alive.
      </p>
      <div style="margin-bottom:16px;">
        {_btn("Open training →", practice_url, bg="#dc2626")}
      </div>
      <p style="font-size:12px;color:#9ca3af;word-break:break-all;">
        Or copy: {_html_escape(practice_url)}
      </p>
    """
    return _email_wrapper(body, app)


def send_owner_portfolio_alert_email(
    *,
    to_email: str,
    title: str,
    body: str,
    action_url: str = "/owner/briefing",
) -> Optional[str]:
    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "Invalid recipient email"
    base = (settings.FRONTEND_URL or "").strip().rstrip("/")
    path = action_url if action_url.startswith("/") else f"/{action_url}"
    url = f"{base}{path}" if base else path
    app_label = _public_app_label()
    if not settings.RESEND_API_KEY:
        logger.info(
            "Owner portfolio alert (not sent - RESEND_API_KEY unset): to=%s title=%s",
            to_addr,
            title,
        )
        return None
    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _email_wrapper(
            f"""
      <h1 style="margin:0 0 12px;font-size:20px;">{_html_escape(title)}</h1>
      <p style="margin:0 0 16px;color:#374151;line-height:1.5;">{_html_escape(body)}</p>
      <p><a href="{_html_escape(url)}" style="color:#2563eb;">Open Agent Briefing</a></p>
            """,
            app_label,
        )
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"[{app_label}] {title}",
                "html": html,
            }
        )
        return None
    except Exception as e:
        logger.exception("Failed owner portfolio alert email to %s: %s", to_addr, e)
        return str(e)


def send_streak_at_risk_user_email(*, to_email: str, streak_days: int) -> Optional[str]:
    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "Invalid recipient email"

    if not settings.RESEND_API_KEY:
        logger.info(
            "Streak at-risk email (not sent - RESEND_API_KEY unset): to=%s streak=%s",
            to_email,
            streak_days,
        )
        return None

    practice_url = _practice_url()
    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _streak_at_risk_email_html(streak_days=streak_days, practice_url=practice_url)
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"[{_public_app_label()}] Your {int(streak_days)}-day practice streak ends at midnight UTC",
                "html": html,
            }
        )
        return None
    except Exception as e:
        logger.exception("Failed streak at-risk email to %s: %s", to_email, e)
        return str(e)


def maybe_send_streak_at_risk_email(user_id: str) -> None:
    """
    One email per user per UTC day after STREAK_RISK_EMAIL_HOUR_UTC, if streak > 0,
    no training XP yet today, Resend configured, and notification prefs allow it.
    Idempotent via xp_events.event_key.
    """
    if not settings.RESEND_API_KEY:
        return

    from datetime import datetime, timezone

    from sqlalchemy import Date, cast

    from app.database import get_db_session
    from app.features.client_compat.notification_feed import PREFS_KEY
    from app.features.gamification.data import GamificationData
    from app.models import Profile, UserGamification, XpEvent

    now = datetime.now(timezone.utc)
    if now.hour < int(settings.STREAK_RISK_EMAIL_HOUR_UTC):
        return

    today = now.date()
    event_key = f"streak_at_risk_email:{user_id}:{today.isoformat()}"
    email_to: str = ""
    streak_n = 0

    with get_db_session() as db:
        exists = (
            db.query(XpEvent.id)
            .filter(XpEvent.user_id == user_id, XpEvent.event_key == event_key)
            .first()
        )
        if exists:
            return

        gam = db.query(UserGamification).filter(UserGamification.user_id == user_id).first()
        if not gam or int(gam.streak_current or 0) <= 0:
            return

        trained = (
            db.query(XpEvent.id)
            .filter(
                XpEvent.user_id == user_id,
                XpEvent.event_type == "training",
                cast(XpEvent.created_at, Date) == today,
            )
            .first()
        )
        if trained:
            return

        profile = db.query(Profile).filter(Profile.id == user_id).first()
        if not profile or not (profile.email or "").strip():
            return

        od = profile.onboarding_data if isinstance(profile.onboarding_data, dict) else {}
        prefs = od.get(PREFS_KEY) if isinstance(od.get(PREFS_KEY), dict) else {}
        if prefs.get("mute_all"):
            return
        sar = prefs.get("streak_at_risk")
        if isinstance(sar, dict) and sar.get("email") is False:
            return

        email_to = profile.email.strip()
        streak_n = int(gam.streak_current or 0)

    err = send_streak_at_risk_user_email(to_email=email_to, streak_days=streak_n)
    if err:
        logger.warning("Streak at-risk email failed for %s: %s", user_id, err)
        return

    GamificationData().upsert_xp_event(
        user_id=user_id,
        event_key=event_key,
        event_type="email_streak_risk",
        xp_amount=0,
        source_type="email",
        source_id="streak_at_risk",
        metadata={"sent_at": now.isoformat()},
    )


def send_practice_verification_email(*, to_email: str, code: str) -> Optional[str]:
    """Email a one-time code for the public practice call.

    Returns None when Resend accepts the message, otherwise a short reason.
    """
    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "invalid_email"
    app = _public_app_label()
    safe_code = _html_escape(code)
    if not _resend_configured():
        logger.info("Practice verification email NOT sent (RESEND_API_KEY unset): to=%s", to_addr)
        return "email_not_configured"
    body = f"""
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;">
        Your practice call code
      </h1>
      <p style="margin:0 0 20px;font-size:15px;color:#6b7280;">
        Enter this code to open the SalesNest practice line. It expires in 10 minutes.
      </p>
      <p style="margin:0 0 20px;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#111827;">
        {safe_code}
      </p>
      <p style="margin:0;font-size:13px;color:#6b7280;">
        If you didn't request this, you can ignore the email.
      </p>
    """
    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"{code} is your {app} practice code",
                "html": _email_wrapper(body, app),
            }
        )
        logger.info("Practice verification email sent to %s", to_addr)
        return None
    except Exception as exc:
        logger.exception("Practice verification email failed to %s", to_addr)
        message = str(exc).lower()
        if "domain is not verified" in message or "only send testing emails" in message:
            return "email_sender_unverified"
        return "email_failed"


# ── Work Board weekly digest ──────────────────────────────────


def _work_board_digest_email_html(
    *,
    recipient_name: str,
    items: list[tuple[str, str]],
    board_url: str,
    app_label: str,
) -> str:
    greeting = f"Hi {_html_escape(recipient_name)}," if recipient_name else "Hi there,"
    rows = "".join(
        f'<tr><td style="padding:8px 0;border-bottom:1px solid #e5e7eb;">'
        f'<div style="font-weight:600;color:#111827;font-size:14px;">{_html_escape(title)}</div>'
        f'<div style="color:#6b7280;font-size:12px;margin-top:2px;">{_html_escape(detail)}</div>'
        f"</td></tr>"
        for title, detail in items
    )
    body = f"""
      <p style="margin:0 0 16px;font-size:15px;color:#111827;">{greeting}</p>
      <p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">
        Here's what's still open on your Work Board this week:
      </p>
      <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">{rows}</table>
      <p style="margin:0 0 20px;">{_btn("Open Work Board", board_url)}</p>
    """
    return _email_wrapper(body, app_label)


def send_work_board_weekly_digest_email(
    *,
    to_email: str,
    recipient_name: str,
    items: list[tuple[str, str]],
) -> Optional[str]:
    """Weekly summary of a profile's open Work Board items. Logs only when unconfigured."""
    if not items:
        return None
    to_addr = _normalize_email_address(to_email)
    if not to_addr or "@" not in to_addr:
        return "Invalid recipient email for work board digest"

    app_label = _public_app_label()
    frontend = (settings.FRONTEND_URL or "").rstrip("/")
    board_url = f"{frontend}/work-board"

    if not _resend_configured():
        logger.info(
            "Work Board digest (not sent - RESEND_API_KEY unset): to=%s open_items=%d",
            to_addr,
            len(items),
        )
        return None

    try:
        import resend

        resend.api_key = settings.RESEND_API_KEY
        html = _work_board_digest_email_html(
            recipient_name=recipient_name,
            items=items,
            board_url=board_url,
            app_label=app_label,
        )
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_addr],
                "subject": f"Your weekly Work Board digest — {len(items)} open item(s)",
                "html": html,
            }
        )
        logger.info("Work Board digest sent to %s (%d items)", to_addr, len(items))
        return None
    except Exception as e:
        logger.exception("Failed to send Work Board digest to %s: %s", to_addr, e)
        return str(e)
