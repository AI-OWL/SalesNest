"""Stores digests and sends them in-app, to Slack, and by email."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

import httpx

from app.core.config import settings
from app.core.database import get_db_session
from app.features.admin_portal.service import js, one, q, run
from app.features.analytics_hub.data import optional
from app.services import email_service as mail

from .schemas import DigestOut, ItemOut

logger = logging.getLogger(__name__)

TIMEOUT_S = 10
TITLES = {"morning": "Morning briefing", "evening": "Evening wrap-up"}
METRICS = {
    "meetings": "Meetings",
    "real_calls": "Real calls",
    "real_call_score": "Real call score",
    "practice_sessions": "Practice sessions",
    "practice_score": "Practice score",
    "score_delta": "Real vs. practice",
    "pass_rate": "Pass rate %",
    "reps_needing_attention": "Reps needing attention",
    "overdue": "Overdue items",
    "deals_at_risk": "Deals at risk",
    "forecast_disagreements": "Forecast disagreements",
    "pending_reviews": "Pending reviews",
    "escalations": "Open escalations",
}


class DeliveryError(Exception):
    pass


# --- storage ---


def save(db, claim: dict, metrics: dict, sections: list, model: Optional[str]) -> bool:
    """False when another run took over this claim."""
    return bool(
        run(
            db,
            """UPDATE daily_digests SET status = 'ready', metrics_json = CAST(:m AS jsonb),
                   sections_json = CAST(:s AS jsonb), model_used = :model, error_message = NULL
               WHERE id = :id AND claimed_at = :at AND status = 'generating'""",
            id=claim["id"],
            at=claim["claimed_at"],
            m=js(metrics),
            s=js([s.model_dump(mode="json") for s in sections]),
            model=model,
        )
    )


def fail(db, claim: dict, message: str) -> None:
    run(
        db,
        """UPDATE daily_digests SET status = 'failed', error_message = :e
           WHERE id = :id AND claimed_at = :at AND status = 'generating'""",
        id=claim["id"],
        at=claim["claimed_at"],
        e=message[:500],
    )


def _settle(db, d: DigestOut, channel: str, ref=None, error=None) -> None:
    run(
        db,
        """UPDATE digest_deliveries SET status = :st, external_ref = :ref, error_message = :e,
               sent_at = clock_timestamp() WHERE digest_id = :id AND channel = :ch""",
        id=d.id,
        ch=channel,
        st="failed" if error else "sent",
        ref=ref[:200] if ref else None,
        e=error[:500] if error else None,
    )


# --- rendering ---


def title_of(d: DigestOut) -> str:
    return f"{TITLES[d.cadence]} for {d.digest_date:%a, %b} {d.digest_date.day}"


def home_of(d: DigestOut) -> str:
    base = "/home" if d.role_scope == "rep" else "/admin/overview"
    return f"{base}?digest={d.cadence}#daily-digest"


def summary_of(d: DigestOut) -> str:
    lead = next((s.headline for s in d.sections if s.headline), None)
    return lead or ", ".join(f"{s.title}: {s.count}" for s in d.sections[:3])


def _url(path: str) -> str:
    return f"{(settings.FRONTEND_URL or '').rstrip('/')}{path}"


def _metrics(d: DigestOut) -> list[str]:
    return [
        f"{label}: {d.metrics[k]}" for k, label in METRICS.items() if d.metrics.get(k) is not None
    ]


def _line(it: ItemOut) -> str:
    return " · ".join(
        p for p in (None if it.score is None else str(it.score), it.detail, it.action) if p
    )


def _esc(t: str) -> str:
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def slack_blocks(d: DigestOut) -> list[dict]:
    def text(t: str) -> dict:
        return {"type": "mrkdwn", "text": t[:2900]}

    blocks = [{"type": "header", "text": {"type": "plain_text", "text": title_of(d)}}]
    if m := _metrics(d):
        blocks.append({"type": "context", "elements": [text("   |   ".join(m))]})
    for s in d.sections:
        lines = [f"*{_esc(s.title)}* ({s.count})"]
        if s.headline:
            lines.append(_esc(s.headline))
        for it in s.items:
            name = _esc(it.title).replace("|", "/")
            name = f"<{_url(it.href)}|{name}>" if it.href else f"*{name}*"
            rest = _line(it)
            lines.append(f"• {name}" + (f": {_esc(rest)}" if rest else ""))
        if s.href:
            lines.append(f"<{_url(s.href)}|See all>")
        blocks.append({"type": "section", "text": text("\n".join(lines))})
    blocks.append(
        {
            "type": "actions",
            "elements": [
                {
                    "type": "button",
                    "text": {"type": "plain_text", "text": "Open in SalesNest"},
                    "url": _url(home_of(d)),
                }
            ],
        }
    )
    return blocks


def email_html(d: DigestOut) -> str:
    e = mail._html_escape
    body = [f'<h1 style="margin:0 0 12px;font-size:20px;color:#0f172a;">{e(title_of(d))}</h1>']
    if m := _metrics(d):
        body.append(
            f'<p style="margin:0 0 20px;font-size:13px;color:#475569;">{e(" · ".join(m))}</p>'
        )
    for s in d.sections:
        body.append(
            f'<h2 style="margin:20px 0 6px;font-size:15px;color:#0f172a;">{e(s.title)} ({s.count})</h2>'
        )
        if s.headline:
            body.append(
                f'<p style="margin:0 0 8px;font-size:14px;color:#0f766e;">{e(s.headline)}</p>'
            )
        for it in s.items:
            name = e(it.title)
            if it.href:
                name = f'<a href="{e(_url(it.href))}" style="color:#2563eb;">{name}</a>'
            body.append(
                f'<p style="margin:0 0 8px;font-size:14px;color:#334155;"><strong>{name}</strong>'
                f'<br><span style="font-size:13px;">{e(_line(it))}</span></p>'
            )
    body.append(
        f'<p style="margin:24px 0 0;">{mail._btn("Open in SalesNest", _url(home_of(d)))}</p>'
    )
    return mail._email_wrapper("".join(body), mail._public_app_label())


# --- channels ---


@dataclass
class Slack:
    token: str = ""
    webhook: str = ""


def slack_for(db, org_id: UUID) -> Slack:
    """The org's own Slack connection first, then server credentials bound to this org."""
    from app.core.security import decrypt_credentials

    # The integrations table comes first: its Slack connection is granted chat:write.
    rows = (
        optional(
            db,
            lambda: q(
                db,
                """SELECT encrypted_credentials AS c FROM integrations
               WHERE org_id = :org AND provider = 'slack' AND auth_scope = 'workspace'
                 AND status <> 'disconnected' AND encrypted_credentials IS NOT NULL""",
                org=org_id,
            ),
        )
        or optional(
            db,
            lambda: q(
                db,
                """SELECT credentials_encrypted AS c FROM workspace_connections
               WHERE organization_id = :org AND provider = 'slack' AND status = 'connected'
                 AND credentials_encrypted IS NOT NULL""",
                org=org_id,
            ),
        )
    )
    bound = bool(settings.SLACK_ORG_ID) and settings.SLACK_ORG_ID.strip().lower() == str(org_id)
    token = settings.SLACK_BOT_TOKEN.strip() if bound else ""
    hook = settings.SLACK_WEBHOOK_URL.strip() if bound else ""
    if rows and not token:
        creds = decrypt_credentials(rows[0]["c"]) or {}
        scopes = creds.get("scopes") or []
        # The read-only OAuth connection can't post. Pasted bot tokens list no scopes.
        if not scopes or "chat:write" in scopes:
            token = creds.get("access_token") or ""
    return Slack(token, hook if hook.startswith("https://hooks.slack.com/") else "")


def slack_target(slack: Slack, role_scope: str) -> Optional[str]:
    if role_scope == "admin" and slack.webhook and not slack.token:
        return "webhook"
    if not slack.token:
        return None
    return "channel" if role_scope == "admin" else "dm"


def _slack_call(token: str, method: str, **kw) -> dict:
    r = httpx.post(
        f"https://slack.com/api/{method}",
        headers={"Authorization": f"Bearer {token}"},
        timeout=TIMEOUT_S,
        **kw,
    )
    r.raise_for_status()
    data = r.json()
    if not data.get("ok"):
        raise DeliveryError(f"Slack refused the message: {data.get('error', 'unknown_error')}")
    return data


def send_slack(d: DigestOut, slack: Slack, channel: Optional[str], email: str) -> Optional[str]:
    target = slack_target(slack, d.role_scope)
    payload = {"text": title_of(d), "blocks": slack_blocks(d)}
    if target is None:
        raise DeliveryError("Slack isn't connected for this workspace.")
    if target == "webhook":
        httpx.post(slack.webhook, json=payload, timeout=TIMEOUT_S).raise_for_status()
        return None
    if target == "dm":
        # Personal digests only ever go to their owner.
        channel = _slack_call(slack.token, "users.lookupByEmail", data={"email": email})["user"][
            "id"
        ]
    if not channel:
        raise DeliveryError("Choose a Slack channel in the digest schedule.")
    data = _slack_call(
        slack.token, "chat.postMessage", json={**payload, "channel": channel, "unfurl_links": False}
    )
    return f"{data.get('channel')}:{data.get('ts')}"


def email_available() -> bool:
    return mail._resend_configured()


def send_email(d: DigestOut, to: list[str]) -> Optional[str]:
    import resend

    if not email_available():
        raise DeliveryError("Email isn't configured on this server.")
    to = [a for a in map(mail._normalize_email_address, to) if "@" in a]
    if not to:
        raise DeliveryError("No email address on file.")
    resend.api_key = settings.RESEND_API_KEY
    params = {
        "from": settings.EMAIL_FROM,
        "to": to[:50],
        "subject": title_of(d),
        "html": email_html(d),
    }
    if len(to) > 1:  # keep recipients private from each other
        params.update(to=[mail._normalize_email_address(settings.EMAIL_FROM)], bcc=to[:49])
    return (resend.Emails.send(params) or {}).get("id")


def _in_app(db, d: DigestOut, people: list[UUID]) -> str:
    from app.features.work_board.notifications import _append_inbox_item
    from app.models.profiles import Profile

    ref = f"daily_digest:{d.id}"
    for p in db.query(Profile).filter(Profile.id.in_(people)).with_for_update():
        _append_inbox_item(
            p,
            {
                "id": ref,
                "type": "daily_digest",
                "title": f"Your {TITLES[d.cadence].lower()} is ready",
                # The inbox outlives access changes, so team digests keep content out of it.
                "body": summary_of(d) if d.role_scope == "rep" else "Open your overview to see it.",
                "action_url": home_of(d),
                "action_label": "Open digest",
                "created_at": datetime.now(timezone.utc).isoformat(),
            },
        )
    return ref


def deliver(d: DigestOut, channels: list[str], slack_channel: Optional[str], people: dict) -> None:
    """Sends on each channel not yet attempted. `people` maps user id to email."""
    if not d.sections or not people:
        return
    for ch in channels:
        with get_db_session() as db:
            # Claim before sending: a crash mid-send must not post twice.
            claimed = one(
                db,
                """INSERT INTO digest_deliveries (org_id, digest_id, channel, status, error_message)
                   VALUES (:org, :id, :ch, 'failed', 'Delivery was interrupted.')
                   ON CONFLICT (digest_id, channel) DO NOTHING RETURNING id""",
                org=d.org_id,
                id=d.id,
                ch=ch,
            )
            if not claimed:
                continue
            if ch == "in_app":
                _settle(db, d, ch, _in_app(db, d, list(people)))
                continue
            slack = slack_for(db, d.org_id) if ch == "slack" else None
        ref = error = None
        try:
            emails = list(people.values())
            ref = send_slack(d, slack, slack_channel, emails[0]) if slack else send_email(d, emails)
        except DeliveryError as e:
            error = str(e)
        except httpx.HTTPStatusError as e:
            error = f"Slack answered with status {e.response.status_code}."
        except Exception as e:  # provider errors can echo addresses or webhook URLs
            logger.warning("digest %s delivery failed for %s: %s", ch, d.id, type(e).__name__)
            error = f"Couldn't reach {'Slack' if ch == 'slack' else 'the email provider'}."
        with get_db_session() as db:
            _settle(db, d, ch, ref, error)
    with get_db_session() as db:
        run(
            db,
            """UPDATE daily_digests SET status = 'delivered',
                   delivered_at = coalesce(delivered_at, now())
               WHERE id = :id AND status = 'ready' AND EXISTS (
                   SELECT 1 FROM digest_deliveries WHERE digest_id = :id AND status = 'sent')""",
            id=d.id,
        )
