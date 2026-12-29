"""In-process generation jobs with CourseConfig persisted on the Hatch course row."""

from __future__ import annotations

import threading
from typing import Any, Dict, List, Optional
from uuid import UUID, uuid4

from app.core.database import get_db_session
from app.features.course_engine.generator import build_syllabus
from app.features.course_engine.persist import persist_blueprint
from app.features.course_engine.schemas import (
    CourseConfig,
    GenerationEvent,
    SyllabusModule,
    SyllabusOutline,
)
from app.features.hatch_courses.service import HatchCourseService
from app.models.hatch_courses import HatchCourse

_LOCK = threading.Lock()
_JOBS: Dict[str, Dict[str, Any]] = {}


def _persist_course_config(
    course_id: UUID, org_id: UUID, config: CourseConfig, syllabus: SyllabusOutline, job_id: str
) -> None:
    with get_db_session() as db:
        course = (
            db.query(HatchCourse)
            .filter(HatchCourse.id == course_id, HatchCourse.organization_id == org_id)
            .first()
        )
        if not course:
            raise ValueError("Course not found")
        course.title = config.title[:255]
        course.goal = config.goal
        course.difficulty = config.audience
        course.outcomes = [config.model_dump()]
        course.description = "Course generation in progress."
        course.blueprint_status = "generating"
        course.blueprint = {
            "kind": "generation_job",
            "job_id": job_id,
            "config": config.model_dump(),
            "syllabus": syllabus.model_dump(),
        }


def create_generation_job(
    *,
    organization_id: UUID,
    user_id: UUID,
    config: CourseConfig,
) -> Dict[str, Any]:
    svc = HatchCourseService()
    created = svc.create_course(
        organization_id=organization_id,
        created_by=user_id,
        title=config.title[:255],
        description="Course generation in progress.",
        idempotent=False,
    )
    course_id = UUID(str(created["id"]))
    job_id = str(uuid4())
    syllabus = build_syllabus(config)
    _persist_course_config(course_id, organization_id, config, syllabus, job_id)
    job = {
        "job_id": job_id,
        "course_id": str(course_id),
        "organization_id": str(organization_id),
        "user_id": str(user_id),
        "status": "awaiting_approval" if config.require_syllabus_approval else "queued",
        "config": config,
        "syllabus": syllabus,
        "events": [],
        "blueprint": None,
    }
    with _LOCK:
        _JOBS[job_id] = job
    return {
        "job_id": job_id,
        "course_id": str(course_id),
        "status": job["status"],
        "outline": syllabus.model_dump(),
        "config": config.model_dump(),
    }


def get_job(job_id: str, organization_id: UUID) -> Optional[Dict[str, Any]]:
    with _LOCK:
        job = _JOBS.get(job_id)
        if job and job["organization_id"] == str(organization_id):
            return job
    with get_db_session() as db:
        rows = (
            db.query(HatchCourse)
            .filter(
                HatchCourse.organization_id == organization_id,
                HatchCourse.blueprint_status == "generating",
            )
            .all()
        )
        for course in rows:
            payload = course.blueprint if isinstance(course.blueprint, dict) else None
            if not payload or payload.get("kind") != "generation_job":
                continue
            if str(payload.get("job_id")) != job_id:
                continue
            config = CourseConfig.model_validate(payload.get("config") or {})
            syllabus = SyllabusOutline.model_validate(payload.get("syllabus") or {})
            restored = {
                "job_id": job_id,
                "course_id": str(course.id),
                "organization_id": str(organization_id),
                "user_id": str(course.created_by or ""),
                "status": "awaiting_approval",
                "config": config,
                "syllabus": syllabus,
                "events": [],
                "blueprint": None,
            }
            with _LOCK:
                _JOBS[job_id] = restored
            return restored
    return None


def update_syllabus(
    job_id: str, organization_id: UUID, modules: List[SyllabusModule]
) -> SyllabusOutline:
    job = get_job(job_id, organization_id)
    if not job:
        raise ValueError("Job not found")
    if not modules:
        raise ValueError("Syllabus must include at least one module")
    syllabus = SyllabusOutline(title=job["config"].title, goal=job["config"].goal, modules=modules)
    job["syllabus"] = syllabus
    _persist_course_config(
        UUID(job["course_id"]),
        organization_id,
        job["config"],
        syllabus,
        job_id,
    )
    return syllabus


def approve_job(
    job_id: str, organization_id: UUID, modules: Optional[List[SyllabusModule]] = None
) -> Dict[str, Any]:
    job = get_job(job_id, organization_id)
    if not job:
        raise ValueError("Job not found")
    if modules:
        update_syllabus(job_id, organization_id, modules)
        job = get_job(job_id, organization_id) or job
    job["status"] = "queued"
    return {"job_id": job_id, "course_id": job["course_id"], "status": "queued"}


def append_event(job_id: str, event: GenerationEvent) -> None:
    with _LOCK:
        job = _JOBS.get(job_id)
        if job is not None:
            job["events"].append(event.model_dump())


def finish_job(
    job_id: str, organization_id: UUID, user_id: UUID, blueprint: Dict[str, Any]
) -> None:
    job = get_job(job_id, organization_id)
    if not job:
        raise ValueError("Job not found")
    persist_blueprint(
        blueprint,
        course_id=UUID(job["course_id"]),
        organization_id=organization_id,
        user_id=user_id,
        course_title=job["config"].title,
    )
    job["status"] = "complete"
    job["blueprint"] = blueprint
