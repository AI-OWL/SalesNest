"""LiveKit complete: practice sessions skip scoring; assessment sessions still score."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.voice.livekit.routes import internal_session_complete
from app.voice.livekit.schemas import LiveKitCompleteRequest


@pytest.mark.asyncio
async def test_practice_complete_skips_scoring():
    sid = uuid4()
    body = LiveKitCompleteRequest(
        transcript=[{"role": "user", "content": "Hi there"}, {"role": "assistant", "content": "Hello"}],
        duration_sec=42.0,
    )

    practice_session = SimpleNamespace(
        status="in_progress",
        metadata={"mode": "hatch_module_practice", "module_id": str(uuid4())},
        session_metadata={"mode": "hatch_module_practice"},
    )

    engine = MagicMock()
    engine.get_session = AsyncMock(return_value=practice_session)
    engine.complete_session = AsyncMock()
    engine.abandon_session = AsyncMock()

    with (
        patch("app.voice.livekit.routes.TrainingEngine", return_value=engine),
        patch("app.voice.livekit.routes.run_in_threadpool", new=AsyncMock()),
        patch("app.features.scoring.background.schedule_score_session") as score_mock,
        patch("app.features.feedback.background.schedule_report_card_generation") as report_mock,
    ):
        await internal_session_complete(sid, body, None)

    score_mock.assert_not_called()
    report_mock.assert_not_called()
    engine.complete_session.assert_awaited()


@pytest.mark.asyncio
async def test_assessment_complete_still_schedules_scoring():
    sid = uuid4()
    body = LiveKitCompleteRequest(
        transcript=[{"role": "user", "content": "Hi"}],
        duration_sec=30.0,
    )

    assess_session = SimpleNamespace(
        status="in_progress",
        metadata={"mode": "hatch_module_assessment"},
        session_metadata={"mode": "hatch_module_assessment"},
    )

    engine = MagicMock()
    engine.get_session = AsyncMock(return_value=assess_session)
    engine.complete_session = AsyncMock()

    with (
        patch("app.voice.livekit.routes.TrainingEngine", return_value=engine),
        patch("app.voice.livekit.routes.run_in_threadpool", new=AsyncMock()),
        patch(
            "app.features.scoring.background.schedule_score_session"
        ) as score_mock,
        patch(
            "app.features.feedback.background.schedule_report_card_generation"
        ) as report_mock,
    ):
        await internal_session_complete(sid, body, None)

    score_mock.assert_called_once_with(str(sid))
    report_mock.assert_called_once_with(str(sid))