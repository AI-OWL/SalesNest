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
    return (settings.PUBLIC_APP_DISPLAY_NAME or "SalesNest.org").strip() or "SalesNest.org"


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


def _invite_email_html(
    inviter_name: str,
    _org_name: str,
    role: str,
    invite_url: str,
    invited_email: str,
    expiry_days: int = DEFAULT_EXPIRY_DAYS,
    hatch_required: bool = False,
    temporary_password: Optional[str] = None,
) -> str:
    app = _public_app_label()
    role_label = _invite_role_label(role)
    invite_path = urlparse(invite_url).path or "/invite"
    login_url = (
        f"{settings.FRONTEND_URL.rstrip('/')}/auth/login?redirect={quote(invite_path, safe='')}"
    )
    hatch_note = (
        f'<p style="font-size:13px;color:#6b7280;margin:16px 0 0;">You&apos;ll also complete a short '
        f"Hatch onboarding before accessing {_html_escape(app)}.</p>"
        if hatch_required
        else ""
    )
    if temporary_password:
        password_value = temporary_password
        password_note = (
            '<p style="font-size:13px;color:#6b7280;margin:12px 0 0;">'
            "This is a temporary password. After signing in, you&apos;ll be asked to "
            "choose a new password before continuing."
            "</p>"
        )
        invite_info_rows = [
            ("Your email", invited_email),
            ("Password", password_value),
        ]
        info_box = _info_box(invite_info_rows, raw_values={"Password"})
    else:
        password_note = (
            '<p style="font-size:13px;color:#6b7280;margin:12px 0 0;">'
            "You already have a SalesNest account — sign in with your existing password. "
            "If you forgot it, use <strong>Forgot password</strong> on the login page."
            "</p>"
        )
        invite_info_rows = [("Your email", invited_email)]
        info_box = _info_box(invite_info_rows)

    body = f"""
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;letter-spacing:-0.02em;">
        You're invited! 🎉
      </h1>
      <p style="margin:0 0 24px;font-size:15px;color:#6b7280;">
        <strong style="color:#111827;">{_html_escape(inviter_name)}</strong> has invited you to join
        <strong style="color:#111827;">{_html_escape(_org_name)}</strong> on
        <strong style="color:#111827;">{_html_escape(app)}</strong> as a
        <strong style="color:#111827;">{role_label}</strong>.
      </p>

      <div style="margin-bottom:24px;">
        {_btn("Accept invitation →", invite_url)}
      </div>

      <p style="font-size:13px;color:#6b7280;margin:0 0 12px;">
        This link expires in <strong>{expiry_days} days</strong>.
      </p>

      {info_box}
      {password_note}

      <div style="margin-top:20px;">
        {_btn("Open login page", login_url, bg="#111827")}
      </div>

      <p style="font-size:12px;color:#9ca3af;margin-top:16px;word-break:break-all;">
        Or paste this link: {_html_escape(invite_url)}
      </p>
      {hatch_note}
    """
    return _email_wrapper(body, app)


def send_invite_email(
    to_email: str,
    inviter_name: str,
    org_name: str,
    invite_url: str,
    role: str,
    expiry_days: int = DEFAULT_EXPIRY_DAYS,
    hatch_required: bool = False,
    temporary_password: Optional[str] = None,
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
        html = _invite_email_html(
            inviter_name=inviter_name,
            _org_name=org_name,
            role=role,
            invite_url=invite_url,
            invited_email=to_email,
            expiry_days=expiry_days,
            hatch_required=hatch_required,
            temporary_password=temporary_password,
        )
        resend.Emails.send(
            {
                "from": settings.EMAIL_FROM,
                "to": [to_email],
                "subject": f"You're invited to {_public_app_label()}",
                "html": html,
            }
        )
        logger.info("Invite email sent to %s", to_email)
        return None
    except Exception as e:
        logger.exception("Failed to send invite email to %s: %s", to_email, e)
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


# ── 6. Streak at-risk email ───────────────────────────────────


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
