"""Unit tests for CRM field intelligence builders (no DB)."""

from app.features.hatch_admin.crm_field_intelligence import (
    _extract_objections,
    _gap_action,
    _match_scenario,
)


class _Dna:
    def __init__(self, profile=None, insights=None):
        self.objections_profile = profile
        self.ai_insights = insights or {}


def test_extract_from_objections_profile():
    dna = _Dna(
        profile=[
            {"text": "Budget freeze", "frequency": "very_common"},
            {"text": "Need to think", "frequency": "common"},
        ]
    )
    rows, source = _extract_objections(dna)
    assert source == "dna_profile"
    assert rows[0]["text"] == "Budget freeze"
    assert rows[0]["frequency"] == "very_common"


def test_extract_from_crm_enrichment_fallback():
    dna = _Dna(
        profile=[],
        insights={"crm_enrichment": {"crm_objections": ["Too expensive", "Bad timing"]}},
    )
    rows, source = _extract_objections(dna)
    assert source == "crm_enrichment"
    assert len(rows) == 2


def test_match_scenario_keywords():
    title = _match_scenario(
        "Budget freeze this quarter",
        [("Budget objection drill", "Practice handling budget freeze and cost pushback")],
    )
    assert title == "Budget objection drill"
    assert _match_scenario("xyzzy", [("Unrelated", "hello world")]) is None


def test_gap_action_copy():
    assert "Create" in _gap_action(text="Budget", scenario_exists=False, team_avg=None)
    assert "weak" in _gap_action(text="Budget", scenario_exists=True, team_avg=40).lower()
