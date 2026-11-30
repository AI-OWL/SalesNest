"""
TEMPORARY in-memory mock course for UI walkthrough (Brightline Solar).
No database. Delete this file + router registration when done.
"""

from __future__ import annotations

from typing import Any, Dict, List
from uuid import UUID

from fastapi import APIRouter, Depends

from app.features.auth.dependencies import get_current_user
from app.features.hatch_learning.schemas import ContentBlockResponse, ModuleDetailResponse

router = APIRouter()

MOCK_COURSE_ID = UUID("10000000-0000-4000-8000-000000000001")
MOCK_MODULE_OPEN_ID = UUID("10000000-0000-4000-8000-000000000010")
MOCK_MODULE_OBJECTION_ID = UUID("10000000-0000-4000-8000-000000000020")

PASSING_SCORE = 80


def _uuid(hex_suffix: int) -> UUID:
    return UUID(f"10000000-0000-4000-8000-{hex_suffix:012x}")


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


def _mod2_read_one_check() -> Dict[str, Any]:
    return _post_read_check(
        [
            _checkpoint_item(
                item_id="prc-r1-mcq",
                block_type="checkpoint_mcq",
                taught_point="Price objections are often value questions",
                primary={
                    "question": (
                        "Homeowner Dana says the $24,000 quote 'sounds high.' Best first move?"
                    ),
                    "options": [
                        "Ask what number she is comparing it to",
                        "Offer $2,000 off to keep momentum",
                        "Explain panel efficiency for five minutes",
                        "Send a PDF rate sheet",
                    ],
                    "correct": "Ask what number she is comparing it to",
                    "explanation": (
                        "'Too expensive' usually means unclear value. Compare her benchmark "
                        "before you defend price."
                    ),
                },
            ),
            _checkpoint_item(
                item_id="prc-r1-blank",
                block_type="checkpoint_fill_blank",
                taught_point="Uncover the comparison behind price",
                primary={
                    "sentence": (
                        "When price comes up first, learn what Dana is measuring against: "
                        "her current ___ bill ($210/month), a neighbor's quote, or something else."
                    ),
                    "options": ["utility", "monthly", "neighbor", "solar"],
                    "correct": "utility",
                    "explanation": "Her $210/month utility bill is the fair anchor for home solar math.",
                },
            ),
            _checkpoint_item(
                item_id="prc-r1-type",
                block_type="checkpoint_type_answer",
                taught_point="Curiosity beats discounting",
                primary={
                    "prompt": "Before defending a $24,000 quote, what should you do in one short phrase?",
                    "acceptedAnswers": [
                        "ask a clarifying question",
                        "clarify",
                        "ask what she compares to",
                        "understand her benchmark",
                    ],
                    "keywords": ["ask", "clarif"],
                    "maxLen": 80,
                    "explanation": "Acknowledge, ask, then answer — never lead with a discount.",
                },
            ),
        ]
    )


def _mod2_read_two_check() -> Dict[str, Any]:
    return _post_read_check(
        [
            _checkpoint_item(
                item_id="prc-r2-mcq",
                block_type="checkpoint_mcq",
                taught_point="Acknowledge–ask–reframe",
                primary={
                    "question": "Which response follows acknowledge → ask → reframe?",
                    "options": [
                        "I hear that — compared to your $210 bill, what monthly number feels fair?",
                        "We can drop $2,400 off if you sign tonight.",
                        "Solar is always cheaper — trust me.",
                        "Let me email you a generic brochure.",
                    ],
                    "correct": (
                        "I hear that — compared to your $210 bill, what monthly number feels fair?"
                    ),
                    "explanation": "You acknowledged, asked for her frame, and reframed with her numbers.",
                },
            ),
            _checkpoint_item(
                item_id="prc-r2-truefalse",
                block_type="checkpoint_true_false",
                taught_point="Order of moves on price",
                primary={
                    "statement": (
                        "It is fine to offer a discount as soon as Dana says 'too expensive.'"
                    ),
                    "correct": False,
                    "explanation": "Early discounts train buyers to push harder. Ask first.",
                },
            ),
            _checkpoint_item(
                item_id="prc-r2-type",
                block_type="checkpoint_type_answer",
                taught_point="Reframe with her bill",
                primary={
                    "prompt": "After you ask, reframe price using what personal number for Dana?",
                    "acceptedAnswers": [
                        "210",
                        "210 bill",
                        "utility bill",
                        "monthly bill",
                        "$210",
                    ],
                    "keywords": ["210", "bill"],
                    "maxLen": 80,
                    "explanation": "Reframing with her $210/month bill makes solar feel measurable.",
                },
            ),
        ]
    )


def _mod2_knowledge_check() -> Dict[str, Any]:
    return {
        "version": 1,
        "title": "Before your voice certification",
        "items": [
            _checkpoint_item(
                item_id="kc-mcq",
                block_type="checkpoint_mcq",
                taught_point="First move on price",
                primary={
                    "question": (
                        "Dana says the $24,000 system 'costs too much.' Your best next line?"
                    ),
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
                        "Use acknowledge → ask → reframe: acknowledge the concern, ask a clarifying "
                        "question, then reframe using her ___ payment numbers."
                    ),
                    "options": ["monthly", "utility", "annual", "neighbor"],
                    "correct": "monthly",
                    "explanation": "Monthly payment is Dana's real worry — anchor there.",
                },
            ),
            _checkpoint_item(
                item_id="kc-type",
                block_type="checkpoint_type_answer",
                taught_point="No early discounts",
                primary={
                    "prompt": "What should you avoid when price comes up early on a $24,000 quote?",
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


def _module_opening_blocks() -> List[ContentBlockResponse]:
    payloads: List[tuple[str, str, Dict[str, Any]]] = [
        (
            "intro",
            "Welcome — opening the call",
            {
                "title": "Opening the call",
                "body": (
                    "[FAKE DATA] You represent Brightline Solar (fictional). "
                    "Practice how you open a home solar call before price comes up."
                ),
                "whatYoullDo": [
                    "Learn a tight opening frame",
                    "Compare weak vs strong openers",
                    "Pass a short knowledge check",
                ],
                "estimatedMinutes": 12,
            },
        ),
        (
            "read",
            "Earn the first 30 seconds",
            {
                "title": "Earn the first 30 seconds",
                "label": "Read",
                "blocks": [
                    {
                        "type": "paragraph",
                        "content": (
                            "On outbound solar calls, homeowners decide in the first half-minute "
                            "whether you are a helpful advisor or another salesperson. "
                            "Open with permission, relevance, and a question — not a monologue."
                        ),
                    },
                    {
                        "type": "rule",
                        "ruleLabel": "Steal this",
                        "content": (
                            "Hi Dana — I'm with Brightline Solar. You asked about your roof quote "
                            "follow-up. Do you have ninety seconds for one clarifying question?"
                        ),
                    },
                ],
            },
        ),
        (
            "read_pitch_examples",
            "Opening examples",
            {
                "title": "Strong vs weak openers",
                "lessonLabel": "Observe",
                "cards": [
                    {
                        "topic": "Feature dump (weak)",
                        "prospectQuestion": "Yeah, we got your quote email.",
                        "badResponse": (
                            "Great — Brightline uses Tier-1 panels, 25-year warranties, "
                            "and we finance everything. Let me walk through the PDF."
                        ),
                        "badWhyItems": [
                            "Leads with product",
                            "No permission",
                            "Ignores why Dana picked up",
                        ],
                        "goodResponse": (
                            "Thanks for taking my call, Dana. Before I explain the $24,000 figure — "
                            "what made you request the quote in the first place?"
                        ),
                        "goodWhyItems": [
                            "Permission and relevance",
                            "Opens discovery",
                            "Sets up price later with context",
                        ],
                    },
                ],
            },
        ),
        (
            "knowledge_check",
            "Quick check",
            {
                "version": 1,
                "title": "Opening check",
                "items": [
                    _checkpoint_item(
                        item_id="m1-kc-1",
                        block_type="checkpoint_mcq",
                        taught_point="Permission first",
                        primary={
                            "question": "Best opening move after Dana answers hello?",
                            "options": [
                                "Ask permission and one clarifying question",
                                "Read the full financing table",
                                "Mention the $24,000 price immediately",
                                "Ask her to find a pen",
                            ],
                            "correct": "Ask permission and one clarifying question",
                            "explanation": "Permission + curiosity beats pitching.",
                        },
                    ),
                    _checkpoint_item(
                        item_id="m1-kc-2",
                        block_type="checkpoint_true_false",
                        taught_point="Monologue open",
                        primary={
                            "statement": "A strong opener lists product specs for at least two minutes.",
                            "correct": False,
                            "explanation": "Earn attention with relevance, not specs.",
                        },
                    ),
                ],
            },
        ),
        (
            "complete",
            "Module complete",
            {
                "title": "Module complete",
                "subtitle": "Opening the call — mock module",
                "message": "Nice work. Continue to Module 2 for the full price-objection flow.",
                "accentColor": "cyan",
            },
        ),
    ]
    base = 0x000000000101
    return [
        ContentBlockResponse(
            id=_uuid(base + i),
            block_type=bt,
            order_index=i,
            title=title,
            content=content,
            is_completed=False,
        )
        for i, (bt, title, content) in enumerate(payloads)
    ]


def _module_objection_blocks() -> List[ContentBlockResponse]:
    flow = [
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
    payloads: List[tuple[str, str, Dict[str, Any]]] = [
        (
            "intro",
            "Welcome — price objections",
            {
                "title": "Handling price objections",
                "body": (
                    "[FAKE DATA] Brightline Solar · homeowner Dana · quote $24,000 · "
                    "utility bill $210/month. Walk the canonical learn → observe → drill → "
                    "practice placeholder → voice certification path."
                ),
                "whatYoullDo": [
                    "Learn why 'too expensive' is usually a value question",
                    "Study strong vs weak call snippets",
                    "Pass a mixed knowledge check",
                    "Preview supervised practice (coming soon)",
                    "Review the voice certification brief (mock — no live call)",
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
                            "Dana's '$24,000 is too much' often means she cannot picture the monthly "
                            "tradeoff against her $210 utility bill — not that she finished the math."
                        ),
                    },
                    {
                        "type": "rule",
                        "ruleLabel": "Steal this",
                        "content": (
                            "Treat price as a question about value and comparison, not a demand "
                            "for a discount."
                        ),
                    },
                    {
                        "type": "example_pair",
                        "bad": "Yeah, $24,000 is a lot — want me to knock something off?",
                        "good": "Fair question — what monthly number are you comparing this to right now?",
                    },
                ],
                "postReadCheck": _mod2_read_one_check(),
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
                            "Ask what she is comparing (utility bill, neighbor quote, old research).",
                            "Reframe with her numbers — monthly payment vs $210 bill.",
                        ],
                    },
                    {
                        "type": "paragraph",
                        "content": (
                            "Dana worries about adding another monthly payment on top of groceries "
                            "and daycare. Your job is to make the tradeoff legible — not win a debate."
                        ),
                    },
                    {
                        "type": "rule",
                        "ruleLabel": "Use this today",
                        "content": "Never answer price with price. Answer price with clarity.",
                    },
                ],
                "postReadCheck": _mod2_read_two_check(),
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
                        "prospectQuestion": "Twenty-four thousand is more than we wanted to spend.",
                        "badResponse": (
                            "Tell you what — I can take $2,400 off if you sign tonight. That should help."
                        ),
                        "badWhyItems": [
                            "Trains Dana to push for more",
                            "Skips discovery on what 'too much' means",
                            "Signals you do not trust your price",
                        ],
                        "goodResponse": (
                            "I hear you. What are you comparing this to — last month's $210 bill, "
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
                            "That makes sense — every bill matters. If we mapped your $210 utility "
                            "payment next to a financed solar payment, what would need to be true "
                            "for this to feel responsible?"
                        ),
                        "goodWhyItems": [
                            "Uses empathy tied to her situation",
                            "Reframes with monthly bill math",
                            "Invites her to co-own the decision",
                        ],
                        "badResponse": "Most families qualify for great financing — you'll be fine.",
                        "badWhyItems": [
                            "Generic reassurance",
                            "No numbers",
                            "Can feel dismissive",
                        ],
                    },
                ],
            },
        ),
        (
            "knowledge_check",
            "Knowledge check",
            _mod2_knowledge_check(),
        ),
        (
            "module_practice_call",
            "Supervised practice — Dana (unscored)",
            {
                "moduleTitle": "Handling price objections",
                "scenarioTitle": "Practice — Dana worries about another monthly bill",
                "prospectName": "Dana Mercer",
                "prospectRole": "Homeowner · Brightline Solar lead (fictional)",
                "scenarioBrief": (
                    "[FAKE] You are practicing with Dana before certification. She likes solar but "
                    "anxious about price vs her $210 utility bill. Run acknowledge → ask → reframe."
                ),
                "responsePattern": [
                    "Acknowledge her payment concern without defensiveness",
                    "Ask what monthly number she is comparing to",
                    "Reframe using her $210 bill vs proposed solar payment",
                ],
                "primaryObjection": "I cannot add another monthly payment right now.",
                "durationSeconds": 300,
            },
        ),
        (
            "module_assessment",
            "Voice certification — Dana",
            {
                "moduleTitle": "Handling price objections",
                "scenarioTitle": "Dana is nervous about the $24,000 quote",
                "prospectName": "Dana Mercer",
                "prospectRole": "Homeowner · Brightline Solar lead (fictional)",
                "scenarioBrief": (
                    "[FAKE] You are calling Dana after a site visit. She likes solar but fixates on "
                    "the $24,000 system price and her $210/month utility bill. Practice "
                    "acknowledge → ask → reframe — do not discount first."
                ),
                "objectives": [
                    "Acknowledge her payment concern without defensiveness",
                    "Ask what monthly number she is comparing to",
                    "Reframe using her $210 bill vs proposed solar payment",
                ],
                "passingScore": PASSING_SCORE,
                "durationSeconds": 180,
                "mockVoiceDisabled": True,
            },
        ),
        (
            "module_assessment_report",
            "Certification debrief",
            {
                "moduleTitle": "Handling price objections",
                "passingScore": PASSING_SCORE,
            },
        ),
        (
            "complete",
            "Module complete",
            {
                "title": "Module complete",
                "subtitle": "Mock canonical flow — Brightline Solar",
                "message": "Demo complete. This course is in-memory only.",
                "accentColor": "green",
            },
        ),
    ]
    base = 0x000000000201
    return [
        ContentBlockResponse(
            id=_uuid(base + i),
            block_type=flow[i],
            order_index=i,
            title=title,
            content=content,
            is_completed=False,
        )
        for i, (bt, title, content) in enumerate(payloads)
    ]


def _module_detail(
    *,
    module_id: UUID,
    title: str,
    description: str,
    order_index: int,
    block_flow: List[str],
    blocks: List[ContentBlockResponse],
) -> ModuleDetailResponse:
    return ModuleDetailResponse(
        id=module_id,
        title=title,
        description=description,
        order_index=order_index,
        is_required=True,
        has_milestone_call=False,
        has_assessment_quiz=False,
        block_flow=block_flow,
        archetype=None,
        content_blocks=blocks,
        progress_status="not_started",
        blocks_completed=[],
        end_of_module_practice={"enabled": False},
        module_practice_progress={},
    )


def build_mock_course_payload() -> Dict[str, Any]:
    mod1_flow = ["intro", "read", "read_pitch_examples", "knowledge_check", "complete"]
    mod2_flow = [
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
    modules = [
        _module_detail(
            module_id=MOCK_MODULE_OPEN_ID,
            title="Opening the call",
            description="Short module — open with permission and relevance (fake Brightline Solar data).",
            order_index=1,
            block_flow=mod1_flow,
            blocks=_module_opening_blocks(),
        ),
        _module_detail(
            module_id=MOCK_MODULE_OBJECTION_ID,
            title="Handling price objections",
            description="Full canonical flow with Dana, $24,000 quote, and $210/month bill (all fictional).",
            order_index=2,
            block_flow=mod2_flow,
            blocks=_module_objection_blocks(),
        ),
    ]
    return {
        "course_id": str(MOCK_COURSE_ID),
        "course_title": "Selling Home Solar",
        "course_description": (
            "[TEMP MOCK] Fictional employer Brightline Solar — demo course for the five-step module flow. "
            "No data is saved."
        ),
        "company_label": "Brightline Solar",
        "modules": [m.model_dump(mode="json") for m in modules],
    }


@router.get("/mock-course")
def get_mock_course(_user=Depends(get_current_user)) -> Dict[str, Any]:
    """In-memory demo course for frontend /mock-course (no DB)."""
    return build_mock_course_payload()
