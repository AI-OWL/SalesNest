import asyncio
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

from app.call_capture.bot.recall_adapter import RecallBotAdapter
from app.call_capture.bot.recall_completion import RecallCompletionService

BOT = {
    "status_changes": [
        {"code": "joining_call", "created_at": "2026-06-23T17:00:00Z"},
        {"code": "call_ended", "created_at": "2026-06-23T17:20:00.5Z"},
        {"code": "done", "created_at": "2026-06-23T17:21:00Z"},
    ],
    "recordings": [],
}
ENDED = datetime(2026, 6, 23, 17, 20, 0, 500000, tzinfo=timezone.utc)


def test_late_sync_keeps_real_end_time():
    assert RecallBotAdapter.bot_ended_at(BOT) == ENDED
    assert RecallBotAdapter.bot_ended_at({"status_changes": [{"code": "done"}]}) is None

    svc = RecallCompletionService()
    svc.adapter = RecallBotAdapter(api_key="test")
    svc.adapter.get_bot = AsyncMock(return_value=BOT)
    svc.sessions = MagicMock()
    svc.sessions.get.return_value = SimpleNamespace(
        state="LIVE", ai_analysis=None, recall_bot_id="b", raw_transcript=[]
    )
    sid = uuid4()
    asyncio.run(svc.finalize_session_from_recall(sid))
    svc.sessions.mark_processing.assert_called_once_with(sid, ended_at=ENDED)
