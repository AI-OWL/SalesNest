"""Custom add-module structure planning and condensed sibling course context."""

from types import SimpleNamespace
from typing import List, Optional
from uuid import uuid4

from app.features.hatch_courses.course_pedagogy import (
    CUSTOM_ADD_MODULE_BLOCK_FLOW,
    pick_module_activity,
)
from app.features.hatch_courses.custom_module_plan import (
    MAX_COURSE_CONTEXT_CHARS,
    build_course_prior_material,
    description_excludes_teaching,
    description_is_review_or_test,
    plan_custom_module_structure,
)

REVIEW_DESC = (
    "create a module with different tests and activities to test reps on "
    "what they've learned in this course"
)
PRICING_DESC = "teach reps how to handle pricing objections"
READINESS_CHECK_DESC = (
    "This module should ONLY contain tests to assess what reps learned in this course. "
    "Do not teach new content — no lessons, no examples, just quizzes on prior modules."
)


def _mod(title: str, desc: str, questions: Optional[List[str]] = None):
    quiz = {
        "questions": [{"question": q} for q in (questions or [])],
    }
    return SimpleNamespace(
        id=uuid4(),
        title=title,
        description=desc,
        content_blocks=[
            SimpleNamespace(
                block_type="read",
                title=f"{title} read",
                content={"moments": [{"kind": "point", "text": desc}]},
            ),
            SimpleNamespace(block_type="quiz", title="Quiz", content=quiz),
        ],
    )


def _five_module_prior():
    return build_course_prior_material(
        "Acme Ramp",
        [
            _mod("Discovery", "Open questions that surface pain before the pitch."),
            _mod("Your Pitch", "30-second value open that invites dialogue."),
            _mod("Objection Handling", "Late-stage price stall without discounting."),
            _mod("Follow Up", "Same-day follow-up after discovery."),
            _mod("ICP", "Ideal customer profile signals."),
        ],
    )


def test_pick_activity_uses_description_not_just_title():
    assert (
        pick_module_activity("Module 4", "handle pricing objections")
        == "activity_objection_autopsy"
    )
    assert pick_module_activity("Pricing pushback", "") == "activity_objection_autopsy"


def test_review_request_is_detected():
    assert description_is_review_or_test("Course check", REVIEW_DESC) is True
    assert description_is_review_or_test("Pricing", PRICING_DESC) is False


def test_teaching_excluded_is_detected_for_readiness_check():
    assert description_excludes_teaching("Readiness Check", READINESS_CHECK_DESC) is True
    # Normal review (tests + activities, may still include brief Learn framing)
    assert description_excludes_teaching("Course check", REVIEW_DESC) is False
    assert description_excludes_teaching("Pricing", PRICING_DESC) is False


def test_review_structure_differs_from_default_and_uses_sibling_topics():
    prior = build_course_prior_material(
        "Acme Ramp",
        [
            _mod("Discovery", "Open questions that surface pain before the pitch."),
            _mod("Your Pitch", "30-second value open that invites dialogue."),
            _mod("Objection Handling", "Late-stage price stall without discounting."),
        ],
    )
    planned = plan_custom_module_structure(
        title="Course check",
        description=REVIEW_DESC,
        prior=prior,
    )
    assert planned.used_fallback is False
    assert planned.block_flow != list(CUSTOM_ADD_MODULE_BLOCK_FLOW)
    assert planned.block_flow.count("quiz") >= 2
    assert any(b.startswith("activity_") for b in planned.block_flow)
    assert (
        planned.block_flow.count("activity_so_what")
        + sum(1 for b in planned.block_flow if b.startswith("activity_"))
        >= 2
    )
    # Brief Learn framing is still allowed when admin did not exclude teaching.
    assert "read" in planned.block_flow
    joined = " ".join(planned.preview_lines)
    assert "Discovery" in joined or "Pitch" in joined or "Objection" in joined


def test_readiness_check_tests_only_excludes_learn_and_example():
    """Reproduction: Readiness Check with explicit tests-only / no teaching."""
    prior = _five_module_prior()
    planned = plan_custom_module_structure(
        title="Readiness Check",
        description=READINESS_CHECK_DESC,
        prior=prior,
    )
    assert planned.used_fallback is False
    assert "read" not in planned.block_flow
    assert not any(b.startswith("read") for b in planned.block_flow)
    assert "intro" in planned.block_flow  # minimal framing kept by default
    assert planned.block_flow.count("quiz") >= 2
    assert not any(b.startswith("activity_") for b in planned.block_flow)
    assert planned.block_flow[0] == "intro"
    # No Learn between intro and first quiz
    first_quiz = planned.block_flow.index("quiz")
    assert planned.block_flow[1:first_quiz] == []
    assert "Assessment-only" in planned.rationale or "no new Learn" in planned.rationale


def test_assessment_only_can_skip_intro_when_asked():
    prior = _five_module_prior()
    planned = plan_custom_module_structure(
        title="Readiness Check",
        description=READINESS_CHECK_DESC + " Skip intro — go straight into the quizzes.",
        prior=prior,
    )
    assert "intro" not in planned.block_flow
    assert "read" not in planned.block_flow
    assert planned.block_flow[0] == "quiz"


def test_pricing_teaching_uses_objection_activity_and_avoids_default_so_what_shell():
    prior = build_course_prior_material(
        "Acme Ramp",
        [
            _mod("Discovery", "MEDDIC questions for economic buyer."),
            _mod("Your Pitch", "Lead with outcome, not features."),
        ],
    )
    planned = plan_custom_module_structure(
        title="Pricing without discounting",
        description=PRICING_DESC,
        prior=prior,
    )
    assert planned.used_fallback is False
    assert planned.block_flow != list(CUSTOM_ADD_MODULE_BLOCK_FLOW)
    assert "activity_objection_autopsy" in planned.block_flow
    assert planned.block_flow.count("read") >= 2
    assert "read_pitch_examples" in planned.block_flow or planned.block_flow.count("read") >= 2
    assert "knowledge_check" in planned.block_flow
    assert "Discovery" in planned.rationale or "Pitch" in planned.rationale


def test_short_description_falls_back_to_default_shell():
    planned = plan_custom_module_structure(title="Skills", description="ok")
    assert planned.used_fallback is True
    assert planned.block_flow == list(CUSTOM_ADD_MODULE_BLOCK_FLOW)


def test_ten_siblings_stay_under_course_context_cap():
    mods = [
        _mod(f"Module {i}", f"Learning point about skill number {i} " + ("x" * 200))
        for i in range(10)
    ]
    prior = build_course_prior_material("Long course", mods)
    assert prior.sibling_count == 10
    assert prior.char_count <= MAX_COURSE_CONTEXT_CHARS
    assert "Module 0" in prior.text
    # ~420 chars × 10 + header is clipped to the cap
    assert prior.char_count > 2000
