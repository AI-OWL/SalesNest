"""New-hire typed examples gate: audit all, block pilot modules only."""

from app.features.hatch_courses.examples_block_gate import (
    examples_payload_is_real,
    record_new_hire_examples_gate_issue,
    should_audit_new_hire_typed_examples,
    should_block_new_hire_typed_examples,
)
from app.features.hatch_courses.new_hire_course import NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS


def _meta(order: int) -> dict:
    return {"library_audience": "new_hire", "new_hire_module_order": order}


def test_pilot_orders_block_non_pilot_audit_only():
    assert should_audit_new_hire_typed_examples(_meta(4))
    assert not should_block_new_hire_typed_examples(_meta(4))
    assert should_audit_new_hire_typed_examples(_meta(3))
    assert not should_block_new_hire_typed_examples(_meta(3))
    for order in NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS:
        assert should_block_new_hire_typed_examples(_meta(order))


def test_thin_examples_pitch_and_icp_do_not_mark_plan_failed():
    thin = {"cards": [{"goodResponse": "Hi", "badResponse": "Hello"}]}
    assert not examples_payload_is_real("read_pitch_examples", thin)
    assert not examples_payload_is_real("read_icp_examples", thin)

    for order, title in ((4, "Your Pitch"), (3, "Understanding Your ICP")):
        failures: list[str] = []
        fail_ids: set[str] = set()
        plan_id = f"plan-{order}"
        record_new_hire_examples_gate_issue(
            _meta(order),
            f"{title!r} (read_*_examples): examples missing good/bad pairs with why",
            plan_id=plan_id,
            failures=failures,
            fail_plan_ids=fail_ids,
        )
        assert plan_id not in fail_ids
        assert failures == []


def test_thin_examples_discovery_pilot_blocks():
    failures: list[str] = []
    fail_ids: set[str] = set()
    plan_id = "plan-discovery"
    record_new_hire_examples_gate_issue(
        _meta(5),
        "Discovery (read_discovery_examples): thin",
        plan_id=plan_id,
        failures=failures,
        fail_plan_ids=fail_ids,
    )
    assert plan_id in fail_ids
    assert len(failures) == 1
