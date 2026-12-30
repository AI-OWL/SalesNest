from datetime import datetime, timedelta, timezone
from uuid import uuid4

from app.features.analytics_v2.overview_kpis import (
    Call,
    Course,
    Module,
    Rep,
    Scored,
    SkillSample,
    compute_overview_kpis,
    is_analyzed,
    report_card_dims,
)

NOW = datetime(2026, 12, 16, 15, tzinfo=timezone.utc)  # Wednesday
OLD = NOW - timedelta(days=90)


def _compute(**kw):
    args = dict(now=NOW, tz=timezone.utc, reps=[], courses={}, practice={}, overdue={})
    return compute_overview_kpis(**{**args, "scores": [], "calls": [], **kw})


def _call(analysis, at=NOW):
    return Call(uuid4(), "Ana", "Client", at, analysis)


def test_empty_org_has_no_invented_numbers():
    out = _compute()
    assert out.floor_ready.pct is None
    assert out.objection.score is None and out.objection.delta is None
    assert out.attention == [] and out.call_alerts.analyzed_calls == 0


def test_readiness_and_attention():
    ana, ben, cy = (Rep(uuid4(), n, OLD) for n in ("Ana", "Ben", "Cy"))
    new = Rep(uuid4(), "Dee", NOW)
    yesterday = NOW - timedelta(days=1)
    out = _compute(
        reps=[ana, ben, cy, new],
        courses={
            ana.user_id: [Course([], OLD, onboarding=True, completed_at=yesterday)],
            ben.user_id: [
                Course([], OLD, onboarding=True, completed_at=OLD),
                Course([Module("Accord walkaround")], yesterday),
            ],
            cy.user_id: [Course([], OLD, onboarding=True), Course([], OLD, completed_at=OLD)],
        },
        practice={ana.user_id: 5, ben.user_id: 5},
        overdue={cy.user_id: 2},
    )
    fr = out.floor_ready
    assert (fr.ready, fr.total, fr.pct, fr.gained_this_week) == (1, 4, 25, 1)
    assert [r.status for r in fr.reps] == [
        "ready",
        "checks_pending",
        "in_onboarding",
        "not_enrolled",
    ]
    assert [
        (a.name, a.overdue, a.missed_goal, a.uncertified_walkarounds) for a in out.attention
    ] == [
        ("Cy", 2, True, 0),
        ("Ben", 0, False, 1),
    ]


def test_objection_score_and_call_flags():
    weak = {"rep_coaching": {"dimension_scores": [{"key": "closing", "score": 40}]}}
    high = {"overall_score": 70, "admin_coaching": {"coaching_priority": "high"}}
    out = _compute(
        scores=[
            Scored(NOW, 70, objections=[{"objection": "That price is too high", "overcome": True}]),
            Scored(NOW, 86, real_call=True),
            Scored(NOW - timedelta(days=40), 72),
        ],
        calls=[_call(weak), _call(high), _call({"overall_score": 85}), _call(high, OLD)],
    )
    o = out.objection
    assert (o.score, o.delta, o.roleplay_score, o.real_call_score) == (78, 6, 70, 86)
    assert [(c.label, c.raised, c.overcome) for c in o.categories] == [("Price", 1, 1)]
    assert (out.call_alerts.flags, out.call_alerts.analyzed_calls) == (2, 3)


def test_placeholder_analyses_are_ignored():
    assert not is_analyzed({"overall_score": 0, "capture_failure": None})
    assert not is_analyzed({"overall_score": 0, "summary": "No transcript captured."})
    assert not is_analyzed({"overall_score": 62, "summary": "Configure OPENAI_API_KEY for x"})
    assert is_analyzed({"overall_score": 62, "summary": "Good call"})


def test_skill_focus_ranks_weakest_first():
    dims = report_card_dims(
        [{"label": "Needs Discovery", "score": 82}, {"label": "Closing", "score": 74}], None
    )
    out = _compute(
        samples=[
            SkillSample(NOW, dims, 55, [{"objection": "My trade-in is worth more"}]),
            SkillSample(NOW, objection=70, topic="Monthly Payment Seeker"),
            SkillSample(NOW, {"product": 90}, topic="Accord walkaround", overall=61),
            SkillSample(NOW - timedelta(days=15), objection=10, topic="trade-in"),
        ],
    )
    assert [(k.key, k.score) for k in out.skill_focus.skills] == [
        ("trade_in", 55),
        ("product", 61),
        ("payment", 70),
        ("appointment", 74),
        ("discovery", 82),
    ]
    assert all(k.score is None for k in _compute().skill_focus.skills)


def test_selected_period_scopes_every_metric():
    from datetime import date

    import pytest

    from app.features.analytics_v2.overview_kpis import resolve_period

    period = resolve_period(date(2026, 12, 1), date(2026, 12, 14), "UTC")
    inside, before = NOW - timedelta(days=5), NOW - timedelta(days=20)
    ana = Rep(uuid4(), "Ana", OLD)
    out = _compute(
        period=period,
        reps=[ana],
        courses={ana.user_id: [Course([], OLD, completed_at=NOW)]},
        practice={ana.user_id: 6},
        scores=[Scored(inside, 80), Scored(before, 70), Scored(NOW, 10)],
        calls=[_call({"overall_score": 40}, inside), _call({"overall_score": 40}, NOW)],
        samples=[
            SkillSample(inside, {"discovery": 60}, overall=60, user_id=ana.user_id),
            SkillSample(before, {"discovery": 50}, overall=50, user_id=ana.user_id),
        ],
    )
    assert (out.window_days, out.weekly_practice_goal) == (14, 10)
    assert out.floor_ready.ready == 0
    assert (out.objection.score, out.objection.delta) == (80, 10)
    assert out.call_alerts.flags == 1 and out.skill_focus.skills[0].score == 60
    row = out.coaching[0]
    assert (row.practice_score, row.missed_goal) == (60, True)
    with pytest.raises(ValueError):
        resolve_period(date(2026, 12, 2), date(2026, 12, 1))


def test_coaching_rows_compare_practice_and_calls():
    ana, ben, cy = (Rep(uuid4(), n, OLD) for n in ("Ana", "Ben", "Cy"))
    ben.group = "BDC"
    miss = {"objection": "My trade-in is worth more", "overcome": False}

    def call(rep, score, reviewed=False):
        return Call(
            uuid4(), rep.name, None, NOW, {"overall_score": score}, False, rep.user_id, reviewed
        )

    out = _compute(
        reps=[ana, ben, cy],
        courses={ana.user_id: [Course([], OLD, onboarding=True)]},
        practice={ben.user_id: 5, cy.user_id: 5},
        calls=[call(ben, 40), call(ben, 40, reviewed=True), call(cy, 90)],
        samples=[
            SkillSample(NOW, objections=[miss, miss], overall=70, user_id=ana.user_id),
            SkillSample(NOW, overall=62, user_id=ben.user_id),
            SkillSample(NOW, overall=40, real_call=True, user_id=ben.user_id),
            SkillSample(NOW, overall=60, real_call=True, user_id=ben.user_id),
            SkillSample(OLD, overall=10, real_call=True, user_id=ben.user_id),
            SkillSample(NOW, overall=90, real_call=True, user_id=cy.user_id),
        ],
    )
    assert [a.name for a in out.attention] == ["Ana"]
    b, a = out.coaching
    assert (b.name, b.group, b.practice_score, b.call_score) == ("Ben", "BDC", 62, 50)
    assert (b.calls_scored, b.flagged_calls, b.urgent) == (2, 1, True)
    assert (a.group, a.call_score, a.urgent) == ("New hire", None, False)
    assert (a.missed_objections, a.missed_objection_type) == (2, "Trade-in")


def test_skill_focus_breaks_down_by_rep():
    ana, ben, cy = (Rep(uuid4(), n, OLD) for n in ("Ana", "Ben", "Cy"))
    out = _compute(
        reps=[cy, ana, ben],
        samples=[
            SkillSample(NOW, {"discovery": 90}, user_id=ana.user_id),
            SkillSample(NOW, {"discovery": 70, "appointment": 50}, user_id=ben.user_id),
            SkillSample(OLD, {"discovery": 10}, user_id=cy.user_id),
        ],
    )
    rows = out.skill_focus.reps
    assert [(r.name, r.score) for r in rows] == [("Ben", 60), ("Ana", 90), ("Cy", None)]
    assert (rows[0].skills[0].key, rows[0].skills[0].score) == ("appointment", 50)
    assert out.skill_focus.skills[1].score == 80


def test_roster_covers_every_rep_with_ramp_progress():
    ana, ben, cy = (Rep(uuid4(), n, OLD) for n in ("Ana", "Ben", "Cy"))
    seen = NOW - timedelta(hours=2)
    ben.last_active_at = seen
    out = _compute(
        reps=[ana, ben, cy],
        courses={
            ana.user_id: [
                Course([Module("A", passed_at=OLD), Module("B")], OLD, onboarding=True),
                Course([Module("C", passed_at=OLD)], OLD, completed_at=OLD),
            ],
            ben.user_id: [Course([Module("A", passed_at=OLD)], OLD, completed_at=OLD)],
        },
        practice={ben.user_id: 5, cy.user_id: 5},
        samples=[SkillSample(NOW, overall=90, user_id=ben.user_id)],
    )
    a, b, c = out.roster
    assert [r.name for r in out.coaching] == ["Ana"]
    assert (a.needs_attention, a.modules_done, a.modules_total, a.last_active_at) == (
        True,
        1,
        2,
        OLD,
    )
    assert (b.needs_attention, b.practice_score, b.modules_done, b.last_active_at) == (
        False,
        90,
        1,
        seen,
    )
    assert (c.practice_score, c.modules_total, c.last_active_at) == (None, 0, None)
