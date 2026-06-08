"""
Course templates: new-hire onboarding (13 modules) and legacy Sales Fundamentals (10 modules).

New-hire structure lives in `new_hire_course.py`. Legacy manifest is in `course_manifest.py`.
Live scaffolding is produced by `get_static_scaffolding` → `ai_flow_planner.plan_block_flows`.
"""

from __future__ import annotations

# Screen types (from screenFlowTypes) for block_flow
# intro, read, quiz, activity_*, note_*, read_personality_types, complete, arena_*

STATIC_COURSE_TEMPLATE = {
    "title": "Sales Fundamentals",
    "description": (
        "A process-based path from company context and your role through ICP, pitch, discovery, "
        "solution fit, closing, rapport, and intentional follow-up — ending with full conversation "
        "practice. Content is personalized to your company."
    ),
    "modules": [
        {
            "title": "Company Info",
            "description": (
                "What the company does, its mission, product, and position in the market. "
                "The rep understands the company they represent before anything else."
            ),
            "order_index": 1,
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        {
            "title": "Your Role & Impact",
            "description": (
                "What the rep's specific role is, how it contributes to company revenue, "
                "and why it matters to customers."
            ),
            "order_index": 2,
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        {
            "title": "Company ICP",
            "description": (
                "Who the ideal customer is, what problems they have, and how to recognize them in the wild."
            ),
            "order_index": 3,
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        {
            "title": "Your Pitch",
            "description": (
                "How to open a conversation, deliver the value proposition clearly, "
                "and make a strong first impression."
            ),
            "order_index": 4,
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        {
            "title": "Your Discovery Questions",
            "description": (
                "How to ask the right questions to uncover pain, understand the buyer's situation, "
                "and get them to articulate their own need."
            ),
            "order_index": 5,
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        {
            "title": "Pain Killers",
            "description": (
                "How to connect what the buyer said in discovery to the company's specific solutions — "
                "matching pain to product."
            ),
            "order_index": 6,
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        {
            "title": "Close",
            "description": (
                "How to ask for the sale, create urgency, and handle the final objections "
                "that appear at the decision moment."
            ),
            "order_index": 7,
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        {
            "title": "Building Rapport",
            "description": (
                "How to read personality types, adapt communication style, "
                "and build trust with different kinds of buyers."
            ),
            "order_index": 8,
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        {
            "title": "Follow Up",
            "description": (
                "How to follow up with intent after a call, without lazy jargon, "
                "and how to maintain momentum in the pipeline."
            ),
            "order_index": 9,
            "content_types": ["intro", "read", "quiz", "complete"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        {
            "title": "Conversation Arena",
            "description": "Train the conversation end-to-end: your pitch, discovery, objection handling (reframe + solution), closing — then a final full call. Brief → practice call → mentor debrief after each stage.",
            "order_index": 10,
            "content_types": ["arena_intro"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
            "archetype": "arena",
        },
    ],
}


async def get_static_scaffolding(
    organization_id,
    course_title: str = None,
    course_description: str = None,
    wizard_signals: dict | None = None,
    *,
    course_profile: str | None = None,
    library_audience: str | None = None,
) -> dict:
    """Return scaffolding dict with AI-planned block flows; optional course title/description overrides."""
    from app.features.hatch_courses.ai_flow_planner import plan_block_flows
    from app.features.hatch_courses.new_hire_course import resolve_course_profile

    profile = resolve_course_profile(
        library_audience=library_audience,
        explicit=course_profile if course_profile in ("new_hire", "legacy") else None,
    )
    return await plan_block_flows(
        organization_id,
        course_title,
        course_description,
        wizard_signals=wizard_signals,
        course_profile=profile,
    )
