"""Course engine HTTP API."""

from __future__ import annotations

import copy
import json
import logging
from typing import Any, Dict, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from app.core.database import get_db_session
from app.features.auth import AuthContext, require_org
from app.features.auth.routes import get_token
from app.features.company_dna.deps import require_manager
from app.features.course_engine import structure as course_structure
from app.features.course_engine.coach import coach_lesson, customer_turn, find_lesson
from app.features.course_engine.generator import assemble_blueprint, iter_generation_events
from app.features.course_engine.grounding import fetch_vehicle_grounding
from app.features.course_engine.jobs import (
    append_event,
    approve_job,
    create_generation_job,
    finish_job,
    get_job,
    update_syllabus,
)
from app.features.course_engine.pipeline import generate_and_persist
from app.features.course_engine.rubric import evaluate_practice
from app.features.course_engine.schemas import (
    ApproveSyllabusRequest,
    BlueprintContentRequest,
    BlueprintLessonWrite,
    BlueprintModuleWrite,
    CourseTutorRequest,
    CourseTutorResponse,
    FlashcardRateRequest,
    GenerateCourseRequest,
    GenerateSyllabusRequest,
    ModuleVoiceSessionRequest,
    PlayerScoreRequest,
    PracticeCoachRequest,
    PracticeEvaluateRequest,
    PracticeTurnRequest,
)
from app.features.course_engine.srs import schedule_sm2
from app.features.course_engine.studio import enrich_blueprint
from app.features.course_engine.tutor import answer_tutor
from app.features.hatch_courses.service import HatchCourseService
from app.features.training.dto import TrainingSessionCreate
from app.features.training.engine import TrainingEngine
from app.models.course_engine import CourseFlashcardSrs, CourseLessonProgress
from app.models.hatch_courses import HatchCourse

logger = logging.getLogger(__name__)

router = APIRouter()


def _uuid(value: str, field: str) -> UUID:
    try:
        return UUID(str(value).strip())
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid {field}") from exc


@router.post("/generate")
def generate_course(
    payload: GenerateCourseRequest,
    auth: AuthContext = Depends(require_manager()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    svc = HatchCourseService()
    course_id: Optional[UUID] = _uuid(payload.courseId, "courseId") if payload.courseId else None
    if course_id is None:
        created = svc.create_course(
            organization_id=auth.org_id,
            created_by=auth.user_id,
            title=(payload.courseTitle or payload.vehicleQuery)[:255],
            description="Generating automotive sales course.",
        )
        course_id = UUID(str(created["id"]))
    try:
        blueprint = generate_and_persist(
            tenant_id=str(auth.org_id),
            user_id=str(auth.user_id),
            vehicle_query=payload.vehicleQuery,
            course_id=course_id,
            extra_docs=payload.pastedText or "",
            course_title=payload.courseTitle,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("course generate failed")
        raise HTTPException(status_code=500, detail="Course generation failed") from exc
    return {"course_id": str(course_id), "blueprint": blueprint}


@router.post("/generate-syllabus")
def generate_syllabus(
    payload: GenerateSyllabusRequest,
    auth: AuthContext = Depends(require_manager()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    try:
        return create_generation_job(
            organization_id=auth.org_id,
            user_id=auth.user_id,
            config=payload,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("syllabus generate failed")
        raise HTTPException(status_code=500, detail="Syllabus generation failed") from exc


@router.post("/jobs/{job_id}/syllabus")
def save_syllabus(
    job_id: str,
    payload: ApproveSyllabusRequest,
    auth: AuthContext = Depends(require_manager()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    try:
        syllabus = update_syllabus(job_id, auth.org_id, payload.modules)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"job_id": job_id, "outline": syllabus.model_dump()}


@router.post("/jobs/{job_id}/approve")
def approve_syllabus(
    job_id: str,
    payload: ApproveSyllabusRequest,
    auth: AuthContext = Depends(require_manager()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    try:
        return approve_job(job_id, auth.org_id, payload.modules)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{job_id}/stream")
async def stream_generation(job_id: str, auth: AuthContext = Depends(require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    job = get_job(job_id, auth.org_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job["status"] == "awaiting_approval":
        raise HTTPException(status_code=409, detail="Approve the syllabus before streaming")

    async def event_generator():
        yield ": stream-open\n\n"
        if job["status"] == "complete" and job.get("events"):
            for item in job["events"]:
                yield f"data: {json.dumps(item, default=str)}\n\n"
            return
        job["status"] = "running"
        try:
            async for event in iter_generation_events(
                job_id=job_id,
                course_id=job["course_id"],
                config=job["config"],
                syllabus=job["syllabus"],
                tenant_id=str(auth.org_id),
            ):
                append_event(job_id, event)
                yield f"data: {event.model_dump_json()}\n\n"
            extra = "\n".join(job["config"].source_docs)
            blueprint = assemble_blueprint(
                job["config"],
                job["syllabus"],
                tenant_id=str(auth.org_id),
                extra_docs=extra,
            )
            finish_job(job_id, auth.org_id, auth.user_id, blueprint)
        except Exception as exc:
            logger.exception("course generation stream failed")
            err = {"type": "error", "stage": "assembly", "status": "error", "message": str(exc)}
            yield f"data: {json.dumps(err)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream; charset=utf-8",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


@router.get("/{course_id}/blueprint")
def get_blueprint(course_id: str, auth: AuthContext = Depends(require_org())):
    cid = _uuid(course_id, "course_id")
    with get_db_session() as db:
        course = (
            db.query(HatchCourse)
            .filter(HatchCourse.id == cid, HatchCourse.organization_id == auth.org_id)
            .first()
        )
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")
        blueprint = getattr(course, "blueprint", None)
        if not blueprint:
            raise HTTPException(status_code=404, detail="Blueprint not found")
        return blueprint


def _structure_error(exc: Exception) -> HTTPException:
    message = str(exc)
    if "not found" in message.lower():
        return HTTPException(status_code=404, detail=message)
    return HTTPException(status_code=400, detail=message)


@router.post("/{course_id}/blueprint/modules")
def add_blueprint_module(
    course_id: str,
    payload: BlueprintContentRequest,
    auth: AuthContext = Depends(require_manager()),
):
    try:
        return course_structure.add_module(
            _uuid(course_id, "course_id"), auth.org_id, payload.model_dump()
        )
    except ValueError as exc:
        raise _structure_error(exc) from exc


@router.patch("/{course_id}/blueprint/modules/{module_id}")
def patch_blueprint_module(
    course_id: str,
    module_id: str,
    payload: BlueprintModuleWrite,
    auth: AuthContext = Depends(require_manager()),
):
    try:
        return course_structure.update_module(
            _uuid(course_id, "course_id"),
            auth.org_id,
            module_id,
            payload.model_dump(),
        )
    except ValueError as exc:
        raise _structure_error(exc) from exc


@router.delete("/{course_id}/blueprint/modules/{module_id}")
def remove_blueprint_module(
    course_id: str,
    module_id: str,
    auth: AuthContext = Depends(require_manager()),
):
    try:
        return course_structure.delete_module(_uuid(course_id, "course_id"), auth.org_id, module_id)
    except ValueError as exc:
        raise _structure_error(exc) from exc


@router.post("/{course_id}/blueprint/modules/{module_id}/lessons")
def add_blueprint_lesson(
    course_id: str,
    module_id: str,
    payload: BlueprintContentRequest,
    auth: AuthContext = Depends(require_manager()),
):
    try:
        return course_structure.add_lesson(
            _uuid(course_id, "course_id"),
            auth.org_id,
            module_id,
            payload.model_dump(),
        )
    except ValueError as exc:
        raise _structure_error(exc) from exc


@router.patch("/{course_id}/blueprint/modules/{module_id}/lessons/{lesson_id}")
def patch_blueprint_lesson(
    course_id: str,
    module_id: str,
    lesson_id: str,
    payload: BlueprintLessonWrite,
    auth: AuthContext = Depends(require_manager()),
):
    try:
        return course_structure.update_lesson(
            _uuid(course_id, "course_id"),
            auth.org_id,
            module_id,
            lesson_id,
            payload.model_dump(),
        )
    except ValueError as exc:
        raise _structure_error(exc) from exc


@router.delete("/{course_id}/blueprint/modules/{module_id}/lessons/{lesson_id}")
def remove_blueprint_lesson(
    course_id: str,
    module_id: str,
    lesson_id: str,
    auth: AuthContext = Depends(require_manager()),
):
    try:
        return course_structure.delete_lesson(
            _uuid(course_id, "course_id"),
            auth.org_id,
            module_id,
            lesson_id,
        )
    except ValueError as exc:
        raise _structure_error(exc) from exc


@router.get("/{course_id}/flashcards")
def list_flashcards(course_id: str, auth: AuthContext = Depends(require_org())):
    cid = _uuid(course_id, "course_id")
    with get_db_session() as db:
        rows = (
            db.query(CourseFlashcardSrs)
            .filter(
                CourseFlashcardSrs.organization_id == auth.org_id,
                CourseFlashcardSrs.user_id == auth.user_id,
                CourseFlashcardSrs.course_id == cid,
            )
            .all()
        )
        return {
            "cards": [
                {
                    "flashcardId": row.flashcard_id,
                    "reps": row.reps,
                    "intervalDays": row.interval_days,
                    "easeFactor": row.ease_factor,
                    "dueAt": row.due_at.isoformat() if row.due_at else None,
                }
                for row in rows
            ]
        }


@router.get("/{course_id}/progress")
def list_progress(course_id: str, auth: AuthContext = Depends(require_org())):
    cid = _uuid(course_id, "course_id")
    with get_db_session() as db:
        rows = (
            db.query(CourseLessonProgress)
            .filter(
                CourseLessonProgress.organization_id == auth.org_id,
                CourseLessonProgress.user_id == auth.user_id,
                CourseLessonProgress.course_id == cid,
            )
            .all()
        )
        return {
            "lessons": [
                {
                    "lessonId": row.lesson_id,
                    "status": row.status,
                    "needsRetry": bool(row.needs_retry),
                }
                for row in rows
            ]
        }


@router.post("/flashcards/rate")
def rate_flashcard(payload: FlashcardRateRequest, auth: AuthContext = Depends(require_org())):
    cid = _uuid(payload.courseId, "courseId")
    with get_db_session() as db:
        row = (
            db.query(CourseFlashcardSrs)
            .filter(
                CourseFlashcardSrs.organization_id == auth.org_id,
                CourseFlashcardSrs.user_id == auth.user_id,
                CourseFlashcardSrs.course_id == cid,
                CourseFlashcardSrs.flashcard_id == payload.flashcardId,
            )
            .first()
        )
        current = {
            "srs": {
                "reps": row.reps if row else 0,
                "intervalDays": row.interval_days if row else 0,
                "easeFactor": row.ease_factor if row else 2.5,
            }
        }
        try:
            nxt = schedule_sm2(current, payload.rating)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        if row is None:
            row = CourseFlashcardSrs(
                organization_id=auth.org_id,
                user_id=auth.user_id,
                course_id=cid,
                flashcard_id=payload.flashcardId,
            )
            db.add(row)
        row.reps = nxt["reps"]
        row.interval_days = nxt["intervalDays"]
        row.ease_factor = nxt["easeFactor"]
        row.due_at = __import__("datetime").datetime.fromisoformat(nxt["dueAt"])
        return nxt


def _course_blueprint(course_id: str, org_id) -> Dict[str, Any]:
    cid = _uuid(course_id, "courseId")
    with get_db_session() as db:
        course = (
            db.query(HatchCourse)
            .filter(HatchCourse.id == cid, HatchCourse.organization_id == org_id)
            .first()
        )
        if not course or not getattr(course, "blueprint", None):
            raise HTTPException(status_code=404, detail="Course not found")
        blueprint = copy.deepcopy(course.blueprint)
    grounding = fetch_vehicle_grounding(str(blueprint.get("vehicleQuery") or ""))
    return enrich_blueprint(blueprint, grounding)


@router.post("/{course_id}/tutor", response_model=CourseTutorResponse)
def course_lesson_tutor(
    course_id: str,
    payload: CourseTutorRequest,
    auth: AuthContext = Depends(require_org()),
):
    blueprint = _course_blueprint(course_id, auth.org_id)
    history = [row.model_dump() for row in payload.history]
    facts = [str(item)[:400] for item in payload.lessonFacts[:40]]
    return answer_tutor(
        blueprint=blueprint,
        module_index=payload.moduleIndex,
        step_index=payload.stepIndex,
        question=payload.question.strip(),
        history=history,
        lesson_facts=facts,
    )


@router.post("/practice/coach")
def coach_lesson_practice(
    payload: PracticeCoachRequest,
    auth: AuthContext = Depends(require_org()),
):
    blueprint = _course_blueprint(payload.courseId, auth.org_id)
    lesson = find_lesson(blueprint, payload.lessonId)
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")
    return coach_lesson(lesson, blueprint)


@router.post("/practice/turn")
def roleplay_customer_turn(
    payload: PracticeTurnRequest,
    auth: AuthContext = Depends(require_org()),
):
    blueprint = _course_blueprint(payload.courseId, auth.org_id)
    lesson = find_lesson(blueprint, payload.lessonId)
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found")
    messages = [row.model_dump() for row in payload.messages]
    return customer_turn(lesson, blueprint, messages)


@router.post("/practice/evaluate")
def evaluate_lesson_practice(
    payload: PracticeEvaluateRequest,
    auth: AuthContext = Depends(require_org()),
):
    cid = _uuid(payload.courseId, "courseId")
    with get_db_session() as db:
        course = (
            db.query(HatchCourse)
            .filter(HatchCourse.id == cid, HatchCourse.organization_id == auth.org_id)
            .first()
        )
        if not course or not getattr(course, "blueprint", None):
            raise HTTPException(status_code=404, detail="Course not found")
        lesson = None
        for module in (course.blueprint or {}).get("modules") or []:
            for item in module.get("lessons") or []:
                if str(item.get("id")) == payload.lessonId:
                    lesson = item
                    break
        if not lesson:
            raise HTTPException(status_code=404, detail="Lesson not found")
        practice = dict(lesson.get("practice") or {})
        practice["criticalFailRules"] = [
            str(rule).replace(
                "Claiming Sport Hybrid includes heated seats",
                "Claiming Sport Hybrid includes leather seats",
            )
            for rule in (practice.get("criticalFailRules") or [])
        ]
        result = evaluate_practice(payload.transcript, practice)
        progress = (
            db.query(CourseLessonProgress)
            .filter(
                CourseLessonProgress.user_id == auth.user_id,
                CourseLessonProgress.course_id == cid,
                CourseLessonProgress.lesson_id == payload.lessonId,
            )
            .first()
        )
        if progress is None:
            progress = CourseLessonProgress(
                organization_id=auth.org_id,
                user_id=auth.user_id,
                course_id=cid,
                lesson_id=payload.lessonId,
            )
            db.add(progress)
        progress.needs_retry = 1 if result.needsRetry else 0
        progress.status = "needs_retry" if result.needsRetry else "complete"
        return result.model_dump()


@router.post("/{course_id}/lessons/{lesson_id}/complete")
def complete_lesson(course_id: str, lesson_id: str, auth: AuthContext = Depends(require_org())):
    cid = _uuid(course_id, "course_id")
    with get_db_session() as db:
        progress = (
            db.query(CourseLessonProgress)
            .filter(
                CourseLessonProgress.user_id == auth.user_id,
                CourseLessonProgress.course_id == cid,
                CourseLessonProgress.lesson_id == lesson_id,
            )
            .first()
        )
        if progress is None:
            progress = CourseLessonProgress(
                organization_id=auth.org_id,
                user_id=auth.user_id,
                course_id=cid,
                lesson_id=lesson_id,
            )
            db.add(progress)
        if progress.status != "needs_retry":
            progress.status = "complete"
        return {
            "lessonId": lesson_id,
            "status": progress.status,
            "needsRetry": bool(progress.needs_retry),
        }


def _score_status(score: int) -> str:
    return f"s{max(0, min(100, int(score)))}"


@router.post("/{course_id}/player-score")
def save_player_score(
    course_id: str,
    payload: PlayerScoreRequest,
    auth: AuthContext = Depends(require_org()),
):
    cid = _uuid(course_id, "course_id")
    lesson_id = f"lms.m{payload.moduleIndex}.{payload.kind}"
    with get_db_session() as db:
        course = (
            db.query(HatchCourse)
            .filter(HatchCourse.id == cid, HatchCourse.organization_id == auth.org_id)
            .first()
        )
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")
        progress = (
            db.query(CourseLessonProgress)
            .filter(
                CourseLessonProgress.user_id == auth.user_id,
                CourseLessonProgress.course_id == cid,
                CourseLessonProgress.lesson_id == lesson_id,
            )
            .first()
        )
        if progress is None:
            progress = CourseLessonProgress(
                organization_id=auth.org_id,
                user_id=auth.user_id,
                course_id=cid,
                lesson_id=lesson_id,
            )
            db.add(progress)
        progress.status = _score_status(payload.score)
        progress.needs_retry = 0 if payload.passed else 1
        return {
            "lessonId": lesson_id,
            "status": progress.status,
            "score": payload.score,
            "needsRetry": bool(progress.needs_retry),
        }


@router.post("/{course_id}/modules/{module_index}/voice-session")
async def start_module_voice_session(
    course_id: str,
    module_index: int,
    payload: ModuleVoiceSessionRequest,
    auth: AuthContext = Depends(require_org()),
    token: str = Depends(get_token),
):
    if module_index < 1 or module_index > 40:
        raise HTTPException(status_code=400, detail="Invalid module_index")
    cid = _uuid(course_id, "course_id")

    def _load_vehicle() -> str:
        with get_db_session() as db:
            course = (
                db.query(HatchCourse)
                .filter(HatchCourse.id == cid, HatchCourse.organization_id == auth.org_id)
                .first()
            )
            if not course:
                raise HTTPException(status_code=404, detail="Course not found")
            return str(
                (course.blueprint or {}).get("vehicleQuery") or course.title or "this vehicle"
            )

    vehicle = await run_in_threadpool(_load_vehicle)
    return_to = (payload.returnTo or "").strip()
    if return_to and (
        not return_to.startswith("/") or return_to.startswith("//") or "://" in return_to
    ):
        return_to = ""
    meta = {
        "mode": "lms_module_roleplay",
        "call_direction": "outbound",
        "training_case": "typical",
        "course_id": str(cid),
        "lms_module_index": module_index,
        "scenario_title": payload.title or f"{vehicle} module {module_index} role play",
        "opening_line": payload.openingLine
        or f"I'm looking at the {vehicle}. Walk me through this module.",
        "goal": payload.goal or "Handle the objection with verified facts and lock a next step.",
        "return_to": return_to,
        "passing_score": 80,
    }
    engine = TrainingEngine(token=token)
    created = await engine.create_session(
        TrainingSessionCreate(
            user_id=str(auth.user_id),
            persona_id=None,
            lead_id=None,
            session_type="voice",
            metadata=meta,
        )
    )
    if not created:
        raise HTTPException(status_code=500, detail="Could not create training session")
    return {"session_id": str(created.id), "passing_score": 80}
