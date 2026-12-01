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
    "lesson_video",
    "read",
    "read_company_who_we_are",
    "read_company_examples",
    "read_company_mission_values",
    "read_role_understanding",
    "read_role_examples",
    "read_role_business_impact",
    "read_role_performance",
    "read_role_kpi_examples",
    "read_icp_prospect",
    "read_icp_examples",
    "read_icp_pain",
    "read_icp_emotions",
    "read_icp_pain_examples",
    "read_icp_motivations",
    "read_icp_motivation_examples",
    "read_icp_communication",
    "read_icp_personality_conscientious",
    "read_icp_personality_dominant",
    "read_icp_personality_influencer",
    "read_icp_personality_skeptical",
    "read_icp_personality_steady",
    "read_pitch_structure",
    "read_pitch_examples",
    "read_pitch_practice_intro",
    "read_pitch_delivery",
    "read_pitch_delivery_examples",
    "read_pitch_delivery_practice",
    "read_pitch_customer_focus",
    "read_pitch_customer_examples",
    "read_pitch_engagement_practice",
    # Modules 5–13 — DNA-backed read lessons (new-hire sales ramp)
    "read_discovery_purpose",
    "read_discovery_questions",
    "read_discovery_listening",
    "read_discovery_pain_motivation",
    "read_discovery_rapport",
    "read_discovery_flow",
    "read_discovery_examples",
    "read_discovery_practice_intro",
    "read_solutions_positioning",
    "read_solutions_pain_value",
    "read_solutions_simplicity",
    "read_solutions_confidence",
    "read_solutions_examples",
    "read_solutions_practice_intro",
    "read_objection_understanding",
    "read_objection_listening",
    "read_objection_common",
    "read_objection_confidence",
    "read_objection_redirect",
    "read_objection_examples",
    "read_objection_practice_intro",
    "read_close_signals",
    "read_close_commitment",
    "read_close_confidence",
    "read_close_hesitation",
    "read_close_examples",
    "read_close_practice_intro",
    "read_voicemail_structure",
    "read_voicemail_delivery",
    "read_voicemail_concise",
    "read_voicemail_examples",
    "read_voicemail_practice_intro",
    "read_followup_purpose",
    "read_followup_timing",
    "read_followup_styles",
    "read_followup_organized",
    "read_followup_relationships",
    "read_followup_examples",
    "read_followup_practice_intro",
    "read_mindset_growth",
    "read_mindset_rejection",
    "read_mindset_emotional",
    "read_mindset_confidence",
    "read_mindset_discipline",
    "read_mindset_examples",
    "read_mindset_practice_intro",
    "read_advanced_discovery",
    "read_advanced_multistakeholder",
    "read_advanced_negotiation",
    "read_advanced_behavior",
    "read_advanced_personalities",
    "read_advanced_examples",
    "read_advanced_practice_intro",
    "read_live_preparing",
    "read_live_flow_review",
    "read_live_breakdowns",
    "read_live_expectations",
    "read_live_mock",
    "read_live_examples",
    "read_live_practice_intro",
    "quiz",
    "knowledge_check",
    "activity_so_what",
    "activity_pitch_judge",
    "activity_signal_decoder",
    "activity_call_kill",
    "activity_objection_autopsy",
    "activity_qualification_funnel",
    "activity_linkedin_autopsy",
    "activity_personality_jukebox",
    "activity_iceberg_dig",
    "activity_push_or_pause",
    "activity_wire_tap",
    "activity_conversation_mix",
    # Universal micro-checkpoints (new courses; planner-driven)
    "checkpoint_fill_blank",
    "checkpoint_traffic_light",
    "checkpoint_predict_reveal",
    "checkpoint_tune_the_line",
    "checkpoint_build_response",
    "checkpoint_circle_category",
    "checkpoint_rank_priority",
    "checkpoint_mcq",
    "checkpoint_true_false",
    "checkpoint_type_answer",
    "read_personality_types",
    "note_icp_verify",
    "note_personality_adapt",
    "arena_intro",
    "situation_brief",
    "situation_brief_2",
    "arena_call",
    "arena_mentor",
    "module_practice_call",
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
