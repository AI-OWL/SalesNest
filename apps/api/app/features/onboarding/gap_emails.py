"""
Send step-8 onboarding emails based on RAG gap-check results (8a / 8b).
"""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional
from urllib.parse import quote

from app.config import settings
from app.features.onboarding_rag.gap_check import section_display_name
from app.services import email_service

logger = logging.getLogger(__name__)


def _frontend_base() -> str:
    return (settings.FRONTEND_URL or "").strip().rstrip("/")


def onboarding_team_review_url(*, organization_id: str) -> str:
    base = _frontend_base()
    org = quote(str(organization_id), safe="")
    return f"{base}/onboarding/team/review?org={org}" if base else f"/onboarding/team/review?org={org}"


def onboarding_team_resume_url(
    *,
    organization_id: str,
    rag_session_id: str,
    incomplete_section_ids: List[str],
) -> str:
    base = _frontend_base()
    org = quote(str(organization_id), safe="")
    session = quote(str(rag_session_id), safe="")
    gaps = quote(",".join(incomplete_section_ids), safe="")
    path = f"/onboarding/team?resume=1&org={org}&session={session}&gaps={gaps}"
    return f"{base}{path}" if base else path


def send_onboarding_gap_result_email(
    *,
    to_email: str,
    recipient_name: str,
    organization_name: str,
    organization_id: str,
    gap_report: Dict[str, Any],
    rag_session_id: Optional[str] = None,
    include_support_line: bool = False,
) -> Optional[str]:
    """
    Branch on gap_report.overall:
      - complete → 8a workspace ready + review link
      - gaps_found → 8b missing sections + resume upload link
    Returns None on success, error string on failure.
    """
    overall = str(gap_report.get("overall") or "")
    if overall not in ("complete", "gaps_found"):
        logger.info("Skipping onboarding gap email — unknown overall=%s", overall)
        return None

    to = (to_email or "").strip()
    if not to:
        return "Missing recipient email"

    org_label = (organization_name or "your workspace").strip()
    name = (recipient_name or "").strip() or "there"

    if overall == "complete":
        review_url = onboarding_team_review_url(organization_id=organization_id)
        return email_service.send_onboarding_workspace_ready_email(
            to_email=to,
            recipient_name=name,
            organization_name=org_label,
            review_url=review_url,
        )

    sections = gap_report.get("sections") or []
    incomplete = [s for s in sections if isinstance(s, dict) and s.get("status") == "incomplete"]
    if not incomplete:
        review_url = onboarding_team_review_url(organization_id=organization_id)
        return email_service.send_onboarding_workspace_ready_email(
            to_email=to,
            recipient_name=name,
            organization_name=org_label,
            review_url=review_url,
        )

    session_id = (rag_session_id or gap_report.get("session_id") or "").strip()
    if not session_id:
        logger.warning("Cannot send gaps email without rag_session_id")
        return "Missing rag_session_id for resume link"

    section_ids = [str(s.get("section_id")) for s in incomplete if s.get("section_id")]
    resume_url = onboarding_team_resume_url(
        organization_id=organization_id,
        rag_session_id=session_id,
        incomplete_section_ids=section_ids,
    )

    gap_items: List[Dict[str, Any]] = []
    for s in incomplete:
        sid = str(s.get("section_id") or "")
        gap_items.append(
            {
                "label": section_display_name(sid)
                if sid
                else str(s.get("label") or "Section"),
            }
        )

    return email_service.send_onboarding_gaps_found_email(
        to_email=to,
        recipient_name=name,
        organization_name=org_label,
        resume_url=resume_url,
        gap_sections=gap_items,
        include_support_line=include_support_line,
    )
