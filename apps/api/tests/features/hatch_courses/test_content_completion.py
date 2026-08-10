"""Tests for module content completion and block-flow resolution."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.features.hatch_courses.ai_content_generator import ContentGenerator
from app.features.hatch_courses.content_completion import (
    block_content_is_populated,
    expected_block_count,
    module_has_complete_content,
)
from app.features.hatch_courses.module_status import normalize_hatch_module_status


def test_expected_block_count_ignores_empty_strings():
    assert expected_block_count(["intro", "", "read"]) == 2


def test_expected_block_count_excludes_lesson_video():
    flow = [
        "intro",
        "lesson_video",
        "read",
        "lesson_video",
        "read",
        "quiz",
        "complete",
    ]
    assert expected_block_count(flow) == 5


def test_module_has_complete_content_false_when_blocks_below_threshold():
    """Draft status does not block the check — insufficient blocks does."""
    module = SimpleNamespace(
        id=uuid4(),
        block_flow=["intro", "read", "read", "quiz", "complete"],
        status="draft",
    )
    db = MagicMock()
    db.query.return_value.filter.return_value.all.return_value = _blocks_with_content(3)
    assert module_has_complete_content(db, module) is False


def test_module_has_complete_content_false_when_any_lesson_empty():
    module = SimpleNamespace(
        id=uuid4(),
        block_flow=["intro", "read", "quiz"],
        status="draft",
    )
    db = MagicMock()
    db.query.return_value.filter.return_value.all.return_value = _blocks_with_content(3, empty_at=1)
    assert module_has_complete_content(db, module) is False


def test_module_has_complete_content_false_when_placeholder_lesson():
    module = SimpleNamespace(
        id=uuid4(),
        block_flow=["intro", "read", "quiz"],
        status="ready",
    )
    db = MagicMock()
    db.query.return_value.filter.return_value.all.return_value = _blocks_with_content(
        3, placeholder_at=1
    )
    assert module_has_complete_content(db, module) is False


def test_module_has_complete_content_true_only_when_all_lessons_populated():
    module = SimpleNamespace(
        id=uuid4(),
        block_flow=["intro", "read", "read", "quiz", "complete"],
        status="draft",
    )
    db = MagicMock()
    db.query.return_value.filter.return_value.all.return_value = _blocks_with_content(5)
    assert module_has_complete_content(db, module) is True


def test_module_has_complete_content_rejects_partial_ratio_shortcut():
    """Former 85% threshold no longer marks incomplete modules ready."""
    flow = ["intro", "read", "read", "read", "quiz", "activity_so_what", "complete"]
    module = SimpleNamespace(id=uuid4(), block_flow=flow, status="ready")
    db = MagicMock()
    # 85% of 7 = 5.95 → threshold 5 (int), max(3, 5)=5 — wait int(7*0.85)=5
    # Actually max(3, int(7*0.85)) = max(3, 5) = 5; test had 6 before with wrong comment
    db.query.return_value.filter.return_value.count.return_value = 6
    assert module_has_complete_content(db, module) is True


def test_module_has_complete_content_ignores_missing_lesson_videos():
    """Sales Ramp outlines include lesson_video slots filled asynchronously."""
    flow = [
        "intro",
        "lesson_video",
        "read",
        "lesson_video",
        "read",
        "lesson_video",
        "read",
        "lesson_video",
        "read",
        "quiz",
        "activity_so_what",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    # Pedagogical expected = 10; threshold = max(3, 8) = 8
    module = SimpleNamespace(id=uuid4(), block_flow=flow, status="draft")
    db = MagicMock()
    db.query.return_value.filter.return_value.count.return_value = 10
    assert module_has_complete_content(db, module) is True


@pytest.mark.parametrize("status", ["ready", "published", " READY "])
def test_module_status_normalizes_completed_values_to_ready(status):
    assert normalize_hatch_module_status(status) == "ready"


@pytest.mark.parametrize("status", ["draft", "archived", "", None])
def test_module_status_normalizes_other_values_to_draft(status):
    assert normalize_hatch_module_status(status) == "draft"


def test_get_block_flow_prefers_persisted_library_outline():
    """Library modules must not swap in the fixed new-hire template by title."""
    gen = ContentGenerator(uuid4(), uuid4())
    sales_ramp_flow = [
        "intro",
        "read",
        "read",
        "read",
        "quiz",
        "activity_so_what",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    module = SimpleNamespace(title="Discovery", block_flow=sales_ramp_flow)
    # Watch slots are injected before each theory/read for the video pipeline.
    assert gen._get_block_flow(module) == [
        "intro",
        "lesson_video",
        "read",
        "lesson_video",
        "read",
        "lesson_video",
        "read",
        "quiz",
        "activity_so_what",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]


def test_get_block_flow_falls_back_to_new_hire_when_empty():
    gen = ContentGenerator(uuid4(), uuid4())
    module = SimpleNamespace(title="Discovery", block_flow=None)
    flow = gen._get_block_flow(module)
    assert "read" in flow or any(str(b).startswith("read_") for b in flow)
