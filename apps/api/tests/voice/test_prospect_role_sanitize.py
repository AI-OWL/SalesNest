"""Prospect-role sanitizer: voice bot stays customer/prospect, never sales-side."""

from __future__ import annotations

from dataclasses import replace

import pytest
from hatch.company_dna.lesson_generator import _heuristic_assessment as company_dna_assessment
from hatch.icp_understanding.lesson_generator import _heuristic_assessment as icp_assessment
from hatch.new_hire_bundles.shared import standard_assessment
from hatch.pitch.lesson_generator import _heuristic_assessment as pitch_assessment
from hatch.role_impact.lesson_generator import _heuristic_assessment as role_impact_assessment
from training_hub.data.real_estate_scenarios import ALL_SCENARIOS
from training_hub.services.scenario_prompt_builder import ScenarioSystemPromptBuilder

from app.features.training.voice_persona_bridge import (
    _apply_prospect_identity_from_session_metadata,
)
from app.prompts.loader import render_prompt
from app.voice.persona.prospect_role import DEFAULT_PROSPECT_ROLE, sanitize_prospect_role

_SALES_SIDE_TITLES = [
    "Sales manager",
    "regional sales manager",
    "Director of Sales",
    "VP of Sales",
    "vp OF sales",
    "VP Sales",
    "VP of Sales · Acme",
    "Head of Sales",
    "sales rep",
    "Sales Representative",
    "Account Executive",
    "AE",
    "SDR",
    "BDR",
    "BDC",
    "Account Manager",
    "Sales Engineer",
    "sales consultant",
    "Sales Lead",
    "Chief Revenue Officer",
    "CRO",
    "Internet Sales Manager",
    "F&I Manager",
    "F & I manager",
    "Service Advisor",
    "Dealership consultant",
    "Product Specialist",
]

_GOOD_TITLES = [
    "Curious buyer",
    "Fleet manager",
    "Director of Revenue Operations · Northwind",
    "Prospective customer",
    "Business decision-maker",
    "Buyer",
]

_ORGS = ("Acme SaaS", "Northwind Logistics", "Helix Auto")

_SALES_SIDE_NEEDLES = (
    "sales manager",
    "director of sales",
    "vp of sales",
    "vp sales",
    "head of sales",
    "sales rep",
    "account executive",
    "account manager",
    "sales engineer",
    "sales consultant",
    "sales lead",
    "chief revenue officer",
    "internet sales manager",
    "f&i manager",
)


def _identity_line(backstory: str) -> str:
    """Prefer the 'You are …' role hook over the structured prompt title."""
    text = backstory or ""
    for line in text.splitlines():
        stripped = line.strip()
        if stripped.lower().startswith("you are "):
            return stripped
    return text.split("\n", 1)[0]


def _assert_no_sales_side_role(role_or_identity: str) -> None:
    """Assert a role/identity line is not a sales-side title (not full prompt prose)."""
    lower = (role_or_identity or "").lower()
    assert "none" not in lower.split(), f"literal None leaked into role: {role_or_identity!r}"
    for needle in _SALES_SIDE_NEEDLES:
        assert needle not in lower, f"sales-side title leaked: {needle!r} in {role_or_identity!r}"


@pytest.mark.parametrize("title", _SALES_SIDE_TITLES)
def test_sanitize_rewrites_sales_side_titles(title: str):
    assert sanitize_prospect_role(title) == DEFAULT_PROSPECT_ROLE


def test_regional_sales_manager_caught_by_sales_managers_pattern():
    """Word-boundary \\bsales\\s+managers?\\b must match 'regional sales manager'."""
    assert sanitize_prospect_role("regional sales manager") == DEFAULT_PROSPECT_ROLE
    assert sanitize_prospect_role("Regional Sales Managers") == DEFAULT_PROSPECT_ROLE


@pytest.mark.parametrize("title", _GOOD_TITLES)
def test_sanitize_passes_buyer_titles(title: str):
    assert sanitize_prospect_role(title) == title


def test_sanitize_none_and_empty():
    assert sanitize_prospect_role(None) == ""
    assert sanitize_prospect_role("") == ""
    assert sanitize_prospect_role("   ") == ""


def test_sanitize_mixed_case_vp_of_sales():
    assert sanitize_prospect_role("vp OF sales") == DEFAULT_PROSPECT_ROLE


def test_apply_prospect_identity_sanitizes_role_into_backstory():
    persona_voice = {"name": "Alex", "role": "Assistant", "backstory": "old"}
    meta = {
        "mode": "hatch_module_assessment",
        "prospect_name": "Taylor Reed",
        "prospect_role": "VP of Sales · Acme SaaS",
        "scenario_title": "Role certification",
        "module_title": "Your Role and Impact",
    }
    display = _apply_prospect_identity_from_session_metadata(persona_voice, meta, "Taylor Reed")
    assert display == "Taylor Reed"
    assert persona_voice["role"] == DEFAULT_PROSPECT_ROLE
    backstory = persona_voice["backstory"]
    identity = _identity_line(backstory)
    assert DEFAULT_PROSPECT_ROLE in identity
    assert "VP of Sales" not in identity
    assert "Acme SaaS" not in identity  # whole-string replacement drops org suffix
    _assert_no_sales_side_role(persona_voice["role"])
    _assert_no_sales_side_role(identity)
    assert "None" not in backstory


def test_apply_prospect_identity_empty_role_omits_none_literal():
    persona_voice = {"name": "Alex", "role": "Assistant", "backstory": "old"}
    meta = {
        "mode": "hatch_module_assessment",
        "prospect_name": "Jordan",
        "prospect_role": "",
        "scenario_title": "Assessment",
        "module_title": "Module",
    }
    _apply_prospect_identity_from_session_metadata(persona_voice, meta, "Jordan")
    backstory = persona_voice["backstory"]
    assert "None" not in backstory
    assert "You are Jordan" in backstory


@pytest.mark.parametrize("org", _ORGS)
@pytest.mark.parametrize(
    "module_key,payload_fn",
    [
        ("role_impact", lambda org: role_impact_assessment(org)),
        ("icp", lambda org: icp_assessment(org)),
        ("pitch", lambda org: pitch_assessment(org)),
        ("company_dna", lambda org: company_dna_assessment(org)),
        (
            "standard_assessment",
            lambda org: standard_assessment(
                f"Discovery — {org}",
                "Live discovery simulation for the buyer.",
                ["Ask open questions"],
                ["What are you trying to fix?"],
            ),
        ),
    ],
)
def test_module_assessment_roles_clean_across_orgs(org, module_key, payload_fn):
    payload = payload_fn(org)
    raw_role = payload.get("prospectRole")
    role_line = sanitize_prospect_role(str(raw_role or ""))
    backstory = render_prompt(
        "voice/prospect_backstory.j2",
        {
            "name": str(payload.get("prospectName") or "Prospect"),
            "role_line": role_line,
            "scenario_title": str(payload.get("scenarioTitle") or ""),
            "module_title": str(payload.get("moduleTitle") or ""),
        },
    )
    identity = _identity_line(backstory)
    _assert_no_sales_side_role(role_line)
    _assert_no_sales_side_role(identity)
    assert "None" not in backstory
    brief = str(payload.get("scenarioBrief") or "").lower()
    assert "you are certifying" not in brief
    assert "coach " not in brief
    assert "your goal is to demonstrate" not in brief
    assert "your goal is to sell" not in brief
    assert "your goal is to pitch" not in brief
    assert "prove you can" not in brief
    from hatch.module_assessment.scope_guard import is_trainee_facing_brief

    assert is_trainee_facing_brief(brief)


# ── Fix A: scenarioBrief never reaches bot-facing digest ──────────


_SELLER_FRAMING_NEEDLES = (
    "your goal is to demonstrate",
    "your goal is to sell",
    "your goal is to pitch",
    "prove you can",
    "prove readiness",
)


def _assert_no_seller_framing(text: str, label: str = "") -> None:
    lower = text.lower()
    for needle in _SELLER_FRAMING_NEEDLES:
        assert (
            needle not in lower
        ), f"seller framing '{needle}' leaked into bot prompt{' (' + label + ')' if label else ''}"


def test_routes_digest_excludes_scenario_brief():
    """The bot-facing digest must not contain raw scenarioBrief prose."""
    from types import SimpleNamespace

    from hatch.module_assessment.voice_digest import build_module_lesson_digest

    tainted_brief = (
        "Your goal is to demonstrate how SalesNest provides a more effective training solution."
    )
    fake_blocks = [
        SimpleNamespace(
            order_index=0,
            block_type="read_company_who_we_are",
            content={
                "title": "Who We Are",
                "columns": [{"heading": "Intro", "body": "We are a company."}],
            },
        ),
        SimpleNamespace(
            order_index=1,
            block_type="module_assessment",
            content={
                "scenarioBrief": tainted_brief,
                "certificationQuestions": ["What does your company do?"],
            },
        ),
    ]
    digest = build_module_lesson_digest(fake_blocks)
    _assert_no_seller_framing(digest, "voice_digest")
    assert tainted_brief not in digest


@pytest.mark.parametrize(
    "module_key,payload_fn",
    [
        ("role_impact", lambda org: role_impact_assessment(org)),
        ("icp", lambda org: icp_assessment(org)),
        ("pitch", lambda org: pitch_assessment(org)),
        ("company_dna", lambda org: company_dna_assessment(org)),
    ],
)
def test_heuristic_brief_is_buyer_pov(module_key, payload_fn):
    payload = payload_fn("Acme SaaS")
    brief = str(payload.get("scenarioBrief") or "").lower()
    _assert_no_seller_framing(brief, module_key)


def test_template_briefs_are_buyer_pov():
    from hatch.new_hire_bundles.templates import TEMPLATE_BY_KEY

    for key, bundle_fn in TEMPLATE_BY_KEY.items():
        bundle = bundle_fn("TestCorp")
        assessment = bundle.get("module_assessment")
        if not assessment:
            continue
        brief = str(assessment.get("scenarioBrief") or "").lower()
        _assert_no_seller_framing(brief, f"template:{key}")


# ── Fix A: extended digest extracts real module content ───────────


def test_voice_digest_extracts_role_impact_columns():
    from types import SimpleNamespace

    from hatch.module_assessment.voice_digest import build_module_lesson_digest

    blocks = [
        SimpleNamespace(
            order_index=0,
            block_type="read_role_understanding",
            content={
                "title": "Understanding Your Role",
                "columns": [
                    {"heading": "Your Role On The Team", "body": "You connect buyers to solutions."}
                ],
            },
        ),
    ]
    digest = build_module_lesson_digest(blocks)
    assert "Your Role On The Team" in digest
    assert "connect buyers" in digest


def test_voice_digest_extracts_icp_pain():
    from types import SimpleNamespace

    from hatch.module_assessment.voice_digest import build_module_lesson_digest

    blocks = [
        SimpleNamespace(
            order_index=0,
            block_type="read_icp_pain",
            content={
                "title": "Customer Pain",
                "body": "Buyers struggle with slow onboarding and low rep confidence.",
                "learningContentItems": ["onboarding delays", "rep confidence"],
            },
        ),
    ]
    digest = build_module_lesson_digest(blocks)
    assert "slow onboarding" in digest
    assert "onboarding delays" in digest


def test_voice_digest_extracts_pitch_structure():
    from types import SimpleNamespace

    from hatch.module_assessment.voice_digest import build_module_lesson_digest

    blocks = [
        SimpleNamespace(
            order_index=0,
            block_type="read_pitch_structure",
            content={
                "title": "Pitch Structure",
                "columns": [
                    {"heading": "Strong Open", "body": "Lead with outcome.", "items": ["clarity"]}
                ],
            },
        ),
    ]
    digest = build_module_lesson_digest(blocks)
    assert "Strong Open" in digest
    assert "Lead with outcome" in digest


def test_voice_digest_generic_read_fallback_for_templates():
    from types import SimpleNamespace

    from hatch.module_assessment.voice_digest import build_module_lesson_digest

    blocks = [
        SimpleNamespace(
            order_index=0,
            block_type="read_objection_understanding",
            content={
                "title": "Understanding Objections",
                "sections": [{"heading": "Objections are information", "body": "Listen first."}],
            },
        ),
    ]
    digest = build_module_lesson_digest(blocks)
    assert "Objections are information" in digest
    assert "Listen first" in digest


# ── Fix B: scope parameterization ────────────────────────────────


def test_digest_wrapper_uses_module_skill_scope():
    from app.prompts.hatch.render import render_hatch_curriculum_context

    result = render_hatch_curriculum_context(
        "Some digest content",
        mode="hatch_module_assessment",
        module_title="Company Information",
    )
    assert "accurately explain the company" in result
    assert "discovery, positioning, handling concerns" not in result


def test_digest_wrapper_generic_fallback_without_module_title():
    from app.prompts.hatch.render import render_hatch_curriculum_context

    result = render_hatch_curriculum_context(
        "Some digest content",
        mode="hatch_module_assessment",
    )
    assert "apply what they learned" in result
    assert "discovery, positioning, handling concerns" not in result


# ── Fix B: pitch narrowed ────────────────────────────────────────


def test_pitch_assessment_narrowed():
    payload = pitch_assessment("Acme SaaS")
    brief = str(payload.get("scenarioBrief") or "")
    objectives = payload.get("objectives") or []
    questions = payload.get("certificationQuestions") or []
    behaviors = payload.get("botBehaviors") or []

    assert "cold call, warm lead, inbound, networking" not in brief
    assert "earn the next step" not in " ".join(objectives).lower()
    assert "What would you suggest as a next step?" not in questions
    assert "simulate_cold_and_warm_scenarios" not in behaviors


def test_pitch_merge_rejects_out_of_scope_brief():
    from hatch.pitch.lesson_generator import _heuristic_assessment, _merge_bundle

    bundle = {"module_assessment": _heuristic_assessment("Acme")}
    heuristic_brief = bundle["module_assessment"]["scenarioBrief"]
    _merge_bundle(
        bundle,
        {
            "certification": {
                "scenarioBrief": (
                    "Multi-scenario certification: cold call, warm lead, inbound, networking, "
                    "and skeptical prospect. Handle early resistance and earn the next step."
                ),
                "objectives": [
                    "Open naturally",
                    "Create engagement and earn the next step",
                ],
                "certificationQuestions": [
                    "Who are you and why are you reaching out?",
                    "What would you suggest as a next step?",
                ],
            }
        },
        "Acme",
    )
    cert = bundle["module_assessment"]
    assert cert["scenarioBrief"] == heuristic_brief
    assert "earn the next step" not in " ".join(cert["objectives"]).lower()
    assert "What would you suggest as a next step?" not in cert["certificationQuestions"]
    assert "Who are you and why are you reaching out?" in cert["certificationQuestions"]


def test_pitch_merge_accepts_in_scope_brief():
    from hatch.pitch.lesson_generator import _heuristic_assessment, _merge_bundle

    bundle = {"module_assessment": _heuristic_assessment("Acme")}
    in_scope = (
        "You're calling a skeptical but open buyer for a first conversation. "
        "Introduce yourself clearly and explain value without sounding scripted."
    )
    _merge_bundle(
        bundle,
        {
            "certification": {
                "scenarioBrief": in_scope,
                "objectives": ["Open with a natural introduction", "Explain value clearly"],
                "certificationQuestions": ["Who are you?", "How do you help teams like mine?"],
            }
        },
        "Acme",
    )
    assert bundle["module_assessment"]["scenarioBrief"] == in_scope


def test_role_impact_merge_rejects_pitch_drift():
    from hatch.role_impact.lesson_generator import _heuristic_assessment, _merge_bundle

    bundle = {"module_assessment": _heuristic_assessment("Acme")}
    heuristic_brief = bundle["module_assessment"]["scenarioBrief"]
    _merge_bundle(
        bundle,
        {
            "certification": {
                "scenarioBrief": (
                    "Understand pain points and articulate how SalesNest addresses them "
                    "with a strong pitch and next step."
                ),
                "objectives": ["Explain role clearly", "Uncover pain and pitch the product"],
                "certificationQuestions": [
                    "What is your role within the company?",
                    "What would you suggest as a next step?",
                ],
            }
        },
        "Acme",
    )
    cert = bundle["module_assessment"]
    assert cert["scenarioBrief"] == heuristic_brief
    assert "Uncover pain and pitch the product" not in cert["objectives"]
    assert "What is your role within the company?" in cert["certificationQuestions"]


def test_company_dna_merge_rejects_discovery_drift():
    from hatch.company_dna.lesson_generator import _heuristic_assessment, _merge_bundle

    bundle = {"module_assessment": _heuristic_assessment("Acme")}
    heuristic_brief = bundle["module_assessment"]["scenarioBrief"]
    _merge_bundle(
        bundle,
        {
            "certification": {
                "scenarioBrief": (
                    "Run open-ended discovery to uncover pain and motivation, then ask for "
                    "commitment with a buying signal."
                ),
                "objectives": ["Explain what the company does", "Ask for commitment"],
                "certificationQuestions": ["What does your company do?"],
            }
        },
        "Acme",
    )
    assert bundle["module_assessment"]["scenarioBrief"] == heuristic_brief


def test_icp_merge_accepts_in_scope_pain_language():
    from hatch.icp_understanding.lesson_generator import _heuristic_assessment, _merge_bundle

    bundle = {"module_assessment": _heuristic_assessment("Acme")}
    in_scope = (
        "You're calling a business decision-maker who will test whether you understand "
        "who the company serves — explain the ideal customer and common pains in plain language."
    )
    _merge_bundle(
        bundle,
        {
            "certification": {
                "scenarioBrief": in_scope,
                "objectives": ["Clearly describe the ideal customer", "Explain common pain points"],
                "certificationQuestions": ["Who is our ideal customer and why?"],
            }
        },
        "Acme",
    )
    assert bundle["module_assessment"]["scenarioBrief"] == in_scope


def test_pitch_merge_rejects_bot_framed_brief():
    from hatch.pitch.lesson_generator import _heuristic_assessment, _merge_bundle

    bundle = {"module_assessment": _heuristic_assessment("Acme")}
    heuristic_brief = bundle["module_assessment"]["scenarioBrief"]
    _merge_bundle(
        bundle,
        {
            "certification": {
                "scenarioBrief": (
                    "You are a skeptical but open buyer on a first call. See if the rep opens "
                    "clearly and explains value without sounding scripted."
                ),
            }
        },
        "Acme",
    )
    assert bundle["module_assessment"]["scenarioBrief"] == heuristic_brief


def test_template_slug_merge_rejects_out_of_scope_assessment():
    """Shallow-merge path for modules 5–13 must not overwrite static brief with drift."""
    from hatch.module_assessment.scope_guard import guard_assessment_llm_fields
    from hatch.new_hire_bundles.templates import discovery_bundle

    static = discovery_bundle("TestCorp")["module_assessment"]
    guarded = guard_assessment_llm_fields(
        "Discovery",
        candidate_brief=(
            "Multi-scenario certification with cold call and ask for commitment "
            "after you handle objection."
        ),
        fallback_brief=static["scenarioBrief"],
        candidate_objectives=["Ask strong open-ended questions", "Ask for commitment"],
        fallback_objectives=static["objectives"],
        candidate_questions=static["certificationQuestions"],
        fallback_questions=static["certificationQuestions"],
    )
    assert guarded["scenarioBrief"] == static["scenarioBrief"]
    assert "Ask for commitment" not in guarded["objectives"]


def test_advanced_and_live_broad_scope_allows_full_flow_language():
    from hatch.module_assessment.scope_guard import is_text_in_module_scope

    live_brief = (
        "End-to-end certification: intro, discovery, profile adaptation, solution, "
        "objections, close. Execute full sales flow."
    )
    advanced_brief = "Complex B2B simulation with multiple stakeholders and tactical concessions."
    assert is_text_in_module_scope(live_brief, "Live Readiness")
    assert is_text_in_module_scope(live_brief, "live")
    assert is_text_in_module_scope(advanced_brief, "Advanced Sales Conversations")
    assert is_text_in_module_scope(advanced_brief, "advanced")


def test_shared_scope_guard_rejects_seller_framing_for_unknown_modules():
    from hatch.module_assessment.scope_guard import is_text_in_module_scope

    assert not is_text_in_module_scope(
        "Your goal is to demonstrate how the product wins deals.",
        "Custom Widget Module",
    )
    assert is_text_in_module_scope(
        "You are a buyer evaluating whether this rep can explain the widget clearly.",
        "Custom Widget Module",
    )


def test_ai_content_generator_placeholder_is_trainee_facing():
    from app.features.hatch_courses.ai_content_generator import _get_placeholder

    payload = _get_placeholder("module_assessment", "Discovery")
    brief = str(payload.get("scenarioBrief") or "").lower()
    assert "prove you can" not in brief
    assert "you are a buyer" not in brief
    assert "you're calling a buyer" in brief or "you are the sales rep" in brief


def test_guard_module_assessment_payload_rejects_drift():
    from app.features.hatch_courses.ai_content_generator import _guard_module_assessment_payload

    out = _guard_module_assessment_payload(
        "Your Role and Impact",
        {
            "scenarioBrief": (
                "Understand pain points and articulate how the product addresses them "
                "with a next step."
            ),
            "objectives": ["Explain role clearly"],
            "certificationQuestions": ["What is your role within the company?"],
        },
    )
    brief = str(out.get("scenarioBrief") or "").lower()
    assert "pain points" not in brief
    assert "you are a buyer evaluating" not in brief
    assert "you're about to call a buyer" in brief or "you are the sales rep" in brief


def test_guard_module_assessment_payload_rejects_other_company():
    from app.features.hatch_courses.ai_content_generator import _guard_module_assessment_payload

    out = _guard_module_assessment_payload(
        "Your Pitch",
        {
            "scenarioBrief": (
                "You're calling Morgan at Helix SaaS to run discovery before their QBR."
            ),
            "prospectRole": "Director of Revenue Operations · Helix SaaS",
            "scenarioTitle": "Helix SaaS freeze-out",
            "objectives": ["Deliver a clear opening in buyer language"],
        },
        company_context="COMPANY: HarborFlow\nPRODUCT: interview scheduling",
    )
    blob = " ".join(
        str(out.get(k) or "") for k in ("scenarioBrief", "prospectRole", "scenarioTitle")
    ).lower()
    assert "helix" not in blob
    assert "harborflow" in blob
    assert "your pitch" in str(out.get("scenarioBrief") or "").lower()


def test_is_trainee_facing_brief_rejects_bot_self_address():
    from hatch.module_assessment.scope_guard import (
        ensure_trainee_facing_brief,
        is_trainee_facing_brief,
    )

    assert not is_trainee_facing_brief(
        "You are a Sales Enablement Manager evaluating whether this rep can communicate value."
    )
    assert is_trainee_facing_brief(
        "You're calling a buyer who wants a clear explanation of what the company does."
    )
    fixed = ensure_trainee_facing_brief(
        "You are a buyer evaluating whether this rep can explain the product.",
        "Company Information",
    )
    assert "you are a buyer" not in fixed.lower()
    assert "sales rep" in fixed.lower() or "you're about to call" in fixed.lower()


# ── Confirm untouched: Live Readiness, Advanced ──────────────────


def test_live_readiness_unchanged():
    from hatch.new_hire_bundles.templates import live_readiness_bundle

    bundle = live_readiness_bundle("TestCorp")
    assessment = bundle["module_assessment"]
    assert "End-to-end certification" in assessment["scenarioBrief"]
    assert "Execute full sales flow" in assessment["objectives"]


def test_advanced_unchanged():
    from hatch.new_hire_bundles.templates import advanced_bundle

    bundle = advanced_bundle("TestCorp")
    assessment = bundle["module_assessment"]
    assert "multiple stakeholders" in assessment["scenarioBrief"].lower()
    assert "Multi-stakeholder navigation" in assessment["objectives"]


def test_mentor_empty_role_falls_back_to_default():
    """L1277 mentor path: blank prospectRole → DEFAULT so 'Prospect: name ()' never renders."""
    role = sanitize_prospect_role("") or DEFAULT_PROSPECT_ROLE
    assert role == DEFAULT_PROSPECT_ROLE
    scenario_bits = f"Prospect: Taylor ({role})"
    assert "()" not in scenario_bits
    assert DEFAULT_PROSPECT_ROLE in scenario_bits


def test_scenario_prompt_builder_sanitizes_sales_side_persona_role():
    base = ALL_SCENARIOS[0]
    tainted = replace(base, persona_role="Sales manager")
    prompt = ScenarioSystemPromptBuilder().build(tainted, user_name="Alex")
    assert DEFAULT_PROSPECT_ROLE in prompt
    assert "YOUR ROLE (you stay in this role the entire call): Sales manager" not in prompt
    role_line = prompt.split("YOUR ROLE (you stay in this role the entire call):", 1)[1].split(
        "\n", 1
    )[0]
    _assert_no_sales_side_role(role_line)


def test_scenario_prompt_builder_none_persona_role_uses_default():
    base = ALL_SCENARIOS[0]
    empty = replace(base, persona_role=None)  # type: ignore[arg-type]
    prompt = ScenarioSystemPromptBuilder().build(empty, user_name="Alex")
    assert f"YOUR ROLE (you stay in this role the entire call): {DEFAULT_PROSPECT_ROLE}" in prompt
    assert "None" not in prompt
