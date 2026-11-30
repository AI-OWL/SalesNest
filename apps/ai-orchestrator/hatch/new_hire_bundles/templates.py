"""
Heuristic lesson bundles per new-hire module (wireframe-aligned). Used when LLM fails or as base for merge.
"""

from __future__ import annotations

from typing import Any, Dict

from .shared import (
    examples_lesson,
    guided_practice,
    sections_lesson,
    standard_assessment,
    standard_quiz,
    supervised_practice_call,
)


def discovery_bundle(name: str) -> Dict[str, Any]:
    return {
        "read_discovery_purpose": sections_lesson(
            "Lesson 1 — Purpose of Discovery",
            "Lesson 1",
            [
                {
                    "heading": "Learning Content",
                    "items": [],
                    "body": (
                        "Discovery is about curiosity, not pitching. Like a doctor's diagnosis — "
                        "understand the problem before prescribing a solution."
                    ),
                },
            ],
        ),
        "read_discovery_questions": sections_lesson(
            "Lesson 2 — Asking Better Questions",
            "Lesson 2",
            [
                {
                    "heading": "Use open-ended framing:",
                    "items": [
                        "Can you walk me through…",
                        "How has that been affecting your team?",
                        "What does success look like for you?",
                        "Help me understand…",
                    ],
                    "body": "Open questions reduce pressure and get the buyer talking.",
                },
            ],
        ),
        "read_discovery_listening": sections_lesson(
            "Lesson 3 — Active Listening",
            "Lesson 3",
            [
                {
                    "heading": "Listen for:",
                    "items": [
                        "pacing changes",
                        "hesitation",
                        "emphasis patterns",
                        "what they repeat",
                    ],
                    "body": "Validate what you heard before moving forward.",
                },
            ],
        ),
        "read_discovery_pain_motivation": sections_lesson(
            "Lesson 4 — Uncovering Pain & Motivation",
            "Lesson 4",
            [
                {
                    "heading": "Connect operational pain to emotional motivation:",
                    "items": [
                        "lost time",
                        "frustration",
                        "risk",
                        "urgency to change",
                    ],
                    "body": "Admins can customize qualification guidelines for your team.",
                },
            ],
        ),
        "read_discovery_rapport": sections_lesson(
            "Lesson 5 — Building Rapport",
            "Lesson 5",
            [
                {
                    "heading": "Build rapport naturally:",
                    "items": [
                        "match their pace",
                        "avoid forced enthusiasm",
                        "read whether they want small talk or direct execution",
                    ],
                    "body": "Trust comes from professionalism, not scripts.",
                },
            ],
        ),
        "read_discovery_flow": sections_lesson(
            "Lesson 6 — Controlling Conversation Flow",
            "Lesson 6",
            [
                {
                    "heading": "Guide the call toward the objective:",
                    "items": [
                        "acknowledge tangents politely",
                        "bridge back with a question",
                        "summarize before advancing",
                    ],
                    "body": "Stay consultative without losing structure.",
                },
            ],
        ),
        "read_discovery_examples": examples_lesson(
            "Lesson 2",
            [
                {
                    "topic": "Discovery question",
                    "prospectQuestion": "We're pretty busy right now.",
                    "goodResponse": (
                        "Totally fair — can you walk me through what's taking most of your team's time?"
                    ),
                    "goodWhyItems": ["open-ended", "curious", "no pitch"],
                    "badResponse": f"Let me tell you everything {name} can do for you.",
                    "badWhyItems": ["self-focused", "no discovery", "overwhelming"],
                },
            ],
        ),
        "read_discovery_practice_intro": guided_practice(
            [
                "expressive buyers",
                "distracted buyers",
                "frustrated buyers",
            ],
            [
                "active listening",
                "open-ended questions",
                "natural rapport",
            ],
        ),
        "quiz": standard_quiz(
            "What is the primary goal of discovery?",
            [
                "Understand the buyer's situation before presenting solutions",
                "Deliver a full product overview quickly",
                "Overcome objections with feature proof",
                "Close on the first call",
            ],
        ),
        "module_practice_call": supervised_practice_call(
            "Discovery",
            (
                "You're calling a buyer who agreed to a short conversation. They have real "
                "problems but will only open up if you ask strong questions. This supervised "
                "practice is not scored — apply discovery before you pitch."
            ),
            [
                "Ask an open-ended question",
                "Listen and reflect what you heard",
                "Connect pain before presenting",
            ],
            primary_objection="We're pretty busy — why spend time on discovery?",
        ),
        "module_assessment": standard_assessment(
            "Discovery",
            (
                "You're calling a buyer who agreed to a short conversation. They have real "
                "problems but will only open up if you ask strong questions. Practice discovery — "
                "if you pitch too early, they'll stay guarded."
            ),
            [
                "Ask strong open-ended questions",
                "Demonstrate active listening",
                "Connect pain to motivation",
            ],
            [
                "I'm busy — why should I open up about our internal problems?",
                "We've talked to other vendors. How do you usually learn our situation?",
                "If I give you five minutes, what do you need to understand first?",
            ],
            ["question quality", "listening", "rapport", "pain clarity"],
        ),
    }


def solutions_bundle(name: str) -> Dict[str, Any]:
    return {
        "read_solutions_positioning": sections_lesson(
            "Lesson 1 — Solution Positioning",
            "Lesson 1",
            [
                {
                    "heading": "Position only what matters:",
                    "items": [
                        "tie to pains they shared",
                        "skip irrelevant features",
                        "use their language",
                    ],
                    "body": f"Customize every presentation to what {name} buyers said in discovery.",
                },
            ],
        ),
        "read_solutions_pain_value": sections_lesson(
            "Lesson 2 — Connecting Pain to Value",
            "Lesson 2",
            [
                {
                    "heading": "Bridge pain → outcome:",
                    "items": [
                        "name the pain",
                        "state the outcome",
                        "offer proof briefly",
                    ],
                    "body": "One clear line beats a feature list.",
                },
            ],
        ),
        "read_solutions_simplicity": sections_lesson(
            "Lesson 3 — Simplicity in Communication",
            "Lesson 3",
            [
                {
                    "heading": "Keep it simple:",
                    "items": [
                        "short sentences",
                        "one idea at a time",
                        "check understanding",
                    ],
                    "body": "If they look confused, simplify — don't add more detail.",
                },
            ],
        ),
        "read_solutions_confidence": sections_lesson(
            "Lesson 4 — Presenting Solutions Confidently",
            "Lesson 4",
            [
                {
                    "heading": "Confident delivery:",
                    "items": [
                        "calm pace",
                        "clear recommendation",
                        "invite questions",
                    ],
                    "body": "Confidence is clarity, not volume.",
                },
            ],
        ),
        "read_solutions_examples": examples_lesson(
            "Lesson 2",
            [
                {
                    "topic": "Pain to value",
                    "prospectQuestion": "Onboarding takes too long.",
                    "goodResponse": (
                        "So ramp time is the leak — teams like yours use us to get reps "
                        "conversation-ready before live calls. Does that match what you're seeing?"
                    ),
                    "goodWhyItems": ["reflects pain", "clear outcome", "checks understanding"],
                    "badResponse": "We have AI, analytics, integrations, and custom workflows.",
                    "badWhyItems": ["feature dump", "not tied to pain"],
                },
            ],
        ),
        "read_solutions_practice_intro": guided_practice(
            [],
            ["connect discovery notes to a tailored solution story"],
        ),
        "quiz": standard_quiz(
            "Best solution presentation approach?",
            [
                "Address only pains the buyer shared, in their words",
                "Cover every product capability for completeness",
                "Lead with company history",
                "Skip discovery and present pricing",
            ],
        ),
        "module_practice_call": supervised_practice_call(
            "Presenting Solutions",
            (
                "You're following up with a buyer who already shared pains in discovery. "
                "Present a tailored solution in plain language — supervised practice, not scored."
            ),
            [
                "Reference pains they shared",
                "Map pain to a clear outcome",
                "Confirm understanding before going deeper",
            ],
            primary_objection="Remind me what problem you think I have — then how you help.",
        ),
        "module_assessment": standard_assessment(
            "Presenting Solutions",
            "You're following up with a buyer who already shared their pains. Present a "
            "tailored solution in plain language — if you dump features or jargon, they'll "
            "ask you to reconnect to the problems they told you about.",
            [
                "Connect pain to value",
                "Keep language simple",
                "Present with confidence",
            ],
            [
                "Remind me what problem you think I have — then how you help.",
                "Say that again without the jargon.",
                "What proof would make this credible for someone like me?",
            ],
        ),
    }


def objection_bundle(name: str) -> Dict[str, Any]:
    return {
        "read_objection_understanding": sections_lesson(
            "Lesson 1 — Understanding Objections",
            "Lesson 1",
            [
                {
                    "heading": "Objections are information",
                    "items": ["concern", "missing context", "risk"],
                    "body": "",
                }
            ],
        ),
        "read_objection_listening": sections_lesson(
            "Lesson 2 — Listening Before Responding",
            "Lesson 2",
            [
                {
                    "heading": "Pause and clarify",
                    "items": ["reflect", "ask one clarifier", "then respond"],
                    "body": "",
                }
            ],
        ),
        "read_objection_common": sections_lesson(
            "Lesson 3 — Common Objections",
            "Lesson 3",
            [
                {
                    "heading": "Prepare for:",
                    "items": ["price", "timing", "status quo", "competition", "trust"],
                    "body": f"Use DNA objections profile for {name}.",
                },
            ],
        ),
        "read_objection_confidence": sections_lesson(
            "Lesson 4 — Confidence Under Pressure",
            "Lesson 4",
            [
                {
                    "heading": "Stay composed",
                    "items": ["slow down", "breathe", "answer directly"],
                    "body": "",
                }
            ],
        ),
        "read_objection_redirect": sections_lesson(
            "Lesson 5 — Redirecting Conversations",
            "Lesson 5",
            [
                {
                    "heading": "Redirect with purpose",
                    "items": ["acknowledge", "clarify", "bridge to next step"],
                    "body": "",
                }
            ],
        ),
        "read_objection_examples": examples_lesson(
            "Lesson 3",
            [
                {
                    "topic": "Price objection",
                    "prospectQuestion": "This seems expensive.",
                    "goodResponse": "Fair — compared to what outcome are you measuring cost?",
                    "goodWhyItems": ["calm", "curious", "reframes value"],
                    "badResponse": "We can discount if you sign today.",
                    "badWhyItems": ["defensive", "rushed", "weak positioning"],
                },
            ],
        ),
        "read_objection_practice_intro": guided_practice(
            ["skeptical", "rushed", "price-focused buyers"],
            ["listen first", "clarify", "respond with confidence"],
        ),
        "quiz": standard_quiz(
            "First move on an objection?",
            [
                "Listen and clarify what they mean",
                "Immediately defend with features",
                "End the call",
                "Change subject",
            ],
        ),
        "module_practice_call": supervised_practice_call(
            "Objection Handling",
            (
                "A buyer pushes back on price and timing. Clarify what they mean, stay calm, "
                "and respond with credibility. Supervised practice — not scored."
            ),
            [
                "Pause and acknowledge the concern",
                "Ask one clarifying question",
                "Respond with a credible next step",
            ],
            primary_objection="This seems expensive compared to what we pay now.",
        ),
        "module_assessment": standard_assessment(
            "Objection Handling",
            "You're on a call with a buyer who has layered concerns about price, timing, "
            "and risk. Listen, clarify, and respond credibly — stay calm when they push back.",
            ["Listen before responding", "Clarify concerns", "Redirect professionally"],
            [
                "This feels expensive compared to what we pay now — convince me otherwise.",
                "We're not ready this quarter. Why should I keep talking?",
            ],
        ),
    }


def close_bundle(name: str) -> Dict[str, Any]:
    return {
        "read_close_signals": sections_lesson(
            "Lesson 1 — Recognizing Buying Signals",
            "Lesson 1",
            [
                {
                    "heading": "Signals",
                    "items": ["timeline questions", "stakeholder intro", "implementation talk"],
                    "body": "",
                }
            ],
        ),
        "read_close_commitment": sections_lesson(
            "Lesson 2 — Asking for Commitment",
            "Lesson 2",
            [
                {
                    "heading": "Ask clearly",
                    "items": ["one next step", "mutual agreement", "confirm owners and date"],
                    "body": "",
                }
            ],
        ),
        "read_close_confidence": sections_lesson(
            "Lesson 3 — Confidence During the Close",
            "Lesson 3",
            [
                {
                    "heading": "Close with calm confidence",
                    "items": ["assume the conversation continues", "no pressure tactics"],
                    "body": "",
                }
            ],
        ),
        "read_close_hesitation": sections_lesson(
            "Lesson 4 — Handling Hesitation Near the End",
            "Lesson 4",
            [
                {
                    "heading": "Near the end",
                    "items": ["name the stall", "ask what is missing", "offer a small safe step"],
                    "body": "",
                }
            ],
        ),
        "read_close_examples": examples_lesson(
            "Lesson 2",
            [
                {
                    "topic": "Commitment ask",
                    "prospectQuestion": "This sounds interesting.",
                    "goodResponse": "Great — should we book 30 minutes with your team next Tuesday or Thursday?",
                    "goodWhyItems": ["clear", "specific", "low friction"],
                    "badResponse": "Let me know if you want to move forward sometime.",
                    "badWhyItems": ["vague", "no commitment"],
                },
            ],
        ),
        "read_close_practice_intro": guided_practice(
            [], ["recognize signals", "ask for commitment", "handle hesitation"]
        ),
        "quiz": standard_quiz(
            "Strong close?",
            [
                "Specific mutual next step with date",
                "Send a brochure and hope",
                "Repeat the pitch",
                "Hang up quickly",
            ],
        ),
        "module_practice_call": supervised_practice_call(
            "Your Close",
            (
                "A buyer is almost ready but has last-minute hesitation. Recognize signals, "
                "ask for commitment calmly, and handle stall without pressure. Supervised — not scored."
            ),
            [
                "Notice buying signals in what they say",
                "Ask for a specific mutual next step",
                "Handle hesitation with calm curiosity",
            ],
            primary_objection="I'm almost ready but still hesitant — what are you asking me to do next?",
        ),
        "module_assessment": standard_assessment(
            "Your Close",
            "You're speaking with a buyer who is almost ready to move forward but has "
            "last-minute hesitation. Ask for commitment confidently and handle their "
            "concerns without being pushy.",
            ["Recognize buying signals", "Ask for commitment", "Stay professional under pressure"],
            [
                "I'm almost ready but still hesitant — what are you asking me to do next?",
                "Who else on my side would you expect to involve before we commit?",
            ],
        ),
    }


def voicemail_bundle(name: str) -> Dict[str, Any]:
    return {
        "read_voicemail_structure": sections_lesson(
            "Lesson 1 — Structure of a Strong Voicemail",
            "Lesson 1",
            [
                {
                    "heading": "Include:",
                    "items": [
                        "who you are",
                        "why you're calling",
                        "one value hook",
                        "callback ask",
                    ],
                    "body": "Under 30 seconds.",
                },
            ],
        ),
        "read_voicemail_delivery": sections_lesson(
            "Lesson 2 — Tone & Delivery",
            "Lesson 2",
            [{"heading": "Sound", "items": ["warm", "confident", "not rushed"], "body": ""}],
        ),
        "read_voicemail_concise": sections_lesson(
            "Lesson 3 — Keeping Voicemails Concise",
            "Lesson 3",
            [
                {
                    "heading": "Cut fluff",
                    "items": ["one reason to call back", "no feature lists"],
                    "body": "",
                }
            ],
        ),
        "read_voicemail_examples": examples_lesson(
            "Lesson 1",
            [
                {
                    "topic": "Voicemail",
                    "prospectQuestion": "Outbound VM",
                    "goodResponse": (
                        f"Hi Jordan, Alex with {name} — we help sales teams shorten ramp with practice "
                        "before live calls. Worth a quick chat this week? I'll follow up by email."
                    ),
                    "goodWhyItems": ["concise", "value", "clear CTA"],
                    "badResponse": f"Hello this is Alex from {name} calling about our full platform suite…",
                    "badWhyItems": ["too long", "generic"],
                },
            ],
        ),
        "read_voicemail_practice_intro": guided_practice(
            [], ["record a concise, credible voicemail"]
        ),
        "quiz": standard_quiz(
            "Best voicemail?",
            [
                "Short intro, value, clear callback ask",
                "Full product tour",
                "No callback ask",
                "Read website URL slowly",
            ],
            0,
        ),
        "module_practice_call": supervised_practice_call(
            "Leaving a Voicemail",
            (
                "The buyer didn't pick up. Leave a concise live voicemail: who you are, why "
                "you're calling, one value hook, and a clear callback ask — under 30 seconds."
            ),
            [
                "State who you are and why you're calling",
                "Deliver one value hook in buyer language",
                "Close with a clear callback ask",
            ],
            primary_objection="Keep it under 30 seconds — would I actually call you back?",
        ),
        "module_assessment": standard_assessment(
            "Leaving a Voicemail",
            "The buyer didn't pick up — leave a concise voicemail that is clear, natural, "
            "and gives them a reason to call you back.",
            ["Concise structure", "Natural tone", "Clear callback"],
            [
                "You reached my voicemail — leave a clear 20–30 second message I'd actually return.",
            ],
        ),
    }


def followup_bundle(name: str) -> Dict[str, Any]:
    return {
        "read_followup_purpose": sections_lesson(
            "Lesson 1 — Purpose of Follow-Up",
            "Lesson 1",
            [
                {
                    "heading": "Why follow up",
                    "items": ["add value", "advance one step", "stay top of mind"],
                    "body": "",
                }
            ],
        ),
        "read_followup_timing": sections_lesson(
            "Lesson 2 — Timing & Consistency",
            "Lesson 2",
            [
                {
                    "heading": "Cadence",
                    "items": ["same day summary", "planned touches", "CRM discipline"],
                    "body": "",
                }
            ],
        ),
        "read_followup_styles": sections_lesson(
            "Lesson 3 — Follow-Up Communication Styles",
            "Lesson 3",
            [
                {
                    "heading": "Channels",
                    "items": ["email", "call", "LinkedIn"],
                    "body": "Match buyer preference.",
                }
            ],
        ),
        "read_followup_organized": sections_lesson(
            "Lesson 4 — Staying Organized",
            "Lesson 4",
            [
                {
                    "heading": "CRM hygiene",
                    "items": ["next step dated", "notes complete", "stakeholders logged"],
                    "body": "",
                }
            ],
        ),
        "read_followup_relationships": sections_lesson(
            "Lesson 5 — Maintaining Long-Term Relationships",
            "Lesson 5",
            [
                {
                    "heading": "Long-term",
                    "items": ["check-ins", "share relevant insights", "no only-hard-sell touches"],
                    "body": "",
                }
            ],
        ),
        "read_followup_examples": examples_lesson(
            "Lesson 2",
            [
                {
                    "topic": "Follow-up email",
                    "prospectQuestion": "After discovery",
                    "goodResponse": "Thanks for the time — summarizing what I heard and proposing one next step: a 20-min working session Thursday.",
                    "goodWhyItems": ["summarizes", "clear CTA"],
                    "badResponse": "Just checking in!!! Any updates???",
                    "badWhyItems": ["low value", "unprofessional"],
                },
            ],
        ),
        "read_followup_practice_intro": guided_practice(
            [], ["write a value-add follow-up with one CTA"]
        ),
        "quiz": standard_quiz(
            "Best follow-up?",
            [
                "Summarize value and propose one next step",
                "Only say checking in",
                "Send pricing unprompted",
                "Wait 30 days silently",
            ],
            0,
        ),
        "module_practice_call": supervised_practice_call(
            "Follow-up",
            (
                "You're following up after yesterday's call. Reference the conversation, add "
                "value, and propose one clear next step — no hollow checking-in filler."
            ),
            [
                "Summarize what you heard from them",
                "Add one piece of relevant value",
                "Propose a single specific next step",
            ],
            primary_objection="You said you'd follow up — what are you bringing that's useful?",
        ),
        "module_assessment": standard_assessment(
            "Follow-up",
            "You're following up after yesterday's call. Reference what you discussed, "
            "add value, and propose a clear next step — avoid hollow 'just checking in' filler.",
            ["Timing", "Value-add messaging", "CRM discipline"],
            [
                "You said you'd follow up after yesterday — what are you bringing me that's useful?",
            ],
        ),
    }


def mindset_bundle(name: str) -> Dict[str, Any]:
    return {
        "read_mindset_growth": sections_lesson(
            "Lesson 1 — Growth Mindset",
            "Lesson 1",
            [
                {
                    "heading": "Growth",
                    "items": [
                        "feedback is data",
                        "skills are built",
                        "consistency beats perfection",
                    ],
                    "body": "",
                }
            ],
        ),
        "read_mindset_rejection": sections_lesson(
            "Lesson 2 — Handling Rejection",
            "Lesson 2",
            [
                {
                    "heading": "Rejection",
                    "items": ["not personal", "learn one thing", "next action"],
                    "body": "",
                }
            ],
        ),
        "read_mindset_emotional": sections_lesson(
            "Lesson 3 — Emotional Control",
            "Lesson 3",
            [{"heading": "Control", "items": ["pause", "reset", "professional tone"], "body": ""}],
        ),
        "read_mindset_confidence": sections_lesson(
            "Lesson 4 — Confidence & Energy",
            "Lesson 4",
            [{"heading": "Energy", "items": ["preparation", "posture", "pace"], "body": ""}],
        ),
        "read_mindset_discipline": sections_lesson(
            "Lesson 5 — Consistency & Discipline",
            "Lesson 5",
            [
                {
                    "heading": "Discipline",
                    "items": ["daily inputs", "track KPIs", "show up"],
                    "body": "",
                }
            ],
        ),
        "read_mindset_examples": examples_lesson(
            "Lesson 2",
            [
                {
                    "topic": "After a no",
                    "prospectQuestion": "Not interested",
                    "goodResponse": "Understood — before I go, what would have made this a fit?",
                    "goodWhyItems": ["professional", "learning"],
                    "badResponse": "You're making a huge mistake.",
                    "badWhyItems": ["emotional", "burns bridge"],
                },
            ],
        ),
        "read_mindset_practice_intro": guided_practice(
            [], ["reflect on rejection and reset for next call"]
        ),
        "quiz": standard_quiz(
            "After rejection?",
            [
                "Stay professional and learn one thing",
                "Argue until they agree",
                "Quit for the day",
                "Blame the lead",
            ],
            0,
        ),
        "module_practice_call": supervised_practice_call(
            "Mindset & Performance",
            (
                "A buyer pushes back hard and sounds skeptical. Stay composed, keep a "
                "professional tone, and treat pushback as data — supervised practice."
            ),
            [
                "Pause and stay composed",
                "Acknowledge pushback professionally",
                "Ask what would have made it a fit",
            ],
            primary_objection="I'm going to push back hard — stay professional with me.",
        ),
        "module_assessment": standard_assessment(
            "Mindset & Performance",
            "You're on a live call where the buyer pushes back, expresses doubt, or asks "
            "tough questions. Stay composed, professional, and resilient under pressure.",
            ["Handle rejection", "Maintain energy", "Stay disciplined"],
            [
                "I'm going to push back hard and sound skeptical — stay composed and professional with me.",
            ],
        ),
    }


def advanced_bundle(name: str) -> Dict[str, Any]:
    return {
        "read_advanced_discovery": sections_lesson(
            "Lesson 1 — Advanced Discovery",
            "Lesson 1",
            [
                {
                    "heading": "Multi-thread",
                    "items": ["stakeholder map", "business + technical pain", "timeline"],
                    "body": "",
                }
            ],
        ),
        "read_advanced_multistakeholder": sections_lesson(
            "Lesson 2 — Multi-Decision Maker Conversations",
            "Lesson 2",
            [
                {
                    "heading": "Consensus",
                    "items": ["champion", "economic buyer", "blockers"],
                    "body": "",
                }
            ],
        ),
        "read_advanced_negotiation": sections_lesson(
            "Lesson 3 — Negotiation Fundamentals",
            "Lesson 3",
            [{"heading": "Trade", "items": ["give/get", "scope", "timeline"], "body": ""}],
        ),
        "read_advanced_behavior": sections_lesson(
            "Lesson 4 — Reading Buyer Behavior",
            "Lesson 4",
            [
                {
                    "heading": "Read",
                    "items": ["pace", "detail vs outcome", "risk language"],
                    "body": "",
                }
            ],
        ),
        "read_advanced_personalities": sections_lesson(
            "Lesson 5 — Handling Difficult Personalities",
            "Lesson 5",
            [
                {
                    "heading": "Adapt",
                    "items": ["dominant", "analytical", "skeptical", "relational"],
                    "body": "",
                }
            ],
        ),
        "read_advanced_examples": examples_lesson(
            "Lesson 2",
            [
                {
                    "topic": "Multi-stakeholder",
                    "prospectQuestion": "Legal needs to review",
                    "goodResponse": "Makes sense — what does legal care about most, and can we brief them together?",
                    "goodWhyItems": ["maps process", "advances"],
                    "badResponse": "Just sign today and legal can catch up.",
                    "badWhyItems": ["risky", "pushy"],
                },
            ],
        ),
        "read_advanced_practice_intro": guided_practice(
            ["multiple stakeholders", "layered objections"],
            ["route stakeholders", "negotiate trade-offs"],
        ),
        "quiz": standard_quiz(
            "Enterprise deal?",
            [
                "Map stakeholders and pains per role",
                "Single-thread the champion only",
                "Skip legal",
                "Discount first",
            ],
            0,
        ),
        "module_practice_call": supervised_practice_call(
            "Advanced Sales Conversations",
            (
                "Complex B2B call with layered concerns and multiple stakeholders in play. "
                "Map who matters, address concerns credibly, and advance one step."
            ),
            [
                "Map stakeholders and what each cares about",
                "Address the layered concern directly",
                "Propose a mutual next step with owners",
            ],
            primary_objection="Legal needs to review — what does your process look like?",
        ),
        "module_assessment": standard_assessment(
            "Advanced Sales Conversations",
            "Complex B2B simulation with multiple stakeholders and tactical concessions.",
            ["Multi-stakeholder navigation", "Negotiation basics", "Read behavior"],
            ["Who else is involved in this decision?"],
        ),
    }


def live_readiness_bundle(name: str) -> Dict[str, Any]:
    return {
        "read_live_preparing": sections_lesson(
            "Lesson 1 — Preparing for Live Conversations",
            "Lesson 1",
            [
                {
                    "heading": "Prepare",
                    "items": ["DNA refresh", "ICP", "agenda", "one objective"],
                    "body": "",
                }
            ],
        ),
        "read_live_flow_review": sections_lesson(
            "Lesson 2 — Full Sales Flow Review",
            "Lesson 2",
            [
                {
                    "heading": "Flow:",
                    "items": [
                        "open",
                        "discovery",
                        "adapt",
                        "solution",
                        "objections",
                        "close",
                    ],
                    "body": "",
                },
            ],
        ),
        "read_live_breakdowns": sections_lesson(
            "Lesson 3 — Common Breakdown Points",
            "Lesson 3",
            [
                {
                    "heading": "Watch for",
                    "items": ["pitching too early", "talking over", "weak close"],
                    "body": "",
                }
            ],
        ),
        "read_live_expectations": sections_lesson(
            "Lesson 4 — Live Conversation Expectations",
            "Lesson 4",
            [
                {
                    "heading": "Live calls",
                    "items": ["buyer-led moments", "real objections", "professional composure"],
                    "body": "",
                }
            ],
        ),
        "read_live_mock": sections_lesson(
            "Lesson 5 — Full Mock Conversation Walkthrough",
            "Lesson 5",
            [
                {
                    "heading": "Capstone mock",
                    "items": ["end-to-end", "coaching enabled", "readiness score"],
                    "body": "",
                }
            ],
        ),
        "read_live_examples": examples_lesson(
            "Lesson 3",
            [
                {
                    "topic": "Breakdown",
                    "prospectQuestion": "Rep pitches too early",
                    "goodResponse": "Pause — what's the biggest priority on your side this quarter?",
                    "goodWhyItems": ["returns to discovery"],
                    "badResponse": "As I was saying, our platform has…",
                    "badWhyItems": ["ignores buyer", "monologue"],
                },
            ],
        ),
        "read_live_practice_intro": guided_practice(
            ["cold intro", "discovery", "objection", "close in one flow"],
            ["execute full sales flow with coaching"],
        ),
        "quiz": standard_quiz(
            "Capstone readiness?",
            [
                "Run full flow with discovery before solution and a clear close",
                "Pitch features immediately",
                "Skip objections",
                "Avoid asking for next steps",
            ],
        ),
        "module_practice_call": supervised_practice_call(
            "Live Readiness",
            (
                "Warm-up supervised call before certification: run discovery before solution, "
                "handle one objection, and land a clear next step — not scored."
            ),
            [
                "Open with buyer context and a clear agenda",
                "Run discovery before presenting solution",
                "Close with a specific mutual next step",
            ],
            primary_objection="If I push back on price, how do you handle it before we close?",
        ),
        "module_assessment": standard_assessment(
            "Live Readiness",
            (
                "End-to-end certification: intro, discovery, profile adaptation, solution, "
                "objections, close. Output readiness score, strengths, gaps, coaching, pass/fail."
            ),
            [
                "Execute full sales flow",
                "Adapt to buyer behavior",
                "Close with a clear next step",
            ],
            [
                "Walk me through how you'd run this first call.",
                "What objection do you expect and how will you handle it?",
                "What is the mutual next step?",
            ],
            [
                "full_flow",
                "discovery_depth",
                "objection_handling",
                "closing",
                "professionalism",
            ],
        ),
    }


TEMPLATE_BY_KEY = {
    "discovery": discovery_bundle,
    "solutions": solutions_bundle,
    "objection": objection_bundle,
    "close": close_bundle,
    "voicemail": voicemail_bundle,
    "followup": followup_bundle,
    "mindset": mindset_bundle,
    "advanced": advanced_bundle,
    "live": live_readiness_bundle,
}
