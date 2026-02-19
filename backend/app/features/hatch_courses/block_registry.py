"""
Block Registry - Single-source-of-truth catalog of all 7 block types
for the Hatch Course Rooms content generation system.

Each entry describes the block type so the AI content generator can
produce structured output matching the frontend's expected schema.
"""

BLOCK_CATALOG = {
    "intro": {
        "description": "Welcome block introducing the mission. Sets context and lists what the learner will do.",
        "content_schema": {
            "body": "string — welcome/intro copy (1-3 paragraphs)",
            "whatYoullDo": "string[] — 3-5 bullet points of what happens in this module",
        },
        "generation_guidelines": (
            "Write a warm, concise welcome. Address the learner directly ('you'). "
            "Keep body to 2-3 sentences. whatYoullDo bullets should preview each "
            "upcoming block type without spoiling specifics."
        ),
        "example": {
            "body": "This mission is about running discovery calls that uncover needs and set clear next steps. You'll review a prospect brief, compare strong vs weak replies, answer scenario questions, then practice a short call.",
            "whatYoullDo": [
                "Review the prospect dossier and pain signals (Intel)",
                "Compare weak vs strong replies (Game Plan)",
                "Answer scenario-based questions (Checkpoint)",
                "Run a practice call with an AI prospect (The Call)",
                "See what happened and commit to one next step (What Happened)",
            ],
        },
    },
    "read": {
        "description": "Intel / reading block with a prospect dossier, pain signals, concepts, and a key takeaway.",
        "content_schema": {
            "body": "string — main reading content (2-4 paragraphs)",
            "concepts": "string[] — 2-4 key concepts (optional)",
            "examples": "string[] — real-world examples (optional)",
            "keyTakeaway": "string — one-sentence takeaway (optional)",
            "prospectDossier": "object { name, role, company, context } — prospect brief (optional)",
            "painSignals": "string[] — signals to listen for in conversations (optional)",
        },
        "generation_guidelines": (
            "Write practical, actionable content. Use the company's actual product/ICP. "
            "If the module involves a call scenario, include a prospectDossier and painSignals. "
            "Concepts should be memorable one-liners. keyTakeaway is the single most important idea."
        ),
        "example": {
            "body": "Before the call, review who you're talking to and what to listen for. Discovery is about understanding their world first.",
            "prospectDossier": {
                "name": "Jordan Chen",
                "role": "VP Sales",
                "company": "Mid-market SaaS",
                "context": "Busy, open to ideas but has looked at a few tools already.",
            },
            "painSignals": [
                'Mentions "we\'ve looked at a few tools" - dig into what\'s been missing.',
                '"No time for another demo" - clarify impact of status quo.',
            ],
            "concepts": [
                "Discovery is about understanding, not presenting.",
                "Open-ended questions reveal true needs.",
            ],
            "keyTakeaway": "One idea per call: understand one clear need before offering a solution.",
        },
    },
    "game_plan": {
        "description": "Coach block showing good vs bad reply comparisons. Learner reveals the strong reply.",
        "content_schema": {
            "comparisons": "array of { badReply: string, goodReply: string, why: string } — 2-3 pairs",
        },
        "generation_guidelines": (
            "Each comparison should contrast a common weak response with a strong alternative. "
            "badReply is what a typical rep would say. goodReply is the better approach. "
            "why explains the principle behind the improvement in 1-2 sentences."
        ),
        "example": {
            "comparisons": [
                {
                    "badReply": "Our integrations are best-in-class. Let me show you.",
                    "goodReply": "Which tools have you looked at, and what's been missing so far?",
                    "why": "Asking what's been missing keeps the focus on their needs instead of your features.",
                },
                {
                    "badReply": "We have a dedicated integration team.",
                    "goodReply": "What would need to be true for an integration to work for your stack?",
                    "why": "Invites them to name criteria instead of you defending your product.",
                },
            ],
        },
    },
    "quiz": {
        "description": "Checkpoint block with scenario-based multiple-choice questions.",
        "content_schema": {
            "questions": "array of { scenario: string, options: string[], correctIndex: number, feedbackRight: string, feedbackWrong: string } — 2-4 questions",
        },
        "generation_guidelines": (
            "Each question starts with a realistic prospect quote or situation. "
            "Provide 3-4 options. correctIndex is 0-based. "
            "feedbackRight explains why it's good. feedbackWrong explains the common mistake. "
            "Questions should test judgment, not trivia."
        ),
        "example": {
            "questions": [
                {
                    "scenario": 'Prospect says: "We\'ve looked at a few tools already."',
                    "options": [
                        "Our integrations are best-in-class. Let me show you.",
                        "Which tools have you looked at, and what's been missing so far?",
                        "We have a dedicated integration team.",
                        "I'll send you our integration docs.",
                    ],
                    "correctIndex": 1,
                    "feedbackRight": "Asking what's been missing keeps the focus on their needs.",
                    "feedbackWrong": "Leading with your product can sound pitchy. Explore their experience first.",
                },
            ],
        },
    },
    "interactive_call": {
        "description": "Practice call block where the learner talks to an AI prospect.",
        "content_schema": {
            "scenario": "string — brief scenario description (1-2 sentences)",
            "persona": "string — who the prospect is (role, company type)",
            "emotion": "string — prospect mood: 'skeptical' | 'curious' | 'rushed' | 'neutral'",
            "phases": "string[] — call phases from: 'discovery', 'pitch', 'objection', 'close'",
            "coachingHints": "string[] — 3-5 coaching hints shown during the call",
        },
        "generation_guidelines": (
            "Scenario should set up a realistic 10-15 minute call. "
            "Persona should match the module's prospect dossier if one exists. "
            "Choose an emotion that creates a realistic challenge. "
            "coachingHints should guide the learner without giving away exact words."
        ),
        "example": {
            "scenario": "You're on a 15-minute call with Jordan (VP Sales). They said they're open to ideas.",
            "persona": "VP Sales, mid-market SaaS",
            "emotion": "curious",
            "phases": ["discovery", "pitch", "objection", "close"],
            "coachingHints": [
                "Start with one open-ended question about their current process.",
                "After they answer, summarize back before asking the next question.",
                "If they mention competitors, ask what's been missing so far.",
            ],
        },
    },
    "reflection": {
        "description": "Short open-ended reflection prompt where the learner writes a brief response.",
        "content_schema": {
            "prompt": "string — the reflection question",
            "placeholder": "string — example answer shown as placeholder text",
        },
        "generation_guidelines": (
            "Ask one specific, actionable question. "
            "The placeholder should show a concrete example answer. "
            "Focus on what the learner will do differently, not what they learned."
        ),
        "example": {
            "prompt": "What one thing will you do differently on your next discovery call?",
            "placeholder": "e.g. I will ask one more 'what's been missing?' before mentioning our product.",
        },
    },
    "debrief": {
        "description": "What-happened block showing a consequence email, skill scores, and a commitment prompt.",
        "content_schema": {
            "consequenceEmail": "string — narrative of what the prospect took away from the call (2-3 sentences)",
            "skillScores": "object { skillName: number } — skill scores out of 100 (optional, 2-4 skills)",
            "commitmentPrompt": "string — prompt for a real-world commitment",
            "commitmentPlaceholder": "string — example commitment shown as placeholder",
        },
        "generation_guidelines": (
            "consequenceEmail should read like a brief internal summary of what happened. "
            "Include a concrete next step that resulted from the call. "
            "skillScores should reflect the module's focus skills (e.g. listening, discovery, value_framing). "
            "commitmentPrompt should ask for one specific, doable action."
        ),
        "example": {
            "consequenceEmail": "Jordan left the call with a clear next step: you'll send a short proposal that ties your solution to the two pains they named. They agreed to review by Friday and loop in their technical lead.",
            "skillScores": {"listening": 85, "discovery": 78, "value_framing": 72},
            "commitmentPrompt": "What one thing will you do differently on your next discovery call?",
            "commitmentPlaceholder": "e.g. I will ask one more 'what's been missing?' before mentioning our product.",
        },
    },
}


def build_block_catalog_prompt() -> str:
    """Format the block registry into prompt-injectable text for the AI content generator."""
    lines = ["BLOCK TYPE CATALOG", "=" * 60, ""]
    lines.append(
        "You must produce a JSON object with a single key 'blocks' containing an array "
        "of block objects. Each block has: { type, title, content }."
    )
    lines.append("")

    for block_type, entry in BLOCK_CATALOG.items():
        lines.append(f"--- {block_type.upper()} ---")
        lines.append(f"Description: {entry['description']}")
        lines.append("Content schema:")
        for field, desc in entry["content_schema"].items():
            lines.append(f"  - {field}: {desc}")
        lines.append(f"Guidelines: {entry['generation_guidelines']}")
        lines.append("")

    return "\n".join(lines)
