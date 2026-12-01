"""
Screen Registry - Catalog of screen types for AI content generation.
Each entry describes the payload schema for the frontend ScreenFlow screens.

MUST stay in sync with frontend: screenFlow/screenFlowTypes.ts → ScreenType union
"""

import copy

BLOCK_CATALOG = {
    # ── INTRO ──────────────────────────────────────────────
    "intro": {
        "description": "Module intro with title, body, and what you'll do bullets.",
        "content_schema": {
            "title": "string — module or mission title",
            "body": "string — welcome copy (2-3 sentences)",
            "whatYoullDo": "string[] — 3-5 bullet points previewing what happens in this module",
        },
        "generation_guidelines": (
            "Write a warm, concise welcome. Address the learner directly ('you'). "
            "Keep body to 2-3 sentences. whatYoullDo bullets should preview each upcoming screen. "
            "For Company Information / Company Info modules: include companyOverview with learnItems, outcomes, "
            "and certificationCriteria grounded in COMPANY CONTEXT (website, product, ICP, methodology)."
        ),
        "example": {
            "title": "Understanding Product",
            "body": "Before you pitch, you need to know your product inside and out.",
            "whatYoullDo": [
                "Read the core value prop and positioning",
                "Answer a scenario-based quiz",
                "Run a feature through the So What Machine",
                "Judge real pitches in Pitch Judge",
            ],
        },
    },
    # ── READ ───────────────────────────────────────────────
    "read": {
        "description": (
            "Read screen with title and content blocks (paragraph, steps, rule, example_pair). "
            "Uses the 4-Anchor adult-learning order: Hook → Core → example_pair → Steal-this rule."
        ),
        "content_schema": {
            "title": "string — section title",
            "label": "string? — optional tag (e.g. 'Read', 'Key Concept')",
            "blocks": (
                "array of objects, each with:"
                "\n  - type: 'paragraph' | 'rule' | 'steps' | 'example_pair'"
                "\n  - content?: string (for paragraph and rule)"
                "\n  - steps?: string[] (for steps)"
                "\n  - good?: string, bad?: string (for example_pair)"
                "\n  - ruleLabel?: string (for rule, e.g. 'Steal this', 'Use this today')"
            ),
        },
        "generation_guidelines": (
            "Write a short blog-style teaching article using the 4-Anchor order. "
            "ONE idea per screen (a 3–5 minute micro-module). Never a long essay AND never stub copy "
            "(a title plus one thin paragraph is a failure). "
            "Busy reps must leave with enough detail to brief a peer. Target 150–220 words of teaching "
            "(Hook + Core + steps/rule; exclude example_pair). "
            "REQUIRED block order when teaching:\n"
            "1) paragraph — Hook (3–5 speakable sentences): why this matters on a live call or to their paycheck "
            "(start with 'Why this matters' stakes, not a definition).\n"
            "2) paragraph (4–6 sentences) AND steps (3–5) — Core concept in plain, jargon-free language. "
            "Explain what it is, why buyers care, and how the rep uses it. "
            "Put must-know keywords in a short rule mid-lesson only if needed.\n"
            "3) example_pair — one Show-don't-tell contrast; each side 1–3 sentences of realistic dialogue or culture.\n"
            "4) rule — Mental glue with ruleLabel 'Steal this' or 'Use this today' "
            "(one line they can apply immediately). Optional trailing steps with 2–3 discovery questions.\n"
            "Never abstract corporate slogans without Hook + example + takeaway. "
            "For product/feature topics: Feature → Pain → Paycheck, buyer Nos + talk tracks, "
            "Steal This Line questions, Competitor Trap without badmouthing. "
            "Prefer another read screen later over packing multiple concepts here. "
            "Make content specific to the company's product and market."
        ),
        "example": {
            "title": "Understanding our core values",
            "label": "Why this matters",
            "blocks": [
                {
                    "type": "paragraph",
                    "content": (
                        "Why this matters: on a live discovery call with a sharp VP of Sales, "
                        "you will not have time to read a script. Our values are your compass for "
                        "how we build trust with buyers and how we support you internally when a deal "
                        "gets messy. Buyers hear the difference between a rep who knows the culture "
                        "and one who is winging it."
                    ),
                },
                {
                    "type": "paragraph",
                    "content": (
                        "Freedom to fail in a safe space means mistakes are data, not failures. "
                        "You test new pitches and tough objections in training before you risk real pipeline. "
                        "That is how we ramp without burning forecast: practice the hard moments here, "
                        "then walk into the live call with a calm first move."
                    ),
                },
                {
                    "type": "steps",
                    "steps": [
                        "Name the value in plain buyer language, not internal slogans.",
                        "Tie it to a live-call moment (pricing pushback, stalled champion, board deadline).",
                        "Rehearse one line you will actually say this week.",
                    ],
                },
                {
                    "type": "example_pair",
                    "bad": (
                        "A new rep freezes on 'your competitor is 30% cheaper,' loses the deal, "
                        "and gets reprimanded in their 1-on-1."
                    ),
                    "good": (
                        "You run that pricing objection five times in practice, test two rebuttals, "
                        "get instant feedback, and walk into the next live call ready."
                    ),
                },
                {
                    "type": "rule",
                    "ruleLabel": "Steal this",
                    "content": (
                        "Before your next live call, rehearse the toughest objection once in practice "
                        "and say one calm pivot out loud."
                    ),
                },
                {
                    "type": "steps",
                    "steps": [
                        "How are you currently handling ramp without slowing your top reps?",
                        "What does a missed forecast cost your team before board prep?",
                        "Where does coaching break down between training and live calls?",
                    ],
                },
            ],
        },
    },
    # ── Company Information LESSONS (generated by hatch.company_dna) ──
    "read_company_who_we_are": {
        "description": "Lesson 1 — three-column Who We Are (intro / offer / customer outcomes).",
        "content_schema": {
            "title": "string",
            "lessonLabel": "string?",
            "columns": "array of { heading, introduceLabel?, introduceItems?, explainLabel?, explainItems?, focusLabel?, focusItems?, body }",
            "adminCustomizationArea": "boolean?",
        },
        "generation_guidelines": "Populated by Company Information orchestrator — do not use generic read planner.",
        "example": {"title": "Lesson 1 — Who We Are", "columns": []},
    },
    "read_company_examples": {
        "description": "Good vs bad company explanation examples.",
        "content_schema": {
            "title": "string",
            "goodExample": "string",
            "goodWhy": "string",
            "badExample": "string",
            "badWhyItems": "string[]",
        },
        "generation_guidelines": "Populated by Company Information orchestrator.",
        "example": {"title": "Examples"},
    },
    "read_company_mission_values": {
        "description": "Lesson 2 — mission, values, standards, customer experience.",
        "content_schema": {
            "title": "string",
            "sections": "array of { heading, items?, body }",
        },
        "generation_guidelines": "Populated by Company Information orchestrator.",
        "example": {"title": "Lesson 2 — Our Mission and Values", "sections": []},
    },
    # ── MODULE 2: YOUR ROLE AND IMPACT (orchestrator.hatch.role_impact) ──
    "read_role_understanding": {
        "description": "Lesson 1 — three-column role on team / responsibilities / customer experience.",
        "content_schema": {
            "title": "string",
            "columns": "array (same shape as read_company_who_we_are)",
        },
        "generation_guidelines": "Populated by Role Impact orchestrator.",
        "example": {"title": "Lesson 1 — Understanding Your Role", "columns": []},
    },
    "read_role_examples": {
        "description": "Good vs bad examples explaining the rep's role.",
        "content_schema": {"title": "string", "cards": "array (same as read_company_examples)"},
        "generation_guidelines": "Populated by Role Impact orchestrator.",
        "example": {"title": "Examples", "cards": []},
    },
    "read_role_business_impact": {
        "description": "Lesson 2 — how role impacts business and customer experience.",
        "content_schema": {"title": "string", "columns": "array"},
        "generation_guidelines": "Populated by Role Impact orchestrator.",
        "example": {"title": "Lesson 2 — How Your Role Impacts the Business", "columns": []},
    },
    "read_role_performance": {
        "description": "Lesson 3 — KPIs, inputs vs outputs, consistency.",
        "content_schema": {"title": "string", "learningContentItems": "array", "sections": "array"},
        "generation_guidelines": "Populated by Role Impact orchestrator.",
        "example": {"title": "Lesson 3 — How Performance Is Measured", "sections": []},
    },
    "read_role_kpi_examples": {
        "description": "Strong vs weak KPI examples.",
        "content_schema": {"title": "string", "cards": "array"},
        "generation_guidelines": "Populated by Role Impact orchestrator.",
        "example": {"title": "Examples", "cards": []},
    },
    # ── MODULE 3: UNDERSTANDING YOUR ICP (orchestrator.hatch.icp_understanding) ──
    "read_icp_prospect": {
        "description": "Lesson 1 — ICP definition, qualification, and customer fit (3 columns).",
        "content_schema": {
            "title": "string",
            "columns": "array (same shape as read_company_who_we_are)",
        },
        "generation_guidelines": "Populated by ICP orchestrator from Company Information.",
        "example": {"title": "Lesson 1 — Understanding Your Prospect", "columns": []},
    },
    "read_icp_examples": {
        "description": "Strong vs weak ICP statement examples.",
        "content_schema": {"title": "string", "cards": "array"},
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "Examples", "cards": []},
    },
    "read_icp_pain": {
        "description": "Lesson 2 — common customer pain types.",
        "content_schema": {"title": "string", "learningContentItems": "array", "body": "string"},
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "Lesson 2 — Customer Pain Points", "learningContentItems": []},
    },
    "read_icp_emotions": {
        "description": "Lesson 2 continued — emotions and decision influence.",
        "content_schema": {"title": "string", "sections": "array"},
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "Lesson 2 — Learning Content Continued", "sections": []},
    },
    "read_icp_pain_examples": {
        "description": "Good vs bad responses to emotional customer statements.",
        "content_schema": {"title": "string", "cards": "array"},
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "Examples", "cards": []},
    },
    "read_icp_motivations": {
        "description": "Lesson 3 — customer motivations and buying priorities.",
        "content_schema": {"title": "string", "learningContentItems": "array", "sections": "array"},
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "Lesson 3 — Understanding Customer Motivations", "sections": []},
    },
    "read_icp_motivation_examples": {
        "description": "Good vs bad responses when customer states motivations.",
        "content_schema": {"title": "string", "cards": "array"},
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "Examples", "cards": []},
    },
    "read_icp_communication": {
        "description": "Lesson 4 intro — communication adaptability and five buyer styles.",
        "content_schema": {"title": "string", "learningContentItems": "array", "body": "string"},
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "Lesson 4 — Communication Adaptability"},
    },
    "read_icp_personality_conscientious": {
        "description": "Lesson 4 — The Conscientious (analytical) buyer profile.",
        "content_schema": {
            "title": "string",
            "traits": "array",
            "oftenPrioritizes": "array",
            "whatThisSoundsLike": "array",
            "communicationTips": "array",
        },
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "The Conscientious", "traits": []},
    },
    "read_icp_personality_dominant": {
        "description": "Lesson 4 — The Dominant buyer profile.",
        "content_schema": {
            "title": "string",
            "traits": "array",
            "oftenPrioritizes": "array",
            "whatThisSoundsLike": "array",
            "communicationTips": "array",
        },
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "The Dominant", "traits": []},
    },
    "read_icp_personality_influencer": {
        "description": "Lesson 4 — The Influencer buyer profile.",
        "content_schema": {
            "title": "string",
            "traits": "array",
            "oftenPrioritizes": "array",
            "whatThisSoundsLike": "array",
            "communicationTips": "array",
        },
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "The Influencer", "traits": []},
    },
    "read_icp_personality_skeptical": {
        "description": "Lesson 4 — The Skeptical Customer profile.",
        "content_schema": {
            "title": "string",
            "traits": "array",
            "oftenPrioritizes": "array",
            "whatThisSoundsLike": "array",
            "communicationTips": "array",
        },
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "The Skeptical Customer", "traits": []},
    },
    "read_icp_personality_steady": {
        "description": "Lesson 4 — The Steady Customer profile.",
        "content_schema": {
            "title": "string",
            "traits": "array",
            "oftenPrioritizes": "array",
            "whatThisSoundsLike": "array",
            "communicationTips": "array",
        },
        "generation_guidelines": "Populated by ICP orchestrator.",
        "example": {"title": "The Steady Customer", "traits": []},
    },
    # ── MODULE 4: YOUR PITCH (orchestrator.hatch.pitch) ──
    "read_pitch_structure": {
        "description": "Lesson 1 — pitch structure, admin messaging, avoid list.",
        "content_schema": {"title": "string", "learningContentItems": "array", "sections": "array"},
        "generation_guidelines": "Populated by Pitch orchestrator from Company Information.",
        "example": {"title": "Lesson 1 — Pitch Structure"},
    },
    "read_pitch_examples": {
        "description": "Good vs bad opening pitch scripts.",
        "content_schema": {"title": "string", "cards": "array"},
        "generation_guidelines": "Populated by Pitch orchestrator.",
        "example": {"title": "Examples", "cards": []},
    },
    "read_pitch_practice_intro": {
        "description": "Guided practice intro — opening scenarios.",
        "content_schema": {"title": "string", "learningContentItems": "array", "sections": "array"},
        "generation_guidelines": "Populated by Pitch orchestrator.",
        "example": {"title": "Guided Practice"},
    },
    "read_pitch_delivery": {
        "description": "Lesson 3 — tone, pacing, and delivery.",
        "content_schema": {"title": "string", "sections": "array"},
        "generation_guidelines": "Populated by Pitch orchestrator.",
        "example": {"title": "Lesson 3 — Tone, Pacing & Delivery"},
    },
    "read_pitch_delivery_examples": {
        "description": "Good vs bad delivery examples.",
        "content_schema": {"title": "string", "cards": "array"},
        "generation_guidelines": "Populated by Pitch orchestrator.",
        "example": {"title": "Examples", "cards": []},
    },
    "read_pitch_delivery_practice": {
        "description": "Guided practice — delivery evaluation criteria.",
        "content_schema": {"title": "string", "learningContentItems": "array", "sections": "array"},
        "generation_guidelines": "Populated by Pitch orchestrator.",
        "example": {"title": "Guided Practice"},
    },
    "read_pitch_customer_focus": {
        "description": "Lesson 4 — customer-focused pitching.",
        "content_schema": {"title": "string", "sections": "array"},
        "generation_guidelines": "Populated by Pitch orchestrator.",
        "example": {"title": "Lesson 4 — Keeping the Pitch Customer-Focused"},
    },
    "read_pitch_customer_examples": {
        "description": "Customer-focused vs self-focused pitch examples.",
        "content_schema": {"title": "string", "cards": "array"},
        "generation_guidelines": "Populated by Pitch orchestrator.",
        "example": {"title": "Examples", "cards": []},
    },
    "read_pitch_engagement_practice": {
        "description": "Guided practice — keeping buyers engaged.",
        "content_schema": {"title": "string", "learningContentItems": "array", "sections": "array"},
        "generation_guidelines": "Populated by Pitch orchestrator.",
        "example": {"title": "Guided Practice"},
    },
    # ── READ: PERSONALITY TYPES (same payload as read) ─────
    "read_personality_types": {
        "description": (
            "Read screen (same payload as read) for DISC-style personality types: cues, email/calendar tells, "
            "and how to adapt opening, pacing, and objection handling."
        ),
        "content_schema": {
            "title": "string — section title",
            "label": "string? — optional tag",
            "blocks": (
                "same as read: array of { type: 'paragraph'|'rule'|'steps'|'example_pair', ... }"
            ),
        },
        "generation_guidelines": (
            "Cover the four personality types with observable cues: what they say, how they email, what their calendar looks like. "
            "Use 4-Anchor order: Hook (why adapting personality protects the deal) → Core cues/steps → "
            "one example_pair (wrong vs right adapt) → Steal-this rule. "
            "For each type: how to adapt opening, pacing, and objection handling. "
            "Key takeaway: you cannot handle every objection the same way. "
            "Prefer another read over packing all four types into one wall of text. "
            "Keep each block to 1–3 speakable sentences."
        ),
        "example": {
            "title": "Reading buyer personality",
            "blocks": [
                {
                    "type": "paragraph",
                    "content": (
                        "Why this matters: if you pitch a Driver like an Expressive, they cut the call short "
                        "and your deal stalls before discovery starts."
                    ),
                },
                {
                    "type": "steps",
                    "steps": [
                        "Driver: time-boxed, outcome bullets, minimal small talk.",
                        "Expressive: story and meaning before mechanics; energy matched.",
                        "Analytical: proof, definitions, async review. No hype.",
                        "Amiable: safety, inclusion, no steamrolling; validate before you push.",
                    ],
                },
                {
                    "type": "example_pair",
                    "bad": "Hey, love your energy. Let me tell you our whole story first.",
                    "good": "You have 12 minutes. Here is the outcome, the proof, and the ask.",
                },
                {
                    "type": "rule",
                    "ruleLabel": "Steal this",
                    "content": (
                        "Match their pace before you match your pitch. "
                        "Wrong pace kills trust faster than wrong features."
                    ),
                },
            ],
        },
    },
    # ── QUIZ ───────────────────────────────────────────────
    "quiz": {
        "description": "Quiz screen with 5 scenario-based multiple-choice questions (legacy pre-assessment check).",
        "content_schema": {
            "questions": (
                "array of 5 objects, each with:"
                "\n  - question: string — the scenario or question"
                "\n  - options: string[4] — exactly 4 answer options"
                "\n  - correct_answer: number — 0-based index of the single correct option"
                "\n  - explanation: string — why the correct option is the right move"
            ),
        },
        "generation_guidelines": (
            "Return 4 or 5 questions (never fewer than 4). "
            "Each question is a realistic prospect quote or sales situation. "
            "Exactly 4 options and exactly 1 correct_answer (0-based). "
            "Test judgment and application, not trivia or memorization. "
            "Make distractors plausible — they should sound reasonable but miss the mark. "
            "explanation: 1-2 sentences unique to THIS question and THESE options. "
            "Never stock lines like 'keeps the buyer in the center' or 'invites dialogue'. "
            "Never vague praise like 'Correct!' or 'Well done.' alone. Never 'review the lesson'."
        ),
        "example": {
            "questions": [
                {
                    "question": "A prospect says: \"We've looked at a few tools already.\" What's your best response?",
                    "options": [
                        "Our integrations are best-in-class. Let me show you.",
                        "Which tools have you looked at, and what's been missing so far?",
                        "We have a dedicated integration team that handles everything.",
                        "Everyone switches to us eventually.",
                    ],
                    "correct_answer": 1,
                    "explanation": (
                        "Asking what's been missing keeps the focus on their needs "
                        "and opens discovery instead of a feature dump."
                    ),
                }
            ],
        },
    },
    "knowledge_check": {
        "description": (
            "Feature 2 module pre-assessment: sequential mixed-type checkpoint session "
            "(5–7 items) before voice certification."
        ),
        "content_schema": {
            "version": "1",
            "title": "optional string — screen title",
            "items": (
                "array of 5–7 objects, each with:"
                "\n  - id: string"
                "\n  - type: one of the checkpoint_* block types"
                "\n  - taughtPoint: string — which taught point this item tests"
                "\n  - primary: type payload + explanation"
                "\n  - alternates: array of same-type payloads + explanation (at least 1)"
            ),
        },
        "generation_guidelines": (
            "Prefer generating via the dedicated pre-assessment session pipeline "
            "(Phase 2b) rather than the generic planner. Items must cover RECALL + "
            "STRUCTURE + CLASSIFY axes. Every primary/alternate needs an explanation."
        ),
        "example": {
            "version": 1,
            "title": "Knowledge check",
            "items": [
                {
                    "id": "kc-1",
                    "type": "checkpoint_true_false",
                    "taughtPoint": "Lead with buyer friction, not features",
                    "primary": {
                        "statement": "A strong open leads with ROI and logos before naming friction.",
                        "correct": False,
                        "explanation": "Name the buyer's scheduling friction first; proof comes after relevance.",
                    },
                    "alternates": [
                        {
                            "statement": "Permission to explore belongs after naming cost and friction.",
                            "correct": True,
                            "explanation": "Observation → cost → permission is the three-beat open order.",
                        }
                    ],
                }
            ],
        },
    },
    # ── ACTIVITY: SO WHAT MACHINE ─────────────────────────
    "activity_so_what": {
        "description": "So What Machine: take a product feature through 3 levels of 'so what?' to reach real customer value.",
        "content_schema": {
            "featurePrompt": "string — prompt asking the learner to type a feature",
            "soWhatPrompts": "[string, string, string] — 3 progressive 'so what' prompts (operational → strategic → core value)",
        },
        "generation_guidelines": (
            "featurePrompt should ask the learner to type one specific feature of their product. "
            "soWhatPrompts guide them from feature → benefit → business impact → core outcome. "
            "Each level should push deeper. Make prompts specific to the company's product domain."
        ),
        "example": {
            "featurePrompt": "Type one feature of your product.",
            "soWhatPrompts": [
                "So what does that mean for the buyer's daily workflow?",
                "So what happens to their team if they don't have that?",
                "So what's the one business outcome they actually care about?",
            ],
        },
    },
    # ── ACTIVITY: PITCH JUDGE ─────────────────────────────
    "activity_pitch_judge": {
        "description": "Pitch Judge: learner swipes through pitches and judges each as strong or weak.",
        "content_schema": {
            "pitches": (
                "array of 4-5 objects, each with:"
                "\n  - text: string — the pitch"
                "\n  - isStrong: boolean — true if good pitch, false if weak"
                "\n  - feedback?: string — why it's strong or weak"
                "\n  - tag?: string — label like 'Feature dump', 'Value-led', 'Too vague'"
                "\n  - verdict?: string — short verdict"
            ),
        },
        "generation_guidelines": (
            "Create 4-5 pitches. Mix strong and weak (at least 2 of each). "
            "Pitches must reference the company's actual product and value props. "
            "Tags categorize the pitch style. Feedback explains the reasoning."
        ),
        "example": {
            "pitches": [
                {
                    "text": "Our platform has over 200 integrations.",
                    "isStrong": False,
                    "feedback": "Feature dump — doesn't connect to buyer's problem.",
                    "tag": "Feature dump",
                },
                {
                    "text": "Most sales teams lose 3 weeks ramping new reps. We cut that to 5 days.",
                    "isStrong": True,
                    "feedback": "Leads with the pain, quantifies the outcome.",
                    "tag": "Value-led",
                },
            ],
        },
    },
    # ── ACTIVITY: SIGNAL DECODER ─────────────────────────
    "activity_signal_decoder": {
        "description": "Signal Wire Decoder: match what the prospect said to what they actually meant.",
        "content_schema": {
            "signals": "string[] — 5-6 things a prospect might say",
            "meanings": "string[] — 5-6 real meanings (shuffled, not aligned with signals)",
            "pairs": "number[][] — array of [signalIndex, meaningIndex] correct matches",
        },
        "generation_guidelines": (
            "Create 5-6 prospect statements and their hidden meanings. "
            "Signals are things prospects say in calls. Meanings decode the real intent. "
            "IMPORTANT: Shuffle the meanings array so indices don't match signals 1:1. "
            "pairs maps each signal to its correct meaning. "
            "Use realistic sales conversation language."
        ),
        "example": {
            "signals": [
                "We're just exploring options right now.",
                "Can you send me some materials?",
                "We'd need to get buy-in from the team.",
                "What's your timeline for implementation?",
                "We had a bad experience with a similar tool.",
            ],
            "meanings": [
                "They're actively evaluating and might have a timeline.",
                "There's a specific past objection you need to address.",
                "They're trying to end the call politely.",
                "They're seriously interested and thinking about logistics.",
                "There are multiple stakeholders — map the buying committee.",
            ],
            "pairs": [[0, 0], [1, 2], [2, 4], [3, 3], [4, 1]],
        },
    },
    # ── ACTIVITY: CALL KILL ───────────────────────────────
    "activity_call_kill": {
        "description": "Call Kill Simulator: branching call scenario where the learner picks responses to a prospect's messages.",
        "content_schema": {
            "script": (
                "array of 3-4 rounds, each with:"
                "\n  - prospect: string — what the prospect says"
                "\n  - choices: array of { text: string, correct: boolean, why?: string }"
                "\n  Each round has 3 choices with exactly 1 correct."
            ),
            "contactName": "string? — prospect's name",
            "contactTitle": "string? — prospect's job title",
            "contactCompany": "string? — prospect's company",
        },
        "generation_guidelines": (
            "Create a 3-4 round branching conversation. Each round: prospect speaks, rep picks a response. "
            "Exactly 1 choice per round is correct. Wrong choices should be plausible but flawed "
            "(too aggressive, too passive, feature-dumping, etc.). "
            "The 'why' field explains the reasoning. "
            "Scenario should involve a realistic objection or negotiation moment for this product."
        ),
        "example": {
            "script": [
                {
                    "prospect": "We're actually pretty happy with our current solution.",
                    "choices": [
                        {
                            "text": "I hear that a lot. But our platform is significantly better.",
                            "correct": False,
                            "why": "Dismissive of their satisfaction.",
                        },
                        {
                            "text": "That's great to hear. What's working well for you?",
                            "correct": True,
                            "why": "Acknowledges and opens discovery.",
                        },
                        {
                            "text": "What if I could show you a demo right now?",
                            "correct": False,
                            "why": "Pushing product before understanding needs.",
                        },
                    ],
                },
            ],
            "contactName": "Sarah Chen",
            "contactTitle": "VP Sales",
            "contactCompany": "TechFlow Inc.",
        },
    },
    # ── ACTIVITY: OBJECTION AUTOPSY ──────────────────────
    "activity_objection_autopsy": {
        "description": "Objection Autopsy: analyze a failed call transcript and identify the killer mistake.",
        "content_schema": {
            "transcript": (
                "array of 6-8 objects, each with:"
                "\n  - speaker: 'rep' | 'prospect'"
                "\n  - text: string — what they said"
                "\n  - timestamp?: string — e.g. '0:45'"
            ),
            "killerLineIndex": "number — 0-based index of the line where the rep made the critical mistake",
            "verdict": "object — { finding: string, fix: string }",
            "caseLabel": "string? — case title (e.g. 'Case #1: The Price Panic')",
            "caseSub": "string? — subtitle",
        },
        "generation_guidelines": (
            "Create a 6-8 line transcript of a realistic failed sales call. "
            "One line (killerLineIndex) is where the rep made the critical mistake. "
            "The mistake should be a common sales error: panicking on price, talking over the prospect, "
            "not listening, getting defensive, feature-dumping after an objection, etc. "
            "verdict.finding explains what went wrong. verdict.fix explains what they should have done."
        ),
        "example": {
            "transcript": [
                {
                    "speaker": "prospect",
                    "text": "We like the product, but the price is a concern.",
                    "timestamp": "0:30",
                },
                {
                    "speaker": "rep",
                    "text": "I totally understand. Let me walk you through all our features to justify the cost.",
                    "timestamp": "0:35",
                },
                {
                    "speaker": "prospect",
                    "text": "Actually, I already know the features. It's the budget.",
                    "timestamp": "0:50",
                },
                {
                    "speaker": "rep",
                    "text": "Well, we're actually cheaper than most competitors...",
                    "timestamp": "0:55",
                },
                {
                    "speaker": "prospect",
                    "text": "That's not really the issue. We need to see ROI first.",
                    "timestamp": "1:10",
                },
                {
                    "speaker": "rep",
                    "text": "Let me send you our ROI calculator.",
                    "timestamp": "1:15",
                },
            ],
            "killerLineIndex": 1,
            "verdict": {
                "finding": "Rep panicked on price and started feature-dumping instead of exploring the budget concern.",
                "fix": "Ask: 'When you say the price is a concern, what are you comparing it to?' — understand the objection before responding.",
            },
            "caseLabel": "Case #1: The Price Panic",
        },
    },
    # ── ACTIVITY: QUALIFICATION FUNNEL ───────────────────
    "activity_qualification_funnel": {
        "description": (
            "Qualification Funnel: learner qualifies or disqualifies based on person-level fit "
            "(need, buying style, stake) — not firmographics as the primary story."
        ),
        "content_schema": {
            "prospects": (
                "array of 4-5 objects, each with:"
                "\n  - displayName: string — realistic person name (e.g. 'David Chen', 'Sarah Martinez')"
                "\n  - painOrGoal: string — REQUIRED: what this person is trying to fix or achieve (human / situational)"
                "\n  - styleCue: string — REQUIRED: how they talk or decide (pace, risk, proof, consensus)"
                "\n  - personalStake: string — REQUIRED: who feels the pain or credibility risk (not org-chart labels)"
                "\n  - correctVerdict: 'qualify' | 'disqualify'"
                "\n  - hint?: string — reasoning hint"
            ),
            "instruction": (
                "string? — reinforce that decisions come from the person's need, buying style, and stake — "
                "not from company size, headcount, or tech stack alone."
            ),
        },
        "generation_guidelines": (
            "Create 4-5 prospect profiles with real person names. Mix qualifiers and disqualifiers (at least 2 of each). "
            "Every profile MUST have substantive painOrGoal, styleCue, and personalStake (never empty placeholders). "
            "Focus on the person: pain/goal, buying style, and personal stake — not company size or tech stack lists as the main signal. "
            "Profiles should match or mismatch the company's ICP at the person level (role, intent, pain). "
            "Include edge cases. hint explains why they qualify or don't."
        ),
        "example": {
            "instruction": (
                "Qualify or disqualify from this person's need, how they buy, and what's at stake for them — "
                "not from company size, headcount, or tech stack alone."
            ),
            "prospects": [
                {
                    "displayName": "Jordan Chen",
                    "painOrGoal": "Ramp is slow — reps stall after first calls",
                    "styleCue": "Wants a pilot, asks how you'd measure success",
                    "personalStake": "Owns enablement; judged on quota attainment",
                    "correctVerdict": "qualify",
                    "hint": "Clear pain, serious evaluation, personal accountability.",
                },
                {
                    "displayName": "Alex Rivera",
                    "painOrGoal": "No concrete problem — 'just exploring'",
                    "styleCue": "Won't name process or timeline; jokes about budget",
                    "personalStake": "Low urgency; no one on the hook",
                    "correctVerdict": "disqualify",
                    "hint": "No pain, no decision path, no stake — polite tire-kicker.",
                },
            ],
        },
    },
    # ── ACTIVITY: LINKEDIN AUTOPSY ───────────────────────
    "activity_linkedin_autopsy": {
        "description": "LinkedIn Autopsy: analyze a prospect's LinkedIn profile and tag the ICP signals.",
        "content_schema": {
            "profileSections": (
                "array of 5-7 objects, each with:"
                "\n  - title?: string — section name (e.g. 'Headline', 'About', 'Experience')"
                "\n  - content: string — section text"
            ),
            "signalIndices": "number[] — indices of sections containing ICP signals (0-based)",
            "profileName": "string? — prospect name",
            "profileHeadline": "string? — LinkedIn headline",
        },
        "generation_guidelines": (
            "Create a realistic LinkedIn profile with 5-7 sections. "
            "3-4 sections should contain ICP signals (right role, right company size, relevant tech, buying intent). "
            "Others should be noise (education, volunteering, generic about text). "
            "signalIndices points to sections with signals."
        ),
        "example": {
            "profileSections": [
                {
                    "title": "Headline",
                    "content": "VP Revenue Operations | Scaling B2B SaaS Sales Teams",
                },
                {
                    "title": "About",
                    "content": "I lead RevOps for a 200-person SaaS company. Currently rebuilding our tech stack to support 3x growth.",
                },
                {
                    "title": "Experience",
                    "content": "VP RevOps at CloudScale (2022-present). Previously Director of Sales Ops at DataFlow.",
                },
                {
                    "title": "Education",
                    "content": "MBA, Stanford GSB. BS Computer Science, UC Berkeley.",
                },
                {
                    "title": "Activity",
                    "content": "Liked: '5 signs your sales team has outgrown their CRM'. Commented on a post about onboarding automation.",
                },
            ],
            "signalIndices": [0, 1, 2, 4],
            "profileName": "Jamie Torres",
            "profileHeadline": "VP Revenue Operations | Scaling B2B SaaS Sales Teams",
        },
    },
    # ── ACTIVITY: PERSONALITY JUKEBOX ────────────────────
    "activity_personality_jukebox": {
        "description": (
            "Personality Jukebox: buyer says something in a quote; learner picks which "
            "'radio track' (selling style) matches their DISC-style energy."
        ),
        "content_schema": {
            "rounds": (
                "array of 3-5 objects, each with:"
                "\n  - scenario: string — prospect quote or paraphrased line"
                "\n  - tracks: array of exactly 4 objects (same in every round), each:"
                "\n      id: 'driver'|'expressive'|'analytical'|'amiable'"
                "\n      name: string — fun station name"
                "\n      vibe: string — one line describing that approach"
                "\n      personalityType: same as id"
                "\n  - correctTrackId: string — must equal one track id"
                "\n  - feedback: string — why that style fits"
            ),
        },
        "generation_guidelines": (
            "Use the same four tracks in every round (ids: driver, expressive, analytical, amiable). "
            "Scenarios must be realistic for the company's buyers. "
            "Exactly one track is correct per round; feedback teaches how to read the cue."
        ),
        "example": {
            "rounds": [
                {
                    "scenario": "Send me ROI math and three references before we talk live.",
                    "tracks": [
                        {
                            "id": "driver",
                            "name": "Direct Drive",
                            "vibe": "Fast tempo, outcome first.",
                            "personalityType": "driver",
                        },
                        {
                            "id": "expressive",
                            "name": "Spotlight FM",
                            "vibe": "Story and vision before details.",
                            "personalityType": "expressive",
                        },
                        {
                            "id": "analytical",
                            "name": "Precision Mode",
                            "vibe": "Evidence, proof, no hype.",
                            "personalityType": "analytical",
                        },
                        {
                            "id": "amiable",
                            "name": "Steady Groove",
                            "vibe": "Warm, patient, low pressure.",
                            "personalityType": "amiable",
                        },
                    ],
                    "correctTrackId": "analytical",
                    "feedback": "They want artifacts before rapport — match with analytical energy.",
                },
            ],
        },
    },
    # ── ACTIVITY: ICEBERG DIG ────────────────────────────
    "activity_iceberg_dig": {
        "description": (
            "Iceberg Dig: surface quote from the prospect; learner picks one of three probes (A/B/C). "
            "Wrong probe 'freezes'; correct probe reveals a deeper motivation layer and updates the quote."
        ),
        "content_schema": {
            "initialSurface": "string — first thing the prospect says (surface level)",
            "rounds": (
                "array of exactly 3 objects (layers), each with:"
                "\n  - probes: array of 3 objects { letter: 'A'|'B'|'C', text: string, correct: boolean } — exactly one correct: true"
                "\n  - revealedLayerText: string — insight shown after the correct probe"
                "\n  - nextSurfaceText: string — new prospect quote for the next layer (last round can deepen final truth)"
            ),
        },
        "generation_guidelines": (
            "Build a ladder: protection → stakeholders → personal risk (or similar). "
            "Wrong probes should be pitchy, shallow, or premature close. "
            "Correct probes are open, curious, and consequence-focused. "
            "Letters A/B/C must be unique per round."
        ),
        "example": {
            "initialSurface": "We're just exploring — no rush on budget.",
            "rounds": [
                {
                    "probes": [
                        {
                            "letter": "A",
                            "text": "Let me walk you through our tiers and ROI calculator.",
                            "correct": False,
                        },
                        {
                            "letter": "B",
                            "text": "What would need to be true for exploring to get a date?",
                            "correct": True,
                        },
                        {
                            "letter": "C",
                            "text": "How many reps are on your team?",
                            "correct": False,
                        },
                    ],
                    "revealedLayerText": "They're avoiding being sold — but something must be true to move.",
                    "nextSurfaceText": "Exploring means we're not sure who owns this internally.",
                },
                {
                    "probes": [
                        {
                            "letter": "A",
                            "text": "Who else cares about this outcome and what do they need?",
                            "correct": True,
                        },
                        {
                            "letter": "B",
                            "text": "I'll send a deck tonight — what's your email?",
                            "correct": False,
                        },
                        {"letter": "C", "text": "Are you on Salesforce?", "correct": False},
                    ],
                    "revealedLayerText": "Committee isn't aligned — they're buying time.",
                    "nextSurfaceText": "If we miss forecast again before board prep, I'm on the hook.",
                },
                {
                    "probes": [
                        {
                            "letter": "A",
                            "text": "What happens to your credibility if the board sees the same miss?",
                            "correct": True,
                        },
                        {"letter": "B", "text": "We integrate with 200 tools.", "correct": False},
                        {"letter": "C", "text": "What's your ARR band?", "correct": False},
                    ],
                    "revealedLayerText": "Core fear is personal risk — not software curiosity.",
                    "nextSurfaceText": "Exploring was cover for fear of another public miss.",
                },
            ],
        },
    },
    # ── ACTIVITY: PUSH OR PAUSE ──────────────────────────
    "activity_push_or_pause": {
        "description": (
            "Push or Pause: rapid judgment — given tension level + situation, learner chooses push or pause."
        ),
        "content_schema": {
            "scenarios": (
                "array of 5-8 objects, each with:"
                "\n  - tension: 'low'|'medium'|'high'|'critical'"
                "\n  - situation: string — what the prospect/champion said or context"
                "\n  - correct: 'push'|'pause'"
                "\n  - feedback: string — why that choice fits"
            ),
        },
        "generation_guidelines": (
            "Mix tensions. Push when timing, permission, or momentum supports advancing. "
            "Pause when heat, overload, or missing stakeholder map makes pushing disrespectful or brittle."
        ),
        "example": {
            "scenarios": [
                {
                    "tension": "medium",
                    "situation": "Prospect: This week is insane — can we pick this up next month?",
                    "correct": "pause",
                    "feedback": "Capacity signal — respect the pause and book real time.",
                },
                {
                    "tension": "low",
                    "situation": "They named Q2 board prep as the deadline for fixing pipeline hygiene.",
                    "correct": "push",
                    "feedback": "They offered a deadline — safe to push on criteria and next step.",
                },
            ],
        },
    },
    # ── ACTIVITY: WIRE TAP ───────────────────────────────
    "activity_wire_tap": {
        "description": (
            "Wire Tap: transcript plays over time (t in seconds); learner taps when they hear a signal. "
            "Signals are scored against tap times within a few seconds of each signal timestamp."
        ),
        "content_schema": {
            "prospectName": "string",
            "prospectRole": "string — title · company",
            "signalBrief": "string — what counts as a signal for this clip",
            "totalDuration": "number — seconds, last line t must be <= this",
            "lines": (
                "array of objects { speaker: 'rep'|'prospect', text: string, t: number (seconds), showSignalPulse?: boolean } "
                "— chronological, increasing t"
            ),
            "signals": (
                "array of { id: string (unique), t: number, label: string } — each t should match a moment in lines; "
                "set showSignalPulse true on lines that are signal moments for UX"
            ),
        },
        "generation_guidelines": (
            "Keep totalDuration realistic (e.g. 25-45s). 3-5 signals. "
            "Include mix of pain, urgency, stakeholder motion, and at least one red flag (e.g. price without value). "
            "Every signal.t should be within ~1s of a line that carries that meaning."
        ),
        "example": {
            "prospectName": "Riley Park",
            "prospectRole": "Director, RevOps · Northwind",
            "signalBrief": "Tap on real buying momentum or red flags like price fishing.",
            "totalDuration": 30,
            "lines": [
                {"speaker": "rep", "text": "Thanks for making time.", "t": 0},
                {
                    "speaker": "prospect",
                    "text": "We're drowning in spreadsheets before every forecast call.",
                    "t": 4,
                    "showSignalPulse": True,
                },
                {
                    "speaker": "prospect",
                    "text": "Roll-ups are manual across four systems.",
                    "t": 9,
                    "showSignalPulse": True,
                },
                {
                    "speaker": "prospect",
                    "text": "Show me one peer who cut prep time in half and I'll pull in my VP.",
                    "t": 16,
                    "showSignalPulse": True,
                },
                {
                    "speaker": "prospect",
                    "text": "And I need pricing ballpark today.",
                    "t": 22,
                    "showSignalPulse": True,
                },
            ],
            "signals": [
                {"id": "s1", "t": 4, "label": "Pain / workload"},
                {"id": "s2", "t": 9, "label": "Fragile process"},
                {"id": "s3", "t": 16, "label": "Proof + stakeholder pull-in"},
                {"id": "s4", "t": 22, "label": "Red flag: price without value frame"},
            ],
        },
    },
    # ── ACTIVITY: CONVERSATION MIX ───────────────────────
    "activity_conversation_mix": {
        "description": (
            "Conversation Mix: for each buyer personality, learner picks three opening moves from a fixed "
            "channel rack (content, pace, trust, structure). correctItemIds must be three ids from the allowed list."
        ),
        "content_schema": {
            "rounds": (
                "array of 3-5 objects, each with:"
                "\n  - personality: 'driver'|'expressive'|'analytical'|'amiable'"
                "\n  - prospectName: string"
                "\n  - role: string — title · company"
                "\n  - cues: string[3] — three behavioral clues"
                "\n  - correctItemIds: string[3] — three distinct ids from: "
                "lead_data, open_story, ask_pitch, match_pace, give_control, rapport, vision, "
                "challenge, validate, team, proof, time"
                "\n  - optionIds: string[6] — six ids shown to the learner (must include all correctItemIds)"
            ),
        },
        "generation_guidelines": (
            "Each round targets one personality; cues must clearly point to that style. "
            "correctItemIds must be exactly three valid wardrobe ids and match the personality "
            "(e.g. analytical → often lead_data, time, ask_pitch; amiable → rapport, validate, team). "
            "optionIds must list exactly six ids including all three correctItemIds plus three plausible distractors."
        ),
        "example": {
            "rounds": [
                {
                    "personality": "analytical",
                    "prospectName": "Dr. Priya Nair",
                    "role": "Head of BizOps · Helix Bio",
                    "cues": [
                        "Asked for methodology appendix before the demo.",
                        "Requested definitions for every metric you cited.",
                        "Needs async review — no surprises in the room.",
                    ],
                    "correctItemIds": ["lead_data", "time", "ask_pitch"],
                },
                {
                    "personality": "driver",
                    "prospectName": "Sam Ortiz",
                    "role": "COO · Ridge Freight",
                    "cues": [
                        "Bottom line in two minutes or we're done.",
                        "Calendar: NW / ROI only.",
                        "Email is bullet asks, no small talk.",
                    ],
                    "correctItemIds": ["lead_data", "give_control", "match_pace"],
                },
            ],
        },
    },
    # ── NOTE: ICP VERIFY (reflection, not scored) ─────────
    "note_icp_verify": {
        "description": "ICP checkpoint: prompt + 2-3 short text fields (label + placeholder). Not scored; local reflection only.",
        "content_schema": {
            "promptText": "string — mindset framing (brief pause, not a test)",
            "fields": "array of { label: string, placeholder: string } — typically 3 fields: ideal customer, problem solved, who you serve",
        },
        "generation_guidelines": (
            "Write a calm checkpoint prompt asking the rep to state ICP in their own words. "
            "Provide 2-3 fields with concrete placeholders tied to the company's product and market."
        ),
        "example": {
            "promptText": "Before you qualify the next prospects, lock in how your org defines fit.",
            "fields": [
                {
                    "label": "Ideal customer type",
                    "placeholder": "e.g. RevOps at 200-800 employee B2B SaaS",
                },
                {
                    "label": "Problem you solve",
                    "placeholder": "e.g. honest forecast view without spreadsheet chaos",
                },
                {"label": "Who you serve", "placeholder": "e.g. teams under board prep pressure"},
            ],
        },
    },
    # ── NOTE: PERSONALITY ADAPT (reflection, not scored) ─
    "note_personality_adapt": {
        "description": "Mindset pause before live objection work: prompt + list of personality type names (typically four).",
        "content_schema": {
            "promptText": "string — ask rep to pick which type the prospect is most like",
            "personalityTypes": "string[] — usually ['Driver','Expressive','Analytical','Amiable']",
        },
        "generation_guidelines": (
            "Prompt should tie to handling the same objection differently per type. "
            "personalityTypes should match the four-type model; order as given."
        ),
        "example": {
            "promptText": "Who is this prospect most like? You'll adapt your objection response to match.",
            "personalityTypes": ["Driver", "Expressive", "Analytical", "Amiable"],
        },
    },
    # ── ARENA: INTRO ─────────────────────────────────────
    "arena_intro": {
        "description": "Arena introduction: sets up the practice arena with stages the learner will go through.",
        "content_schema": {
            "title": "string — arena title",
            "body": "string — 2-3 sentences describing the challenge",
            "stages": "array of { title: string, desc: string } — 2-3 stages",
            "footer": "string? — motivational footer text",
        },
        "generation_guidelines": (
            "Set up the Conversation Arena: skill stages (pitch, discovery, objection handling, closing), "
            "then a final full conversation. Each stage: situation brief → practice call → mentor debrief. "
            "Body should set stakes; stages should mirror that progression; footer motivates."
        ),
        "example": {
            "title": "Conversation Arena",
            "body": "You'll run five conversation drills with the same prospect — then one final full call. "
            "Master your pitch, discovery, objection handling, and closing before the capstone.",
            "stages": [
                {"title": "Your pitch", "desc": "Hook, outcome, permission — no feature dump."},
                {"title": "Discovery", "desc": "Pain, consequence, decision process."},
                {
                    "title": "Objection handling",
                    "desc": "Reframe and bridge to a concrete path forward.",
                },
                {"title": "Closing", "desc": "Tie to pain, lock next step with owner and time."},
                {
                    "title": "Final conversation",
                    "desc": "Full run: all skills in one continuous call.",
                },
            ],
            "footer": "After each call, your mentor shares feedback up front — then you can ask follow-ups.",
        },
    },
    # ── SITUATION BRIEF ──────────────────────────────────
    "situation_brief": {
        "description": "Situation Brief: LinkedIn-style prospect intel dossier for pre-call research.",
        "content_schema": {
            "stageTitle": "string — stage label (e.g. 'Stage 1: Intel')",
            "stageIndex": "number? — 0-based stage index",
            "profile": (
                "object with:"
                "\n  - name: string"
                "\n  - headline: string — LinkedIn headline"
                "\n  - location?: string"
                "\n  - connections?: string"
                "\n  - about: string — LinkedIn about section"
                "\n  - post1: string — recent LinkedIn post"
                "\n  - post2: string — another recent post"
                "\n  - experience: array of { role, company, period }"
            ),
        },
        "generation_guidelines": (
            "Create a realistic prospect profile with LinkedIn-style info. "
            "Posts should contain subtle buying signals. "
            "Experience should show they're a decision maker in the ICP. "
            "About section should reveal pain points or initiatives."
        ),
        "example": {
            "stageTitle": "Stage 1: Research Your Prospect",
            "stageIndex": 0,
            "profile": {
                "name": "Rachel Kim",
                "headline": "VP Sales | Building the next-gen revenue team at CloudBase",
                "location": "San Francisco, CA",
                "about": "Leading a 40-person sales org through rapid growth. Obsessed with rep productivity and cutting ramp time.",
                "post1": "Just lost another deal because our new reps weren't ready. We need to fix onboarding ASAP.",
                "post2": "Excited to share: we're tripling our SDR team this quarter. Big hiring push ahead.",
                "experience": [
                    {"role": "VP Sales", "company": "CloudBase", "period": "2023 - Present"},
                    {"role": "Director of Sales", "company": "DataSync", "period": "2020 - 2023"},
                ],
            },
        },
    },
    # ── SITUATION BRIEF 2 (Dossier Drop) ─────────────────
    "situation_brief_2": {
        "description": "Dossier Drop: urgent closing-scenario intel brief with stress indicators.",
        "content_schema": {
            "stageTitle": "string — stage label",
            "stageIndex": "number?",
            "profile": (
                "Same as situation_brief profile, plus:"
                "\n  - stressLevel?: number (1-5) — urgency indicator"
                "\n  - windowSeconds?: number — time pressure"
                "\n  - intelPills?: array of { emoji: string, label: string } — quick intel tags"
            ),
        },
        "generation_guidelines": (
            "Same as situation_brief but for a closing scenario. "
            "Add urgency: stressLevel (1-5), windowSeconds, intelPills. "
            "Posts should show decision pressure. "
            "Profile should reveal what's needed to close."
        ),
        "example": {
            "stageTitle": "Stage 3: Closing Intel",
            "stageIndex": 2,
            "profile": {
                "name": "Rachel Kim",
                "headline": "VP Sales | CloudBase",
                "about": "Need to make a decision by Friday. Board meeting next week.",
                "post1": "Evaluating final two vendors for our sales enablement stack.",
                "post2": "Our Q2 hiring class starts in 3 weeks — we need onboarding ready.",
                "experience": [
                    {"role": "VP Sales", "company": "CloudBase", "period": "2023 - Present"}
                ],
                "stressLevel": 4,
                "windowSeconds": 120,
                "intelPills": [
                    {"emoji": "⏰", "label": "Board meeting Friday"},
                    {"emoji": "🏁", "label": "Final 2 vendors"},
                    {"emoji": "👥", "label": "22 new hires starting Q2"},
                ],
            },
        },
    },
    # ── ARENA CALL ───────────────────────────────────────
    "arena_call": {
        "description": "Arena Call: setup screen before a practice voice call with an AI prospect.",
        "content_schema": {
            "stageTitle": "string — stage label (e.g. 'Stage 2: Discovery Call')",
            "prospectName": "string? — name of the prospect",
            "prospectSubtitle": "string? — e.g. 'VP Sales · CloudBase'",
            "instruction": "string? — what the rep should try to accomplish",
        },
        "generation_guidelines": (
            "Set the scene for the practice call. "
            "instruction should give the rep a clear objective (e.g. 'Uncover their top 3 pain points'). "
            "Prospect details should match the situation_brief profile for consistency."
        ),
        "example": {
            "stageTitle": "Stage 2: Discovery Call",
            "prospectName": "Rachel Kim",
            "prospectSubtitle": "VP Sales · CloudBase",
            "instruction": "Run a discovery call. Your goal: uncover their top pain points, understand their timeline, and identify other stakeholders.",
        },
    },
    # ── SUPERVISED MODULE PRACTICE (before certification) ─────────
    "module_practice_call": {
        "description": (
            "Supervised voice practice before certification: cooperative buyer scenario grounded in "
            "this module's skills (unscored; rep may retry unlimited times)."
        ),
        "content_schema": {
            "moduleTitle": "string",
            "scenarioTitle": "string",
            "prospectName": "string",
            "prospectRole": "string",
            "scenarioBrief": "string — trainee-facing 'you' brief for the practice call",
            "responsePattern": "string[] — exactly 3 short skill steps the coach will reference",
            "primaryObjection": "string — optional buyer pushback tied to the module",
            "durationSeconds": "number — optional, default 300",
        },
        "generation_guidelines": (
            "Ground scenario, buyer, objection, and responsePattern in this module and company DNA. "
            "Use a different buyer posture than the certification scenario when possible, but test the "
            "same module skills. responsePattern must be three concrete rep behaviors (not generic 'listen well')."
        ),
    },
    # ── MODULE VOICE ASSESSMENT (before complete) ─────────
    "module_assessment": {
        "description": (
            "End-of-module voice assessment briefing: immersive prospect + scenario before the rep "
            "starts a timed practice call grounded in this module's skills."
        ),
        "content_schema": {
            "moduleTitle": "string — module display name",
            "scenarioTitle": "string — short, engaging scenario title specific to this module",
            "prospectName": "string — realistic full name",
            "prospectRole": "string — job title and company (e.g. 'VP Ops · Northwind Logistics')",
            "scenarioBrief": (
                "string — 2-3 trainee-facing sentences for the Situation card: address the sales rep as "
                "'you' about the call they are about to take with the buyer bot "
                "(e.g. 'You're calling a buyer who…'). Never write 'You are a buyer evaluating…'. "
                "Tied to this module's topic; not generic filler."
            ),
            "objectives": (
                "string[] — exactly 3 strings: concrete behaviors the rep must demonstrate on the call, "
                "each mapped to what this module teaches (use module purpose / skills, not vague 'listen well')"
            ),
            "passingScore": "number — always 65",
            "durationSeconds": "number — always 180",
            "assessment_variants": (
                "array (optional, 3 items when present) — retry buyers for certification; "
                "each: buyerPersonality, primaryObjection, difficulty (always standard; ignored at runtime), "
                "brief (one line), optional prospectName, prospectRole, scenarioTitle, scenarioBrief"
            ),
        },
        "generation_guidelines": (
            "The scenario, prospect role, scenarioBrief, and objectives MUST be grounded in this specific "
            "module's topic and purpose. Base the entire scenario on the module title and what that module is "
            "for — not a generic sales call. "
            "When the user message includes MODULE PURPOSE for this module title, use the MODULE PURPOSE for "
            "this module title as the strict constraint. "
            "A Company Info module should never generate objection-handling objectives. "
            "A Close module should never generate discovery objectives. "
            "Do not mix phases (e.g. do not assign discovery objectives in a Close module). "
            "Module-type guardrails (match the module title to the closest intent): "
            "Company Info — the prospect asks about the company: what it does, who it serves; the rep explains "
            "clearly in buyer language. "
            "Discovery Questions — the prospect gives vague or guarded answers; objectives must test good "
            "discovery questions, not pitching. "
            "Your Pitch — the prospect needs to be pitched; they are skeptical but open; stress-test the open, "
            "value prop, and permission — not deep discovery objectives. "
            "Pain Killers — the prospect has stated a specific pain; the rep must map it to a solution and proof. "
            "Close — the prospect is almost ready to buy but raises a last-minute objection or stall; objectives "
            "are closing and next-step, not discovery. "
            "Building Rapport — the prospect shows a specific personality or communication style; the rep must read "
            "cues and adapt (pace, proof, warmth, directness) without being performative. "
            "Follow Up — this is a follow-up call after the prospect went cold or delayed; reference the last "
            "touch and add value with a concrete next step. "
            "Company ICP — the prospect may or may not be a good fit; the rep must qualify using problem, "
            "situation, and fit signals — not firmographics alone. "
            "scenarioTitle and scenarioBrief must be one believable deal moment (stake, deadline, tension) "
            "written for the TRAINEE (sales rep), not the bot. "
            "prospectName and prospectRole describe the buyer the bot will play. "
            "objectives: exactly three distinct, observable behaviors the AI prospect can stress-test for THIS "
            "module only — not generic 'listen well' or off-topic skills. "
            "Set passingScore to 65 and durationSeconds to 180 exactly. "
            "Never use sample company names from the example payload. Ground every field in THIS org's "
            "Company Information and THIS module title only."
        ),
        "example": {
            "moduleTitle": "Your Discovery Questions",
            "scenarioTitle": "Six minutes before the QBR — they're freezing you out",
            "prospectName": "Morgan Ellis",
            "prospectRole": "Director of Revenue Operations · [THIS COMPANY from Company Information — never copy a sample firm]",
            "scenarioBrief": (
                "You're calling a buyer at THIS company (use the real name from Company Information). "
                "They agreed to a short call but are defensive: last vendor wasted their time. "
                "Use only this module's skill — do not run another company's pitch or another module's role-play."
            ),
            "objectives": [
                "Open with one permissioned question that ties to their stated risk (time + credibility), not a pitch.",
                "Ask two follow-ups that surface who owns the outcome and what 'good' looks like before QBR.",
                "Mirror their language and end with a concrete micro-commitment (who + what + when) they can say yes to.",
            ],
            "passingScore": 65,
            "durationSeconds": 180,
        },
    },
    # ── MODULE ASSESSMENT REPORT (runtime; after voice call) ─
    "module_assessment_report": {
        "description": (
            "Post-call AI mentor debrief after a module voice assessment. The learner UI loads the "
            "call transcript and offers a conversational coach (follow-up questions). "
            "Block payload is minimal; runtime uses the completed training session id."
        ),
        "content_schema": {
            "moduleTitle": "string — the module title (align with module_assessment block)",
            "passingScore": "integer — passing threshold, default 65",
        },
        "generation_guidelines": (
            "Generate a minimal placeholder only. Return JSON with exactly: "
            "moduleTitle set to the module title string, passingScore set to 65. "
            "No narrative — the mentor debrief is generated live from the session transcript."
        ),
        "example": {
            "moduleTitle": "Your Discovery Questions",
            "passingScore": 65,
        },
    },
    # ── ARENA MENTOR ─────────────────────────────────────
    "arena_mentor": {
        "description": "Arena Mentor: AI coach debrief after a practice call.",
        "content_schema": {
            "stageTitle": "string — stage label",
            "debrief": "string? — coach's opening debrief text",
            "isLastStage": "boolean? — true if this is the final debrief",
            "passed": "boolean? — whether the rep passed (set after call, can be null in template)",
            "prospectName": "string? — prospect name for reference",
            "prospectRole": "string? — prospect's role",
            "prospectCompany": "string? — prospect's company",
            "coachOpener": "string? — coach's opening line",
            "quickQuestions": "string[]? — suggested follow-up questions the rep can ask the coach",
        },
        "generation_guidelines": (
            "Create a coach debrief template. coachOpener should be warm but direct. "
            "quickQuestions should be 3-4 things a rep might ask after the call "
            "(e.g. 'What should I have asked differently?', 'How was my closing attempt?'). "
            "debrief is populated dynamically after the actual call, but provide a template."
        ),
        "example": {
            "stageTitle": "Stage 2: Debrief",
            "coachOpener": "Good effort. Let's break down what happened on that call.",
            "prospectName": "Rachel Kim",
            "prospectRole": "VP Sales",
            "prospectCompany": "CloudBase",
            "quickQuestions": [
                "What should I have asked differently?",
                "Did I talk too much?",
                "How was my discovery flow?",
                "What buying signals did I miss?",
            ],
        },
    },
    # ── CHECKPOINT: FILL IN THE BLANK ─────────────────────
    "checkpoint_fill_blank": {
        "description": (
            "Micro-checkpoint: learner taps the phrase that belongs in a blanked sentence. "
            "Short concept check after a read — not a full activity."
        ),
        "content_schema": {
            "sentence": "string — sentence with ___ as the blank (or blank will be appended)",
            "options": "string[3-4] — answer choices; exactly one is correct",
            "correct": "string — must exactly match one of options",
        },
        "generation_guidelines": (
            "Write ONE sentence that tests a single key concept from the preceding read. "
            "Blank the critical phrase (method name, reframe, buyer signal, etc.). "
            "Options: 3-4 short phrases; distractors should be plausible but wrong for this lesson. "
            "Keep sentence under 140 chars; options under 40 chars each. "
            "Ground in Company Information / preceding context — no generic sales platitudes."
        ),
        "example": {
            "sentence": "When a buyer says price is the issue, start by ___ before defending the number.",
            "options": [
                "naming the concern and asking what 'expensive' means",
                "listing every feature that justifies the cost",
                "offering a discount to keep the deal moving",
            ],
            "correct": "naming the concern and asking what 'expensive' means",
        },
    },
    # ── CHECKPOINT: TRAFFIC LIGHT ─────────────────────────
    "checkpoint_traffic_light": {
        "description": (
            "Micro-checkpoint: sort short lines into green / yellow / red zones "
            "(e.g. strong / shaky / deal-killer replies)."
        ),
        "content_schema": {
            "prompt": "string? — short instruction above the bins",
            "greenLabel": "string — label for the green (good) zone",
            "yellowLabel": "string — label for the yellow (caution) zone",
            "redLabel": "string — label for the red (bad) zone",
            "items": (
                "array of 4-6 objects: { id: string, text: string, "
                "zone: 'green' | 'yellow' | 'red' }"
            ),
        },
        "generation_guidelines": (
            "Create 4-6 short lines that belong in distinct zones. Mix zones; at least one item "
            "per zone when possible. Labels should match the lesson frame "
            "(e.g. Keep / Probe / Drop, or Strong first touch / Soft / Pitchy). "
            "CRITICAL: pick ONE frame for the items — buyer replies, OR rep lines, OR signals — "
            "and match the preceding read. If the lesson is about writing outreach, sort rep "
            "message lines (not buyer replies). If the lesson is about reading buyer cues, "
            "sort buyer lines. Text under 80 chars each. Ground in company/product specifics."
        ),
        "example": {
            "prompt": "Sort each first-touch LinkedIn line by quality.",
            "greenLabel": "Send it",
            "yellowLabel": "Rewrite",
            "redLabel": "Don't send",
            "items": [
                {
                    "id": "a",
                    "text": "Saw the Austin eng hiring spike — how are you keeping panels out of evenings?",
                    "zone": "green",
                },
                {
                    "id": "b",
                    "text": "Congrats on the growth — curious if scheduling is getting harder.",
                    "zone": "yellow",
                },
                {
                    "id": "c",
                    "text": "We automate interview scheduling with AI. Book a 15-min demo:",
                    "zone": "red",
                },
                {
                    "id": "d",
                    "text": "Our platform has Slack nudges, calendar sync, and scorecards.",
                    "zone": "red",
                },
            ],
        },
    },
    # ── CHECKPOINT: PREDICT THEN REVEAL ───────────────────
    "checkpoint_predict_reveal": {
        "description": (
            "Micro-checkpoint: learner picks one of two predictions, then sees a short reveal. "
            "Wrong guesses still unlock Continue after the reveal (learning moment)."
        ),
        "content_schema": {
            "question": "string — what the learner should predict",
            "options": "[string, string] — exactly two choices",
            "correctIndex": "0 | 1 — index of the better/correct prediction",
            "reveal": "string — 1-2 sentences explaining the answer after they pick",
        },
        "generation_guidelines": (
            "Pose a binary prediction tied to the preceding lesson (what the buyer will say, "
            "which move works, what the signal means). Both options should feel plausible. "
            "Reveal teaches the principle — specific to company/context, not a lecture. "
            "Keep question under 120 chars; reveal under 180 chars."
        ),
        "example": {
            "question": "After you acknowledge a price objection, what usually happens next?",
            "options": [
                "The buyer softens and names what 'expensive' really means",
                "The buyer immediately asks for a discount percentage",
            ],
            "correctIndex": 0,
            "reveal": (
                "Naming the concern first often opens the real constraint — "
                "budget process, comparison, or timing — not a discount demand."
            ),
        },
    },
    # ── CHECKPOINT: TUNE THE LINE ─────────────────────────
    "checkpoint_tune_the_line": {
        "description": (
            "Micro-checkpoint: one reply morphs along a tone spectrum; learner stops on the in-zone variant."
        ),
        "content_schema": {
            "leftLabel": "string — left pole (e.g. Too soft)",
            "rightLabel": "string — right pole (e.g. Too pushy)",
            "variants": "string[3-5] — ordered line variants from left→right tone",
            "correctMin": "number 0-100 — inclusive lower bound of the correct band",
            "correctMax": "number 0-100 — inclusive upper bound of the correct band",
        },
        "generation_guidelines": (
            "Give 3-5 progressive variants of the SAME reply, from one extreme tone to the other. "
            "correctMin/correctMax should form a clear middle band (typically 35-65) that maps to "
            "the best variant(s). Variants must be lesson-specific and grounded in company context — "
            "not generic soft/hard lines. Poles (leftLabel/rightLabel) should match the skill "
            "(e.g. Too soft / Too pushy, Too vague / Too assumptive)."
        ),
        "example": {
            "leftLabel": "Too soft",
            "rightLabel": "Too pushy",
            "variants": [
                "No worries — we can talk whenever.",
                "I hear you on timing — when would a short next step make sense?",
                "Let's lock a follow-up this week so we don't lose momentum.",
                "You need to decide by Friday or we walk.",
            ],
            "correctMin": 35,
            "correctMax": 60,
        },
    },
    # ── CHECKPOINT: BUILD THE RESPONSE ────────────────────
    "checkpoint_build_response": {
        "description": (
            "Micro-checkpoint: learner taps chips in order to assemble a strong reply."
        ),
        "content_schema": {
            "prompt": "string? — short instruction",
            "chips": "string[3-5] — phrases in CORRECT order; UI will shuffle for display",
        },
        "generation_guidelines": (
            "Provide 3-5 short chips that form one coherent reply when ordered correctly. "
            "Order should encode a real sales skill (acknowledge → clarify → advance). "
            "Each chip under 50 chars."
        ),
        "example": {
            "prompt": "Build the reply in the right order.",
            "chips": [
                "I hear price is front of mind.",
                "What does expensive look like compared to today?",
                "If we can show a clear ROI path, what happens next?",
            ],
        },
    },
    # ── CHECKPOINT: CIRCLE THE CATEGORY ───────────────────
    "checkpoint_circle_category": {
        "description": ("Micro-checkpoint: classify a buyer line into the correct category."),
        "content_schema": {
            "buyerLine": "string — what the buyer said",
            "categories": "string[3-5] — category labels",
            "correct": "string — must exactly match one of categories",
        },
        "generation_guidelines": (
            "Use a realistic buyer line from the lesson domain (grounded in company/product). "
            "Categories should be mutually distinct objection or signal types (e.g. Budget vs "
            "Timing / status quo vs Authority vs Need unclear). Exactly one clear correct bucket. "
            "Avoid near-synonym categories that make the answer ambiguous."
        ),
        "example": {
            "buyerLine": "We're happy with what we have — maybe next quarter.",
            "categories": ["Timing / status quo", "Budget", "Authority", "Need unclear"],
            "correct": "Timing / status quo",
        },
    },
    # ── CHECKPOINT: RANK BY PRIORITY ──────────────────────
    "checkpoint_rank_priority": {
        "description": ("Micro-checkpoint: reorder items from highest to lowest priority."),
        "content_schema": {
            "prompt": "string? — ranking instruction",
            "items": (
                "array of 3-5 objects in CORRECT top→bottom order: " "{ id: string, text: string }"
            ),
        },
        "generation_guidelines": (
            "Items should have a clear pedagogical priority order for this lesson. "
            "UI shuffles; correct order is the array order you return. Text under 70 chars."
        ),
        "example": {
            "prompt": "Rank what to clarify first when qualifying.",
            "items": [
                {"id": "1", "text": "The problem they own and feel urgency on"},
                {"id": "2", "text": "Who else influences the decision"},
                {"id": "3", "text": "Preferred timeline for a change"},
                {"id": "4", "text": "Nice-to-have feature wishlist"},
            ],
        },
    },
    # ── CHECKPOINT: MCQ ───────────────────────────────────
    "checkpoint_mcq": {
        "description": ("Micro-checkpoint: multiple-choice question with one correct option."),
        "content_schema": {
            "question": "string — the question stem",
            "options": "string[3-4] — answer choices; exactly one is correct",
            "correct": "string — must exactly match one of options",
        },
        "generation_guidelines": (
            "Ask one clear comprehension question grounded in the lesson. "
            "Distractors should be plausible lesson-adjacent mistakes, not nonsense. "
            "Keep options under ~90 chars; stem under ~140 chars."
        ),
        "example": {
            "question": "What should you do first when a buyer says 'we're happy with our ATS'?",
            "options": [
                "Acknowledge the ATS, then isolate scheduling friction",
                "List every HarborFlow feature that beats the ATS",
                "Offer a discount to switch systems this quarter",
                "Ask them to forward their ATS contract",
            ],
            "correct": "Acknowledge the ATS, then isolate scheduling friction",
        },
    },
    # ── CHECKPOINT: TRUE / FALSE ──────────────────────────
    "checkpoint_true_false": {
        "description": ("Micro-checkpoint: judge a single statement as true or false."),
        "content_schema": {
            "statement": "string — claim the learner evaluates",
            "correct": "boolean — true if the statement is correct",
        },
        "generation_guidelines": (
            "Write one crisp statement about a lesson rule. Prefer claims that catch a "
            "common misconception (e.g. leading with features before relevance). "
            "correct must be a JSON boolean."
        ),
        "example": {
            "statement": (
                "You should lead a HarborFlow open with customer logos and ROI before "
                "naming the buyer's scheduling friction."
            ),
            "correct": False,
        },
    },
    # ── CHECKPOINT: TYPE ANSWER ───────────────────────────
    "checkpoint_type_answer": {
        "description": (
            "Micro-checkpoint: learner types a short answer graded locally against "
            "accepted paraphrases (no live LLM grading)."
        ),
        "content_schema": {
            "prompt": "string — what the learner should type",
            "acceptedAnswers": (
                "string[1+] — canonical answer plus acceptable paraphrases "
                "(graded with normalize/fuzzy match)"
            ),
            "keywords": "string[1-3] — core terms expected INSIDE a correct answer "
            "(not the concept title); used by local fuzzy grading",
            "maxLen": "number? — max character length for the input (default ~120)",
        },
        "generation_guidelines": (
            "Ask for a short phrase the lesson taught (2–8 words ideal). "
            "Include 2–4 acceptedAnswers covering natural paraphrases. "
            "Optional keywords catch answers that include the key terms. "
            "Do not require long essays."
        ),
        "example": {
            "prompt": "In one short phrase: what comes before proof in a strong open?",
            "acceptedAnswers": [
                "buyer relevance",
                "relevance",
                "naming the friction",
                "a specific observation",
                "diagnose the problem first",
                "earn relevance before ROI",
            ],
            "keywords": ["relevance"],
            "maxLen": 80,
        },
    },
    # ── COMPLETE ─────────────────────────────────────────
    "lesson_video": {
        "description": "Animated module training video (Remotion pipeline). Auto-attached after render.",
        "content_schema": {
            "title": "string — video title",
            "videoUrl": "string — CDN or local URL to MP4",
            "storageKey": "string? — S3 key",
            "durationSec": "number? — length in seconds",
            "sceneCount": "number?",
            "source": "string? — course_video_pipeline | upload",
            "jobId": "string?",
            "posterUrl": "string?",
            "captions": "array? — scene caption payloads",
        },
        "generation_guidelines": (
            "Do not invent videoUrl. This block is created by the course video pipeline "
            "after render completes. Placeholder: title only."
        ),
        "example": {
            "title": "Watch: Understanding ICP",
            "videoUrl": "",
            "durationSec": 180,
            "source": "course_video_pipeline",
        },
    },
    "complete": {
        "description": "Module completion celebration screen.",
        "content_schema": {
            "title": "string? — completion title",
            "subtitle": "string? — subtitle",
            "message": "string? — completion message",
            "accentColor": "string? — 'green' | 'cyan' | 'red'",
        },
        "generation_guidelines": (
            "Brief, celebratory completion message. Reference what they learned. "
            "Tease what's coming next if applicable. Keep it to 1-2 sentences."
        ),
        "example": {
            "title": "Module Complete!",
            "message": "You've built the foundation. Next up: understanding your ideal customer.",
            "accentColor": "green",
        },
    },
}


def default_content_for_block_type(block_type: str) -> dict:
    """
    Starter JSON for a new block when the client sends empty content (e.g. Add block in admin).
    Uses the catalog example payload so the UI is usable before AI regen or manual edits.
    """
    entry = BLOCK_CATALOG.get(block_type)
    if not entry:
        return {}
    ex = entry.get("example")
    if isinstance(ex, dict) and ex:
        return copy.deepcopy(ex)
    return {}


def build_block_catalog_prompt() -> str:
    """Format the full screen registry into prompt text for the AI content generator."""
    lines = ["SCREEN TYPE CATALOG", "=" * 60, ""]
    lines.append(
        "You must produce a JSON object with a single key 'blocks' containing an array "
        "of block objects. Each block has: { type, title, content }."
    )
    lines.append("content becomes the screen payload. Match the schema below EXACTLY.")
    lines.append("")

    for block_type, entry in BLOCK_CATALOG.items():
        lines.append(f"--- {block_type.upper()} ---")
        lines.append(f"Description: {entry['description']}")
        lines.append("Content schema (payload):")
        schema = entry["content_schema"]
        if isinstance(schema, dict):
            for field, desc in schema.items():
                lines.append(f"  - {field}: {desc}")
        lines.append(f"Guidelines: {entry['generation_guidelines']}")
        lines.append("")

    return "\n".join(lines)


def get_block_prompt(block_type: str) -> dict:
    """Get the catalog entry for a specific block type. Returns empty dict if not found."""
    return BLOCK_CATALOG.get(block_type, {})


def build_single_block_prompt(block_type: str) -> str:
    """Build a focused prompt for generating a single block type's content."""
    entry = BLOCK_CATALOG.get(block_type)
    if not entry:
        return f"Generate content for a '{block_type}' screen. Return valid JSON matching the expected payload."

    lines = [
        f"Generate content for a '{block_type}' screen.",
        f"Description: {entry['description']}",
        "",
        "PAYLOAD SCHEMA:",
    ]

    schema = entry["content_schema"]
    if isinstance(schema, dict):
        for field, desc in schema.items():
            lines.append(f"  - {field}: {desc}")

    lines.append("")
    lines.append(f"GUIDELINES: {entry['generation_guidelines']}")
    lines.append("")
    lines.append("EXAMPLE PAYLOAD:")
    lines.append(json.dumps(entry.get("example", {}), indent=2))
    lines.append("")
    lines.append("Return ONLY the JSON payload object. No wrapping, no explanation.")

    return "\n".join(lines)


# Need json for build_single_block_prompt
import json
