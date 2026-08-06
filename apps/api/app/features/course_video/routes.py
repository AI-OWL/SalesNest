"""
HTTP API for Hatch module video generation.

  POST /modules/{module_id}/videos          → start job
  GET  /modules/{module_id}/videos          → list jobs
  GET  /videos/{job_id}                     → job status
  POST /modules/{module_id}/videos/preview-script → LLM scene JSON only
"""

from __future__ import annotations

import logging
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from app.database import get_db_session
from app.features.auth import AuthContext, require_admin
from app.features.course_video.pipeline.orchestrator import run_video_job
from app.features.course_video.pipeline.step01_script import generate_scene_script
from app.features.course_video.schemas.api import (
    CourseVideoJobListResponse,
    CourseVideoJobResponse,
    CourseVideoScriptPreviewResponse,
    StartModuleVideoRequest,
)
from app.features.course_video.service import CourseVideoService
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)
router = APIRouter()


def _uuid(raw: str, field: str) -> UUID:
    try:
        return UUID(str(raw).strip())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=f"Invalid UUID for {field}") from exc


def _job_response(job) -> CourseVideoJobResponse:
    return CourseVideoJobResponse.model_validate(job)


@router.post(
    "/modules/{module_id}/videos",
    response_model=CourseVideoJobResponse,
)
async def start_module_video(
    module_id: str,
    body: StartModuleVideoRequest,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_admin()),
):
    """Generate an animated training video for a Hatch module (async job)."""
    mid = _uuid(module_id, "module_id")
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    with get_db_session() as db:
        module = db.query(HatchModule).filter(HatchModule.id == mid).first()
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        # Ensure module belongs to org via course
        from app.models.hatch_courses import HatchCourse

        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course or str(course.organization_id) != str(auth.org_id):
            raise HTTPException(status_code=404, detail="Module not found")

        svc = CourseVideoService(db)
        job = svc.create_job(
            org_id=UUID(str(auth.org_id)),
            module_id=mid,
            initiated_by_id=UUID(str(auth.user_id)) if auth.user_id else None,
            force=body.force,
        )
        job_id = job.id
        resp = _job_response(job)

    # In-process when SQS not configured
    from app.config import settings

    if not (getattr(settings, "COURSE_VIDEO_SQS_QUEUE_URL", None) or "").strip():
        background_tasks.add_task(_run_job_safe, job_id)

    return resp


async def _run_job_safe(job_id: UUID) -> None:
    try:
        await run_video_job(job_id)
    except Exception:
        logger.exception("Background video job crashed: %s", job_id)


@router.get(
    "/modules/{module_id}/videos",
    response_model=CourseVideoJobListResponse,
)
async def list_module_videos(
    module_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    mid = _uuid(module_id, "module_id")
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    with get_db_session() as db:
        jobs = CourseVideoService(db).list_jobs_for_module(mid, UUID(str(auth.org_id)))
        return CourseVideoJobListResponse(jobs=[_job_response(j) for j in jobs])


@router.get("/videos/{job_id}", response_model=CourseVideoJobResponse)
async def get_video_job(
    job_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    jid = _uuid(job_id, "job_id")
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    with get_db_session() as db:
        job = CourseVideoService(db).get_job(jid, UUID(str(auth.org_id)))
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")
        return _job_response(job)


@router.post(
    "/modules/{module_id}/videos/preview-script",
    response_model=CourseVideoScriptPreviewResponse,
)
async def preview_scene_script(
    module_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    """Admin debug: run Step 1 only and return structured scene JSON."""
    mid = _uuid(module_id, "module_id")
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    with get_db_session() as db:
        script = await generate_scene_script(db, mid, UUID(str(auth.org_id)))
        return CourseVideoScriptPreviewResponse(script=script.model_dump(mode="json"))
