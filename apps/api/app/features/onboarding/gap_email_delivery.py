"""
Deferred delivery of step-8 onboarding gap emails (8a / 8b).

Email may fire at complete-team or when RAG finishes — whichever comes last.
Uses onboarding_rag_autofill_maps.gap_email_sent for exactly-once delivery per ingest cycle.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from uuid import UUID

from sqlalchemy import func

from app.database import get_db_session
from app.features.onboarding.gap_emails import send_onboarding_gap_result_email
from app.features.onboarding_rag import store as rag_store
from app.models.profiles import Profile

logger = logging.getLogger(__name__)


def set_gap_email_notify(
    session_id: str,
    *,
    to_email: str,
    recipient_name: str,
    organization_id: str,
    organization_name: str,
) -> None:
    rag_store.set_gap_email_notify(
        session_id,
        {
            "to_email": to_email.strip(),
            "recipient_name": (recipient_name or "").strip(),
            "organization_id": str(organization_id),
            "organization_name": (organization_name or "").strip(),
        },
    )


def _sync_profile_after_gap_email(
    notify: Dict[str, Any],
    *,
    gap_report: Dict[str, Any],
    overall: str,
) -> None:
    """8a opens DNA review; 8b keeps the user in the gap loop until uploads are complete."""
    org_id_raw = str(notify.get("organization_id") or "").strip()
    to_email = str(notify.get("to_email") or "").strip().lower()
    if not org_id_raw or not to_email:
        return

    try:
        org_uuid = UUID(org_id_raw)
    except ValueError:
        return

    with get_db_session() as db:
        profile = (
            db.query(Profile)
            .filter(
                Profile.organization_id == org_uuid,
                func.lower(func.trim(Profile.email)) == to_email,
            )
            .first()
        )
        if not profile:
            logger.warning(
                "onboarding.gap_email_profile_sync_miss org=%s email=%s",
                org_id_raw,
                to_email,
            )
            return

        bucket = dict(profile.onboarding_data or {})
        bucket["gap_report"] = gap_report
        if overall == "complete":
            bucket["dna_review_pending"] = True
        else:
            bucket["dna_review_pending"] = False
        profile.onboarding_data = bucket
        db.flush()


def try_deliver_gap_result_email(
    session_id: str,
    gap_report: Optional[Dict[str, Any]],
    *,
    force: bool = False,
) -> None:
    """
    Send 8a/8b if notify context exists, gap_report is ready, and not yet sent.
    When force=True (after re-ingest reset), allows a fresh send for the new report.
    """
    sid = (session_id or "").strip()
    if not sid or not gap_report or not isinstance(gap_report, dict):
        return

    row = rag_store.get_autofill_map(sid)
    if not row:
        return
    if row.get("gap_email_sent") and not force:
        return

    notify = row.get("gap_email_notify")
    if not isinstance(notify, dict):
        return

    to_email = str(notify.get("to_email") or "").strip()
    if not to_email:
        return

    overall = str(gap_report.get("overall") or "")
    gap_8b_count = rag_store.get_gap_8b_email_count(sid)
    include_support_line = overall == "gaps_found" and gap_8b_count >= 3

    if overall == "complete":
        from app.features.onboarding.onboarding_admin_review import mark_pending_admin_review

        mark_pending_admin_review(
            organization_id=str(notify.get("organization_id") or ""),
            organization_name=str(notify.get("organization_name") or "your workspace"),
            admin_email=to_email,
            admin_name=str(notify.get("recipient_name") or ""),
            rag_session_id=sid,
        )
        notify_update = dict(notify)
        notify_update["admin_review_queued"] = True
        rag_store.set_gap_email_notify(sid, notify_update)
        rag_store.mark_gap_email_sent(sid, sent=True)
        logger.info(
            "onboarding.gap_email_deferred_for_admin_review session=%s org=%s",
            sid,
            notify.get("organization_id"),
        )
        return

    err = send_onboarding_gap_result_email(
        to_email=to_email,
        recipient_name=str(notify.get("recipient_name") or ""),
        organization_name=str(notify.get("organization_name") or "your workspace"),
        organization_id=str(notify.get("organization_id") or ""),
        gap_report=gap_report,
        rag_session_id=sid,
        include_support_line=include_support_line,
    )
    if err:
        logger.warning("onboarding.gap_email_deferred_failed session=%s err=%s", sid, err)
        return

    rag_store.mark_gap_email_sent(sid, sent=True)
    try:
        _sync_profile_after_gap_email(notify, gap_report=gap_report, overall=overall)
    except Exception:  # noqa: BLE001
        logger.warning("onboarding.gap_email_profile_sync_failed session=%s", sid, exc_info=True)
    if overall == "gaps_found":
        new_count = rag_store.increment_gap_8b_email_count(sid)
        logger.info(
            "onboarding.gap_email_delivered session=%s overall=%s gap_8b_count=%s",
            sid,
            overall,
            new_count,
        )
    else:
        logger.info("onboarding.gap_email_delivered session=%s overall=%s", sid, overall)
