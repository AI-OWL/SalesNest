"""Cheap checks for admin analytics org-section aggregations (no live DB)."""

from datetime import datetime, timezone

from app.features.hatch_admin.monitoring_schemas import (
    CrmIntegrationsAnalyticsResponse,
    ModuleAttemptsToPassResponse,
    ModuleTimeSpentResponse,
    RagJobsSummaryResponse,
    VoiceLiveAnalyticsResponse,
)
from app.features.hatch_admin.org_section_analytics import (
    _SYNC_FAIL,
    _SYNC_OK,
    _attempts_until_first_pass,
    _dropped_rate_pct,
    _merge_radar_into_skill_acc,
    _radar_points,
    _weakest_pair,
)


def test_voice_live_schema_defaults():
    body = VoiceLiveAnalyticsResponse()
    assert body.practice_sessions == 0
    assert body.completed_sessions == 0
    assert body.in_progress_sessions == 0
    assert body.abandoned_sessions == 0
    assert body.dropped_sessions == 0
    assert body.dropped_rate_pct is None
    assert body.voice_sessions == 0
    assert body.text_sessions == 0
    assert body.scored_sessions == 0
    assert body.avg_session_score is None
    assert body.avg_duration_seconds is None
    assert body.needs_coaching_reps == 0
    assert body.weakest_skill is None
    assert body.skill_gaps == []
    assert body.recent_conversations == []
    assert body.focus_themes == []
    assert body.score_bands == []
    assert body.volume_over_time == []
    assert body.score_trend_over_time == []
    assert body.per_rep == []
    assert body.assigned_scenarios == []
    assert body.coaching_command is None
    assert body.voice_delivery is None


def test_crm_schema_includes_field_intelligence_default():
    body = CrmIntegrationsAnalyticsResponse()
    assert body.field_intelligence is None
    assert body.connections == []
    assert body.deals_in_dna == 0


def test_crm_schema_defaults():
    body = CrmIntegrationsAnalyticsResponse()
    assert body.connected_crms == 0
    assert body.connected_workspaces == 0
    assert body.deals_in_dna == 0
    assert body.objections_in_dna == 0
    assert body.sync_success_rate is None
    assert body.workspace_sync_runs == 0
    assert body.connections == []


def test_rag_jobs_schema_defaults():
    assert RagJobsSummaryResponse().rag_jobs_this_month == 0


def test_module_time_schema_defaults():
    body = ModuleTimeSpentResponse()
    assert body.modules == []
    assert body.org_avg_seconds is None


def test_attempts_to_pass_schema_defaults():
    assert ModuleAttemptsToPassResponse().modules == []


def test_sync_status_sets():
    assert "failed" in _SYNC_FAIL
    assert "success" in _SYNC_OK


def test_attempts_until_first_pass():
    t0 = datetime(2026, 1, 1, tzinfo=timezone.utc)
    t1 = datetime(2026, 1, 2, tzinfo=timezone.utc)
    t2 = datetime(2026, 1, 3, tzinfo=timezone.utc)
    assert _attempts_until_first_pass([(t0, False), (t1, True), (t2, True)]) == 2
    assert _attempts_until_first_pass([(t0, False), (t1, False)]) is None
    assert _attempts_until_first_pass([]) is None


def test_voice_weakest_and_radar_parse():
    assert _weakest_pair([]) == (None, None)
    assert _weakest_pair([("Tonality", 80.0), ("Pacing", 41.2)]) == ("Pacing", 41.2)
    points = _radar_points(
        {"skill_radar": [{"key": "discovery", "label": "Discovery", "score": 55}]}
    )
    assert points == [("discovery", "Discovery", 55.0)]


def test_dropped_rate_and_radar_no_double_count():
    assert _dropped_rate_pct(0, 0) is None
    assert _dropped_rate_pct(1, 4) == 25.0
    skill_acc = {"objection_handling": {"label": "Objection handling", "sum": 700.0, "n": 10}}
    _merge_radar_into_skill_acc(
        skill_acc,
        [
            ("objection_handling", "Objection handling", 40.0),
            ("discovery", "Discovery", 55.0),
        ],
    )
    assert skill_acc["objection_handling"]["n"] == 10
    assert skill_acc["objection_handling"]["sum"] == 700.0
    assert skill_acc["discovery"]["n"] == 1
    assert skill_acc["discovery"]["sum"] == 55.0
