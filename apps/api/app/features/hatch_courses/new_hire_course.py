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
_CHECKPOINT_ROTATION = [
    "checkpoint_fill_blank",
    "checkpoint_predict_reveal",
    "checkpoint_traffic_light",
    "checkpoint_rank_priority",
    "checkpoint_build_response",
    "checkpoint_tune_the_line",
    "checkpoint_circle_category",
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
    Guarantee micro-checkpoints appear in a module flow.

    Rules (match document_module_generator validation):
    - checkpoint_* must follow a read or quiz
    - do not place before intro or inside the assessment tail
    """
    if not content_types:
        return content_types

    existing = sum(1 for t in content_types if t.startswith("checkpoint_"))
    if existing >= min_count:
        return list(content_types)

    # Drop assessment/complete tail while we edit the learning body.
    tail: List[str] = []
    body = list(content_types)
    while body and body[-1] in (
        "complete",
        "module_assessment_report",
        "module_assessment",
    ):
        tail.insert(0, body.pop())

    if not body:
        return list(content_types)

    out: List[str] = []
    inserted = existing
    rot = existing + max(0, rotation_offset)
    for i, b in enumerate(body):
        out.append(b)
        if inserted >= max_count:
            continue
        if b.startswith("checkpoint_"):
            continue
        nxt = body[i + 1] if i + 1 < len(body) else None
        if nxt and str(nxt).startswith("checkpoint_"):
            continue

        # Prefer: after first read; after a quiz; after a read that precedes an activity.
        after_first_read = _is_read_block(b) and inserted == existing and existing == 0
        after_quiz = b == "quiz"
        before_activity = _is_read_block(b) and bool(nxt) and str(nxt).startswith("activity_")
        if not (after_first_read or after_quiz or before_activity):
            continue

        cp = _CHECKPOINT_ROTATION[rot % len(_CHECKPOINT_ROTATION)]
        out.append(cp)
        rot += 1
        inserted += 1

    if inserted < min_count:
        # Last resort: after the last read in the body.
        for i in range(len(out) - 1, -1, -1):
            if _is_read_block(out[i]) or out[i] == "quiz":
                if i + 1 < len(out) and str(out[i + 1]).startswith("checkpoint_"):
                    break
                out.insert(
                    i + 1,
                    _CHECKPOINT_ROTATION[rot % len(_CHECKPOINT_ROTATION)],
                )
                break

    return out + tail


def _flow(*blocks: str) -> List[str]:
    offset = sum(ord(c) for c in "".join(blocks)) % len(_CHECKPOINT_ROTATION)
    body = ensure_checkpoints_in_content_types(
        list(blocks),
        min_count=1,
        max_count=2,
        rotation_offset=offset,
    )
    return ["intro", *body, *_FRAMEWORK_SUFFIX]


NEW_HIRE_COURSE_META = {
    "title": "New Hire Onboarding",
    "description": (
        "A 13-module path from Company DNA through live readiness. Each module includes "
        "learning content, good and bad examples, guided practice, and a voice check you "
        "must pass before the next module unlocks. Content is generated from your Company DNA "
        "and web sources."
    ),
    "library_audience": "new_hire",
    "module_count": 13,
}

# order_index, title, description, activities (required practice blocks), default_content_types
NEW_HIRE_MODULE_SPECS: List[Dict[str, Any]] = [
    {
        "order_index": 1,
        "title": "Company DNA",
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
        "default_content_types": _flow(
            "read_discovery_purpose",
            "read_discovery_questions",
            "read_discovery_listening",
            "read_discovery_pain_motivation",
            "read_discovery_rapport",
            "read_discovery_flow",
            "read_discovery_examples",
            "read_discovery_practice_intro",
            "activity_linkedin_autopsy",
            "quiz",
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
        "default_content_types": _flow(
            "read_solutions_positioning",
            "read_solutions_pain_value",
            "read_solutions_simplicity",
            "read_solutions_confidence",
            "read_solutions_examples",
            "read_solutions_practice_intro",
            "activity_so_what",
            "quiz",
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
        "default_content_types": _flow(
            "read_objection_understanding",
            "read_objection_listening",
            "read_objection_common",
            "read_objection_confidence",
            "read_objection_redirect",
            "read_objection_examples",
            "read_objection_practice_intro",
            "activity_objection_autopsy",
            "quiz",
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
        "default_content_types": _flow(
            "read_close_signals",
            "read_close_commitment",
            "read_close_confidence",
            "read_close_hesitation",
            "read_close_examples",
            "read_close_practice_intro",
            "activity_push_or_pause",
            "quiz",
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
        "default_content_types": _flow(
            "read_voicemail_structure",
            "read_voicemail_delivery",
            "read_voicemail_concise",
            "read_voicemail_examples",
            "read_voicemail_practice_intro",
            "activity_wire_tap",
            "quiz",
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
        "default_content_types": _flow(
            "read_followup_purpose",
            "read_followup_timing",
            "read_followup_styles",
            "read_followup_organized",
            "read_followup_relationships",
            "read_followup_examples",
            "read_followup_practice_intro",
            "activity_push_or_pause",
            "quiz",
        ),
    },
    {
        "order_index": 11,
        "title": "Mindset and Performance",
        "description": (
            "Read buyer style, adapt your pace and proof, and stay resilient through " "rejection."
        ),
        "activities": ["activity_personality_jukebox"],
        "default_content_types": _flow(
            "read_mindset_growth",
            "read_mindset_rejection",
            "read_mindset_emotional",
            "read_mindset_confidence",
            "read_mindset_discipline",
            "read_mindset_examples",
            "read_mindset_practice_intro",
            "activity_personality_jukebox",
            "quiz",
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
        "default_content_types": _flow(
            "read_advanced_discovery",
            "read_advanced_multistakeholder",
            "read_advanced_negotiation",
            "read_advanced_behavior",
            "read_advanced_personalities",
            "read_advanced_examples",
            "read_advanced_practice_intro",
            "activity_call_kill",
            "quiz",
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
        "default_content_types": _flow(
            "read_live_preparing",
            "read_live_flow_review",
            "read_live_breakdowns",
            "read_live_expectations",
            "read_live_mock",
            "read_live_examples",
            "read_live_practice_intro",
            "activity_signal_decoder",
            "quiz",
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
