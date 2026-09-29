"""DNA situation extraction, slot assignment, and near-duplicate checks."""

import logging
from datetime import datetime, timezone
from uuid import uuid4

from app.features.company_dna.schemas import (
    CompanyDnaWire,
    CompetitorItem,
    HealthScores,
    IcpProfile,
    ObjectionItem,
)
from app.features.playground.dna_focus import PlaygroundFocusArea
from app.features.playground.dna_situations import (
    CHIP_SCENARIO_WARN_LIMIT,
    AssignedSlot,
    DnaSituation,
    extract_situations_for_area,
    near_duplicate_situation_pairs,
    plan_slots_for_situations,
    truncate_at_sentence_boundary,
)
from app.features.playground.hub_subcategories import difficulty_for_motion_group
from app.features.playground.service import PlaygroundService


def _salesnest_wire() -> CompanyDnaWire:
    now = datetime.now(timezone.utc)
    icp_desc = """
SalesNest Ideal Customer Profile (ICP)

Target Buyers & Users: VPs of Sales, Sales Enablement Managers, and RevOps Directors.

The primary buyer persona is split into two distinct roles:

* **The Economic Buyer (The Champion):** **VP of Sales or Chief Revenue Officer (CRO).** They hold the budget. Motivation is ROI: reducing ramp-up time.
* **The Operational Buyer (The End-User):** **Sales Enablement Manager or Director of Enablement.** They configure Hatch. Motivation is eliminating manual training manuals.

* **The Technical Evaluator (RevOps Director):** CRM integrations and analytics sync.
* **The Security & Compliance Officer (IT Director):** data privacy and encryption.
* **The Financial Approver (CFO / Procurement):** contract and total cost of ownership.
"""
    return CompanyDnaWire.model_validate(
        {
            "id": uuid4(),
            "workspace_id": uuid4(),
            "company_name": "SalesNest",
            "last_updated_at": now,
            "created_at": now,
            "health_scores": HealthScores(),
            "industry": "B2B SaaS",
            "icp": IcpProfile(
                description=icp_desc,
                buyer_role=icp_desc[:400],
                pain_points=[
                    "B2B enterprise buying committees are typically driven to SalesNest by three core operational pain points:",
                    "Unacceptable Time-to-Ramp: New sales hires take months to become productive.",
                    "Pipeline Subsidizing Practice: New reps practice pitches on live high-value prospects.",
                    "Manual Enablement Bloat: Enablement spends dozens of hours building manuals.",
                    "Disconnected Training Systems: Training tools do not map to CRM metrics.",
                ],
                goals=[
                    "B2B enterprise buyers typically move from just exploring SalesNest to pulling the trigger immediately when one of the following operational catalysts occurs:",
                    "### 1. Scaling the Sales Team (Cohort Hiring)",
                    "The Trigger: The company plans a massive influx of new SDR or AE hires.",
                    "Why it drives action: Manual onboarding cannot scale.",
                    "### 2. Strategic Pivots or Product Launches",
                    "The Trigger: The company introduces a brand-new product line.",
                    "### 3. Missing Revenue or Pipeline Targets",
                    "The Trigger: The company missed pipeline goals last quarter.",
                    "### 4. Enablement Turnovers or Restructuring",
                    "The Trigger: A new VP of Sales is hired to turn the department around.",
                ],
            ),
            "objections": [
                ObjectionItem(
                    text="When pitching, pushback typically falls into these three areas:"
                ),
                ObjectionItem(text='"We already do peer-to-peer roleplay."'),
                ObjectionItem(
                    text="The underlying concern: peers cannot simulate executive-level pushback."
                ),
                ObjectionItem(text='"We don\'t have the budget this quarter."'),
                ObjectionItem(text="The underlying concern: CROs are defensive of budget."),
                ObjectionItem(text='"Implementation will take too much time."'),
                ObjectionItem(text="$200/month/user cost right now"),
            ],
            "competitors": [
                CompetitorItem(name="Second Nature AI"),
                CompetitorItem(name="Hyperbound"),
            ],
        }
    )


def test_extract_icp_role_covers_buyers_committee_pains_triggers():
    wire = _salesnest_wire()
    area = PlaygroundFocusArea(id="icp-role", label="Buyer ICP", needles=["buyer"])
    sits = extract_situations_for_area(wire, area)
    kinds = {s.kind for s in sits}
    assert "buyer" in kinds
    assert "committee" in kinds
    assert "pain" in kinds
    assert "trigger" in kinds
    blob = " ".join(s.title + " " + s.summary for s in sits).lower()
    assert "economic" in blob or "vp of sales" in blob or "cro" in blob
    assert "enablement" in blob
    assert "revops" in blob or "technical evaluator" in blob
    assert "cfo" in blob or "procurement" in blob or "financial" in blob
    assert any("ramp" in s.summary.lower() for s in sits if s.kind == "pain")
    assert any("cohort" in (s.title + s.summary).lower() for s in sits if s.kind == "trigger")
    assert len(sits) >= 13
    assert sum(1 for s in sits if s.kind == "trigger") >= 4


def test_extract_objections_skips_headers_keeps_distinct_pushback():
    wire = _salesnest_wire()
    area = PlaygroundFocusArea(id="objections", label="Objections", needles=["budget"])
    sits = extract_situations_for_area(wire, area)
    blob = " ".join(s.title + s.summary for s in sits).lower()
    assert "peer-to-peer" in blob
    assert "budget" in blob or "200" in blob
    assert "implementation" in blob
    assert not any("typically falls" in s.title.lower() for s in sits)


def test_plan_slots_covers_every_situation_at_all_difficulties():
    wire = _salesnest_wire()
    area = PlaygroundFocusArea(id="icp-role", label="Buyer ICP", needles=["buyer"])
    sits = extract_situations_for_area(wire, area)
    assigned = plan_slots_for_situations(sits, area_id="icp-role", hub_id="saas")
    assert len(assigned) == len(sits) * 3
    by_sit: dict[str, set[str]] = {}
    for slot in assigned:
        by_sit.setdefault(slot.situation.id, set()).add(slot.difficulty)
    assert set(by_sit) == {s.id for s in sits}
    assert all(d == {"easy", "medium", "hard"} for d in by_sit.values())
    assert [s.difficulty for s in assigned[: len(sits)]] == ["easy"] * len(sits)
    assert assigned[0].motion_primary == "discovery"
    assert assigned[len(sits)].motion_primary == "procurement"
    assert assigned[len(sits) * 2].motion_primary == "renewal"


def test_plan_slots_can_request_hard_only():
    wire = _salesnest_wire()
    area = PlaygroundFocusArea(id="pricing", label="Pricing", needles=["pricing"])
    sits = extract_situations_for_area(wire, area)
    assigned = plan_slots_for_situations(
        sits,
        area_id="pricing",
        hub_id="saas",
        difficulties=["hard"],
    )
    assert assigned
    assert all(slot.difficulty == "hard" for slot in assigned)
    assert len(assigned) == len(sits)


def test_plan_slots_objections_are_n_times_three():
    wire = _salesnest_wire()
    area = PlaygroundFocusArea(id="objections", label="Objections", needles=["budget"])
    sits = extract_situations_for_area(wire, area)
    assigned = plan_slots_for_situations(sits, area_id="objections", hub_id="saas")
    assert len(assigned) == len(sits) * 3
    assert all(s.difficulty in ("easy", "medium", "hard") for s in assigned)


def test_plan_slots_warns_when_chip_exceeds_limit(caplog):
    sits = [
        DnaSituation(
            id=f"s-{i}",
            kind="other",
            title=f"Sit {i} unique-token-{i}",
            summary=f"summary {i}",
        )
        for i in range(21)
    ]
    with caplog.at_level(logging.WARNING):
        assigned = plan_slots_for_situations(sits, area_id="icp-role", hub_id="saas")
    assert len(assigned) == 63
    assert 63 > CHIP_SCENARIO_WARN_LIMIT
    assert any("chip_scenario_volume_high" in r.message for r in caplog.records)


def test_saas_motion_difficulty_mapping():
    assert difficulty_for_motion_group(["discovery", "demo"], "saas") == "easy"
    assert difficulty_for_motion_group(["procurement", "contract"], "saas") == "medium"
    assert difficulty_for_motion_group(["renewal", "expansion"], "saas") == "hard"


def test_near_duplicate_ignores_persona_name_and_same_situation_id():
    a = {
        "name": "Alex Kim",
        "title": "CRO budget block",
        "description": "CRO blocked on $200/user this quarter",
        "objection_patterns": ["We don't have the budget this quarter", "$200/month/user"],
        "_situation_id": "obj-budget",
    }
    b = {
        "name": "Alex Kim",
        "title": "CRO budget block hard",
        "description": "CRO still blocked on $200/user this quarter with more pushback",
        "objection_patterns": ["We don't have the budget this quarter", "$200/month/user"],
        "_situation_id": "obj-budget",
    }
    c = {
        "name": "Jordan Lee",
        "title": "Enablement peer roleplay",
        "description": "Enablement manager says peer roleplay is enough",
        "objection_patterns": ["We already do peer-to-peer roleplay"],
        "_situation_id": "obj-p2p",
    }
    d = {
        "name": "Sam Park",
        "title": "Another budget CRO",
        "description": "CRO blocked on $200/user this quarter",
        "objection_patterns": ["We don't have the budget this quarter", "$200/month/user"],
        "_situation_id": "obj-budget-copy",
    }
    assert near_duplicate_situation_pairs([a, b, c]) == []
    flagged = near_duplicate_situation_pairs([a, c, d])
    assert flagged
    assert any({i, j} == {0, 2} for i, j, _ in flagged)


def test_truncate_at_sentence_boundary():
    text = (
        "First sentence is complete. Second sentence goes on and would be cut "
        "mid-word otherwise extra extra extra."
    )
    out = truncate_at_sentence_boundary(text, 40)
    assert out.endswith(".")
    assert "Second" not in out
    assert len(out) <= 40


def test_focus_prompt_includes_situation_and_difficulty_behavior():
    area = PlaygroundFocusArea(id="objections", label="Objections", needles=["budget"])
    slot = AssignedSlot(
        area_id="objections",
        motion_group=["discovery"],
        difficulty="easy",
        situation=DnaSituation(
            id="obj-p2p",
            kind="objection",
            title="Peer-to-peer roleplay",
            summary="We already do peer-to-peer roleplay",
            objection_seed="peer-to-peer",
        ),
        motion_primary="discovery",
    )
    svc = PlaygroundService()
    system, user = svc._focus_area_prompt(
        "COMPANY CONTEXT blob",
        "saas",
        area,
        "KNOWN OBJECTIONS: peer-to-peer",
        count=1,
        slot_briefs=[slot],
    )
    assert "Peer-to-peer roleplay" in system
    assert "easy" in system.lower()
    assert "BEHAVIOR" in system or "pushback" in system.lower()
    assert "discovery" in system
    assert "COMPANY CONTEXT blob" in user
