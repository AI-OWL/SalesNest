"""DTO mappers for workplace intelligence runs."""

from __future__ import annotations

from app.features.workplace.dto import WorkplaceIntelligenceRunResponse


def intelligence_run_to_response(row) -> WorkplaceIntelligenceRunResponse:
    return WorkplaceIntelligenceRunResponse(
        id=row.id,
        organization_id=row.organization_id,
        ingestion_job_id=row.ingestion_job_id,
        status=row.status,
        summary_signals=dict(row.summary_signals or {}),
        coaching_patterns=dict(row.coaching_patterns or {}),
        error_log=row.error_log,
        time_window_start=row.time_window_start,
        time_window_end=row.time_window_end,
        langgraph_thread_id=row.langgraph_thread_id,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )
