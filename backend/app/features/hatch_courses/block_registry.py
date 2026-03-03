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
                "Mentions \"we've looked at a few tools\" - dig into what's been missing.",
                '"No time for another demo" - clarify impact of status quo.',
            ],
            "concepts": [
                "Discovery is about understanding, not presenting.",
                "Open-ended questions reveal true needs.",
            ],
            "keyTakeaway": "One idea per call: understand one clear need before offering a solution.",
        },
    },
    "key_takeaway": {
        "description": "Key takeaway block summarizing the single most important idea from the section.",
        "content_schema": {
            "headline": "string — short headline (e.g. 'The one idea')",
            "body": "string — 1-2 sentences explaining the takeaway",
            "points": "string[] — optional 2-4 bullet points reinforcing the idea",
        },
        "generation_guidelines": (
            "Headline should be memorable. Body should be actionable. "
            "Points can repeat or expand the headline in different words."
        ),
        "example": {
            "headline": "One idea per call",
            "body": "Understand one clear need before offering a solution. Don't pile on features.",
            "points": [
                "Discovery is about understanding, not presenting.",
                "One clear need is better than five vague ones.",
            ],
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
    "quick_answer": {
        "description": "Timed scenario where the learner types or says a short response to a prospect quote.",
        "content_schema": {
            "scenario": "string — prospect quote or situation (1-2 sentences)",
            "instruction": "string — what the learner should do (optional)",
            "criteria": "string[] — optional 2-3 criteria for a good answer",
            "exampleGood": "string — example of a strong response (optional)",
            "placeholder": "string — placeholder for the input (optional)",
            "timeLimitSeconds": "number — countdown in seconds, e.g. 15 (optional)",
        },
        "generation_guidelines": (
            "Scenario should be a realistic prospect line. "
            "instruction can say e.g. 'Type your reply in the box.' "
            "exampleGood helps learners without giving the answer away."
        ),
        "example": {
            "scenario": 'Prospect says: "This is more than we planned to spend."',
            "instruction": "What would you say? Type your reply.",
            "criteria": ["Acknowledge the concern", "Reframe to value"],
            "exampleGood": "I hear you. What would need to be true for the ROI to make sense for you?",
            "timeLimitSeconds": 30,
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
    "flashcard": {
        "description": "Flashcard block with front/back pairs for quick recall (e.g. objection → response).",
        "content_schema": {
            "cards": "array of { front: string, back: string } — 3-6 cards",
            "tip": "string — optional tip shown after cards (e.g. 'Practice saying the response out loud.')",
        },
        "generation_guidelines": (
            "front is the cue (objection, term, or question). back is the answer or response. "
            "Keep each side to 1-2 sentences. Use the company's real objections and language."
        ),
        "example": {
            "cards": [
                {
                    "front": "Prospect: 'We've looked at a few tools already.'",
                    "back": "Which tools, and what's been missing so far?",
                },
                {
                    "front": "Prospect: 'No time for another demo.'",
                    "back": "What would need to be true for 15 minutes to be worth it?",
                },
            ],
            "tip": "Practice saying the response out loud.",
        },
    },
    "icp_profile_highlight": {
        "description": "ICP profile block: learner identifies key points from a prospect brief.",
        "content_schema": {
            "instruction": "string — what the learner should do (e.g. 'Select the key points you see.')",
            "profile": "object { name?, role?, company?, quote?, bullets? } — prospect brief",
            "keyPointOptions": "string[] — 4-6 options (mix of correct and distractors)",
            "suggestedKeys": "string[] — optional expert key points shown after Continue",
        },
        "generation_guidelines": (
            "Profile should match the module's prospect. keyPointOptions should include 2-3 real "
            "insights and 2-3 plausible distractors. suggestedKeys can match the best options."
        ),
        "example": {
            "instruction": "Which of these are key points to use in the call? Select all that apply.",
            "profile": {
                "name": "Jordan",
                "role": "VP Sales",
                "company": "Mid-market SaaS",
                "bullets": ["Looked at 3 tools", "Wants ROI clarity"],
            },
            "keyPointOptions": [
                "Wants ROI clarity",
                "Has looked at 3 tools",
                "Likes demos",
                "Needs technical sign-off",
            ],
            "suggestedKeys": ["Wants ROI clarity", "Has looked at 3 tools"],
        },
    },
    "signal_match": {
        "description": "Pattern match: learner matches prospect signals to their meaning.",
        "content_schema": {
            "instruction": "string — what the learner should do",
            "pairs": "array of { signal: string, meaning: string } — 3-5 pairs (signal = quote/symptom, meaning = interpretation)",
        },
        "generation_guidelines": (
            "signal is a quote or observable (e.g. 'Mentions budget twice'). "
            "meaning is what it implies (e.g. 'Price sensitivity'). Pairs should be practical for sales."
        ),
        "example": {
            "instruction": "Match each signal to what it likely means.",
            "pairs": [
                {
                    "signal": "We've looked at a few tools already.",
                    "meaning": "Has had disappointing experiences",
                },
                {"signal": "I need to loop in my team.", "meaning": "Not sole decision-maker"},
            ],
        },
    },
    "phrase_picker": {
        "description": "Multi-select: which phrases would you say? Learner selects all that apply.",
        "content_schema": {
            "scenario": "string — prospect quote or situation",
            "instruction": "string — e.g. 'Which would you say? Select all that apply.' (optional)",
            "phrases": "string[] — 4-6 phrase options",
            "correctIndices": "number[] — 0-based indices of good phrases",
            "feedbackRight": "string — optional feedback when correct",
            "feedbackWrong": "string — optional feedback when wrong",
        },
        "generation_guidelines": (
            "phrases should mix strong and weak replies. correctIndices list the indices of acceptable "
            "phrases. At least one should be correct; 1-2 distractors are typical."
        ),
        "example": {
            "scenario": "Prospect says: 'This is more than we planned to spend.'",
            "instruction": "Which of these would you say? Select all that apply.",
            "phrases": [
                "Our ROI typically pays back in 6 months.",
                "What would need to be true for the investment to make sense?",
                "We can discount if you sign today.",
                "I hear you. What's driving the budget concern?",
            ],
            "correctIndices": [1, 3],
            "feedbackRight": "Acknowledging and exploring is stronger than pitching or discounting.",
            "feedbackWrong": "Avoid leading with ROI or discount. Explore their concern first.",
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
