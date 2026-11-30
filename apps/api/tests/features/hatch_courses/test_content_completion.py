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
    module_blocks_have_complete_content,
    module_has_complete_content,
)
from app.features.hatch_courses.module_status import normalize_hatch_module_status


def _minimal_checkpoint_items(count: int = 3) -> list[dict]:
    return [
        {
            "id": f"chk-real-{i}",
            "type": "checkpoint_mcq",
            "taughtPoint": f"Lesson point {i}",
            "primary": {
                "question": "Which is better?",
                "options": ["Clarify first", "Pitch features"],
                "correctIndex": 0,
                "explanation": "Discovery before pitch.",
            },
            "alternates": [],
        }
        for i in range(count)
    ]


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


def test_block_content_is_populated():
    assert block_content_is_populated(None) is False
    assert block_content_is_populated({}) is False
    assert block_content_is_populated({"__meta": 1}) is False
    assert block_content_is_populated({"title": "Hello"}) is False
    assert block_content_is_populated({"title": "Hello", "body": "Real lesson copy."}) is True
    assert block_content_is_populated({"moments": [{"text": "x"}]}) is True
    assert block_content_is_populated({"options": []}) is False
    assert (
        block_content_is_populated(
            {
                "title": "Good and bad examples",
                "moments": [
                    {
                        "kind": "point",
                        "text": "Content for this lesson on Good and bad examples is being prepared.",
                    }
                ],
            }
        )
        is False
    )
    assert (
        block_content_is_populated(
            {"moments": [{"kind": "point", "text": "Lesson content is being prepared."}]}
        )
        is False
    )
    assert (
        block_content_is_populated(
            {
                "title": "Specific scenarios illustrating customer pain points.",
                "cards": [],
            }
        )
        is False
    )
    assert block_content_is_populated({"title": "The Conscientious", "traits": []}) is False
    assert (
        block_content_is_populated(
            {
                "title": "The Conscientious",
                "traits": ["Detail-oriented"],
            }
        )
        is True
    )


def _blocks_with_content(n: int, *, empty_at: int | None = None, placeholder_at: int | None = None):
    rows = []
    for i in range(n):
        if empty_at == i:
            content = {}
        elif placeholder_at == i:
            content = {
                "title": f"Lesson {i}",
                "moments": [
                    {
                        "kind": "point",
                        "text": f"Content for this lesson on Lesson {i} is being prepared.",
                    }
                ],
            }
        else:
            content = {
                "title": f"Lesson {i}",
                "body": "Content here.",
                "postReadCheck": {"version": 1, "items": _minimal_checkpoint_items(3)},
            }
        rows.append(SimpleNamespace(order_index=i, content=content, block_type="read"))
    return rows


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
    # 6 of 7 pedagogical blocks populated → still incomplete under full-coverage rule
    db.query.return_value.filter.return_value.all.return_value = _blocks_with_content(6)
    assert module_has_complete_content(db, module) is False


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
    # Pedagogical expected = 10 (lesson_video excluded)
    module = SimpleNamespace(id=uuid4(), block_flow=flow, status="draft")
    db = MagicMock()
    # Blocks stored at pedagogical order indices (0,2,4,...) matching non-video slots
    pedagogical_idxs = [i for i, bt in enumerate(flow) if bt != "lesson_video"]
    blocks = []
    for n, order_index in enumerate(pedagogical_idxs):
        blocks.append(
            SimpleNamespace(
                order_index=order_index,
                block_type=flow[order_index],
                content={
                    "title": f"Lesson {n}",
                    "moments": [{"text": f"Body {n}"}],
                    "postReadCheck": {"version": 1, "items": _minimal_checkpoint_items(3)},
                },
            )
        )
    db.query.return_value.filter.return_value.all.return_value = blocks
    assert module_has_complete_content(db, module) is True


def test_module_blocks_have_complete_content_without_block_flow_uses_row_payload():
    blocks = _blocks_with_content(4)
    assert module_blocks_have_complete_content(blocks, None) is True
    assert module_blocks_have_complete_content([], None) is False
    empty_one = _blocks_with_content(2, empty_at=1)
    assert module_blocks_have_complete_content(empty_one, None) is False


def test_module_blocks_have_complete_content_skips_lesson_video_rows():
    """Library list + course detail must not treat empty lesson_video as a missing read."""
    flow = [
        "intro",
        "lesson_video",
        "read",
        "quiz",
        "complete",
    ]
    blocks = [
        SimpleNamespace(order_index=0, block_type="intro", content={"body": "Hi"}),
        SimpleNamespace(order_index=1, block_type="lesson_video", content={}),
        SimpleNamespace(
            order_index=2,
            block_type="read",
            content={
                "moments": [{"text": "x"}],
                "postReadCheck": {"version": 1, "items": _minimal_checkpoint_items(3)},
            },
        ),
        SimpleNamespace(order_index=3, block_type="quiz", content={"question": "q"}),
        SimpleNamespace(order_index=4, block_type="complete", content={"body": "done"}),
    ]
    assert module_blocks_have_complete_content(blocks, flow) is True

    blocks[2] = SimpleNamespace(order_index=2, block_type="read", content={})
    assert module_blocks_have_complete_content(blocks, flow) is False


def test_module_has_complete_content_accepts_one_based_order_index():
    """ContentGenerator._write_module_to_db uses enumerate(..., start=1)."""
    flow = [
        "intro",
        "read",
        "knowledge_check",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    module = SimpleNamespace(id=uuid4(), block_flow=flow, status="draft")
    db = MagicMock()
    blocks = []
    for i, bt in enumerate(flow):
        content: dict = {"title": bt, "body": f"Content for {bt}"}
        if bt == "read":
            content["postReadCheck"] = {"version": 1, "items": _minimal_checkpoint_items(3)}
        if bt == "knowledge_check":
            content = {
                "version": 1,
                "title": "Knowledge check",
                "items": _minimal_checkpoint_items(5),
            }
        blocks.append(
            SimpleNamespace(order_index=i + 1, block_type=bt, content=content),
        )
    db.query.return_value.filter.return_value.all.return_value = blocks
    assert module_has_complete_content(db, module) is True


def test_module_blocks_reject_placeholder_knowledge_check():
    from app.features.hatch_courses.pre_assessment_session_generation import (
        build_placeholder_pre_assessment_session,
    )

    flow = ["intro", "read", "knowledge_check", "complete"]
    read_content = {
        "moments": [{"text": "Lesson body"}],
        "postReadCheck": {"version": 1, "items": _minimal_checkpoint_items(3)},
    }
    blocks = [
        SimpleNamespace(order_index=1, block_type="intro", content={"body": "Hi"}),
        SimpleNamespace(order_index=2, block_type="read", content=read_content),
        SimpleNamespace(
            order_index=3,
            block_type="knowledge_check",
            content=build_placeholder_pre_assessment_session(),
        ),
        SimpleNamespace(order_index=4, block_type="complete", content={"body": "Done"}),
    ]
    assert module_blocks_have_complete_content(blocks, flow) is False


def test_module_blocks_reject_placeholder_post_read_check():
    from app.features.hatch_courses.post_read_check_generation import (
        build_placeholder_post_read_check,
    )

    flow = ["intro", "read", "complete"]
    blocks = [
        SimpleNamespace(order_index=1, block_type="intro", content={"body": "Hi"}),
        SimpleNamespace(
            order_index=2,
            block_type="read",
            content={
                "moments": [{"text": "Body"}],
                "postReadCheck": build_placeholder_post_read_check(),
            },
        ),
        SimpleNamespace(order_index=3, block_type="complete", content={"body": "Done"}),
    ]
    assert module_blocks_have_complete_content(blocks, flow) is False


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
