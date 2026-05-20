"""
Module manifest for Hatch courses: fixed titles/descriptions and required activities.
Block flows are planned by AI; bridging screens (intro/read/quiz/complete) are not listed here.

New-hire onboarding uses `new_hire_module_manifest()` (13 modules). This file keeps the
legacy Sales Fundamentals manifest (9 sales modules + Conversation Arena).
"""

# Mirrors frontend `ScreenType` in
# frontend/src/features/hatch-course-rooms/screenFlow/screenFlowTypes.ts
VALID_BLOCK_TYPES = (
    "intro",
    "read",
    "read_company_who_we_are",
    "read_company_examples",
    "read_company_mission_values",
    "read_role_understanding",
    "read_role_examples",
    "read_role_business_impact",
    "read_role_performance",
    "read_role_kpi_examples",
    "quiz",
    "activity_so_what",
    "activity_pitch_judge",
    "activity_prospect_newspaper",
    "activity_signal_decoder",
    "activity_call_kill",
    "activity_objection_autopsy",
    "activity_qualification_funnel",
    "activity_linkedin_autopsy",
    "activity_discovery_call_scanner",
    "activity_personality_jukebox",
    "activity_iceberg_dig",
    "activity_push_or_pause",
    "activity_wire_tap",
    "activity_dressing_room",
    "read_personality_types",
    "note_icp_verify",
    "note_personality_adapt",
    "arena_intro",
    "situation_brief",
    "situation_brief_2",
    "arena_call",
    "arena_mentor",
    "module_assessment",
    "module_assessment_report",
    "complete",
)

# One entry per module, course order (from STATIC_COURSE_TEMPLATE).
MODULE_MANIFEST = [
    {
        "title": "Company Info",
        "description": (
            "What the company does, its mission, product, and position in the market. "
            "The rep understands the company they represent before anything else."
        ),
        "activities": [],
    },
    {
        "title": "Your Role & Impact",
        "description": (
            "What the rep's specific role is, how it contributes to company revenue, "
            "and why it matters to customers."
        ),
        "activities": [],
    },
    {
        "title": "Company ICP",
        "description": (
            "Who the ideal customer is, what problems they have, and how to recognize them in the wild."
        ),
        "activities": [],
    },
    {
        "title": "Your Pitch",
        "description": (
            "How to open a conversation, deliver the value proposition clearly, "
            "and make a strong first impression."
        ),
        "activities": [],
    },
    {
        "title": "Your Discovery Questions",
        "description": (
            "How to ask the right questions to uncover pain, understand the buyer's situation, "
            "and get them to articulate their own need."
        ),
        "activities": [],
    },
    {
        "title": "Pain Killers",
        "description": (
            "How to connect what the buyer said in discovery to the company's specific solutions — "
            "matching pain to product."
        ),
        "activities": [],
    },
    {
        "title": "Close",
        "description": (
            "How to ask for the sale, create urgency, and handle the final objections "
            "that appear at the decision moment."
        ),
        "activities": [],
    },
    {
        "title": "Building Rapport",
        "description": (
            "How to read personality types, adapt communication style, "
            "and build trust with different kinds of buyers."
        ),
        "activities": [],
    },
    {
        "title": "Follow Up",
        "description": (
            "How to follow up with intent after a call, without lazy jargon, "
            "and how to maintain momentum in the pipeline."
        ),
        "activities": [],
    },
    {
        "title": "Conversation Arena",
        "description": "Train the conversation end-to-end: your pitch, discovery, objection handling (reframe + solution), closing — then a final full call. Brief → practice call → mentor debrief after each stage.",
        "activities": [],
        "archetype": "arena",
    },
]


def manifest_for_course_profile(course_profile: str) -> list:
    """Return MODULE_MANIFEST slice for legacy or new-hire profile."""
    if course_profile == "legacy":
        return list(MODULE_MANIFEST)
    from app.features.hatch_courses.new_hire_course import new_hire_module_manifest

    return new_hire_module_manifest()
