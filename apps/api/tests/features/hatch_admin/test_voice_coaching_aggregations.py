"""Unit tests for voice coaching command aggregations (no DB)."""

from app.features.hatch_admin.monitoring_schemas import (
    VoiceLiveRepRow,
    VoiceSkillGap,
    VoiceSkillRepScore,
    VoiceSkillTrendPoint,
)
from app.features.hatch_admin.voice_coaching_aggregations import (
    build_effectiveness,
    build_priority_queue,
    build_skill_command,
    volume_trajectories,
)


def test_skill_command_only_one_rep_action():
    gaps = [VoiceSkillGap(label="Objection handling", avg_score=5.0, sample_count=2)]
    per_rep = [
        VoiceLiveRepRow(
            user_id="u1",
            full_name="Nandini Gadkol",
            skill_gaps=[VoiceSkillGap(label="Objection handling", avg_score=5.0, sample_count=2)],
        )
    ]
    rows = build_skill_command(
        skill_gaps=gaps,
        per_rep=per_rep,
        weekly_by_skill={},
        last_practice={},
    )
    assert len(rows) == 1
    assert rows[0].scored_rep_count == 1
    assert "Only Nandini" in (rows[0].recommended_action or "")
    assert rows[0].training_completion_pct is None


def test_skill_command_trend_improving():
    gaps = [VoiceSkillGap(label="Tonality", avg_score=55.0, sample_count=10)]
    per_rep = [
        VoiceLiveRepRow(
            user_id="u1",
            full_name="Alex",
            skill_gaps=[VoiceSkillGap(label="Tonality", avg_score=40.0, sample_count=3)],
        ),
        VoiceLiveRepRow(
            user_id="u2",
            full_name="Blake",
            skill_gaps=[VoiceSkillGap(label="Tonality", avg_score=70.0, sample_count=3)],
        ),
        VoiceLiveRepRow(
            user_id="u3",
            full_name="Casey",
            skill_gaps=[VoiceSkillGap(label="Tonality", avg_score=55.0, sample_count=4)],
        ),
    ]
    weekly = {
        "tonality": [
            VoiceSkillTrendPoint(period="2026-01-01", avg_score=40.0, sample_count=2),
            VoiceSkillTrendPoint(period="2026-01-08", avg_score=45.0, sample_count=2),
            VoiceSkillTrendPoint(period="2026-01-15", avg_score=58.0, sample_count=3),
            VoiceSkillTrendPoint(period="2026-01-22", avg_score=62.0, sample_count=3),
        ]
    }
    rows = build_skill_command(
        skill_gaps=gaps,
        per_rep=per_rep,
        weekly_by_skill=weekly,
        last_practice={},
    )
    assert rows[0].trajectory == "improving"
    assert rows[0].reps[0].score == 40.0  # worst first


def test_priority_queue_tags_and_tiles():
    per_rep = [
        VoiceLiveRepRow(user_id="a", full_name="Ada", avg_score=40.0, weakest_skill="Closing"),
        VoiceLiveRepRow(
            user_id="b",
            full_name="Bea",
            session_count=3,
            scored_sessions=0,
            avg_score=None,
        ),
    ]
    queue, tiles = build_priority_queue(
        per_rep=per_rep,
        last_scored={},
        moments_by_user={},
        volume_traj={"a": ("declining", -12.0), "b": ("unknown", None)},
    )
    assert any(r.user_id == "a" and "below_60" in r.filter_tags for r in queue)
    assert any(r.user_id == "b" and "unscored" in r.filter_tags for r in queue)
    assert {t.id for t in tiles} == {"below_60", "declining", "idle", "unscored"}


def test_effectiveness_before_after():
    from datetime import datetime, timezone

    t0 = datetime(2026, 8, 1, tzinfo=timezone.utc)
    t1 = datetime(2026, 8, 10, tzinfo=timezone.utc)
    t2 = datetime(2026, 8, 20, tzinfo=timezone.utc)
    touch = [
        ("u1", "Nandini", t0, 30.0),
        ("u1", "Nandini", t1, 35.0),
        ("u1", "Nandini", t2, 55.0),
    ]
    rows = build_effectiveness(
        touch,
        [VoiceLiveRepRow(user_id="u1", full_name="Nandini", weakest_skill="Closing")],
    )
    assert len(rows) == 1
    assert rows[0].improved or rows[0].delta is not None


def test_volume_trajectories():
    from app.features.hatch_admin.monitoring_schemas import VoiceLiveDayPoint

    rep = VoiceLiveRepRow(
        user_id="u1",
        volume_over_time=[
            VoiceLiveDayPoint(date="2026-01-01", sessions=1, avg_score=70.0),
            VoiceLiveDayPoint(date="2026-01-08", sessions=1, avg_score=50.0),
        ],
    )
    traj = volume_trajectories([rep])
    assert traj["u1"][0] == "declining"
