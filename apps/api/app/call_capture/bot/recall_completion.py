"""Finalize unified sessions after Recall bots complete — fetch transcript + run analysis."""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from uuid import UUID

from app.call_capture.analysis.post_call_worker import PostCallWorker
from app.call_capture.bot.recall_adapter import RecallBotAdapter
from app.call_capture.sessions.repository import UnifiedSessionRepository
from app.call_capture.sessions.state_machine import (
    LIVE,
    PENDING_REP_REVIEW,
    PROCESSING,
    RELEASED_TO_ADMIN,
)

logger = logging.getLogger(__name__)

_NO_TRANSCRIPT_SUMMARY = "No transcript captured."


class RecallCompletionService:
    def __init__(self):
        self.adapter = RecallBotAdapter()
        self.sessions = UnifiedSessionRepository()
        self.worker = PostCallWorker()

    async def finalize_session_from_recall(
        self,
        session_id: UUID,
        *,
        bot_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        row = self.sessions.get(session_id)
        if not row:
            return {"status": "not_found"}

        if row.state == PENDING_REP_REVIEW and row.ai_analysis:
            summary = str((row.ai_analysis or {}).get("summary") or "")
            has_transcript = bool(row.raw_transcript or row.corrected_transcript)
            if has_transcript and summary and summary != _NO_TRANSCRIPT_SUMMARY:
                return {"status": "ready", "session_state": row.state}
            # Retry when insights were generated without a transcript.

        if row.state == RELEASED_TO_ADMIN:
            return {"status": "ready", "session_state": row.state}

        bid = (bot_id or row.recall_bot_id or "").strip()
        if not bid:
            return {"status": "no_bot", "session_state": row.state}

        if not self.adapter.is_configured:
            return {"status": "recall_not_configured", "session_state": row.state}

        bot = await self.adapter.get_bot(bid)
        if bot.get("error"):
            return {
                "status": "failed",
                "session_state": row.state,
                "error": bot.get("error"),
            }

        ended_at = self.adapter.bot_ended_at(bot)
        if not self.adapter.bot_is_done(bot):
            session_state = row.state
            if self.adapter.bot_has_left_call(bot) and row.state == LIVE:
                updated = self.sessions.mark_processing(session_id, ended_at=ended_at)
                session_state = updated.state if updated else PROCESSING
            return {
                "status": "waiting",
                "session_state": session_state,
                "bot_status": self.adapter.bot_status_code(bot),
            }

        if ended_at and row.state in (LIVE, PROCESSING):
            self.sessions.mark_processing(session_id, ended_at=ended_at)

        failure_message = self.adapter.bot_failure_message(bot)
        if failure_message and not self.adapter.bot_has_recording(bot):
            return await self._complete_capture_failure(
                session_id,
                row=row,
                message=failure_message,
                sub_code=self.adapter.bot_call_ended_sub_code(bot),
            )

        chunks = await self.adapter.fetch_transcript_chunks(bid, bot=bot)
        if not chunks and self.adapter.transcript_is_pending(bot):
            if row.state == LIVE:
                self.sessions.mark_processing(session_id)
            return {
                "status": "waiting",
                "session_state": PROCESSING,
                "bot_status": "transcript_processing",
            }

        if chunks:
            if row.state in (PENDING_REP_REVIEW, LIVE) and not (row.raw_transcript or []):
                self.sessions.reset_for_recall_retry(session_id)
            elif row.state == PENDING_REP_REVIEW:
                self.sessions.reset_for_recall_retry(session_id)
            self.sessions.append_transcript_chunks(session_id, chunks)
            logger.info(
                "recall finalize: stored %s transcript chunks session=%s",
                len(chunks),
                session_id,
            )

        await self.worker.run(session_id)
        updated = self.sessions.get(session_id)
        state = updated.state if updated else row.state

        # Safety net: if bot is done but session never left LIVE, force completion once.
        if updated and updated.state == LIVE:
            logger.warning(
                "recall finalize: session still LIVE after worker, forcing complete session=%s",
                session_id,
            )
            await self.worker.run(session_id)
            updated = self.sessions.get(session_id)
            state = updated.state if updated else state

        if updated and updated.processing_error:
            return {
                "status": "failed",
                "session_state": state,
                "error": updated.processing_error,
            }
        return {"status": "ready", "session_state": state}

    async def _complete_capture_failure(
        self,
        session_id: UUID,
        *,
        row,
        message: str,
        sub_code: Optional[str],
    ) -> Dict[str, Any]:
        existing_summary = str((row.ai_analysis or {}).get("summary") or "")
        if (
            row.state == PENDING_REP_REVIEW
            and existing_summary
            and existing_summary != _NO_TRANSCRIPT_SUMMARY
        ):
            return {"status": "ready", "session_state": row.state}

        analysis = {
            "headline": "Call not captured",
            "summary": message,
            "overall_score": 0,
            "capture_failure": sub_code,
        }
        self.sessions.complete_processing(
            session_id,
            corrected_transcript=[],
            transcript_corrections=[],
            ai_analysis=analysis,
            tactical_corrections=[],
        )
        logger.info(
            "recall finalize: capture failure session=%s sub_code=%s",
            session_id,
            sub_code,
        )
        return {"status": "ready", "session_state": PENDING_REP_REVIEW}

    async def sync_rep_sessions(self, sales_rep_id: UUID) -> Dict[str, Any]:
        await self._resolve_orphan_live_sessions(sales_rep_id)

        rows = self.sessions.list_for_rep(
            sales_rep_id=sales_rep_id,
            states=[LIVE, PROCESSING, PENDING_REP_REVIEW],
            limit=50,
        )
        results = []
        for row in rows:
            if not row.recall_bot_id:
                continue
            if row.state == PENDING_REP_REVIEW and row.ai_analysis:
                summary = str((row.ai_analysis or {}).get("summary") or "")
                has_transcript = bool(row.raw_transcript or row.corrected_transcript)
                if has_transcript and summary and summary != _NO_TRANSCRIPT_SUMMARY:
                    continue
                if not has_transcript and summary and summary != _NO_TRANSCRIPT_SUMMARY:
                    continue
            result = await self.finalize_session_from_recall(row.id)
            results.append({"session_id": str(row.id), **result})
        return {"results": results}

    async def sync_org_sessions(self, organization_id: UUID) -> Dict[str, Any]:
        """Poll Recall for all actionable sessions across the organization (admin)."""
        rows = self.sessions.list_for_org(
            organization_id=organization_id,
            states=[LIVE, PROCESSING, PENDING_REP_REVIEW],
            limit=100,
        )
        rep_ids = {row.sales_rep_id for row in rows}
        all_results: list = []
        for rep_id in rep_ids:
            chunk = await self.sync_rep_sessions(rep_id)
            all_results.extend(chunk.get("results") or [])
        return {"results": all_results}

    async def _resolve_orphan_live_sessions(self, sales_rep_id: UUID) -> None:
        """LIVE rows without a Recall bot can never finish — close them with guidance."""
        rows = self.sessions.list_for_rep(
            sales_rep_id=sales_rep_id,
            states=[LIVE],
            limit=50,
        )
        stub_analysis = {
            "summary": (
                "This meeting was not captured. Go to Integrations, paste your Meet link, "
                "and click Send bot to meeting before the call starts."
            ),
            "overall_score": 0,
        }
        for row in rows:
            if row.recall_bot_id:
                continue
            self.sessions.complete_processing(
                row.id,
                corrected_transcript=[],
                transcript_corrections=[],
                ai_analysis=stub_analysis,
                tactical_corrections=[],
            )
            logger.info("resolved orphan LIVE session=%s (no recall bot)", row.id)

    async def handle_recall_webhook(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        parsed = self.adapter.parse_webhook_event(payload)
        if not parsed:
            return {"status": "ignored"}

        session_id_raw = parsed.get("session_id")
        if not session_id_raw:
            return {"status": "ignored", "reason": "no_session_id"}

        try:
            session_id = UUID(str(session_id_raw))
        except ValueError:
            return {"status": "ignored", "reason": "invalid_session_id"}

        event = parsed.get("event")
        if event == "bot.call_ended":
            updated = self.sessions.mark_processing(session_id)
            return {
                "status": "waiting",
                "session_state": updated.state if updated else PROCESSING,
            }

        if event != "bot.done":
            return {"status": "ignored", "event": event}

        return await self.finalize_session_from_recall(
            session_id,
            bot_id=parsed.get("bot_id"),
        )
