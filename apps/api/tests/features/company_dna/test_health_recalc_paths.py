"""Health score recalculation after DNA write paths."""

import re
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from app.features.company_dna.crm_intelligence import apply_crm_fields_to_company_dna
from app.features.company_dna.schemas import CompanyDnaWire, HealthScores, IcpProfile
from app.features.company_dna.service import (
    HEALTH_SCORE_WEIGHTS,
    _wire_with_profile_display_dna,
    recalculate_health_scores,
)

_DNA_GUIDANCE_TS = (
    Path(__file__).resolve().parents[5]
    / "frontend"
    / "src"
    / "lib"
    / "companyDna"
    / "dnaGuidance.ts"
)


def _dna(**kwargs):
    base = dict(
        company_name="Acme",
        industry="SaaS",
        product_description="",
        company_description="",
        company_one_pager="",
        pricing_context="",
        value_propositions=[],
        objections_profile=[],
        competitors_profile=[],
        icp_profile={},
        source_files=[],
        deal_size_avg=None,
        sales_cycle_days=None,
        winning_patterns="",
        ai_generated_objections=[],
        health_scores={},
        updated_at=None,
    )
    base.update(kwargs)
    return SimpleNamespace(**base)


def test_recalculate_rewards_doc_and_objections():
    before = recalculate_health_scores(_dna())
    after = recalculate_health_scores(
        _dna(
            product_description="We sell fleet visibility software for mid-market logistics.",
            source_files=[{"id": "1", "type": "pdf", "source": "upload", "name": "deck.pdf"}],
            objections_profile=[{"text": "Too expensive"}, {"text": "Need SSO"}],
            pricing_context="ACV $24k–$60k",
            icp_profile={
                "description": "Ops leaders at 200–2000 employee logistics firms",
                "buyer_role": "VP Operations",
                "pain_points": ["visibility gaps", "manual reporting"],
            },
        )
    )
    assert after["overall"] > before["overall"]
    assert after["product"] > before["product"]
    assert after["objections"] > 0
    assert after["pricing"] == 100
    assert after["icp"] > 0


def test_crm_apply_recalculates_health_and_fills_pricing():
    dna = _dna(company_name="Acme Freight", industry="Logistics")
    apply_crm_fields_to_company_dna(
        dna,
        cfg=None,
        crm_fields={
            "crm_provider": "hubspot",
            "crm_objections": ["Budget freeze", "Incumbent vendor"],
            "competitor_mentions": ["RivalCo"],
            "avg_deal_size": 42000,
            "avg_sales_cycle_days": 45,
            "win_rate": 0.32,
            "crm_buyer_language": ["need ROI in Q1"],
        },
    )
    assert isinstance(dna.health_scores, dict)
    assert dna.health_scores.get("overall", 0) > 0
    assert dna.health_scores.get("objections", 0) > 0
    assert dna.health_scores.get("pricing", 0) == 100
    assert "42000" in (dna.pricing_context or "").replace(",", "") or "42,000" in (
        dna.pricing_context or ""
    )
    assert any(
        isinstance(x, dict) and str(x.get("source") or "").lower() == "hubspot"
        for x in (dna.source_files or [])
    )


def test_wire_does_not_floor_overall_to_stale_display_pct():
    wire = CompanyDnaWire(
        id=__import__("uuid").uuid4(),
        workspace_id=__import__("uuid").uuid4(),
        company_name="Acme",
        health_scores=HealthScores(
            overall=64, product=50, objections=70, competitors=40, icp=60, pricing=100
        ),
        icp=IcpProfile(),
        last_updated_at=__import__("datetime").datetime.now(__import__("datetime").timezone.utc),
        created_at=__import__("datetime").datetime.now(__import__("datetime").timezone.utc),
    )
    db = MagicMock()
    # Pretend onboarding display_dna_pct is higher than live health.
    profile = SimpleNamespace(
        onboarding_data={"display_dna_pct": 81},
        updated_at=None,
    )
    q = MagicMock()
    q.filter.return_value.order_by.return_value.first.return_value = profile
    db.query.return_value = q

    out = _wire_with_profile_display_dna(wire, db, wire.workspace_id)
    # Must expose live recalculated overall — not the stale 81% floor.
    assert out.health_scores.overall == 64


def _rich_dna():
    return _dna(
        product_description="Fleet visibility software for mid-market logistics.",
        source_files=[
            {"id": "1", "type": "url", "source": "web", "name": "acme.com"},
            {"id": "2", "type": "pdf", "source": "upload", "name": "deck.pdf"},
        ],
        objections_profile=[{"text": "Too expensive"}, {"text": "Need SSO"}],
        competitors_profile=[{"name": "RivalCo", "our_differentiator": "Real-time GPS"}],
        pricing_context="ACV $24k–$60k",
        icp_profile={"description": "Ops leaders", "buyer_role": "VP Ops", "pain_points": ["a"]},
    )


def test_weights_sum_to_one():
    assert sum(HEALTH_SCORE_WEIGHTS.values()) == pytest.approx(1.0)


def test_overall_is_weighted_sum_of_pillars_and_deterministic():
    first = recalculate_health_scores(_rich_dna())
    for _ in range(5):
        assert recalculate_health_scores(_rich_dna()) == first
    expected = round(sum(first[k] * w for k, w in HEALTH_SCORE_WEIGHTS.items()))
    assert first["overall"] == expected


def test_frontend_pillar_weights_match_backend():
    if not _DNA_GUIDANCE_TS.exists():
        pytest.skip("frontend source not present")
    src = _DNA_GUIDANCE_TS.read_text(encoding="utf-8")
    block = re.search(r"DNA_PILLAR_WEIGHT_PCT[^{]*\{([^}]*)\}", src)
    assert block, "DNA_PILLAR_WEIGHT_PCT not found in dnaGuidance.ts"
    frontend = {k: int(v) for k, v in re.findall(r"(\w+):\s*(\d+)", block.group(1))}
    backend = {k: round(w * 100) for k, w in HEALTH_SCORE_WEIGHTS.items()}
    assert frontend == backend
