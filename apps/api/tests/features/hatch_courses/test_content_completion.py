"""Tests for module content completion and block-flow resolution."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.features.hatch_courses.ai_content_generator import ContentGenerator
from app.features.hatch_courses.content_completion import (
    expected_block_count,
    module_has_complete_content,
)
from app.features.hatch_courses.module_status import normalize_hatch_module_status


def test_expected_block_count_ignores_empty_strings():
    assert expected_block_count(["intro", "", "read"]) == 2


def test_module_has_complete_content_false_when_blocks_below_threshold():
    """Draft status does not block the check — insufficient blocks does."""
    module = SimpleNamespace(
        id=uuid4(),
        block_flow=["intro", "read", "read", "quiz", "complete"],
        status="draft",
    )
    db = MagicMock()
    # expected=5, threshold=max(3, 4)=4 — only 3 blocks is below threshold
    db.query.return_value.filter.return_value.count.return_value = 3
    assert module_has_complete_content(db, module) is False


def test_module_has_complete_content_true_for_draft_when_blocks_meet_threshold():
    """Content completeness ignores module.status (callers set status from this result)."""
    module = SimpleNamespace(
        id=uuid4(),
        block_flow=["intro", "read", "read", "quiz", "complete"],
        status="draft",
    )
    db = MagicMock()
    db.query.return_value.filter.return_value.count.return_value = 5
    assert module_has_complete_content(db, module) is True


def test_module_has_complete_content_passes_at_threshold():
    flow = ["intro", "read", "read", "read", "quiz", "activity_so_what", "complete"]
    module = SimpleNamespace(id=uuid4(), block_flow=flow, status="ready")
    db = MagicMock()
    # 85% of 7 = 5.95 → threshold 6 (max(3, 5))
    db.query.return_value.filter.return_value.count.return_value = 6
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
    assert gen._get_block_flow(module) == sales_ramp_flow


def test_get_block_flow_falls_back_to_new_hire_when_empty():
    gen = ContentGenerator(uuid4(), uuid4())
    module = SimpleNamespace(title="Discovery", block_flow=None)
    flow = gen._get_block_flow(module)
    assert "read" in flow or any(str(b).startswith("read_") for b in flow)
