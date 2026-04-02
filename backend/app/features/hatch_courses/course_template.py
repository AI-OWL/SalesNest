"""
Static course template: 6 defined modules with fixed block flows.

Structure is fixed; content is personalized by AI when generating.
"""

# Screen types (from screenFlowTypes) for block_flow
# intro, read, quiz, activity_* (incl. personality_jukebox, iceberg_dig, push_or_pause, wire_tap, dressing_room), complete, arena_*

STATIC_COURSE_TEMPLATE = {
    "title": "Sales Fundamentals",
    "description": "Build product knowledge, ICP understanding, objection handling, and conversation mastery. Content is personalized to your company.",
    "modules": [
        # Module 1 — Understanding the Product
        {
            "title": "Understanding the Product",
            "description": "Understand what the product actually does for the buyer and why it wins, by turning features into outcomes and judging strong vs weak pitches.",
            "order_index": 1,
            "content_types": [
                "intro",
                "read",
                "quiz",
                "activity_so_what",
                "read",
                "quiz",
                "activity_pitch_judge",
                "complete",
            ],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        # Module 2 — Who the Buyer Is
        {
            "title": "Who the Buyer Is",
            "description": "Define the ICP and practice qualifying and disqualifying prospects against it.",
            "order_index": 2,
            "content_types": [
                "intro",
                "read",
                "quiz",
                "activity_qualification_funnel",
                "read",
                "quiz",
                "activity_personality_jukebox",
                "read",
                "quiz",
                "activity_dressing_room",
                "read",
                "quiz",
                "activity_qualification_funnel",
                "complete",
            ],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        # Module 3 — Reading the Buyer
        {
            "title": "Reading the Buyer",
            "description": "Spot buying signals and practice reading a prospect's intent from activity and LinkedIn.",
            "order_index": 3,
            "content_types": [
                "intro",
                "read",
                "quiz",
                "activity_signal_decoder",
                "read",
                "quiz",
                "activity_wire_tap",
                "read",
                "quiz",
                "activity_linkedin_autopsy",
                "read",
                "quiz",
                "activity_iceberg_dig",
                "read",
                "quiz",
                "activity_signal_decoder",
                "complete",
            ],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        # Module 4 — Understanding Objections
        {
            "title": "Understanding Objections",
            "description": "Study common objection patterns and practice breaking down what went wrong in failed calls.",
            "order_index": 4,
            "content_types": [
                "intro",
                "read",
                "quiz",
                "activity_objection_autopsy",
                "read",
                "quiz",
                "activity_objection_autopsy",
                "complete",
            ],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        # Module 5 — Handling Objections Live
        {
            "title": "Handling Objections Live",
            "description": "Handle objections under pressure in live scenarios, then reflect on what to adjust.",
            "order_index": 5,
            "content_types": [
                "intro",
                "read",
                "quiz",
                "activity_push_or_pause",
                "read",
                "quiz",
                "activity_call_kill",
                "read",
                "quiz",
                "activity_objection_autopsy",
                "quiz",
                "activity_call_kill",
                "complete",
            ],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        # Module 6 — Conversation Arena
        {
            "title": "Conversation Arena",
            "description": "Train the conversation end-to-end: your pitch, discovery, objection handling (reframe + solution), closing — then a final full call. Brief → practice call → mentor debrief after each stage.",
            "order_index": 6,
            "content_types": ["arena_intro"],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
            "archetype": "arena",
        },
    ],
}


def get_static_scaffolding(
    course_title: str = None,
    course_description: str = None,
) -> dict:
    """Return scaffolding dict from static template, with optional overrides."""
    out = {
        "title": course_title or STATIC_COURSE_TEMPLATE["title"],
        "description": course_description or STATIC_COURSE_TEMPLATE["description"],
        "modules": [],
    }
    for mod in STATIC_COURSE_TEMPLATE["modules"]:
        out["modules"].append(
            {
                "title": mod["title"],
                "description": mod["description"],
                "content_types": mod["content_types"],
                "has_milestone_call": mod["has_milestone_call"],
                "has_assessment_quiz": mod["has_assessment_quiz"],
                "archetype": mod.get("archetype"),
            }
        )
    return out
