"""lesson_sequence planning, validation, fallbacks, grading, and generator retries."""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List

import pytest

from app.features.hatch_courses import lesson_sequence_generator as gen
from app.features.hatch_courses.course_pedagogy import (
    build_module_block_flow_for_format,
    ensure_canonical_custom_module_flow,
)
from app.features.hatch_courses.lesson_sequence import (
    LESSON_STEP_ORDER,
    assemble_lesson_payload,
    build_lesson_sequence_module_flow,
    core_knowledge_issues,
    fallback_step,
    flow_uses_lesson_sequence,
    grade_choice_answer,
    humanize_lesson_sequence_payload,
    lesson_plan_from_payload,
    lesson_plan_is_usable,
    lesson_sequence_brief,
    lesson_step_briefs,
    lesson_steps_issues,
    normalize_lesson_plan,
    normalize_step,
    step_issues,
    taught_points_from_lesson_sequence,
    validate_lesson_sequence_payload,
)
from app.features.hatch_learning.lesson_steps import heuristic_open_grade, summarize_performance

CONTEXT = (
    "COMPANY: Northwind Freight. Northwind ShipIQ quotes LTL freight in under 90 seconds. "
    "ShipIQ Pro costs $499 per month for up to 25 users and includes the Lane Optimizer. "
    "Refunds are allowed within 30 days of the first invoice. Our ICP is regional distributors "
    "with 50 to 500 employees who ship palletized goods across the Midwest. "
    "Buyers complain that legacy brokers take two days to quote and miss pickup windows. "
    "Lane Optimizer reroutes loads around weather delays automatically. "
    "Onboarding takes 14 days with a dedicated Northwind implementation manager. "
)

PLAN_RAW = {
    "title": "Pricing ShipIQ Pro",
    "situation": "A regional distributor asks why ShipIQ Pro costs $499 per month.",
    "key_points": [
        {
            "text": "ShipIQ Pro costs $499 per month for up to 25 users",
            "source": "ShipIQ Pro costs $499 per month for up to 25 users",
        },
        {
            "text": "Refunds are allowed within 30 days of the first invoice",
            "source": "Refunds are allowed within 30 days of the first invoice",
        },
        {
            "text": "Lane Optimizer reroutes loads around weather delays",
            "source": "not in the context at all",
        },
    ],
    "guided_format": "diagnose",
    "open_format": "roleplay",
    "check_kinds": ["mcq", "ranking", "bogus"],
}


def _plan() -> Dict[str, Any]:
    return normalize_lesson_plan(PLAN_RAW, title="Pricing ShipIQ Pro", index=0, context=CONTEXT)


def _strong_core(plan: Dict[str, Any]) -> Dict[str, Any]:
    kp = [k["id"] for k in plan["key_points"]]
    body_a = (
        "ShipIQ Pro costs $499 per month and covers up to 25 users, so a distributor with a "
        "dispatch team of twelve pays the same flat fee as one with twenty. Quote the price with "
        "the user cap in the same sentence so the buyer hears what they get. Northwind ShipIQ "
        "returns LTL quotes in under 90 seconds, which is the comparison point against brokers."
    )
    body_b = (
        "Refunds are allowed within 30 days of the first invoice. Use that to lower risk for "
        "regional distributors who were burned by legacy brokers that take two days to quote. "
        "Lane Optimizer reroutes loads around weather delays automatically, which protects "
        "pickup windows during Midwest winters, the exact pain our ICP describes on discovery calls."
    )
    return normalize_step(
        "core_knowledge",
        {
            "title": "What to know",
            "summary": "ShipIQ Pro is $499 a month for 25 users, refundable for 30 days.",
            "sections": [
                {"heading": "Price and seats", "body": body_a, "key_point_id": kp[0]},
                {"heading": "Lowering risk", "body": body_b, "key_point_id": kp[1]},
            ],
            "key_facts": [
                {
                    "fact": "ShipIQ Pro costs $499 per month for up to 25 users",
                    "key_point_id": kp[0],
                },
                {
                    "fact": "Refunds are allowed within 30 days of the first invoice",
                    "key_point_id": kp[1],
                },
                {
                    "fact": "Lane Optimizer reroutes loads around weather delays",
                    "key_point_id": kp[2],
                },
            ],
        },
        lesson_key=plan["lesson_key"],
        key_point_ids_=kp,
    )


def _all_fallback_steps(plan: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
    return {st: fallback_step(st, plan) for st in LESSON_STEP_ORDER}


# --- planning -----------------------------------------------------------------


def test_normalize_plan_ids_grounding_and_formats():
    plan = _plan()
    assert plan["lesson_key"].startswith("l1-")
    ids = [kp["id"] for kp in plan["key_points"]]
    assert ids == [f"{plan['lesson_key']}-kp{i}" for i in (1, 2, 3)]
    grounded = [kp["grounded"] for kp in plan["key_points"]]
    assert grounded == [True, True, False]
    assert plan["guided_format"] == "diagnose"
    assert plan["open_format"] == "roleplay"
    assert plan["check_kinds"] == ["mcq", "ranking"]
    assert lesson_plan_is_usable(plan)


def test_normalize_plan_defaults_and_fallback_points():
    plan = normalize_lesson_plan(
        {"guided_format": "nope"},
        title="Discovery",
        index=2,
        fallback_key_points=["Ask about pickup windows", "Confirm pallet counts"],
    )
    assert plan["lesson_key"].startswith("l3-")
    assert plan["guided_format"] == "best_response"
    assert plan["check_kinds"] == ["mcq", "true_false"]
    assert len(plan["key_points"]) == 2


def test_step_briefs_cover_required_order():
    plan = _plan()
    briefs = lesson_step_briefs(plan)
    assert [b["block_type"] for b in briefs] == list(LESSON_STEP_ORDER)
    for b in briefs:
        assert b["topic"]
        assert b["key_points"]
    brief = lesson_sequence_brief(plan)
    assert brief["block_type"] == "lesson_sequence"
    assert brief["lesson_plan"]["lesson_key"] == plan["lesson_key"]
    assert len(brief["step_briefs"]) == 6


def test_merge_approved_plans_marks_admin_and_skips_unusable():
    approved = [{**PLAN_RAW}, {"title": "x", "key_points": []}]
    out = gen.merge_approved_plans(
        approved, lesson_titles=["Pricing ShipIQ Pro", "Thin", "Missing"], context=CONTEXT
    )
    assert out[0]["admin_approved"] is True
    assert out[1] is None
    assert out[2] is None


def test_plan_round_trips_from_payload():
    plan = _plan()
    payload = assemble_lesson_payload(plan, _all_fallback_steps(plan))
    back = lesson_plan_from_payload(payload)
    assert back["lesson_key"] == plan["lesson_key"]
    assert [kp["text"] for kp in back["key_points"]] == [kp["text"] for kp in plan["key_points"]]


# --- validation -----------------------------------------------------------------


def test_core_knowledge_rejects_thin_content():
    plan = _plan()
    thin = normalize_step(
        "core_knowledge",
        {
            "summary": "Pricing matters.",
            "sections": [{"heading": "A", "body": "Be clear."}],
            "key_facts": [],
        },
        lesson_key=plan["lesson_key"],
        key_point_ids_=[],
    )
    issues = core_knowledge_issues(thin, context=CONTEXT)
    assert any("too thin" in i for i in issues)
    assert any("sections" in i for i in issues)
    assert any("keyFacts" in i for i in issues)


def test_core_knowledge_rejects_generic_unanchored_content():
    plan = _plan()
    filler = (
        "Building rapport is key. Always add value and understand their needs. "
        "In today's fast-paced world, it is important to note that every buyer is unique. "
    ) * 5
    generic = normalize_step(
        "core_knowledge",
        {
            "summary": "Be a trusted advisor.",
            "sections": [
                {"heading": "Rapport", "body": filler},
                {"heading": "Value", "body": filler},
            ],
            "key_facts": [
                {"fact": "Listen more"},
                {"fact": "Ask questions"},
                {"fact": "Follow up"},
            ],
        },
        lesson_key=plan["lesson_key"],
        key_point_ids_=[],
    )
    issues = core_knowledge_issues(generic, context=CONTEXT)
    assert any("generic" in i for i in issues)
    assert any("company specifics" in i for i in issues)
    assert any("keyFacts must quote" in i for i in issues)


def test_strong_core_knowledge_passes():
    plan = _plan()
    assert core_knowledge_issues(_strong_core(plan), context=CONTEXT) == []


def test_guided_practice_requires_exactly_one_correct_and_feedback():
    step = {
        "prompt": "Pick one",
        "hint": "h",
        "explanation": "e",
        "choices": [
            {"text": "a", "correct": True, "feedback": "f"},
            {"text": "b", "correct": True, "feedback": "f"},
            {"text": "c", "correct": False, "feedback": ""},
        ],
    }
    issues = step_issues("guided_practice", step)
    assert any("exactly one correct" in i for i in issues)
    assert any("feedback" in i for i in issues)


def test_check_validates_each_kind():
    step = {
        "questions": [
            {
                "id": "q1",
                "kind": "mcq",
                "prompt": "p",
                "explanation": "e",
                "options": ["a", "b"],
                "correctIndex": 3,
            },
            {"id": "q2", "kind": "true_false", "prompt": "p", "explanation": "e", "correct": "yes"},
            {
                "id": "q3",
                "kind": "ranking",
                "prompt": "p",
                "explanation": "e",
                "items": ["a", "a", "b"],
            },
        ]
    }
    issues = step_issues("check", step)
    assert any("q1" in i for i in issues)
    assert any("q2" in i for i in issues)
    assert any("q3" in i for i in issues)


def test_open_practice_requires_criteria_and_exemplar():
    issues = step_issues(
        "open_practice", {"prompt": "Say it", "criteria": ["one"], "exemplar": "short"}
    )
    assert any("criteria" in i for i in issues)
    assert any("exemplar" in i for i in issues)


def test_practice_must_reuse_core_terms():
    plan = _plan()
    steps = _all_fallback_steps(plan)
    steps["core_knowledge"] = _strong_core(plan)
    steps["guided_practice"] = normalize_step(
        "guided_practice",
        {
            "prompt": "Which greeting is friendliest?",
            "hint": "Smile",
            "explanation": "Warmth wins",
            "choices": [
                {"text": "Hello there", "correct": True, "feedback": "Warm"},
                {"text": "Yo", "correct": False, "feedback": "Too casual"},
                {"text": "Greetings", "correct": False, "feedback": "Stiff"},
            ],
        },
        lesson_key=plan["lesson_key"],
        key_point_ids_=[],
    )
    issues = lesson_steps_issues(steps, context=CONTEXT)
    assert any("does not use the facts" in i for i in issues.get("guided_practice", []))


# --- fallbacks + payload gate ---------------------------------------------------------


def test_fallback_practice_steps_pass_structural_validation():
    plan = _plan()
    for st in ("context", "why_it_matters", "guided_practice", "open_practice", "check"):
        assert step_issues(st, fallback_step(st, plan)) == [], st


def test_assembled_fallback_payload_passes_completion_gate():
    plan = _plan()
    payload = assemble_lesson_payload(plan, _all_fallback_steps(plan))
    ok, err = validate_lesson_sequence_payload(payload)
    assert ok, err
    assert [s["type"] for s in payload["steps"]] == list(LESSON_STEP_ORDER)
    assert payload["lessonKey"] == plan["lesson_key"]


def test_completion_gate_rejects_missing_or_reordered_steps():
    plan = _plan()
    payload = assemble_lesson_payload(plan, _all_fallback_steps(plan))
    assert validate_lesson_sequence_payload({"steps": []})[0] is False
    swapped = {
        **payload,
        "steps": [payload["steps"][1], payload["steps"][0], *payload["steps"][2:]],
    }
    assert validate_lesson_sequence_payload(swapped)[0] is False
    broken = {**payload, "steps": [*payload["steps"][:5], {**payload["steps"][5], "questions": []}]}
    assert validate_lesson_sequence_payload(broken)[0] is False


def test_humanize_skips_ids_and_enums():
    plan = _plan()
    payload = assemble_lesson_payload(plan, _all_fallback_steps(plan))
    out = humanize_lesson_sequence_payload(payload, lambda s: s.replace("_", " ").replace("-", " "))
    assert out["lessonKey"] == payload["lessonKey"]
    assert [s["id"] for s in out["steps"]] == [s["id"] for s in payload["steps"]]
    assert [s["type"] for s in out["steps"]] == list(LESSON_STEP_ORDER)
    guided = out["steps"][3]
    assert guided["format"] == "diagnose"
    assert guided["keyPointId"] == payload["steps"][3]["keyPointId"]


def test_taught_points_use_key_points_and_facts():
    plan = _plan()
    steps = _all_fallback_steps(plan)
    steps["core_knowledge"] = _strong_core(plan)
    points = taught_points_from_lesson_sequence(assemble_lesson_payload(plan, steps))
    assert "ShipIQ Pro costs $499 per month for up to 25 users" in points
    assert len(points) == len({p.lower() for p in points})


# --- grading ------------------------------------------------------------------------------


def _check_step(plan: Dict[str, Any]) -> Dict[str, Any]:
    return normalize_step(
        "check",
        {
            "questions": [
                {
                    "kind": "mcq",
                    "prompt": "Price?",
                    "explanation": "e",
                    "options": ["$99", "$499", "$999"],
                    "correct_index": 1,
                },
                {
                    "kind": "true_false",
                    "prompt": "30 day refunds?",
                    "explanation": "e",
                    "correct": True,
                },
                {
                    "kind": "ranking",
                    "prompt": "Order",
                    "explanation": "e",
                    "items": ["Quote", "Pickup", "Deliver"],
                },
            ]
        },
        lesson_key=plan["lesson_key"],
        key_point_ids_=[kp["id"] for kp in plan["key_points"]],
    )


def test_grade_check_answers_server_side():
    plan = _plan()
    step = _check_step(plan)
    q_mcq, q_tf, q_rank = (q["id"] for q in step["questions"])
    assert grade_choice_answer(step, question_id=q_mcq, answer=1)["correct"] is True
    assert grade_choice_answer(step, question_id=q_mcq, answer=0)["correct"] is False
    assert grade_choice_answer(step, question_id=q_tf, answer=True)["correct"] is True
    assert (
        grade_choice_answer(step, question_id=q_rank, answer=["Quote", "Pickup", "Deliver"])[
            "correct"
        ]
        is True
    )
    assert (
        grade_choice_answer(step, question_id=q_rank, answer=["Pickup", "Quote", "Deliver"])[
            "correct"
        ]
        is False
    )
    with pytest.raises(ValueError):
        grade_choice_answer(step, question_id=q_mcq, answer=True)
    with pytest.raises(ValueError):
        grade_choice_answer(step, question_id=q_tf, answer="true")
    with pytest.raises(ValueError):
        grade_choice_answer(step, question_id="nope", answer=1)


def test_grade_guided_choice_uses_stored_key():
    plan = _plan()
    step = fallback_step("guided_practice", plan)
    right = next(c for c in step["choices"] if c["correct"])
    wrong = next(c for c in step["choices"] if not c["correct"])
    res = grade_choice_answer(step, question_id=None, answer=right["id"])
    assert res["correct"] is True and res["choice_id"] == right["id"] and res["question_id"] == ""
    assert grade_choice_answer(step, question_id=None, answer=wrong["id"])["correct"] is False
    with pytest.raises(ValueError):
        grade_choice_answer(step, question_id=None, answer="forged")


def test_heuristic_open_grade_rewards_criteria_coverage():
    criteria = [
        "States the $499 monthly price with the 25 user cap",
        "Mentions the 30 day refund window",
    ]
    exemplar = (
        "ShipIQ Pro is $499 a month for up to 25 users and you can get a refund within 30 days."
    )
    good = heuristic_open_grade(
        answer="It's $499 per month covering up to 25 users, and if it doesn't fit you have a 30 day refund window from the first invoice.",
        criteria=criteria,
        exemplar=exemplar,
    )
    bad = heuristic_open_grade(answer="It is good value.", criteria=criteria, exemplar=exemplar)
    assert good["passed"] is True
    assert bad["passed"] is False
    assert good["score"] > bad["score"]


class _Attempt:
    def __init__(self, block_id, step_id, question_id, key_point_id, correct, created_at):
        self.block_id = block_id
        self.step_id = step_id
        self.question_id = question_id
        self.key_point_id = key_point_id
        self.correct = correct
        self.created_at = created_at


class _Block:
    def __init__(self, content):
        self.block_type = "lesson_sequence"
        self.content = content
        self.lesson_title = content.get("title")
        self.title = content.get("title")


def test_performance_uses_first_attempt_and_flags_weak_areas():
    plan = _plan()
    payload = assemble_lesson_payload(plan, _all_fallback_steps(plan))
    kp1, kp2 = plan["key_points"][0]["id"], plan["key_points"][1]["id"]
    attempts = [
        _Attempt("b", "s-check", "q1", kp1, False, 1),
        _Attempt("b", "s-check", "q1", kp1, True, 2),  # retry after feedback, ignored
        _Attempt("b", "s-guided", None, kp2, True, 3),
        _Attempt("b", "s-open", None, kp2, True, 4),
    ]
    out = summarize_performance(attempts, [_Block(payload)])
    by_id = {kp["key_point_id"]: kp for kp in out["key_points"]}
    assert by_id[kp1]["accuracy"] == 0.0 and by_id[kp1]["weak"] is True
    assert by_id[kp2]["accuracy"] == 1.0 and by_id[kp2]["weak"] is False
    assert [w["key_point_id"] for w in out["weak_areas"]] == [kp1]
    assert out["questions_answered"] == 3
    assert by_id[kp1]["text"] == plan["key_points"][0]["text"]


# --- flows ------------------------------------------------------------------------------


def test_mixed_format_builds_lesson_sequence_flow_behind_flag():
    flow = build_module_block_flow_for_format(3, "mixed", lesson_sequence_enabled=True)
    assert flow == build_lesson_sequence_module_flow(3)
    assert flow.count("lesson_sequence") == 3
    assert flow[0] == "intro" and flow[-1] == "complete"
    assert "knowledge_check" in flow and "module_assessment" in flow
    assert not any(bt.startswith("read") for bt in flow)
    assert ensure_canonical_custom_module_flow(flow) == flow
    legacy = build_module_block_flow_for_format(3, "mixed")
    assert not flow_uses_lesson_sequence(legacy)
    # Voice-practice courses used to skip the lesson journey and land on the old screens.
    for fmt in ("quiz", "roleplay", "drill", "all"):
        built = build_module_block_flow_for_format(3, fmt, lesson_sequence_enabled=True)
        assert built == build_lesson_sequence_module_flow(3)
        assert flow_uses_lesson_sequence(built)


# --- generator retries (LLM stubbed) ------------------------------------------------------


def _teaching_raw(plan: Dict[str, Any], *, strong: bool) -> Dict[str, Any]:
    core = _strong_core(plan)
    return {
        "context": {
            "title": "The pricing call",
            "scenario": (
                "You are on a discovery call with a regional distributor in Ohio that ships "
                "palletized goods. Their ops lead says the legacy broker took two days to quote "
                "and asks what ShipIQ Pro costs and whether they can back out."
            ),
            "question": "How do you answer price and risk in one go?",
        },
        "core_knowledge": (
            {
                "summary": core["summary"],
                "sections": core["sections"],
                "key_facts": core["keyFacts"],
            }
            if strong
            else {"summary": "Be clear.", "sections": [], "key_facts": []}
        ),
        "why_it_matters": {
            "body": (
                "Distributors compare our flat $499 price against brokers who quote in two days. "
                "Stating the 25 user cap and the 30 day refund up front removes the risk objection. "
                "Deals stall when reps hedge on price."
            )
        },
    }


def _practice_raw(plan: Dict[str, Any]) -> Dict[str, Any]:
    kp = plan["key_points"][0]["id"]
    return {
        "guided_practice": {
            "format": "diagnose",
            "scenario": "The buyer says $499 per month sounds high for 25 users.",
            "prompt": "What is the strongest response about ShipIQ Pro pricing?",
            "hint": "Pair the price with the user cap and refund window.",
            "choices": [
                {
                    "text": "ShipIQ Pro is $499 per month for 25 users with 30 day refunds.",
                    "correct": True,
                    "feedback": "Price, cap, and refund together.",
                },
                {
                    "text": "We can probably discount ShipIQ Pro.",
                    "correct": False,
                    "feedback": "Discounting first undercuts value.",
                },
                {
                    "text": "Price depends on users, I'll check.",
                    "correct": False,
                    "feedback": "The price is flat up to 25 users.",
                },
            ],
            "explanation": "The $499 price covers 25 users and refunds are allowed within 30 days.",
            "key_point_id": kp,
        },
        "open_practice": {
            "format": "roleplay",
            "scenario": "The distributor asks for the ShipIQ Pro price and refund terms.",
            "prompt": "Answer the buyer about ShipIQ Pro price, users, and refunds.",
            "criteria": ["States $499 per month for 25 users", "Mentions refunds within 30 days"],
            "exemplar": "ShipIQ Pro is $499 per month for up to 25 users, and refunds are allowed within 30 days of the first invoice.",
            "key_point_id": kp,
        },
        "check": {
            "questions": [
                {
                    "kind": "mcq",
                    "prompt": "ShipIQ Pro monthly price?",
                    "explanation": "It is $499 per month.",
                    "options": ["$99", "$499", "$999"],
                    "correct_index": 1,
                    "key_point_id": kp,
                },
                {
                    "kind": "true_false",
                    "prompt": "Refunds are allowed within 30 days of the first invoice.",
                    "explanation": "Yes, 30 days.",
                    "correct": True,
                },
            ]
        },
    }


def _run(coro):
    return asyncio.new_event_loop().run_until_complete(coro)


def _stub_llm(monkeypatch, responses: List[Any], calls: List[str], *, exhausted: Any = None):
    async def fake(api_key, system, user, *, semaphore, temperature):
        calls.append(system[:40])
        nxt = responses.pop(0) if responses else (exhausted if exhausted is not None else {})
        if isinstance(nxt, Exception):
            raise nxt
        return nxt

    async def passthrough(payload, **kwargs):
        return payload, False

    monkeypatch.setattr(gen, "_llm_json", fake)
    monkeypatch.setattr(gen, "_fact_check_teaching", lambda steps, **kw: passthrough(steps))


def test_generator_retries_weak_core_then_succeeds(monkeypatch):
    plan = _plan()
    strong = _teaching_raw(plan, strong=True)
    responses: List[Any] = [
        _teaching_raw(plan, strong=False),
        {"core_knowledge": {"summary": "still thin"}},
        {"core_knowledge": strong["core_knowledge"]},
        _practice_raw(plan),
    ]
    calls: List[str] = []
    _stub_llm(monkeypatch, responses, calls)
    payload = _run(
        gen.generate_lesson_sequence(
            api_key="k", plan=plan, module_title="Pricing", company_context=CONTEXT
        )
    )
    ok, err = validate_lesson_sequence_payload(payload)
    assert ok, err
    assert payload["quality"]["retries"].get("core_knowledge") == 2
    assert payload["quality"]["fallbackSteps"] == []
    core = payload["steps"][1]
    assert "$499" in core["summary"]


def test_generator_falls_back_after_max_retries(monkeypatch):
    plan = _plan()
    weak = {"core_knowledge": {"summary": "thin"}}
    responses: List[Any] = [
        _teaching_raw(plan, strong=False),
        *[weak] * gen.MAX_STEP_RETRIES,
        _practice_raw(plan),
    ]
    calls: List[str] = []
    _stub_llm(monkeypatch, responses, calls)
    payload = _run(
        gen.generate_lesson_sequence(
            api_key="k", plan=plan, module_title="Pricing", company_context=CONTEXT
        )
    )
    assert payload["quality"]["retries"]["core_knowledge"] == gen.MAX_STEP_RETRIES
    assert "core_knowledge" in payload["quality"]["fallbackSteps"]
    assert validate_lesson_sequence_payload(payload)[0]


def test_generator_raises_when_llm_unavailable(monkeypatch):
    plan = _plan()
    calls: List[str] = []
    _stub_llm(monkeypatch, [], calls, exhausted=RuntimeError("down"))
    with pytest.raises(RuntimeError):
        _run(
            gen.generate_lesson_sequence(
                api_key="k", plan=plan, module_title="Pricing", company_context=CONTEXT
            )
        )


def test_plan_lessons_falls_back_without_llm(monkeypatch):
    calls: List[str] = []
    _stub_llm(monkeypatch, [], calls, exhausted=RuntimeError("down"))
    plans = _run(
        gen.plan_lessons_for_module(
            api_key="k",
            module_title="Pricing",
            module_description="ShipIQ Pro costs $499 per month. Refunds are allowed within 30 days.",
            lesson_titles=["Price", "Refunds"],
            company_context=CONTEXT,
        )
    )
    assert [p["title"] for p in plans] == ["Price", "Refunds"]
    assert all(lesson_plan_is_usable(p) for p in plans)
    assert plans[0]["lesson_key"] != plans[1]["lesson_key"]
