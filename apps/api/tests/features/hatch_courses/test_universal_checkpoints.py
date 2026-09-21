"""Universal checkpoint payload validation + doc quick default flows."""

from app.features.hatch_courses.ai_content_generator import (
    _checkpoint_payload_valid,
    _get_placeholder,
)
from app.features.hatch_courses.block_registry import get_block_prompt
from app.features.hatch_courses.course_manifest import VALID_BLOCK_TYPES
from app.features.hatch_courses.document_module_generator import (
    CHECKPOINT_E2E_TYPES,
    _default_block_flow,
    _validate_block_flow,
)

CHECKPOINT_TYPES = [
    "checkpoint_fill_blank",
    "checkpoint_traffic_light",
    "checkpoint_predict_reveal",
    "checkpoint_tune_the_line",
    "checkpoint_build_response",
    "checkpoint_circle_category",
    "checkpoint_rank_priority",
    "checkpoint_mcq",
    "checkpoint_true_false",
    "checkpoint_type_answer",
]


def test_all_checkpoint_types_in_manifest_and_registry():
    for bt in CHECKPOINT_TYPES:
        assert bt in VALID_BLOCK_TYPES
        assert bt in CHECKPOINT_E2E_TYPES
        entry = get_block_prompt(bt)
        assert entry.get("content_schema")
        assert entry.get("example")
        assert entry.get("generation_guidelines")


def test_fill_blank_and_predict_validation():
    assert _checkpoint_payload_valid(
        "checkpoint_fill_blank",
        {
            "sentence": "Start by ___ first.",
            "options": ["naming the concern", "discounting"],
            "correct": "naming the concern",
        },
    )
    assert not _checkpoint_payload_valid(
        "checkpoint_fill_blank",
        {
            "sentence": "Start by ___ first.",
            "options": ["naming the concern", "discounting"],
            "correct": "not in options",
        },
    )
    assert _checkpoint_payload_valid(
        "checkpoint_predict_reveal",
        {
            "question": "What happens next?",
            "options": ["A", "B"],
            "correctIndex": 0,
            "reveal": "Because value clarity beats a rush to discount.",
        },
    )
    assert not _checkpoint_payload_valid(
        "checkpoint_predict_reveal",
        {
            "question": "What happens next?",
            "options": ["A"],
            "correctIndex": 0,
            "reveal": "x",
        },
    )


def test_placeholders_match_schema():
    for bt in CHECKPOINT_TYPES:
        ph = _get_placeholder(bt, "Price objections")
        assert _checkpoint_payload_valid(bt, ph), bt


def test_default_doc_flow_has_no_auto_checkpoints():
    """Feature 1: default flows no longer interleave mid-module checkpoint_* screens."""
    flow = _default_block_flow(8)
    assert not any(str(t).startswith("checkpoint_") for t in flow)
    assert _validate_block_flow(flow)
    assert flow[0] == "intro"
    assert flow[-3:] == [
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]


def test_validate_rejects_unknown_block_type():
    flow = [
        "intro",
        "read",
        "checkpoint_not_a_real_type",
        "quiz",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    assert not _validate_block_flow(flow)


def test_validate_rejects_checkpoint_without_read_or_quiz_predecessor():
    flow = [
        "intro",
        "checkpoint_fill_blank",
        "read",
        "quiz",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    assert not _validate_block_flow(flow)


def test_batch_two_checkpoint_validation():
    assert _checkpoint_payload_valid(
        "checkpoint_traffic_light",
        {
            "greenLabel": "Keep",
            "yellowLabel": "Probe",
            "redLabel": "Drop",
            "items": [
                {"id": "a", "text": "Ask who owns the delay", "zone": "green"},
                {"id": "b", "text": "Offer a discount", "zone": "yellow"},
                {"id": "c", "text": "Open with a dashboard demo", "zone": "red"},
            ],
        },
    )
    assert _checkpoint_payload_valid(
        "checkpoint_build_response",
        {
            "chips": [
                "I hear the late containers hurt changeovers.",
                "Who gets paged when a vessel slips?",
                "If we catch that earlier, what changes on the floor?",
            ],
        },
    )
    assert _checkpoint_payload_valid(
        "checkpoint_rank_priority",
        {
            "items": [
                {"id": "1", "text": "Map the current handoffs"},
                {"id": "2", "text": "Name the bottleneck owner"},
                {"id": "3", "text": "Quantify delay cost"},
                {"id": "4", "text": "Introduce HarborFlow alerts"},
            ],
        },
    )


def test_final_two_checkpoint_validation():
    assert _checkpoint_payload_valid(
        "checkpoint_tune_the_line",
        {
            "leftLabel": "Too soft",
            "rightLabel": "Too pushy",
            "variants": [
                "No worries — whenever works.",
                "I hear you — when would a short next step make sense?",
                "Let's lock a follow-up this week.",
                "Decide by Friday or we walk.",
            ],
            "correctMin": 35,
            "correctMax": 60,
        },
    )
    assert not _checkpoint_payload_valid(
        "checkpoint_tune_the_line",
        {
            "leftLabel": "Too soft",
            "rightLabel": "Too pushy",
            "variants": ["only one"],
            "correctMin": 35,
            "correctMax": 60,
        },
    )
    assert _checkpoint_payload_valid(
        "checkpoint_circle_category",
        {
            "buyerLine": "We're happy with what we have — maybe next quarter.",
            "categories": ["Timing / status quo", "Budget", "Authority", "Need unclear"],
            "correct": "Timing / status quo",
        },
    )
    assert not _checkpoint_payload_valid(
        "checkpoint_circle_category",
        {
            "buyerLine": "We're happy with what we have.",
            "categories": ["Timing / status quo", "Budget", "Authority"],
            "correct": "Not a category",
        },
    )


def test_stage4_mcq_true_false_type_answer_validation():
    assert _checkpoint_payload_valid(
        "checkpoint_mcq",
        {
            "question": "What comes first in a strong open?",
            "options": ["Relevance", "ROI dump", "Feature list", "Discount"],
            "correct": "Relevance",
        },
    )
    assert not _checkpoint_payload_valid(
        "checkpoint_mcq",
        {
            "question": "What comes first?",
            "options": ["A", "B"],  # need 3-4
            "correct": "A",
        },
    )
    assert _checkpoint_payload_valid(
        "checkpoint_true_false",
        {
            "statement": "Lead with logos before naming friction.",
            "correct": False,
        },
    )
    assert _checkpoint_payload_valid(
        "checkpoint_true_false",
        {
            "statement": "Lead with logos before naming friction.",
            "correct": "false",
        },
    )
    assert not _checkpoint_payload_valid(
        "checkpoint_true_false",
        {"statement": "", "correct": True},
    )
    assert _checkpoint_payload_valid(
        "checkpoint_type_answer",
        {
            "prompt": "What comes before proof?",
            "acceptedAnswers": ["buyer relevance", "relevance"],
            "keywords": ["relevance"],
            "maxLen": 80,
        },
    )
    assert not _checkpoint_payload_valid(
        "checkpoint_type_answer",
        {"prompt": "What comes before proof?", "acceptedAnswers": []},
    )


def test_all_seven_flow_interleaved_still_validates_when_manually_authored():
    """Legacy mid-module checkpoint_* screens remain valid if already in a flow."""
    flow = [
        "intro",
        "read",
        "checkpoint_fill_blank",
        "quiz",
        "checkpoint_predict_reveal",
        "read",
        "checkpoint_traffic_light",
        "quiz",
        "checkpoint_rank_priority",
        "read",
        "checkpoint_build_response",
        "quiz",
        "checkpoint_tune_the_line",
        "read",
        "checkpoint_circle_category",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    assert _validate_block_flow(flow)
    cps = [t for t in flow if t.startswith("checkpoint_")]
    assert len(cps) == 7
    assert len(set(cps)) == 7


def test_new_hire_default_flows_do_not_auto_insert_checkpoints():
    """Feature 1: ensure_checkpoints is a no-op; new-hire defaults have no mid-module cps."""
    from app.features.hatch_courses.new_hire_course import (
        ensure_checkpoints_in_content_types,
        new_hire_static_course_template,
    )

    template = new_hire_static_course_template()
    for mod in template["modules"]:
        flow = mod["content_types"]
        cps = [t for t in flow if t.startswith("checkpoint_")]
        assert not cps, mod["title"]

    bare = [
        "intro",
        "read",
        "quiz",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    fixed = ensure_checkpoints_in_content_types(bare)
    assert fixed == bare
    assert not any(t.startswith("checkpoint_") for t in fixed)

