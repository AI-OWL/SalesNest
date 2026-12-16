"""LiveKit complete: practice sessions skip scoring; assessment sessions still score."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

from app.voice.livekit.routes import internal_session_complete
from app.voice.livekit.schemas import LiveKitCompleteRequest

_MEANINGFUL = [
    {"role": "user", "content": "I am shopping for a midsize SUV this weekend."},
    {"role": "assistant", "content": "What matters most on the payment?"},
    {"role": "user", "content": "We need to stay under five hundred a month total."},
]


@pytest.mark.asyncio
async def test_practice_complete_skips_scoring():
    sid = uuid4()
    body = LiveKitCompleteRequest(
        transcript=_MEANINGFUL,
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
async def test_six_second_greeting_only_is_incomplete_without_scoring():
    sid = uuid4()
    body = LiveKitCompleteRequest(
        transcript=[
            {"role": "assistant", "content": "Hi, this is Jordan."},
            {"role": "user", "content": "Hello there"},
        ],
        duration_sec=6.0,
    )

    session = SimpleNamespace(
        status="in_progress",
        metadata={"mode": "scenario_practice"},
        session_metadata={"mode": "scenario_practice"},
    )
    engine = MagicMock()
    engine.get_session = AsyncMock(return_value=session)
    engine.complete_session = AsyncMock()
    engine.abandon_session = AsyncMock()

    with (
        patch("app.voice.livekit.routes.TrainingEngine", return_value=engine),
        patch("app.voice.livekit.routes.run_in_threadpool", new=AsyncMock()) as rtp,
        patch("app.features.scoring.background.schedule_score_session") as score_mock,
        patch("app.features.feedback.background.schedule_report_card_generation") as report_mock,
    ):
        result = await internal_session_complete(sid, body, None)

    score_mock.assert_not_called()
    report_mock.assert_not_called()
    engine.complete_session.assert_awaited()
    engine.abandon_session.assert_not_called()
    assert result.summary.get("evaluation_status") == "incomplete"
    assert result.summary.get("overall_score_suppressed") is True
    assert rtp.await_count >= 1


@pytest.mark.asyncio
async def test_silent_complete_abandons_without_scoring():
    sid = uuid4()
    body = LiveKitCompleteRequest(
        transcript=[{"role": "assistant", "content": "Hello, this is Dana."}],
        duration_sec=10.0,
    )

    engine = MagicMock()
    engine.get_session = AsyncMock(
        return_value=SimpleNamespace(
            status="in_progress",
            metadata={"mode": "scenario_practice"},
            session_metadata={"mode": "scenario_practice"},
        )
    )
    engine.complete_session = AsyncMock()
    engine.abandon_session = AsyncMock()

    with (
        patch("app.voice.livekit.routes.TrainingEngine", return_value=engine),
        patch("app.voice.livekit.routes.run_in_threadpool", new=AsyncMock()),
        patch("app.features.scoring.background.schedule_score_session") as score_mock,
        patch("app.features.feedback.background.schedule_report_card_generation") as report_mock,
    ):
        result = await internal_session_complete(sid, body, None)

    score_mock.assert_not_called()
    report_mock.assert_not_called()
    engine.abandon_session.assert_awaited_once_with(str(sid))
    assert result.summary.get("abandoned") is True


@pytest.mark.asyncio
async def test_assessment_complete_still_schedules_scoring():
    sid = uuid4()
    body = LiveKitCompleteRequest(
        transcript=_MEANINGFUL,
        duration_sec=45.0,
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
    ):
        result = await internal_session_complete(sid, body, None)

    # Gradeable assessment completes with evaluation scheduled via TrainingEngine.
    engine.complete_session.assert_awaited()
    kwargs = engine.complete_session.await_args.kwargs
    assert kwargs.get("schedule_evaluation", True) is True
    assert result.summary.get("evaluation_status") == "gradeable"
