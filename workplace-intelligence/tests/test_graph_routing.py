"""LangGraph routing without LLM calls."""

from workplace_intel.agents.nodes.admin_review import route_after_admin
from workplace_intel.agents.nodes.triage import route_after_triage
from workplace_intel.agents.schemas import TriageAction


def test_triage_skip_routes_to_skip_node():
    state = {"triage": {"action": TriageAction.SKIP.value, "branch": "quiet_week"}}
    assert route_after_triage(state) == "skip"


def test_triage_continue_routes_to_pattern_miner():
    state = {"triage": {"action": TriageAction.CONTINUE.value, "branch": "active"}}
    assert route_after_triage(state) == "pattern_miner"


def test_admin_approve_routes_to_persist():
    assert route_after_admin({"admin_decision": "approved"}) == "persist"
    assert route_after_admin({"admin_decision": "modify"}) == "persist"


def test_admin_reject_routes_to_discard():
    assert route_after_admin({"admin_decision": "discard"}) == "discard"
    assert route_after_admin({"admin_decision": "rejected"}) == "discard"


def test_graph_has_expected_nodes():
    from workplace_intel.agents.graph import build_graph

    nodes = set(build_graph().nodes.keys())
    assert "practice_linker" in nodes
    assert "quality_check" in nodes
    assert "admin_review" in nodes
