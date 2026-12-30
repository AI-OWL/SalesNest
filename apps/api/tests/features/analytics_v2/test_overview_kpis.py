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
