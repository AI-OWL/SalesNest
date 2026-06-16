"""Workspace coaching alerts — admin review and course generation."""

from __future__ import annotations

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from app.features.auth.context import AuthContext, require_admin
from app.features.company_dna.deps import require_manager
from app.workspace.coaching.alert_repository import CoachingAlertRepository
from app.workspace.coaching.course_bridge import CoachingCourseBridge

from .coaching_dto import (
    CoachingAlertListResponse,
    CoachingAlertResponse,
    GenerateCourseFromAlertResponse,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/coaching-alerts", tags=["workspace-coaching"])

_repo = CoachingAlertRepository()
_bridge = CoachingCourseBridge()


def _to_response(alert) -> CoachingAlertResponse:
    if not alert.id or not alert.created_at:
        raise ValueError("invalid alert")
    return CoachingAlertResponse(
        id=UUID(alert.id),
        organization_id=UUID(alert.organization_id),
        status=alert.status,
        severity=alert.severity,
        attention_type=alert.attention_type,
        pattern_key=alert.pattern_key,
        title=alert.title,
        summary=alert.summary,
        suggested_focus=alert.suggested_focus,
        signal_count=alert.signal_count,
        evidence=alert.evidence,
        affected_profile_ids=alert.affected_profile_ids,
        providers=alert.providers,
        course_id=UUID(alert.course_id) if alert.course_id else None,
        generation_job_id=UUID(alert.generation_job_id) if alert.generation_job_id else None,
        created_at=alert.created_at,
    )


@router.get("", response_model=CoachingAlertListResponse)
async def list_coaching_alerts(
    status: Optional[str] = "pending",
    auth: AuthContext = Depends(require_manager()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    alerts = _repo.list_alerts(auth.org_id, status=status, limit=30)
    return CoachingAlertListResponse(
        alerts=[_to_response(a) for a in alerts if a.id and a.created_at]
    )


@router.get("/{alert_id}", response_model=CoachingAlertResponse)
async def get_coaching_alert(alert_id: UUID, auth: AuthContext = Depends(require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    alert = _repo.get_alert(auth.org_id, alert_id)
    if not alert or not alert.created_at:
        raise HTTPException(status_code=404, detail="Alert not found")
    return _to_response(alert)


@router.post("/{alert_id}/approve", response_model=CoachingAlertResponse)
async def approve_alert(alert_id: UUID, auth: AuthContext = Depends(require_admin())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    alert = _repo.approve(auth.org_id, alert_id, reviewed_by=auth.user_id)
    if not alert or not alert.created_at:
        raise HTTPException(status_code=404, detail="Alert not found")
    return _to_response(alert)


@router.post("/{alert_id}/dismiss")
async def dismiss_alert(alert_id: UUID, auth: AuthContext = Depends(require_admin())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    ok = _repo.dismiss(auth.org_id, alert_id, reviewed_by=auth.user_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"ok": True}


@router.post("/{alert_id}/generate-course", response_model=GenerateCourseFromAlertResponse)
async def generate_course_from_alert(
    alert_id: UUID,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_admin()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")

    alert = _repo.get_alert(auth.org_id, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    if alert.status == "pending":
        _repo.approve(auth.org_id, alert_id, reviewed_by=auth.user_id)

    try:
        prep = _bridge.start_generate_course(auth.org_id, auth.user_id, alert_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    async def _run():
        try:
            await _bridge.run_generate_course(
                auth.org_id,
                auth.user_id,
                alert_id,
                job_id=prep["job_id"],
                wizard_brief=prep["wizard_brief"],
                pattern_key=alert.pattern_key,
                suggested_focus=alert.suggested_focus or "",
                affected_profile_ids=alert.affected_profile_ids or [],
                auto_assign=True,
            )
        except Exception:
            logger.exception("generate_course_from_alert failed alert=%s", alert_id)

    background_tasks.add_task(_run)
    return GenerateCourseFromAlertResponse(
        course_id=prep["course_id"],
        job_id=prep["job_id"],
        status="started",
        message="Course generation started from coaching alert.",
    )
