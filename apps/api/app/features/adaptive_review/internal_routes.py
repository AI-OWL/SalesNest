"""Cloud Scheduler / ops endpoints for adaptive review jobs."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException

from app.core.config import settings

from . import jobs

router = APIRouter()


def _authorize(token: str | None) -> None:
    expected = (getattr(settings, "ADAPTIVE_REVIEW_INTERNAL_JOB_TOKEN", None) or "").strip()
    if not expected:
        # In DEBUG allow without token for local ops; production must set token.
        if getattr(settings, "DEBUG", False):
            return
        raise HTTPException(status_code=503, detail="Internal job token not configured")
    if not token or token != expected:
        raise HTTPException(status_code=401, detail="Unauthorized")


@router.post("/jobs/schedule-notifications")
def schedule_notifications(x_internal_job_token: str | None = Header(default=None)):
    _authorize(x_internal_job_token)
    return jobs.schedule_notifications()


@router.post("/jobs/recompute-mastery")
def recompute_mastery(x_internal_job_token: str | None = Header(default=None)):
    _authorize(x_internal_job_token)
    return jobs.recompute_mastery()


@router.post("/jobs/generate-missing-questions")
def generate_missing_questions(x_internal_job_token: str | None = Header(default=None)):
    _authorize(x_internal_job_token)
    return jobs.generate_missing_questions()


@router.post("/jobs/course-checkin-scheduler")
def course_checkin(x_internal_job_token: str | None = Header(default=None)):
    _authorize(x_internal_job_token)
    return jobs.course_checkin_scheduler()


@router.post("/jobs/dispatch-notifications")
def dispatch_notifications(x_internal_job_token: str | None = Header(default=None)):
    _authorize(x_internal_job_token)
    return jobs.dispatch_pending_notifications()
