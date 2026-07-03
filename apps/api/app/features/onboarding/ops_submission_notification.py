"""Queue onboarding submissions for platform admin review when RAG + org context are ready."""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional

from app.features.onboarding.onboarding_admin_review import mark_pending_admin_review
from app.features.onboarding_rag import store as rag_store

logger = logging.getLogger(__name__)


def try_queue_admin_review(
    session_id: str,
    *,
    force: bool = False,
) -> None:
    sid = (session_id or "").strip()
    if not sid:
        return

    row = rag_store.get_autofill_map(sid)
    if not row:
        return

    notify = row.get("gap_email_notify")
    if not isinstance(notify, dict):
        return

    org_id = str(notify.get("organization_id") or "").strip()
    if not org_id:
        return

    if notify.get("admin_review_queued") and not force:
        return

    status = str(row.get("status") or "")
    if status != "completed":
        return

    mark_pending_admin_review(
        organization_id=org_id,
        organization_name=str(notify.get("organization_name") or "Unknown organization"),
        admin_email=str(notify.get("to_email") or ""),
        admin_name=str(notify.get("recipient_name") or ""),
        rag_session_id=sid,
    )

    notify = dict(notify)
    notify["admin_review_queued"] = True
    rag_store.set_gap_email_notify(sid, notify)
    logger.info("onboarding.admin_review_queued session=%s org=%s", sid, org_id)


def queue_admin_review_without_rag(
    *,
    organization_id: str,
    organization_name: str,
    admin_email: str,
    admin_name: str,
    onboarding_data: Optional[Dict[str, Any]] = None,
) -> None:
    rag_session_id = None
    if isinstance(onboarding_data, dict):
        rag_session_id = str(onboarding_data.get("rag_session_id") or "").strip() or None

    mark_pending_admin_review(
        organization_id=organization_id,
        organization_name=organization_name,
        admin_email=admin_email,
        admin_name=admin_name,
        rag_session_id=rag_session_id,
    )
