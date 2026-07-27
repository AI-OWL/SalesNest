"""Slack incoming-webhook notifier for new support tickets."""

from __future__ import annotations

import logging
from typing import Any, Optional

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


async def notify_support_ticket(
    *,
    priority: str,
    summary: str,
    org_name: str,
    user_email: str,
    role: str,
    jira_key: Optional[str],
    jira_url: Optional[str],
    ticket_id: str,
) -> bool:
    webhook = (settings.SUPPORT_SLACK_WEBHOOK_URL or "").strip()
    if not webhook:
        logger.info("support_slack_skipped reason=webhook_unset ticket_id=%s", ticket_id)
        return False

    jira_line = f"<{jira_url}|{jira_key}>" if jira_url and jira_key else (jira_key or "not linked")
    text = (
        f"*SalesNest support ticket* `{priority}`\n"
        f"*Summary:* {summary}\n"
        f"*Org:* {org_name}\n"
        f"*Reporter:* {user_email} ({role})\n"
        f"*Jira:* {jira_line}\n"
        f"*Internal id:* `{ticket_id}`"
    )
    payload: dict[str, Any] = {"text": text}

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(webhook, json=payload)
            if resp.status_code >= 300:
                logger.error(
                    "support_slack_failed status=%s body=%s",
                    resp.status_code,
                    resp.text[:300],
                )
                return False
        return True
    except Exception:
        logger.exception("support_slack_exception ticket_id=%s", ticket_id)
        return False
