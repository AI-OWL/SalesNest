"""Persist and query workspace coaching alerts."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.database import get_db_session
from app.models.workspace_coaching import WorkspaceCoachingAlert
from app.workspace.coaching.contracts import CoachingAlertV1, PatternClusterV1

logger = logging.getLogger(__name__)


class CoachingAlertRepository:
    def create_from_cluster(
        self,
        *,
        organization_id: UUID,
        cluster: PatternClusterV1,
        sync_run_id: Optional[UUID] = None,
        connection_id: Optional[UUID] = None,
    ) -> CoachingAlertV1:
        with get_db_session() as db:
            existing = (
                db.query(WorkspaceCoachingAlert)
                .filter(
                    WorkspaceCoachingAlert.organization_id == organization_id,
                    WorkspaceCoachingAlert.pattern_key == cluster.pattern_key,
                    WorkspaceCoachingAlert.status == "pending",
                )
                .order_by(WorkspaceCoachingAlert.created_at.desc())
                .first()
            )
            if existing:
                existing.signal_count = int(existing.signal_count or 0) + cluster.signal_count
                existing.evidence = (existing.evidence or []) + cluster.evidence
                existing.evidence = existing.evidence[-20:]
                existing.severity = cluster.severity
                existing.summary = cluster.summary
                existing.suggested_focus = cluster.suggested_focus
                existing.providers = cluster.providers
                existing.affected_profile_ids = list(
                    set((existing.affected_profile_ids or []) + cluster.affected_profile_ids)
                )
                existing.cluster_data = cluster.model_dump(mode="json")
                existing.updated_at = datetime.utcnow()
                db.flush()
                return _to_dto(existing)

            row = WorkspaceCoachingAlert(
                organization_id=organization_id,
                status="pending",
                severity=cluster.severity,
                attention_type=cluster.attention_type,
                pattern_key=cluster.pattern_key,
                title=cluster.title,
                summary=cluster.summary,
                suggested_focus=cluster.suggested_focus,
                signal_count=cluster.signal_count,
                evidence=cluster.evidence,
                affected_profile_ids=cluster.affected_profile_ids,
                providers=cluster.providers,
                cluster_data=cluster.model_dump(mode="json"),
                sync_run_id=sync_run_id,
                connection_id=connection_id,
            )
            db.add(row)
            db.flush()
            db.refresh(row)
            return _to_dto(row)

    def list_alerts(
        self,
        organization_id: UUID,
        *,
        status: Optional[str] = None,
        limit: int = 20,
    ) -> List[CoachingAlertV1]:
        with get_db_session() as db:
            q = db.query(WorkspaceCoachingAlert).filter(
                WorkspaceCoachingAlert.organization_id == organization_id
            )
            if status:
                q = q.filter(WorkspaceCoachingAlert.status == status)
            rows = q.order_by(WorkspaceCoachingAlert.created_at.desc()).limit(limit).all()
            return [_to_dto(r) for r in rows]

    def get_alert(self, organization_id: UUID, alert_id: UUID) -> Optional[CoachingAlertV1]:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceCoachingAlert)
                .filter(
                    WorkspaceCoachingAlert.organization_id == organization_id,
                    WorkspaceCoachingAlert.id == alert_id,
                )
                .first()
            )
            return _to_dto(row) if row else None

    def approve(
        self,
        organization_id: UUID,
        alert_id: UUID,
        *,
        reviewed_by: UUID,
    ) -> Optional[CoachingAlertV1]:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceCoachingAlert)
                .filter(
                    WorkspaceCoachingAlert.organization_id == organization_id,
                    WorkspaceCoachingAlert.id == alert_id,
                )
                .first()
            )
            if not row:
                return None
            row.status = "approved"
            row.reviewed_by = reviewed_by
            row.reviewed_at = datetime.utcnow()
            row.updated_at = datetime.utcnow()
            db.flush()
            return _to_dto(row)

    def dismiss(self, organization_id: UUID, alert_id: UUID, *, reviewed_by: UUID) -> bool:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceCoachingAlert)
                .filter(
                    WorkspaceCoachingAlert.organization_id == organization_id,
                    WorkspaceCoachingAlert.id == alert_id,
                )
                .first()
            )
            if not row:
                return False
            row.status = "dismissed"
            row.reviewed_by = reviewed_by
            row.reviewed_at = datetime.utcnow()
            row.dismissed_at = datetime.utcnow()
            row.updated_at = datetime.utcnow()
            return True

    def mark_course_generated(
        self,
        organization_id: UUID,
        alert_id: UUID,
        *,
        course_id: UUID,
        job_id: Optional[str] = None,
    ) -> Optional[CoachingAlertV1]:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceCoachingAlert)
                .filter(
                    WorkspaceCoachingAlert.organization_id == organization_id,
                    WorkspaceCoachingAlert.id == alert_id,
                )
                .first()
            )
            if not row:
                return None
            row.status = "course_generated"
            row.course_id = course_id
            row.generation_job_id = job_id
            row.updated_at = datetime.utcnow()
            db.flush()
            return _to_dto(row)


def _to_dto(row: Optional[WorkspaceCoachingAlert]) -> Optional[CoachingAlertV1]:
    if not row:
        return None
    return CoachingAlertV1(
        id=str(row.id),
        organization_id=str(row.organization_id),
        status=row.status,
        severity=row.severity,
        attention_type=row.attention_type,
        pattern_key=row.pattern_key,
        title=row.title,
        summary=row.summary,
        suggested_focus=row.suggested_focus,
        signal_count=row.signal_count or 0,
        evidence=list(row.evidence or []),
        affected_profile_ids=[str(x) for x in (row.affected_profile_ids or [])],
        providers=list(row.providers or []),
        cluster_data=dict(row.cluster_data or {}),
        course_id=str(row.course_id) if row.course_id else None,
        generation_job_id=str(row.generation_job_id) if row.generation_job_id else None,
        created_at=row.created_at,
    )
