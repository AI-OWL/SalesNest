"""Phase 3: graders, format selector, session builder, public payload."""

from __future__ import annotations

from app.features.adaptive_review.srs.format_selector import different_format, select_format
from app.features.adaptive_review.srs.graders import grade_answer, public_payload
from app.features.adaptive_review.srs.session_builder import (
    CandidateItem,
    build_session,
    concept_mastery,
    requeue_after_wrong,
)
from app.features.adaptive_review.srs.session_builder import PlannedQuestion


def test_mcq_and_true_false() -> None:
    g = grade_answer(
        format_name="mcq_single",
        payload={"options": ["a", "b"], "answer_index": 1},
        user_answer={"index": 1},
    )
    assert g.correct and g.score == 1.0
    g2 = grade_answer(
        format_name="true_false",
        payload={"answer": True},
        user_answer=False,
    )
    assert not g2.correct


def test_fill_blank_accept_list() -> None:
    g = grade_answer(
        format_name="fill_blank",
        payload={"accept": ["priority", "priorities"]},
        user_answer={"text": "Priority"},
    )
    assert g.correct


def test_order_steps_partial() -> None:
    g = grade_answer(
        format_name="order_steps",
        payload={"order": ["a", "b", "c"]},
        user_answer={"order": ["a", "c", "b"]},
    )
    assert not g.correct
    assert 0 < g.score < 1


def test_match_pairs() -> None:
    g = grade_answer(
        format_name="match_pairs",
        payload={"pairs": [{"left": "A", "right": "1"}, {"left": "B", "right": "2"}]},
        user_answer={"matches": {"A": "1", "B": "2"}},
    )
    assert g.correct


def test_public_payload_strips_keys() -> None:
    pub = public_payload(
        "mcq_single",
        {"options": ["x", "y"], "answer_index": 0, "hints": ["h"], "rubric": "secret"},
    )
    assert "answer_index" not in pub
    assert "rubric" not in pub
    assert pub["options"] == ["x", "y"]
    assert pub["hints"] == ["h"]


def test_short_text_needs_llm_without_accept() -> None:
    g = grade_answer(
        format_name="short_text",
        payload={"rubric": "mention priority"},
        user_answer={"text": "something else"},
    )
    assert g.needs_llm


def test_select_format_relearning_is_easy() -> None:
    fmt = select_format(p_recall=0.2, lapses=3, streak=0, status="relearning")
    assert fmt in {
        "mcq_single",
        "mcq_multi",
        "true_false",
        "match_pairs",
        "fill_blank",
        "word_bank",
        "order_steps",
    }


def test_different_format_always_switches() -> None:
    nxt = different_format("mcq_single", available=["mcq_single", "true_false", "fill_blank"])
    assert nxt != "mcq_single"


def test_due_review_respects_cap() -> None:
    due = [
        CandidateItem(item_id=str(i), p_recall=0.1 * (i % 5), available_formats=("mcq_single",))
        for i in range(40)
    ]
    plan = build_session("due_review", due=due)
    assert len(plan.items) <= 15
    assert plan.backlog_remaining >= 0


def test_warmup_size() -> None:
    due = [CandidateItem(item_id=str(i), p_recall=0.1, available_formats=("true_false",)) for i in range(20)]
    plan = build_session("warmup", due=due)
    assert len(plan.items) <= 6


def test_requeue_inserts_different_format() -> None:
    queue = [
        PlannedQuestion(item_id="a", format="mcq_single"),
        PlannedQuestion(item_id="b", format="true_false"),
        PlannedQuestion(item_id="c", format="fill_blank"),
    ]
    out = requeue_after_wrong(
        queue,
        item_id="a",
        previous_format="mcq_single",
        available_formats=["mcq_single", "true_false", "fill_blank"],
        position=0,
        requeue_count=0,
    )
    assert len(out) == 4
    inserted = [q for q in out if q.item_id == "a" and q.requeue_depth == 1]
    assert inserted and inserted[0].format != "mcq_single"


def test_concept_mastery_weighted() -> None:
    m = concept_mastery([(1.0, 5), (0.0, 1)])
    assert 0.7 < m < 1.0
