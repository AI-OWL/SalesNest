"""Practice coach hint endpoint + data channel shape (buyer path unchanged)."""

from __future__ import annotations

import asyncio
import importlib.util
import json
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

_VOICE_AGENT_ROOT = Path(__file__).resolve().parents[3] / "voice-agent"


def _load_voice_agent_module(relative: str, module_name: str):
    path = _VOICE_AGENT_ROOT / relative
    spec = importlib.util.spec_from_file_location(module_name, path)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    sys.modules[module_name] = mod
    spec.loader.exec_module(mod)
    return mod


from app.features.hatch_learning.module_practice_coach import (
    fallback_practice_coach_hint,
    generate_practice_coach_hint,
    truncate_hint,
)
from app.voice.livekit.routes import internal_practice_coach_hint
from app.voice.livekit.schemas import PracticeCoachHintRequest


def test_coach_hint_data_channel_payload_shape():
    payload = {
        "type": "coach_hint",
        "turn_index": 2,
        "content": "Ask what she compares the payment to.",
    }
    raw = json.dumps(payload)
    parsed = json.loads(raw)
    assert parsed["type"] == "coach_hint"
    assert parsed["turn_index"] == 2
    assert isinstance(parsed["content"], str) and parsed["content"]


def test_truncate_hint_max_words():
    long = " ".join(["word"] * 30)
    assert len(truncate_hint(long).split()) <= 20


@pytest.mark.asyncio
async def test_empty_rep_line_returns_no_hint():
    sid = uuid4()
    body = PracticeCoachHintRequest(rep_line="  ", turn_index=0, transcript=[])
    out = await internal_practice_coach_hint(sid, body, None)
    assert out.hint is None


@pytest.mark.asyncio
async def test_off_mode_guard_returns_no_hint():
    sid = uuid4()
    body = PracticeCoachHintRequest(
        rep_line="I hear you on the price concern.",
        turn_index=0,
        transcript=[{"role": "user", "content": "Hi"}],
    )
    assess = SimpleNamespace(
        metadata={"mode": "hatch_module_assessment"},
        session_metadata={"mode": "hatch_module_assessment"},
    )
    engine = MagicMock()
    engine.get_session = AsyncMock(return_value=assess)

    with patch("app.voice.livekit.routes.TrainingEngine", return_value=engine):
        out = await internal_practice_coach_hint(sid, body, None)
    assert out.hint is None


@pytest.mark.asyncio
async def test_practice_mode_returns_hint_when_generator_succeeds():
    sid = uuid4()
    body = PracticeCoachHintRequest(
        rep_line="Let me understand your monthly bill first.",
        turn_index=1,
        transcript=[{"role": "user", "content": "Let me understand your monthly bill first."}],
    )
    practice = SimpleNamespace(
        metadata={
            "mode": "hatch_module_practice",
            "practice_response_pattern": ["Acknowledge", "Ask", "Reframe"],
            "module_title": "Price",
            "scenario_brief": "Dana worries about payment",
        },
        session_metadata={"mode": "hatch_module_practice"},
    )
    engine = MagicMock()
    engine.get_session = AsyncMock(return_value=practice)

    with (
        patch("app.voice.livekit.routes.TrainingEngine", return_value=engine),
        patch(
            "app.features.hatch_learning.module_practice_coach.generate_practice_coach_hint",
            new=AsyncMock(return_value="Nice — you asked before answering."),
        ),
        patch("app.features.training.data.TrainingData.merge_session_metadata", return_value=True),
    ):
        out = await internal_practice_coach_hint(sid, body, None)
    assert out.hint == "Nice — you asked before answering."
    assert out.turn_index == 1


@pytest.mark.asyncio
async def test_generate_hint_timeout_returns_pattern_fallback():
    with patch(
        "app.features.hatch_learning.module_practice_coach.openai_chat_json",
        new=AsyncMock(side_effect=asyncio.TimeoutError()),
    ):
        hint = await generate_practice_coach_hint(
            rep_line="We can map this to your utility bill.",
            transcript=[],
            response_pattern=["Acknowledge", "Ask", "Reframe"],
            turn_index=1,
        )
    assert hint == fallback_practice_coach_hint(
        turn_index=1, response_pattern=["Acknowledge", "Ask", "Reframe"]
    )


def test_assessment_mode_does_not_schedule_coach_hint():
    gate = _load_voice_agent_module(
        "salesnest_agent/practice_coach_gate.py",
        "salesnest_practice_coach_gate",
    )
    assert gate.should_schedule_practice_coach_hint("hatch_module_assessment") is False
    assert gate.should_schedule_practice_coach_hint("") is False
    assert gate.should_schedule_practice_coach_hint("hatch_module_practice") is True

    pipeline_source = (_VOICE_AGENT_ROOT / "salesnest_agent" / "pipeline.py").read_text(
        encoding="utf-8"
    )
    assert "should_schedule_practice_coach_hint" in pipeline_source
    assert "coach_hints_enabled" in pipeline_source
    assert "create_task(_coach_hint" in pipeline_source
    coach_block_start = pipeline_source.index("coach_hints_enabled")
    coach_task_idx = pipeline_source.index("create_task(_coach_hint")
    assert coach_block_start < coach_task_idx
    assert "if (\n            coach_hints_enabled" in pipeline_source


def test_assistant_buyer_hook_unchanged_no_coach_imports():
    """Buyer pipeline file must not reference coach APIs."""
    from pathlib import Path

    root = Path(__file__).resolve().parents[3]
    source = (root / "voice-agent" / "salesnest_agent" / "assistant.py").read_text(encoding="utf-8")
    assert "coach" not in source.lower()
    assert "on_user_turn_completed" in source
    assert "turn_ctx" in source
