"""Scenario tests 1–7 (pure SRS + session builder; frozen time)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.features.adaptive_review.srs.config import SrsConfig
from app.features.adaptive_review.srs.format_selector import different_format
from app.features.adaptive_review.srs.graders import public_payload
from app.features.adaptive_review.srs.scheduler import (
    ItemMemoryState,
    ReviewOutcome,
    p_recall,
    update_memory,
)
from app.features.adaptive_review.srs.session_builder import (
    CandidateItem,
    PlannedQuestion,
    build_session,
    requeue_after_wrong,
)

NOW = datetime(2026, 6, 15, 12, 0, tzinfo=timezone.utc)
CFG = SrsConfig(warmup_inactive_days=7)


def _state(**kw) -> ItemMemoryState:
    base = dict(
        half_life_hours=24.0,
        last_reviewed_at=NOW - timedelta(days=10),
        next_due_at=NOW - timedelta(hours=1),
        status="review",
        streak=1,
        lapses=0,
    )
    base.update(kw)
    return ItemMemoryState(**base)


def test_scenario_1_returning_after_absence_warmup() -> None:
    """Long absence → low p_recall → warmup session of ≤6 decayed items."""
    due = [
        CandidateItem(
            item_id=str(i),
            p_recall=0.05 + i * 0.01,
            course_id=str(i % 3),
            available_formats=("mcq_single",),
        )
        for i in range(20)
    ]
    plan = build_session("warmup", due=due, cfg=CFG)
    assert 1 <= len(plan.items) <= 6
    assert all(c.p_recall < 0.7 for c in due[:6])


def test_scenario_2_course_completed_checkin() -> None:
    course = [
        CandidateItem(
            item_id=str(i),
            p_recall=0.4,
            course_id="c1",
            available_formats=("true_false", "short_text"),
        )
        for i in range(12)
    ]
    plan = build_session("course_checkin", course_items=course, cfg=CFG)
    assert 1 <= len(plan.items) <= 10


def test_scenario_3_prereq_gap_injected() -> None:
    gaps = [CandidateItem(item_id="g1", p_recall=0.2, available_formats=("mcq_single",))]
    due = [CandidateItem(item_id="d1", p_recall=0.3, available_formats=("mcq_single",))]
    plan = build_session("due_review", due=due, prereq_gap=gaps, cfg=CFG)
    assert any(q.item_id == "g1" for q in plan.items)


def test_scenario_4_cross_course() -> None:
    cross = [
        CandidateItem(item_id=f"x{i}", p_recall=0.5, available_formats=("scenario_choice",))
        for i in range(8)
    ]
    plan = build_session("cross_course", cross=cross, cfg=CFG)
    assert len(plan.items) <= 5


def test_scenario_5_wrong_answer_requeue_different_format() -> None:
    queue = [PlannedQuestion(item_id="a", format="mcq_single")]
    out = requeue_after_wrong(
        queue,
        item_id="a",
        previous_format="mcq_single",
        available_formats=["mcq_single", "true_false", "fill_blank"],
        position=0,
        requeue_count=0,
    )
    requeued = [q for q in out if q.requeue_depth == 1]
    assert requeued and requeued[0].format != "mcq_single"
    # State update shortens half-life
    st = _state(half_life_hours=40)
    nxt = update_memory(
        st,
        ReviewOutcome(correct=False, format="mcq_single", response_ms=2000),
        now=NOW,
        cfg=CFG,
    )
    assert nxt.half_life_hours < 40 and nxt.status == "relearning"


def test_scenario_6_interleaved_surprise() -> None:
    old = [
        CandidateItem(item_id=f"o{i}", p_recall=0.3, available_formats=("mcq_single",))
        for i in range(5)
    ]
    new = [
        CandidateItem(
            item_id=f"n{i}", p_recall=0.0, status="new", available_formats=("mcq_single",)
        )
        for i in range(10)
    ]
    plan = build_session("interleaved", due=old, new=new, cfg=CFG)
    ids = {q.item_id for q in plan.items}
    assert any(i.startswith("o") for i in ids)
    assert any(i.startswith("n") for i in ids)


def test_scenario_7_daily_practice_due_review_cap() -> None:
    due = [
        CandidateItem(item_id=str(i), p_recall=0.1, available_formats=("mcq_single",))
        for i in range(200)
    ]
    plan = build_session("due_review", due=due, cfg=CFG)
    assert len(plan.items) <= CFG.max_session_items
    assert plan.backlog_days_estimate >= 3


def test_answer_keys_never_in_public_payload() -> None:
    pub = public_payload(
        "mcq_single",
        {"options": ["a", "b"], "answer_index": 1, "rubric": "secret", "hints": ["h"]},
    )
    assert "answer_index" not in pub and "rubric" not in pub


def test_format_switch_helper() -> None:
    assert different_format("short_text", available=["short_text", "mcq_single"]) == "mcq_single"


def test_inactivity_p_recall_low() -> None:
    pr = p_recall(
        now=NOW,
        last_reviewed_at=NOW - timedelta(days=14),
        half_life_hours=24.0,
    )
    assert pr < 0.01
