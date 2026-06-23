"""Post-call pipeline — triggered when WebSocket gateway fires call.completed."""

from __future__ import annotations

import logging
from uuid import UUID

from app.call_capture.analysis.sales_coach_analyzer import analyze_for_rep
from app.call_capture.analysis.transcript_corrector import correct_transcript
from app.call_capture.sessions.repository import UnifiedSessionRepository
from app.call_capture.sessions.state_machine import PENDING_REP_REVIEW, RELEASED_TO_ADMIN
from app.database import get_db_session
from app.models.profiles import Profile

logger = logging.getLogger(__name__)


class PostCallWorker:
    def __init__(self):
        self.sessions = UnifiedSessionRepository()

    async def run(self, session_id: UUID) -> None:
        row = self.sessions.get(session_id)
        if not row:
            logger.warning("post_call: session not found %s", session_id)
            return

        if row.state == RELEASED_TO_ADMIN:
            return
        if row.state == PENDING_REP_REVIEW and row.ai_analysis and row.raw_transcript:
            summary = str((row.ai_analysis or {}).get("summary") or "")
            if summary and summary != "No transcript captured.":
                logger.info("post_call: already ready session=%s", session_id)
                return

        raw = list(row.raw_transcript or [])

        rep_name: str | None = None
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == row.sales_rep_id).first()
            if profile and profile.full_name:
                rep_name = str(profile.full_name).strip()

        try:
            corrected, corrections = await correct_transcript(raw, rep_name=rep_name)
            analysis, tactical = await analyze_for_rep(corrected, rep_name=rep_name)
            tactical = tactical or list(analysis.pop("_tactical_corrections", []) or [])
            updated = self.sessions.complete_processing(
                session_id,
                corrected_transcript=corrected,
                transcript_corrections=corrections,
                ai_analysis=analysis,
                tactical_corrections=tactical,
            )
            if not updated:
                logger.warning(
                    "post_call: complete_processing returned none session=%s", session_id
                )
                return
            self._push_rep_notification(row.sales_rep_id, session_id)
            logger.info(
                "post_call complete session=%s segments=%s state=%s",
                session_id,
                len(raw),
                updated.state,
            )
        except Exception as e:
            logger.exception("post_call failed session=%s", session_id)
            self.sessions.mark_processing_failed(session_id, str(e))

    def _push_rep_notification(self, profile_id: UUID, session_id: UUID) -> None:
        """Inject in-app notification for rep review."""
        try:
            with get_db_session() as db:
                profile = db.query(Profile).filter(Profile.id == profile_id).first()
                if not profile:
                    return
                od = dict(profile.onboarding_data or {})
                inbox = dict(od.get("notification_inbox") or {})
                pushed: list = list(inbox.get("pushed_items") or [])
                nid = f"call_insight_{session_id}"
                pushed = [
                    p for p in pushed if not (isinstance(p, dict) and str(p.get("id")) == nid)
                ]
                pushed.insert(
                    0,
                    {
                        "id": nid,
                        "type": "call_insight_pending",
                        "title": "New call insight summary generated",
                        "body": "Pending your approval — review transcript corrections and release to your manager.",
                        "action_url": f"/home/call-insights/{session_id}",
                        "action_label": "Review call",
                        "created_at": __import__("datetime")
                        .datetime.now(__import__("datetime").timezone.utc)
                        .isoformat(),
                    },
                )
                inbox["pushed_items"] = pushed[:50]
                od["notification_inbox"] = inbox
                profile.onboarding_data = od
                db.commit()
        except Exception:
            logger.exception("failed to push call insight notification")
