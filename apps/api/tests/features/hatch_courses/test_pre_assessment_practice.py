"""Tests for pre-assessment practice insertion + trailing detection."""

from __future__ import annotations

from app.features.hatch_courses.course_pedagogy import (
    ensure_pre_assessment_practice,
    has_trailing_pre_assessment_practice,
    pick_module_activity,
    trailing_knowledge_check_quiz_index,
)
from app.features.hatch_courses.pre_assessment_knowledge_check import (
    BACKFILL_SKIP_NO_CONTENT,
    BACKFILL_TARGET,
    classify_pre_assessment_backfill_target,
)


def test_ensure_inserts_knowledge_check_before_assessment():
    flow = ["intro", "read", "module_assessment", "module_assessment_report", "complete"]
    assert ensure_pre_assessment_practice(flow) == [
        "intro",
        "read",
        "knowledge_check",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]


def test_ensure_noop_when_knowledge_check_already_trailing():
    flow = [
        "intro",
        "read",
        "knowledge_check",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    assert ensure_pre_assessment_practice(flow) == flow


def test_ensure_noop_when_quiz_already_trailing():
    flow = [
        "intro",
        "read",
        "quiz",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    assert ensure_pre_assessment_practice(flow) == flow


def test_ensure_noop_when_two_legacy_activities_trailing():
    """Legacy activity_* pairs still satisfy the check; we don't insert a new slot."""
    flow = [
        "intro",
        "read",
        "activity_so_what",
        "activity_pitch_judge",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    assert ensure_pre_assessment_practice(flow) == flow


def test_has_trailing_recognizes_knowledge_check_quiz_and_legacy_activities():
    assert has_trailing_pre_assessment_practice(
        ["read", "knowledge_check", "module_assessment", "complete"]
    )
    assert has_trailing_pre_assessment_practice(["read", "quiz", "module_assessment", "complete"])
    assert has_trailing_pre_assessment_practice(
        ["read", "inline_quiz", "module_assessment", "complete"]
    )
    assert has_trailing_pre_assessment_practice(
        ["read", "activity_a", "activity_b", "module_assessment"]
    )
    assert not has_trailing_pre_assessment_practice(
        ["read", "activity_so_what", "module_assessment"]
    )
    assert not has_trailing_pre_assessment_practice(["read", "module_assessment"])


def test_trailing_knowledge_check_prefers_knowledge_check_over_quiz():
    flow = [
        "intro",
        "read",
        "quiz",
        "knowledge_check",
        "module_assessment",
        "complete",
    ]
    assert trailing_knowledge_check_quiz_index(flow) == 3


def test_trailing_knowledge_check_quiz_index_ignores_mid_module_quiz():
    flow = [
        "intro",
        "read",
        "quiz",  # mid-module
        "read",
        "activity_so_what",
        "quiz",  # trailing knowledge check
        "module_assessment",
        "complete",
    ]
    assert trailing_knowledge_check_quiz_index(flow) == 5
    assert (
        trailing_knowledge_check_quiz_index(
            ["intro", "read", "activity_a", "activity_b", "module_assessment"]
        )
        is None
    )
    # quiz then activity before assessment — quiz is still the knowledge-check index
    assert (
        trailing_knowledge_check_quiz_index(
            ["intro", "read", "quiz", "activity_so_what", "module_assessment", "complete"]
        )
        == 2
    )


def test_pick_module_activity_unaffected_mid_module_heuristic():
    """pick_module_activity is mid-module only — not used for trailing pre-assessment."""
    assert pick_module_activity("Handling Objections") == "activity_objection_autopsy"
    assert pick_module_activity("Discovery Questions") == "activity_linkedin_autopsy"
    assert pick_module_activity("Pitch Practice") == "activity_pitch_judge"
    assert pick_module_activity("Generic Module") == "activity_so_what"


def test_classify_backfill_skips_shells_without_content_blocks():
    shell = classify_pre_assessment_backfill_target(
        block_flow=[
            "intro",
            "read",
            "module_assessment",
            "module_assessment_report",
            "complete",
        ],
        content_blocks=[],
    )
    assert shell["status"] == BACKFILL_SKIP_NO_CONTENT

    rich = classify_pre_assessment_backfill_target(
        block_flow=[
            "intro",
            "read",
            "module_assessment",
            "module_assessment_report",
            "complete",
        ],
        content_blocks=[
            {
                "block_type": "read",
                "order_index": 1,
                "title": "Closing",
                "content": {"body": "Close with TechCred funding clarity."},
            }
        ],
    )
    assert rich["status"] == BACKFILL_TARGET
    assert rich["taught_points_count"] >= 1
    assert rich["insertion_index"] is not None
