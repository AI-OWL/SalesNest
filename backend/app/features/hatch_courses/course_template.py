"""
Static course template: 7 defined modules with fixed block flows.

Structure is fixed; content is personalized by AI when generating.
"""

# Screen types (from screenFlowTypes) for block_flow
# intro, read, quiz, activity_*, note_*, read_personality_types, complete, arena_*

STATIC_COURSE_TEMPLATE = {
    "title": "Sales Fundamentals",
    "description": "Build product knowledge, problem-fit qualifying, reading the buyer, timing follow-ups, objection mastery, and conversation practice. Content is personalized to your company.",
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
            "description": "Qualify by problem-fit — not company demographics. Confirm who you serve, then practice spotting fit, personality, and approach.",
            "order_index": 2,
            "content_types": [
                "intro",
                "read",
                "quiz",
                "note_icp_verify",
                "activity_qualification_funnel",
                "read_personality_types",
                "quiz",
                "activity_personality_jukebox",
                "note_icp_verify",
                "activity_dressing_room",
                "complete",
            ],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        # Module 3 — Reading the Buyer
        {
            "title": "Reading the Buyer",
            "description": "Read signals from profiles and LinkedIn, then from live conversation; finish with the iceberg — surface vs true motivation.",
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
                "activity_iceberg_dig",
                "complete",
            ],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        # Module 4 — Push, Back Off & Follow Up
        {
            "title": "Push, Back Off & Follow Up",
            "description": "When to advance vs pause, and how to follow up without lazy jargon — bridge the gap to the last real conversation.",
            "order_index": 4,
            "content_types": [
                "intro",
                "read",
                "quiz",
                "activity_push_or_pause",
                "read",
                "quiz",
                "activity_bridge_builder",
                "complete",
            ],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        # Module 5 — Understanding Objections
        {
            "title": "Understanding Objections",
            "description": "What objections are, the five types reps actually hear, and the acknowledge → clarify → reframe muscle — before autopsy practice.",
            "order_index": 5,
            "content_types": [
                "intro",
                "read",
                "quiz",
                "read",
                "quiz",
                "read",
                "quiz",
                "activity_objection_autopsy",
                "complete",
            ],
            "has_milestone_call": False,
            "has_assessment_quiz": False,
        },
        # Module 6 — Handling Objections Live
        {
            "title": "Handling Objections Live",
            "description": "Personality-aware mindset before live drills: same objection, different approach by type — then call simulators and autopsy.",
            "order_index": 6,
            "content_types": [
                "intro",
                "read",
                "quiz",
                "note_personality_adapt",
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
        # Module 7 — Conversation Arena
        {
            "title": "Conversation Arena",
            "description": "Train the conversation end-to-end: your pitch, discovery, objection handling (reframe + solution), closing — then a final full call. Brief → practice call → mentor debrief after each stage.",
            "order_index": 7,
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
