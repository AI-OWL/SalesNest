"""
Canonical new-hire onboarding course: one program, 13 modules, fixed pedagogy.

Each module follows: learning content (read) → good/bad examples (read) → guided practice
(quiz + activity) → voice certification (module_assessment + report) → complete.

Reps advance to the next module after passing the voice readiness check (module_practice.passed).
"""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

CourseProfile = Literal["new_hire", "legacy"]

# Pedagogy shell used when LLM flow planning fails or as planner hint.
_FRAMEWORK_SUFFIX = [
    "module_assessment",
    "module_assessment_report",
    "complete",
]

# Rotate through universal checkpoints when injecting into default flows.
# Feature 1: mid-module checkpoint_* screens are no longer auto-inserted;
# post-read checks nest on read JSONB instead. Kept for legacy helpers/tests.
_CHECKPOINT_ROTATION = [
    "checkpoint_fill_blank",
    "checkpoint_predict_reveal",
    "checkpoint_traffic_light",
    "checkpoint_rank_priority",
    "checkpoint_build_response",
    "checkpoint_tune_the_line",
    "checkpoint_circle_category",
    "checkpoint_mcq",
    "checkpoint_true_false",
    "checkpoint_type_answer",
]


def _is_read_block(block_type: str) -> bool:
    return block_type == "read" or block_type.startswith("read_")


def ensure_checkpoints_in_content_types(
    content_types: List[str],
    *,
    min_count: int = 1,
    max_count: int = 2,
    rotation_offset: int = 0,
) -> List[str]:
    """
    Legacy mid-module checkpoint injector.

    Feature 1 replaced auto-inserted checkpoint_* flow screens with nested
    postReadCheck packs on each read. This helper is now a no-op that returns
    the flow unchanged (still imported by older call sites / tests).
    """
    _ = (min_count, max_count, rotation_offset)
    return list(content_types) if content_types else content_types


def _flow(*blocks: str) -> List[str]:
    # Do not inject mid-module checkpoint_* — Feature 1 post-read checks own that job.
    return ["intro", *blocks, *_FRAMEWORK_SUFFIX]


# Pilot: canonical supervised-practice tail (quiz recall → practice intro → LiveKit practice → cert).
NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS = frozenset({5, 6, 7, 8, 9, 10, 11, 12, 13})

_PRACTICE_INTRO_BY_ORDER: Dict[int, str] = {
    5: "read_discovery_practice_intro",
    6: "read_solutions_practice_intro",
    7: "read_objection_practice_intro",
    8: "read_close_practice_intro",
    9: "read_voicemail_practice_intro",
    10: "read_followup_practice_intro",
    11: "read_mindset_practice_intro",
    12: "read_advanced_practice_intro",
    13: "read_live_practice_intro",
}


def _strip_framework_suffix(flow: List[str]) -> List[str]:
    tail = list(flow)
    while tail and tail[-1] in ("complete", "module_assessment_report", "module_assessment"):
        tail.pop()
    return tail


def new_hire_canonical_tail(
    content_types: List[str],
    *,
    order_index: int,
    practice_intro_block: Optional[str] = None,
) -> List[str]:
    """
    For pilot new-hire modules, normalize the pre-cert tail to:
    … → activities* → quiz (recall) → read_*_practice_intro → module_practice_call → cert tail.
    Non-pilot modules: return flow unchanged (no DB writes).
    """
    if order_index not in NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS:
        return list(content_types)

    practice_intro = (
        practice_intro_block or _PRACTICE_INTRO_BY_ORDER.get(order_index) or ""
    ).strip()
    if not practice_intro:
        return list(content_types)

    raw = [str(x).strip() for x in content_types if str(x).strip()]
    raw = [x for x in raw if not x.startswith("checkpoint_")]
    body = _strip_framework_suffix(raw)

    body = [x for x in body if x != "module_practice_call" and x != practice_intro]
    activities = [x for x in body if str(x).startswith("activity_")]
    quizzes = [x for x in body if x in ("quiz", "inline_quiz")]
    prefix = [x for x in body if x not in activities and x not in quizzes]

    return [
        *prefix,
        *activities,
        *quizzes,
        practice_intro,
        "module_practice_call",
        *_FRAMEWORK_SUFFIX,
    ]


def _spec_flow(order_index: int, *blocks: str) -> List[str]:
    return new_hire_canonical_tail(_flow(*blocks), order_index=order_index)


def validate_new_hire_module_flow(
    content_types: List[str],
    *,
    order_index: int,
    module_title: str = "",
) -> None:
    """Raise ValueError when a new-hire module violates five-step tail rules."""
    ct = [str(x).strip() for x in content_types if str(x).strip()]
    if any(x.startswith("checkpoint_") for x in ct):
        raise ValueError(f"Module {module_title!r}: checkpoint_* blocks are not allowed")
    if not any(str(b).endswith("_examples") for b in ct):
        raise ValueError(f"Module {module_title!r}: requires at least one *_examples block")

    if order_index not in NEW_HIRE_CANONICAL_TAIL_PILOT_ORDERS:
        return

    tail = ct[-7:] if len(ct) >= 7 else ct
    if ct[-3:] != ["module_assessment", "module_assessment_report", "complete"]:
        raise ValueError(f"Module {module_title!r}: invalid certification tail")
    if ct[-4] != "module_practice_call":
        raise ValueError(f"Module {module_title!r}: missing module_practice_call before assessment")
    practice_intro = _PRACTICE_INTRO_BY_ORDER.get(order_index, "")
    if practice_intro and ct[-5] != practice_intro:
        raise ValueError(
            f"Module {module_title!r}: expected {practice_intro!r} immediately before practice call"
        )
    if ct[-6] not in ("quiz", "inline_quiz"):
        raise ValueError(f"Module {module_title!r}: recall quiz must precede practice intro")


NEW_HIRE_COURSE_META = {
    "title": "New Hire Onboarding",
    "description": (
        "A 13-module path from Company Information through live readiness. Each module includes "
        "learning content, good and bad examples, guided practice, and a voice check you "
        "must pass before the next module unlocks. Content is generated from your Company Information "
        "and web sources."
    ),
    "library_audience": "new_hire",
    "module_count": 13,
}

# order_index, title, description, activities (required practice blocks), default_content_types
NEW_HIRE_MODULE_SPECS: List[Dict[str, Any]] = [
    {
        "order_index": 1,
        "title": "Company Information",
        "description": (
            "Who the company is, what you sell, how you communicate, and how to explain "
            "the business clearly to a buyer."
        ),
        "activities": [],
        "default_content_types": _flow(
            "read_company_who_we_are",
            "read_company_examples",
            "quiz",
            "read_company_mission_values",
        ),
    },
    {
        "order_index": 2,
        "title": "Your Role and Impact",
        "description": (
            "Your role on the team, how your work impacts customers and revenue, how "
            "performance is measured, and a voice certification on explaining your role."
        ),
        "activities": ["activity_so_what"],
        "default_content_types": _flow(
            "read_role_understanding",
            "read_role_examples",
            "quiz",
            "read_role_business_impact",
            "read_role_performance",
            "read_role_kpi_examples",
            "activity_so_what",
        ),
    },
    {
        "order_index": 3,
        "title": "Understanding Your ICP",
        "description": (
            "Who you sell to, their problems, fit signals, and how to qualify without "
            "chasing bad opportunities."
        ),
        "activities": ["activity_qualification_funnel"],
        "default_content_types": _flow(
            "read_icp_prospect",
            "read_icp_examples",
            "read_icp_pain",
            "read_icp_emotions",
            "read_icp_pain_examples",
            "quiz",
            "read_icp_motivations",
            "read_icp_motivation_examples",
            "read_icp_communication",
            "read_icp_personality_conscientious",
            "read_icp_personality_dominant",
            "read_icp_personality_influencer",
            "read_icp_personality_skeptical",
            "read_icp_personality_steady",
            "activity_qualification_funnel",
        ),
    },
    {
        "order_index": 4,
        "title": "Your Pitch",
        "description": (
            "Open strong, state value in buyer language, and earn permission to continue "
            "the conversation."
        ),
        "activities": ["activity_pitch_judge", "activity_so_what"],
        "default_content_types": _flow(
            "read_pitch_structure",
            "read_pitch_examples",
            "read_pitch_practice_intro",
            "activity_pitch_judge",
            "read_pitch_delivery",
            "read_pitch_delivery_examples",
            "read_pitch_delivery_practice",
            "activity_so_what",
            "read_pitch_customer_focus",
            "read_pitch_customer_examples",
            "read_pitch_engagement_practice",
            "quiz",
        ),
    },
    {
        "order_index": 5,
        "title": "Discovery",
        "description": (
            "Questions that surface pain, context, and urgency — and get the buyer talking "
            "more than you."
        ),
        "activities": ["activity_linkedin_autopsy"],
        "default_content_types": _spec_flow(
            5,
            "read_discovery_purpose",
            "read_discovery_questions",
            "read_discovery_listening",
            "read_discovery_pain_motivation",
            "read_discovery_rapport",
            "read_discovery_flow",
            "read_discovery_examples",
            "activity_linkedin_autopsy",
            "quiz",
            "read_discovery_practice_intro",
        ),
    },
    {
        "order_index": 6,
        "title": "Presenting Solutions",
        "description": (
            "Connect what you heard in discovery to your offer with proof — without a "
            "feature dump."
        ),
        "activities": ["activity_so_what"],
        "default_content_types": _spec_flow(
            6,
            "read_solutions_positioning",
            "read_solutions_pain_value",
            "read_solutions_simplicity",
            "read_solutions_confidence",
            "read_solutions_examples",
            "activity_so_what",
            "quiz",
            "read_solutions_practice_intro",
        ),
    },
    {
        "order_index": 7,
        "title": "Objection Handling",
        "description": (
            "Hear concerns, clarify what is really behind them, and respond with a credible "
            "path forward."
        ),
        "activities": ["activity_objection_autopsy"],
        "default_content_types": _spec_flow(
            7,
            "read_objection_understanding",
            "read_objection_listening",
            "read_objection_common",
            "read_objection_confidence",
            "read_objection_redirect",
            "read_objection_examples",
            "activity_objection_autopsy",
            "quiz",
            "read_objection_practice_intro",
        ),
    },
    {
        "order_index": 8,
        "title": "Your Close",
        "description": (
            "Ask for the next step with confidence, handle last-minute stalls, and leave "
            "the call with a clear commitment."
        ),
        "activities": ["activity_push_or_pause"],
        "default_content_types": _spec_flow(
            8,
            "read_close_signals",
            "read_close_commitment",
            "read_close_confidence",
            "read_close_hesitation",
            "read_close_examples",
            "activity_push_or_pause",
            "quiz",
            "read_close_practice_intro",
        ),
    },
    {
        "order_index": 9,
        "title": "Leaving a Voicemail",
        "description": (
            "Short, credible voicemails that reference the buyer's world and earn a "
            "callback — not a pitch monologue."
        ),
        "activities": ["activity_wire_tap"],
        "default_content_types": _spec_flow(
            9,
            "read_voicemail_structure",
            "read_voicemail_delivery",
            "read_voicemail_concise",
            "read_voicemail_examples",
            "activity_wire_tap",
            "quiz",
            "read_voicemail_practice_intro",
        ),
    },
    {
        "order_index": 10,
        "title": "Follow-up",
        "description": (
            "Follow up with intent after silence or delay — add value and propose one "
            "clear next step."
        ),
        "activities": ["activity_push_or_pause"],
        "default_content_types": _spec_flow(
            10,
            "read_followup_purpose",
            "read_followup_timing",
            "read_followup_styles",
            "read_followup_organized",
            "read_followup_relationships",
            "read_followup_examples",
            "activity_push_or_pause",
            "quiz",
            "read_followup_practice_intro",
        ),
    },
    {
        "order_index": 11,
        "title": "Mindset and Performance",
        "description": (
            "Read buyer style, adapt your pace and proof, and stay resilient through " "rejection."
        ),
        "activities": ["activity_personality_jukebox"],
        "default_content_types": _spec_flow(
            11,
            "read_mindset_growth",
            "read_mindset_rejection",
            "read_mindset_emotional",
            "read_mindset_confidence",
            "read_mindset_discipline",
            "read_mindset_examples",
            "activity_personality_jukebox",
            "quiz",
            "read_mindset_practice_intro",
        ),
    },
    {
        "order_index": 12,
        "title": "Advanced Sales Conversations",
        "description": (
            "Multi-stakeholder tension, layered objections, and keeping control without "
            "losing rapport."
        ),
        "activities": ["activity_call_kill"],
        "default_content_types": _spec_flow(
            12,
            "read_advanced_discovery",
            "read_advanced_multistakeholder",
            "read_advanced_negotiation",
            "read_advanced_behavior",
            "read_advanced_personalities",
            "read_advanced_examples",
            "activity_call_kill",
            "quiz",
            "read_advanced_practice_intro",
        ),
    },
    {
        "order_index": 13,
        "title": "Live Readiness",
        "description": (
            "Capstone readiness: run a realistic call that proves you can execute the full "
            "process on a live buyer conversation."
        ),
        "activities": ["activity_signal_decoder"],
        "default_content_types": _spec_flow(
            13,
            "read_live_preparing",
            "read_live_flow_review",
            "read_live_breakdowns",
            "read_live_expectations",
            "read_live_mock",
            "read_live_examples",
            "activity_signal_decoder",
            "quiz",
            "read_live_practice_intro",
        ),
    },
]


def new_hire_module_manifest() -> List[Dict[str, Any]]:
    """Manifest slice for ai_flow_planner (no arena)."""
    return [
        {
            "title": m["title"],
            "description": m["description"],
            "activities": list(m.get("activities") or []),
        }
        for m in NEW_HIRE_MODULE_SPECS
    ]


def new_hire_static_course_template() -> Dict[str, Any]:
    """Scaffolding-shaped dict (content_types filled by flow planner or defaults)."""
    modules = []
    for spec in NEW_HIRE_MODULE_SPECS:
        modules.append(
            {
                "title": spec["title"],
                "description": spec["description"],
                "order_index": spec["order_index"],
                "content_types": list(spec["default_content_types"]),
                "has_milestone_call": False,
                "has_assessment_quiz": False,
            }
        )
    return {
        "title": NEW_HIRE_COURSE_META["title"],
        "description": NEW_HIRE_COURSE_META["description"],
        "modules": modules,
    }


def default_content_types_for_title(module_title: str) -> Optional[List[str]]:
    for spec in NEW_HIRE_MODULE_SPECS:
        if spec["title"].lower() == (module_title or "").strip().lower():
            return list(spec["default_content_types"])
    return None


def order_index_for_new_hire_title(module_title: str) -> Optional[int]:
    for spec in NEW_HIRE_MODULE_SPECS:
        if spec["title"].lower() == (module_title or "").strip().lower():
            return int(spec.get("order_index") or 0) or None
    return None


def resolve_course_profile(
    *,
    library_audience: Optional[str] = None,
    explicit: Optional[CourseProfile] = None,
) -> CourseProfile:
    if explicit in ("new_hire", "legacy"):
        return explicit
    la = (library_audience or "").strip().lower()
    if la in ("legacy", "sales_fundamentals"):
        return "legacy"
    if la in ("new_hire", "onboarding", "ramp"):
        return "new_hire"
    return "new_hire"
