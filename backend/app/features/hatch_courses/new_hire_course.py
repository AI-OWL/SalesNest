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


def _flow(*blocks: str) -> List[str]:
    return ["intro", *blocks, *_FRAMEWORK_SUFFIX]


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
        "default_content_types": _flow("read", "read", "quiz", "activity_qualification_funnel"),
    },
    {
        "order_index": 4,
        "title": "Your Pitch",
        "description": (
            "Open strong, state value in buyer language, and earn permission to continue "
            "the conversation."
        ),
        "activities": ["activity_pitch_judge"],
        "default_content_types": _flow("read", "read", "quiz", "activity_pitch_judge"),
    },
    {
        "order_index": 5,
        "title": "Discovery",
        "description": (
            "Questions that surface pain, context, and urgency — and get the buyer talking "
            "more than you."
        ),
        "activities": ["activity_discovery_call_scanner"],
        "default_content_types": _flow("read", "read", "quiz", "activity_discovery_call_scanner"),
    },
    {
        "order_index": 6,
        "title": "Presenting Solutions",
        "description": (
            "Connect what you heard in discovery to your offer with proof — without a "
            "feature dump."
        ),
        "activities": ["activity_so_what"],
        "default_content_types": _flow("read", "read", "quiz", "activity_so_what"),
    },
    {
        "order_index": 7,
        "title": "Objection Handling",
        "description": (
            "Hear concerns, clarify what is really behind them, and respond with a credible "
            "path forward."
        ),
        "activities": ["activity_objection_autopsy"],
        "default_content_types": _flow("read", "read", "quiz", "activity_objection_autopsy"),
    },
    {
        "order_index": 8,
        "title": "Your Close",
        "description": (
            "Ask for the next step with confidence, handle last-minute stalls, and leave "
            "the call with a clear commitment."
        ),
        "activities": ["activity_push_or_pause"],
        "default_content_types": _flow("read", "read", "quiz", "activity_push_or_pause"),
    },
    {
        "order_index": 9,
        "title": "Leaving a Voicemail",
        "description": (
            "Short, credible voicemails that reference the buyer's world and earn a "
            "callback — not a pitch monologue."
        ),
        "activities": ["activity_wire_tap"],
        "default_content_types": _flow("read", "read", "quiz", "activity_wire_tap"),
    },
    {
        "order_index": 10,
        "title": "Follow-up",
        "description": (
            "Follow up with intent after silence or delay — add value and propose one "
            "clear next step."
        ),
        "activities": ["activity_push_or_pause"],
        "default_content_types": _flow("read", "read", "quiz", "activity_push_or_pause"),
    },
    {
        "order_index": 11,
        "title": "Mindset and Performance",
        "description": (
            "Read buyer style, adapt your pace and proof, and stay resilient through " "rejection."
        ),
        "activities": ["activity_personality_jukebox"],
        "default_content_types": _flow(
            "read", "read_personality_types", "quiz", "activity_personality_jukebox"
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
        "default_content_types": _flow("read", "read", "quiz", "activity_call_kill"),
    },
    {
        "order_index": 13,
        "title": "Live Readiness",
        "description": (
            "Capstone readiness: run a realistic call that proves you can execute the full "
            "process on a live buyer conversation."
        ),
        "activities": ["activity_signal_decoder"],
        "default_content_types": _flow("read", "read", "quiz", "activity_signal_decoder"),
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
