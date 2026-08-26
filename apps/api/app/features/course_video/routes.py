"""
HTTP API for Hatch module video generation.

  POST /modules/{module_id}/videos          → start job
  GET  /modules/{module_id}/videos          → list jobs
  GET  /videos/{job_id}                     → job status
  POST /modules/{module_id}/videos/preview-script → LLM scene JSON only
"""

from __future__ import annotations

import asyncio
import logging
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request

from app.database import get_db_session
from app.features.auth import AuthContext, require_admin
from app.features.course_video.pipeline.step01_script import generate_scene_script
from app.features.course_video.schemas.api import (
    CourseVideoEnqueueResponse,
    CourseVideoJobListResponse,
    CourseVideoJobResponse,
    CourseVideoScriptPreviewResponse,
    CourseVideoStatusResponse,
    StartCourseVideosRequest,
    StartModuleVideoRequest,
    StartModuleVideoResponse,
)
from app.features.course_video.service import CourseVideoService, ModuleAlreadyHasVideo
from app.models.hatch_courses import HatchCourse
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)
router = APIRouter()

# Give the dedicated SQS worker a head start; if still queued, API runs the job
# (ffmpeg fallback) so Generate does not hang forever when the worker is down.
_INLINE_FALLBACK_DELAY_SEC = 20


def _uuid(raw: str, field: str) -> UUID:
    try:
        return UUID(str(raw).strip())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=f"Invalid UUID for {field}") from exc


def _job_response(job) -> CourseVideoJobResponse:
    return CourseVideoJobResponse.model_validate(job)


def _module_start_response(jobs: list) -> StartModuleVideoResponse:
    first = _job_response(jobs[0])
    return StartModuleVideoResponse(
        jobs=[_job_response(j) for j in jobs],
        enqueued=len(jobs),
        id=first.id,
        organization_id=first.organization_id,
        course_id=first.course_id,
        module_id=first.module_id,
        status=first.status,
        step_label=first.step_label,
        progress_pct=first.progress_pct,
        error_detail=first.error_detail,
        video_url=first.video_url,
        storage_key=first.storage_key,
        duration_seconds=first.duration_seconds,
        content_block_id=first.content_block_id,
        scene_count=first.scene_count,
        created_at=first.created_at,
        updated_at=first.updated_at,
        completed_at=first.completed_at,
    )


def _require_org_course(db, course_id: UUID, org_id: UUID) -> HatchCourse:
    course = db.query(HatchCourse).filter(HatchCourse.id == course_id).first()
    if not course or str(course.organization_id) != str(org_id):
        raise HTTPException(status_code=404, detail="Course not found")
    return course


def _sqs_configured() -> bool:
    from app.config import settings

    return bool((getattr(settings, "COURSE_VIDEO_SQS_QUEUE_URL", None) or "").strip())


def _prefer_in_process_now() -> bool:
    """Local DEBUG without waiting for SQS / dedicated worker."""
    from app.config import settings

    if _sqs_configured():
        frontend = (getattr(settings, "FRONTEND_URL", None) or "").lower()
        return bool(getattr(settings, "DEBUG", False)) and (
            "localhost" in frontend or "127.0.0.1" in frontend
        )
    return True


def _schedule_video_jobs(background_tasks: BackgroundTasks, run_ids: list[UUID]) -> None:
    if not run_ids:
        return
    if _prefer_in_process_now():
        for job_id in run_ids:
            # Sync task → Starlette run_in_threadpool. Must not be async: an
            # async BackgroundTask runs on the uvicorn event loop and ffmpeg /
            # remotion / macOS `say` then freeze every other API request.
            background_tasks.add_task(_run_job_safe, job_id)
        return
    # Prod: SQS first, then delayed API fallback if the worker never claims the job.
    for job_id in run_ids:
        background_tasks.add_task(_run_job_if_still_queued, job_id, _INLINE_FALLBACK_DELAY_SEC)


def _video_error_response(status_code: int):
    """Empty video/mp4 — never JSON. JSON 403/404 makes <video> report Format error."""
    from fastapi.responses import Response

    return Response(status_code=status_code, media_type="video/mp4", content=b"")


def _local_playback_no_s3_redirect() -> bool:
    """Local Next.js rewrite/proxy turns FastAPI 302→S3 into socket hang up (HTTP 500 on <video>)."""
    from app.config import settings

    if not getattr(settings, "DEBUG", False):
        return False
    frontend = (getattr(settings, "FRONTEND_URL", None) or "").lower()
    return "localhost" in frontend or "127.0.0.1" in frontend


def _job_uuid_from_media_key(key: str) -> UUID:
    stem = (key or "").rsplit("/", 1)[-1]
    if stem.lower().endswith(".mp4"):
        stem = stem[:-4]
    try:
        return UUID(stem)
    except ValueError:
        return UUID(int=0)


def _normalize_media_key(object_key: str) -> str:
    from urllib.parse import unquote

    return unquote((object_key or "").lstrip("/"))


@router.api_route("/media/{object_key:path}", methods=["GET", "HEAD"])
def play_course_video_media(
    object_key: str,
    request: Request,
    exp: int = Query(0),
    sig: str = Query(""),
):
    """
    Same-origin playback for <video>.

    HMAC-signed (no Authorization header). In production, prefer a 302 to an S3
    presigned GET so the API/ALB never proxies 35MB. Locally, never 302 — Next's
    rewrite proxy treats S3 redirects as a socket hang up (500 in the player).
    """
    from fastapi.responses import FileResponse, RedirectResponse, Response, StreamingResponse

    from app.features.course_video.adapters.storage import (
        open_s3_mp4_stream,
        s3_presigned_get,
        verify_media_token,
    )
    from app.features.course_video.heal_attachments import _local_file_for_key

    key = _normalize_media_key(object_key)
    range_header = request.headers.get("range") if request.method == "GET" else None
    logger.warning(
        "[course-video-debug] media request method=%s key=%s exp=%s has_sig=%s range=%s ua=%s",
        request.method,
        key[:160],
        exp,
        bool(sig),
        range_header,
        (request.headers.get("user-agent") or "")[:80],
    )
    if not key.startswith("course-video/") or ".." in key:
        logger.warning("[course-video-debug] media reject bad key=%s", key[:160])
        return _video_error_response(404)
    if not verify_media_token(key, exp, sig):
        import time as _time

        logger.warning(
            "[course-video-debug] media HMAC failed key=%s exp=%s now=%s expired=%s sig_len=%s",
            key[:160],
            exp,
            int(_time.time()),
            bool(exp) and int(exp) < int(_time.time()),
            len(sig or ""),
        )
        return _video_error_response(403)

    skip_redirect = _local_playback_no_s3_redirect()

    def _serve_local():
        local = _local_file_for_key(key, _job_uuid_from_media_key(key))
        if not (local and local.is_file()):
            return None
        logger.warning(
            "[course-video-debug] media serving local file path=%s size=%s",
            local,
            local.stat().st_size,
        )
        if request.method == "HEAD":
            return Response(
                status_code=200,
                media_type="video/mp4",
                headers={
                    "Content-Length": str(local.stat().st_size),
                    "Accept-Ranges": "bytes",
                    "Cache-Control": "private, no-store",
                },
            )
        return FileResponse(
            path=str(local),
            media_type="video/mp4",
            filename=local.name,
            headers={"Accept-Ranges": "bytes", "Cache-Control": "private, no-store"},
        )

    # Local: serve disk first so playback works right after regenerate without S3/IMDS.
    if skip_redirect:
        local_resp = _serve_local()
        if local_resp is not None:
            return local_resp

    if not skip_redirect:
        try:
            presigned = s3_presigned_get(key, expires_seconds=6 * 3600)
            if presigned:
                logger.warning(
                    "[course-video-debug] media 302 presigned S3 key=%s",
                    key[:160],
                )
                return RedirectResponse(url=presigned, status_code=302)
        except Exception:
            logger.exception("[course-video-debug] presign failed key=%s", key[:160])

    try:
        streamed = open_s3_mp4_stream(key, range_header=range_header)
        if streamed is not None:
            body, status, headers = streamed
            logger.warning(
                "[course-video-debug] media streaming from S3 status=%s content_length=%s",
                status,
                headers.get("Content-Length"),
            )
            return StreamingResponse(
                body, status_code=status, headers=headers, media_type="video/mp4"
            )
    except Exception:
        logger.exception("[course-video-debug] S3 stream failed for %s", key)

    local_resp = _serve_local()
    if local_resp is not None:
        return local_resp

    logger.warning(
        "[course-video-debug] media 404 — not on S3 and no local file key=%s",
        key[:160],
    )
    return _video_error_response(404)


@router.post(
    "/modules/{module_id}/videos",
    response_model=StartModuleVideoResponse,
)
async def start_module_video(
    module_id: str,
    body: StartModuleVideoRequest,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_admin()),
):
    """Generate animated training video(s) for a Hatch module (async job)."""
    mid = _uuid(module_id, "module_id")
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    with get_db_session() as db:
        module = db.query(HatchModule).filter(HatchModule.id == mid).first()
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")
        course = db.query(HatchCourse).filter(HatchCourse.id == module.course_id).first()
        if not course or str(course.organization_id) != str(auth.org_id):
            raise HTTPException(status_code=404, detail="Module not found")

        svc = CourseVideoService(db)
        try:
            source_id = None
            if body.source_block_id or body.block_id:
                from app.features.course_video.lesson_targets import resolve_source_block_id

                source_id = resolve_source_block_id(
                    db,
                    mid,
                    source_block_id=body.source_block_id,
                    block_id=body.block_id,
                )
                if source_id is None:
                    raise HTTPException(
                        status_code=400,
                        detail="Could not determine which lesson video to regenerate.",
                    )
            if source_id is not None:
                jobs = [
                    svc.create_job(
                        org_id=UUID(str(auth.org_id)),
                        module_id=mid,
                        initiated_by_id=UUID(str(auth.user_id)) if auth.user_id else None,
                        force=body.force,
                        source_block_id=source_id,
                    )
                ]
            else:
                jobs = svc.create_jobs_for_module(
                    org_id=UUID(str(auth.org_id)),
                    module_id=mid,
                    initiated_by_id=UUID(str(auth.user_id)) if auth.user_id else None,
                    force=body.force,
                )
        except ModuleAlreadyHasVideo:
            raise HTTPException(
                status_code=409,
                detail="Module already has a lesson video. Pass force=true to regenerate.",
            ) from None
        if not jobs:
            raise HTTPException(
                status_code=409,
                detail="All lessons already have playable videos. Pass force=true to regenerate.",
            )
        run_ids = [j.id for j in jobs if j.status == "queued"]
        resp = _module_start_response(jobs)

    _schedule_video_jobs(background_tasks, run_ids)
    return resp


def _run_job_safe(job_id: UUID) -> None:
    """Run a video job on a worker thread (own event loop). Keep this sync."""
    from app.features.course_video.pipeline.orchestrator import run_video_job_sync

    try:
        logger.info("Course video job %s running off the API event loop", job_id)
        run_video_job_sync(job_id)
    except Exception:
        logger.exception("Background video job crashed: %s", job_id)


async def _run_job_if_still_queued(
    job_id: UUID, delay_sec: float = _INLINE_FALLBACK_DELAY_SEC
) -> None:
    """SQS primary; if the worker never claims the job, render in a thread."""
    try:
        await asyncio.sleep(max(0.0, float(delay_sec)))
        from app.models.hatch_module_video_job import HatchModuleVideoJob

        with get_db_session() as db:
            job = db.query(HatchModuleVideoJob).filter(HatchModuleVideoJob.id == job_id).first()
            if not job or job.status != "queued":
                return
        logger.warning(
            "Course video job %s still queued after %.0fs — running API inline fallback",
            job_id,
            delay_sec,
        )
        await asyncio.to_thread(_run_job_safe, job_id)
    except Exception:
        logger.exception("Inline fallback video job crashed: %s", job_id)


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


@router.get(
    "/courses/{course_id}/videos",
    response_model=CourseVideoJobListResponse,
)
async def list_course_videos(
    course_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    """Recent video jobs for a course (newest first)."""
    cid = _uuid(course_id, "course_id")
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    with get_db_session() as db:
        _require_org_course(db, cid, UUID(str(auth.org_id)))
        jobs = CourseVideoService(db).list_jobs_for_course(cid, UUID(str(auth.org_id)))
        return CourseVideoJobListResponse(jobs=[_job_response(j) for j in jobs])


@router.get(
    "/courses/{course_id}/videos/status",
    response_model=CourseVideoStatusResponse,
)
async def course_videos_status(
    course_id: str,
    auth: AuthContext = Depends(require_admin()),
):
    """How many modules already have lesson videos vs still missing."""
    cid = _uuid(course_id, "course_id")
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    with get_db_session() as db:
        _require_org_course(db, cid, UUID(str(auth.org_id)))
        status = CourseVideoService(db).course_video_status(
            org_id=UUID(str(auth.org_id)),
            course_id=cid,
        )
        return CourseVideoStatusResponse(**status)


@router.post(
    "/courses/{course_id}/videos",
    response_model=CourseVideoEnqueueResponse,
)
async def start_course_videos(
    course_id: str,
    body: StartCourseVideosRequest,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(require_admin()),
):
    """
    Generate animated videos for modules on a course.

    Default: only modules missing a playable lesson video.
    Pass force=true to regenerate everything.
    """
    cid = _uuid(course_id, "course_id")
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    org_id = UUID(str(auth.org_id))
    with get_db_session() as db:
        _require_org_course(db, cid, org_id)
        svc = CourseVideoService(db)
        jobs, skipped, failed = svc.enqueue_course_videos(
            org_id=org_id,
            course_id=cid,
            initiated_by_id=UUID(str(auth.user_id)) if auth.user_id else None,
            force=body.force,
            only_missing=body.only_missing,
        )
        status = svc.course_video_status(org_id=org_id, course_id=cid)
        run_ids = [j.id for j in jobs if j.status == "queued"]
        resp = CourseVideoEnqueueResponse(
            course_id=cid,
            jobs=[_job_response(j) for j in jobs],
            enqueued=len(jobs),
            skipped=len(skipped),
            failed=len(failed),
            modules_missing_video=status["modules_missing_video"],
        )

    _schedule_video_jobs(background_tasks, run_ids)
    return resp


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
