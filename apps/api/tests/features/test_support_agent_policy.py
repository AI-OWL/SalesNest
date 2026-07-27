"""Unit tests for support agent policy + intent (no DB)."""

from app.features.support_agent.intent import detect_intent, suggest_priority
from app.features.support_agent.policy import can_use_pack, normalize_role
from app.features.support_agent.product_knowledge import retrieve_help


def test_normalize_role_maps_manager_to_admin():
    assert normalize_role("manager") == "admin"
    assert normalize_role("salesrep") == "salesrep"
    assert normalize_role("rep") == "salesrep"


def test_salesrep_cannot_use_admin_dna_pack():
    assert can_use_pack("salesrep", "company_dna_full") is False
    assert can_use_pack("salesrep", "company_dna_public") is True
    assert can_use_pack("admin", "org_team_summary") is True
    assert can_use_pack("admin", "org_rep_progress") is True
    assert can_use_pack("admin", "org_billing") is True
    assert can_use_pack("salesrep", "org_rep_progress") is False
    assert can_use_pack("salesrep", "org_billing") is False


def test_intent_ticket_and_priority():
    assert detect_intent("please create a ticket for this bug") == "ticket"
    assert suggest_priority("voice call failed and cannot assign") == "P1"
    assert suggest_priority("site is down cannot login") == "P0"


def test_help_retrieval_respects_audience():
    admin_hits = retrieve_help("how do I invite a teammate", "admin")
    assert any(a.id == "invite-team" for a in admin_hits)
    rep_hits = retrieve_help("how do I invite a teammate", "salesrep")
    assert all(a.id != "invite-team" for a in rep_hits)
