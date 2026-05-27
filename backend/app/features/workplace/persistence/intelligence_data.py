"""Persistence for workplace intelligence runs."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from app.database import get_db_session
from app.models import WorkplaceIntelligenceRun


class WorkplaceIntelligenceData:
    async def create_run(
        self,
        *,
        organization_id: UUID,
        ingestion_job_id: Optional[UUID],
        time_window_start: Optional[datetime],
        time_window_end: Optional[datetime],
        langgraph_thread_id: str,
    ) -> WorkplaceIntelligenceRun:
        with get_db_session() as db:
            row = WorkplaceIntelligenceRun(
                organization_id=organization_id,
                ingestion_job_id=ingestion_job_id,
                status="pending",
                time_window_start=time_window_start,
                time_window_end=time_window_end,
                langgraph_thread_id=langgraph_thread_id,
            )
            db.add(row)
            db.flush()
            db.refresh(row)
            return row

    async def get_run(self, *, run_id: UUID, organization_id: UUID) -> Optional[WorkplaceIntelligenceRun]:
        with get_db_session() as db:
            return (
                db.query(WorkplaceIntelligenceRun)
                .filter(
                    WorkplaceIntelligenceRun.id == run_id,
                    WorkplaceIntelligenceRun.organization_id == organization_id,
                )
                .first()
            )

    async def list_runs(
        self,
        *,
        organization_id: UUID,
        status: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> Tuple[List[WorkplaceIntelligenceRun], int]:
        with get_db_session() as db:
            q = db.query(WorkplaceIntelligenceRun).filter(
                WorkplaceIntelligenceRun.organization_id == organization_id
            )
            if status:
                q = q.filter(WorkplaceIntelligenceRun.status == status)
            total = q.count()
            rows = (
                q.order_by(WorkplaceIntelligenceRun.created_at.desc())
                .offset(offset)
                .limit(limit)
                .all()
            )
            return rows, total

    async def get_run_by_thread_id(
        self,
        *,
        organization_id: UUID,
        langgraph_thread_id: str,
    ) -> Optional[WorkplaceIntelligenceRun]:
        with get_db_session() as db:
            return (
                db.query(WorkplaceIntelligenceRun)
                .filter(
                    WorkplaceIntelligenceRun.organization_id == organization_id,
                    WorkplaceIntelligenceRun.langgraph_thread_id == langgraph_thread_id,
                )
                .order_by(WorkplaceIntelligenceRun.created_at.desc())
                .first()
            )

    async def update_run(
        self,
        *,
        run_id: UUID,
        organization_id: UUID,
        status: str,
        summary_signals: Optional[Dict[str, Any]] = None,
        coaching_patterns: Optional[Dict[str, Any]] = None,
        error_log: Optional[str] = None,
    ) -> Optional[WorkplaceIntelligenceRun]:
        with get_db_session() as db:
            row = (
                db.query(WorkplaceIntelligenceRun)
                .filter(
                    WorkplaceIntelligenceRun.id == run_id,
                    WorkplaceIntelligenceRun.organization_id == organization_id,
                )
                .first()
            )
            if not row:
                return None
            row.status = status
            if summary_signals is not None:
                row.summary_signals = summary_signals
            if coaching_patterns is not None:
                row.coaching_patterns = coaching_patterns
            if error_log is not None:
                row.error_log = error_log[:8000] if error_log else None
            db.flush()
            db.refresh(row)
            return row
