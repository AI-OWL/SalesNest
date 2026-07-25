"""Jira Cloud REST helper for support tickets."""

from __future__ import annotations

import logging
from typing import Any, Optional

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

_PRIORITY_MAP = {
    "P0": "Highest",
    "P1": "High",
    "P2": "Medium",
    "P3": "Low",
}


async def create_jira_issue(
    *,
    summary: str,
    description: str,
    priority: str,
    labels: Optional[list[str]] = None,
) -> dict[str, Any]:
    """
    Create a Jira issue. Returns {key, url} or {error}.
    Requires JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN, JIRA_PROJECT_KEY.
    """
    base = (settings.JIRA_BASE_URL or "").rstrip("/")
    email = settings.JIRA_EMAIL or ""
    token = settings.JIRA_API_TOKEN or ""
    project = settings.JIRA_PROJECT_KEY or ""
    if not all([base, email, token, project]):
        return {"error": "jira_not_configured", "key": None, "url": None}

    issue_type = settings.JIRA_ISSUE_TYPE or "Task"
    payload = {
        "fields": {
            "project": {"key": project},
            "summary": summary[:255],
            "description": description,
            "issuetype": {"name": issue_type},
            "priority": {"name": _PRIORITY_MAP.get(priority, "Medium")},
            "labels": labels or ["salesnest-support"],
        }
    }
    # Jira Cloud often expects ADF for description on newer APIs — keep plain text
    # via API version that still accepts string when available; fall back to ADF.
    adf_payload = {
        "fields": {
            "project": {"key": project},
            "summary": summary[:255],
            "issuetype": {"name": issue_type},
            "priority": {"name": _PRIORITY_MAP.get(priority, "Medium")},
            "labels": labels or ["salesnest-support"],
            "description": {
                "type": "doc",
                "version": 1,
                "content": [
                    {
                        "type": "paragraph",
                        "content": [{"type": "text", "text": description[:15000]}],
                    }
                ],
            },
        }
    }

    auth = (email, token)
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    url = f"{base}/rest/api/3/issue"

    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(url, json=adf_payload, auth=auth, headers=headers)
        if resp.status_code >= 400:
            # Retry with simple payload shape for Server/DC style
            resp = await client.post(url, json=payload, auth=auth, headers=headers)
        if resp.status_code >= 400:
            logger.error("jira_create_failed status=%s body=%s", resp.status_code, resp.text[:500])
            return {
                "error": f"jira_http_{resp.status_code}",
                "detail": resp.text[:300],
                "key": None,
                "url": None,
            }
        data = resp.json()
        key = data.get("key")
        return {
            "key": key,
            "url": f"{base}/browse/{key}" if key else None,
            "error": None,
        }
