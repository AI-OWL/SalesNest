"""Canonical custom-module block_flow (Driver's Ed sequence)."""

from __future__ import annotations

from app.features.hatch_courses.course_pedagogy import (
    CANONICAL_RECALL_BLOCK,
    CUSTOM_ADD_MODULE_BLOCK_FLOW,
    build_module_block_flow,
    ensure_canonical_custom_module_flow,
    find_examples_block_index,
    validate_canonical_custom_tail,
)
from app.features.hatch_courses.examples_block_gate import examples_payload_is_real


def test_build_module_block_flow_canonical_tail():
    flow = build_module_block_flow(2, module_title="Handling objections")
    validate_canonical_custom_tail(flow, "Handling objections")
    assert flow[0] == "intro"
    assert flow[-3:] == ["module_assessment", "module_assessment_report", "complete"]
    assert CANONICAL_RECALL_BLOCK in flow
    assert find_examples_block_index(flow) is not None
    assert "module_practice_call" in flow


def test_ensure_canonical_strips_checkpoints_and_enforces_examples():
    messy = [
        "intro",
        "read",
        "checkpoint_mcq",
        "read",
        "activity_so_what",
        "quiz",
        "module_assessment",
        "module_assessment_report",
        "complete",
    ]
    out = ensure_canonical_custom_module_flow(
        messy,
        module_title="Discovery",
        activity="activity_linkedin_autopsy",
    )
    assert "checkpoint_mcq" not in out
    validate_canonical_custom_tail(out, "Discovery")
    assert out.index("activity_so_what") < out.index(CANONICAL_RECALL_BLOCK)


def test_custom_add_module_shell_matches_builder():
    flow = build_module_block_flow(2, module_title="Pitch basics")
    assert len(flow) == len(CUSTOM_ADD_MODULE_BLOCK_FLOW)
    assert flow[3] == "read_pitch_examples"


def test_examples_payload_gate_accepts_cards():
    content = {
        "cards": [
            {
                "goodResponse": "Strong line",
                "badResponse": "Weak line",
                "goodWhyItems": ["Because it asks first"],
                "badWhyItems": ["Because it discounts"],
            }
        ]
    }
    assert examples_payload_is_real("read_pitch_examples", content)


def test_new_hire_order_index_flows_report_only():
    """Pilot modules use module_practice_call; other new-hire modules remain on legacy tail."""
    from app.features.hatch_courses.new_hire_course import (
        NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS,
        NEW_HIRE_MODULE_SPECS,
    )

    pilots = []
    legacy = []
    for spec in NEW_HIRE_MODULE_SPECS:
        flow = spec.get("default_content_types") or []
        order = spec.get("order_index")
        if order in NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS:
            assert "module_practice_call" in flow
            pilots.append(spec["title"])
            continue
        has_typed_examples = any(str(b).endswith("_examples") for b in flow)
        has_kc = "knowledge_check" in flow
        has_practice_intro = any(str(b).endswith("_practice_intro") for b in flow)
        if not (has_typed_examples and has_kc and has_practice_intro):
            legacy.append(spec.get("title"))
    assert len(pilots) == len(NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS)
    assert legacy, "expected non-pilot new-hire modules to differ from full canonical tail"
