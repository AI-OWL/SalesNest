"""
Static fixtures for the canonical five-step module flow (solar price objections).

No LLM calls — payloads match block_registry / screenFlowTypes shapes.
"""

from __future__ import annotations

from typing import Any, Dict, List, Tuple

MOCK_COURSE_TITLE = "[MOCK] Selling Home Solar (Mock)"
MOCK_MODULE_TITLE = "Handling price objections"

MOCK_BLOCK_FLOW: List[str] = [
    "intro",
    "read",
    "read",
    "read_objection_examples",
    "knowledge_check",
    "module_practice_call",
    "module_assessment",
    "module_assessment_report",
    "complete",
]

MOCK_COURSE_METADATA: Dict[str, Any] = {
    "mock_seed": True,
    "canonical_flow_demo": True,
}

PASSING_SCORE = 80  # 8/10 on the fixed rubric below


def _checkpoint_item(
    *,
    item_id: str,
    block_type: str,
    taught_point: str,
    primary: Dict[str, Any],
) -> Dict[str, Any]:
    alt = dict(primary)
    base = str(primary.get("explanation") or "").strip()
    alt["explanation"] = f"{base} (Try again with the lesson in mind.)".strip()
    return {
        "id": item_id,
        "type": block_type,
        "taughtPoint": taught_point,
        "primary": primary,
        "alternates": [alt],
    }


def _post_read_check(items: List[Dict[str, Any]]) -> Dict[str, Any]:
    return {"version": 1, "items": items}


def _read_one_post_check() -> Dict[str, Any]:
    return _post_read_check(
        [
            _checkpoint_item(
                item_id="prc-r1-mcq",
                block_type="checkpoint_mcq",
                taught_point="Price objections are often value questions",
                primary={
                    "question": (
                        "A homeowner says the monthly payment 'sounds high.' What is the best first move?"
                    ),
                    "options": [
                        "Ask what number they are comparing it to",
                        "Offer 10% off to keep momentum",
                        "Explain panel efficiency for five minutes",
                        "Send a PDF rate sheet",
                    ],
                    "correct": "Ask what number they are comparing it to",
                    "explanation": (
                        "'Too expensive' usually means unclear value. Compare their benchmark before you defend price."
                    ),
                },
            ),
            _checkpoint_item(
                item_id="prc-r1-blank",
                block_type="checkpoint_fill_blank",
                taught_point="Uncover the comparison behind price",
                primary={
                    "sentence": (
                        "When price comes up first, your job is to learn what they are measuring against: "
                        "their current ___ bill, a neighbor's quote, or something else."
                    ),
                    "options": ["utility", "monthly", "neighbor", "solar"],
                    "correct": "utility",
                    "explanation": "Utility bill is the fair anchor for home solar — it makes the math personal.",
                },
            ),
            _checkpoint_item(
                item_id="prc-r1-type",
                block_type="checkpoint_type_answer",
                taught_point="Curiosity beats discounting",
                primary={
                    "prompt": "In one short phrase: what should you do before defending price?",
                    "acceptedAnswers": [
                        "ask a clarifying question",
                        "clarify",
                        "ask what they compare to",
                        "understand their benchmark",
                    ],
                    "keywords": ["ask", "clarif"],
                    "maxLen": 80,
                    "explanation": "Acknowledge, ask, then answer — never lead with a discount.",
                },
            ),
        ]
    )


def _read_two_post_check() -> Dict[str, Any]:
    return _post_read_check(
        [
            _checkpoint_item(
                item_id="prc-r2-mcq",
                block_type="checkpoint_mcq",
                taught_point="Acknowledge–ask–reframe",
                primary={
                    "question": "Which response follows acknowledge → ask → reframe?",
                    "options": [
                        "I hear that — what monthly number feels comfortable? Let's map your bill.",
                        "We can drop the price if you sign today.",
                        "Solar is always cheaper — trust me.",
                        "Let me email you a generic brochure.",
                    ],
                    "correct": (
                        "I hear that — what monthly number feels comfortable? Let's map your bill."
                    ),
                    "explanation": "You acknowledged, asked for their frame, and reframed with their numbers.",
                },
            ),
            _checkpoint_item(
                item_id="prc-r2-truefalse",
                block_type="checkpoint_true_false",
                taught_point="Order of moves on price",
                primary={
                    "statement": (
                        "It is fine to offer a discount as soon as the buyer says 'too expensive.'"
                    ),
                    "correct": False,
                    "explanation": "Early discounts train buyers to push harder. Ask first.",
                },
            ),
            _checkpoint_item(
                item_id="prc-r2-type",
                block_type="checkpoint_type_answer",
                taught_point="Reframe with their bill",
                primary={
                    "prompt": "After you ask, reframe price using what personal number?",
                    "acceptedAnswers": [
                        "monthly utility bill",
                        "their utility bill",
                        "current bill",
                        "monthly bill",
                    ],
                    "keywords": ["bill"],
                    "maxLen": 80,
                    "explanation": "Reframing with their bill makes solar feel measurable, not abstract.",
                },
            ),
        ]
    )


def _knowledge_check_session() -> Dict[str, Any]:
    return {
        "version": 1,
        "title": "Before your voice certification",
        "items": [
            _checkpoint_item(
                item_id="kc-mcq",
                block_type="checkpoint_mcq",
                taught_point="First move on price",
                primary={
                    "question": ("Lena says solar 'costs too much.' Your best next line?"),
                    "options": [
                        "I hear you — compared to what are you measuring that cost?",
                        "I can take 10% off if you decide tonight.",
                        "Everyone on your block is going solar.",
                        "Let me read you our efficiency specs.",
                    ],
                    "correct": "I hear you — compared to what are you measuring that cost?",
                    "explanation": "Ask before you answer — uncover the benchmark.",
                },
            ),
            _checkpoint_item(
                item_id="kc-fill",
                block_type="checkpoint_fill_blank",
                taught_point="Ask-then-answer rule",
                primary={
                    "sentence": (
                        "Use the ask-then-answer rule: acknowledge the concern, ask a clarifying "
                        "question, then reframe using their ___ payment numbers."
                    ),
                    "options": ["monthly", "utility", "annual", "neighbor"],
                    "correct": "monthly",
                    "explanation": "Monthly payment is Lena's real worry — anchor there.",
                },
            ),
            _checkpoint_item(
                item_id="kc-type",
                block_type="checkpoint_type_answer",
                taught_point="No early discounts",
                primary={
                    "prompt": "What should you avoid when price comes up early?",
                    "acceptedAnswers": [
                        "discounting",
                        "offering a discount",
                        "cutting price",
                        "dropping price",
                    ],
                    "keywords": ["discount"],
                    "maxLen": 60,
                    "explanation": "Discounting before you diagnose kills trust and margin.",
                },
            ),
        ],
    }


def mock_blocks() -> List[Tuple[str, str, Dict[str, Any]]]:
    """
    Returns (block_type, title, content) in block_flow order.
    """
    return [
        (
            "intro",
            "Welcome — price objections",
            {
                "title": MOCK_MODULE_TITLE,
                "body": (
                    "Homeowners often say solar is 'too expensive' when they are nervous about monthly "
                    "payments. This mock module walks the canonical flow: learn, observe, drill, "
                    "practice placeholder, then voice certification."
                ),
                "whatYoullDo": [
                    "Learn why price pushback is usually a value question",
                    "Study strong vs weak call snippets",
                    "Pass a mixed knowledge check",
                    "Preview supervised practice (coming soon)",
                    "Complete a voice certification with Lena",
                ],
                "estimatedMinutes": 25,
            },
        ),
        (
            "read",
            "Why 'too expensive' rarely means too expensive",
            {
                "title": "Why 'too expensive' rarely means too expensive",
                "label": "Read",
                "blocks": [
                    {
                        "type": "paragraph",
                        "content": (
                            "On home solar calls, 'too expensive' is often shorthand for "
                            "'I cannot picture the monthly payment' or 'I do not know what I am comparing this to.' "
                            "Buyers say price first because it feels safe — not because they have done the math."
                        ),
                    },
                    {
                        "type": "rule",
                        "ruleLabel": "Steal this",
                        "content": (
                            "Treat price as a question about value and comparison, not a demand for a discount."
                        ),
                    },
                    {
                        "type": "example_pair",
                        "bad": "Yeah, solar is a big investment — want me to knock something off?",
                        "good": "Fair question — what monthly number are you comparing this to right now?",
                    },
                ],
                "postReadCheck": _read_one_post_check(),
            },
        ),
        (
            "read",
            "Acknowledge, ask, then reframe",
            {
                "title": "Acknowledge, ask, then reframe",
                "label": "Read",
                "blocks": [
                    {
                        "type": "steps",
                        "steps": [
                            "Acknowledge the concern without defending.",
                            "Ask what they are comparing (utility bill, neighbor quote, old research).",
                            "Reframe with their numbers — monthly payment vs current bill.",
                        ],
                    },
                    {
                        "type": "paragraph",
                        "content": (
                            "Lena, a night-shift nurse, worries about adding another monthly payment. "
                            "Your job is not to win a debate — it is to make the tradeoff legible in her language."
                        ),
                    },
                    {
                        "type": "rule",
                        "ruleLabel": "Use this today",
                        "content": "Never answer price with price. Answer price with clarity.",
                    },
                ],
                "postReadCheck": _read_two_post_check(),
            },
        ),
        (
            "read_objection_examples",
            "Strong vs weak — price pushback",
            {
                "title": "Call examples — price pushback",
                "lessonLabel": "Observe",
                "cards": [
                    {
                        "topic": "Immediate discount (weak)",
                        "prospectQuestion": "This is more than we wanted to spend on solar.",
                        "badResponse": (
                            "Tell you what — I can take 10% off if you sign tonight. That should help."
                        ),
                        "badWhyItems": [
                            "Trains the buyer to push for more",
                            "Skips discovery on what 'too much' means",
                            "Signals you do not trust your price",
                        ],
                        "goodResponse": (
                            "I hear you. What are you comparing this to — last month's utility bill, "
                            "another quote, or a number you had in mind?"
                        ),
                        "goodWhyItems": [
                            "Acknowledges without surrendering",
                            "Asks before answering",
                            "Sets up a reframe with her real benchmark",
                        ],
                    },
                    {
                        "topic": "Reframe with her numbers (strong)",
                        "prospectQuestion": "I'm not sure we can afford another monthly payment.",
                        "goodResponse": (
                            "That makes sense — you're on nights and every bill matters. "
                            "If we mapped your current utility payment next to a financed solar payment, "
                            "what would need to be true for this to feel responsible?"
                        ),
                        "goodWhyItems": [
                            "Uses empathy tied to her situation",
                            "Reframes with monthly bill math",
                            "Invites her to co-own the decision",
                        ],
                        "badResponse": (
                            "Most nurses qualify for great financing — you'll be fine."
                        ),
                        "badWhyItems": [
                            "Generic reassurance",
                            "No numbers",
                            "Can feel dismissive",
                        ],
                    },
                ],
                "adminCustomizationArea": True,
            },
        ),
        (
            "knowledge_check",
            "Knowledge check",
            _knowledge_check_session(),
        ),
        (
            "module_practice_call",
            "Supervised practice — Lena (unscored)",
            {
                "moduleTitle": MOCK_MODULE_TITLE,
                "scenarioTitle": "Practice — Lena is worried about another monthly bill",
                "prospectName": "Lena Ortiz",
                "prospectRole": "Night-shift nurse · homeowner",
                "scenarioBrief": (
                    "You are practicing with Lena before certification. She likes solar but fixates on "
                    "payment anxiety. Your coach will debrief between turns in a future release — for now, "
                    "run acknowledge → ask → reframe using her utility bill."
                ),
                "responsePattern": [
                    "Acknowledge her payment concern without defensiveness",
                    "Ask what monthly number she is comparing to",
                    "Reframe using her utility bill vs proposed solar payment",
                ],
                "primaryObjection": "I cannot add another monthly bill right now.",
                "durationSeconds": 300,
            },
        ),
        (
            "module_assessment",
            "Voice certification — Lena",
            {
                "moduleTitle": MOCK_MODULE_TITLE,
                "scenarioTitle": "Night shift — Lena is nervous about the monthly payment",
                "prospectName": "Lena Ortiz",
                "prospectRole": "Night-shift nurse · homeowner",
                "scenarioBrief": (
                    "You are calling Lena after a roof-suitability visit. She likes the environmental "
                    "benefit but fixates on price and 'another monthly bill.' She is polite but anxious. "
                    "Practice acknowledge → ask → reframe with her utility payment — do not discount early."
                ),
                "objectives": [
                    "Acknowledge her payment concern without defensiveness",
                    "Ask what monthly number she is comparing to",
                    "Reframe using her utility bill vs proposed solar payment",
                ],
                "passingScore": PASSING_SCORE,
                "durationSeconds": 180,
                "rubric": {
                    "scaleMax": 10,
                    "passAt": 8,
                    "criteria": [
                        {"label": "Acknowledged concern", "points": 2},
                        {"label": "Asked before answering", "points": 3},
                        {"label": "Reframed with her numbers", "points": 3},
                        {"label": "Did not discount early", "points": 2},
                    ],
                },
            },
        ),
        (
            "module_assessment_report",
            "Certification debrief",
            {
                "moduleTitle": MOCK_MODULE_TITLE,
                "passingScore": PASSING_SCORE,
            },
        ),
        (
            "complete",
            "Module complete",
            {
                "title": "Module complete",
                "subtitle": "Mock canonical flow — you passed the learning path.",
                "message": "Nice work. This seeded course is for QA only.",
                "accentColor": "green",
            },
        ),
    ]
