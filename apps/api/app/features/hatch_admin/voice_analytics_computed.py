"""Computed voice / training-hub analytics (ported from frontend)."""

from __future__ import annotations

from typing import Optional

from app.features.hatch_admin.admin_analytics_schemas import VoiceSummaryResponse
from app.features.hatch_admin.monitoring_schemas import VoiceLiveAnalyticsResponse


def build_voice_summary(data: VoiceLiveAnalyticsResponse) -> VoiceSummaryResponse:
    completion_pct: Optional[int] = None
    if data.practice_sessions > 0:
        completion_pct = round((data.completed_sessions / data.practice_sessions) * 100)

    scored_pct: Optional[int] = None
    if data.practice_sessions > 0:
        scored_pct = round((data.scored_sessions / data.practice_sessions) * 100)

    return VoiceSummaryResponse(
        practice_sessions=data.practice_sessions,
        completed_sessions=data.completed_sessions,
        in_progress_sessions=data.in_progress_sessions,
        abandoned_sessions=data.abandoned_sessions,
        dropped_sessions=data.dropped_sessions,
        dropped_rate_pct=data.dropped_rate_pct,
        scored_sessions=data.scored_sessions,
        voice_sessions=data.voice_sessions,
        text_sessions=data.text_sessions,
        completion_pct=completion_pct,
        scored_pct=scored_pct,
        avg_score=data.avg_session_score,
        avg_duration_seconds=data.avg_duration_seconds,
        needs_coaching_reps=data.needs_coaching_reps or 0,
        weakest_skill=data.weakest_skill,
        weakest_skill_score=data.weakest_skill_score,
        active_reps=len(data.per_rep),
    )
