"""Shared Recall bot scheduling for manual and calendar-driven flows."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, Optional
from uuid import UUID

from app.call_capture.bot.recall_adapter import RecallBotAdapter
from app.call_capture.contracts import BotJoinRequestV1
from app.call_capture.sessions.repository import UnifiedSessionRepository

_repo = UnifiedSessionRepository()


async def schedule_recall_for_session(
    session_id: UUID,
    *,
    meeting_url: str,
    provider: str = "google_meet",
    title: Optional[str] = None,
    scheduled_start: Optional[datetime] = None,
) -> Dict[str, Any]:
    adapter = RecallBotAdapter()
    result = await adapter.schedule_bot(
        BotJoinRequestV1(
            provider=provider,  # type: ignore[arg-type]
            meeting_url=meeting_url,
            title=title,
            scheduled_start=scheduled_start,
        ),
        session_id=session_id,
    )
    if result.get("bot_id"):
        _repo.set_recall_bot_id(session_id, str(result["bot_id"]))
    return result
