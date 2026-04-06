"""
Module manifest for Hatch courses: fixed titles/descriptions and required activities.
Block flows are planned by AI; bridging screens (intro/read/quiz/complete) are not listed here.
"""

# Mirrors frontend `ScreenType` in
# frontend/src/features/hatch-course-rooms/screenFlow/screenFlowTypes.ts
VALID_BLOCK_TYPES = (
    "intro",
    "read",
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
    "activity_bridge_builder",
    "arena_intro",
    "situation_brief",
    "situation_brief_2",
    "arena_call",
    "arena_mentor",
    "complete",
)

# One entry per module, course order (from STATIC_COURSE_TEMPLATE).
MODULE_MANIFEST = [
    {
        "title": "Understanding the Product",
        "description": "Understand what the product actually does for the buyer and why it wins, by turning features into outcomes and judging strong vs weak pitches.",
        "activities": ["activity_so_what", "activity_pitch_judge"],
    },
    {
        "title": "Who the Buyer Is",
        "description": "Qualify by problem-fit — not company demographics. Confirm who you serve, then practice spotting fit, personality, and approach.",
        "activities": [
            "note_icp_verify",
            "activity_qualification_funnel",
            "read_personality_types",
            "activity_personality_jukebox",
            "note_icp_verify",
            "activity_dressing_room",
        ],
    },
    {
        "title": "Reading the Buyer",
        "description": "Read signals from profiles and LinkedIn, then from live conversation; finish with the iceberg — surface vs true motivation.",
        "activities": ["activity_signal_decoder", "activity_wire_tap", "activity_iceberg_dig"],
    },
    {
        "title": "Push, Back Off & Follow Up",
        "description": "When to advance vs pause, and how to follow up without lazy jargon — bridge the gap to the last real conversation.",
        "activities": ["activity_push_or_pause", "activity_bridge_builder"],
    },
    {
        "title": "Understanding Objections",
        "description": "What objections are, the five types reps actually hear, and the acknowledge → clarify → reframe muscle — before autopsy practice.",
        "activities": ["activity_objection_autopsy"],
    },
    {
        "title": "Handling Objections Live",
        "description": "Personality-aware mindset before live drills: same objection, different approach by type — then call simulators and autopsy.",
        "activities": [
            "note_personality_adapt",
            "activity_call_kill",
            "activity_objection_autopsy",
            "activity_call_kill",
        ],
    },
    {
        "title": "Conversation Arena",
        "description": "Train the conversation end-to-end: your pitch, discovery, objection handling (reframe + solution), closing — then a final full call. Brief → practice call → mentor debrief after each stage.",
        "activities": [],
        "archetype": "arena",
    },
]
