"""Admin CRUD for course blueprint modules and lessons."""

from __future__ import annotations

import logging
import re
from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID, uuid4

from sqlalchemy.orm import joinedload

from app.core.config import settings
from app.core.database import get_db_session
from app.features.course_engine.schemas import CourseBlueprint
from app.features.hatch_ai.llm import openai_chat_json_sync
from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_content_blocks import HatchModuleContentBlock, clamp_hatch_block_title
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)

MAX_MODULES = 20
MAX_LESSONS = 12


def empty_lesson(
    title: str, body: str, headline: str = "", key_points: Optional[List[str]] = None
) -> Dict[str, Any]:
    text = (body or "").strip() or "Confirm every claim on this VIN and window sticker."
    points = [str(item).strip() for item in (key_points or []) if str(item).strip()][:8]
    if not points:
        points = [line.strip(" -") for line in text.splitlines() if line.strip()][:4] or [
            text[:180]
        ]
    return {
        "id": f"les-{uuid4().hex[:10]}",
        "title": (title or "Lesson").strip()[:160],
        "durationMinutes": 8,
        "repModes": ["new_hire", "existing_rep"],
        "learn": {
            "headline": (headline or title or "Lesson").strip()[:240],
            "body": text[:8000],
            "keyPoints": points,
            "guidedHints": ["Quote only verified facts.", "Confirm this VIN before you speak."],
            "citations": [],
        },
        "visualExplorer": None,
        "podcastBrief": {"title": title or "Lesson", "scriptSegments": [text[:400]]},
        "flashcards": [],
        "test": {"passScore": 80, "questions": []},
        "practice": {
            "channel": "walk_in",
            "persona": "A shopper asking about this lesson",
            "openingLine": "Walk me through this.",
            "guardrails": ["Do not invent unpublished specs"],
            "criticalFailRules": ["Inventing unverified facts"],
            "rubricWeights": {
                "factAccuracy": 30,
                "benefitMapping": 25,
                "suitability": 20,
                "clarity": 15,
                "objectionHandling": 10,
            },
            "policyRefs": [],
        },
        "explainers": [],
        "watchLinks": [],
        "faqs": [],
    }


def _facts_blob(blueprint: Dict[str, Any], source_text: str = "") -> str:
    bits = [
        f"Vehicle: {blueprint.get('vehicleQuery')}",
        f"Disclosure: {blueprint.get('disclosure') or 'Confirm VIN and window sticker.'}",
        source_text[:8000],
    ]
    for src in blueprint.get("groundingSources") or []:
        bits.append(f"{src.get('title')}: {src.get('excerpt')}")
    for module in blueprint.get("modules") or []:
        bits.append(f"Module {module.get('title')}: {module.get('objective')}")
        for lesson in module.get("lessons") or []:
            learn = lesson.get("learn") or {}
            bits.append(f"{lesson.get('title')}: {learn.get('headline')} {learn.get('body')}")
            for point in learn.get("keyPoints") or []:
                bits.append(str(point))
    return "\n".join(str(bit) for bit in bits if bit)


def _numbers(text: str) -> List[str]:
    return re.findall(r"\d+(?:\.\d+)?", (text or "").replace(",", ""))


def _grounded(answer: str, facts: str) -> bool:
    allowed = set(_numbers(facts))
    return all(token in allowed for token in _numbers(answer))


def draft_lesson_content(
    *,
    blueprint: Dict[str, Any],
    mode: str,
    title: str,
    prompt: str,
    source_text: str,
) -> Dict[str, Any]:
    written = (source_text or prompt or "").strip()
    if mode == "write":
        if len(written) < 12:
            raise ValueError("Write the lesson content before saving.")
        return empty_lesson(title, written)
    if mode == "upload":
        if len(written) < 20:
            raise ValueError("Upload a file with enough readable text.")
        return empty_lesson(
            title,
            written[:8000],
            key_points=[line.strip() for line in written.splitlines() if line.strip()][:6],
        )
    facts = _facts_blob(blueprint, written)
    fallback_body = (
        written or f"{title}. Use only verified course facts for {blueprint.get('vehicleQuery')}."
    )
    if "vin" not in fallback_body.lower():
        fallback_body = (
            f"{fallback_body} Confirm this VIN and window sticker before quoting a spec."
        )
    fallback = empty_lesson(title, fallback_body)
    if not (getattr(settings, "OPENAI_API_KEY", None) or "").strip():
        return fallback
    try:
        parsed = openai_chat_json_sync(
            system=(
                "Write one sales lesson from COURSE FACTS only. Return JSON with "
                "headline, body, and keyPoints. Never invent prices, MPG, APR, incentives, "
                "or equipment that is not in COURSE FACTS. If a spec is missing, say confirm "
                "the VIN and window sticker."
            ),
            user=f"COURSE FACTS:\n{facts}\n\nLesson title: {title}\nAdmin request: {prompt or title}",
            temperature=0,
            timeout=35.0,
        )
        body = str((parsed or {}).get("body") or "").strip()
        headline = str((parsed or {}).get("headline") or title).strip()
        points = [
            str(item).strip()
            for item in ((parsed or {}).get("keyPoints") or [])
            if str(item).strip()
        ]
        blob = " ".join([headline, body, *points])
        if not body or not _grounded(blob, facts):
            return fallback
        return empty_lesson(title, body, headline=headline, key_points=points)
    except Exception:
        logger.exception("blueprint lesson generate fallback")
        return fallback


def _load_course(course_id: UUID, org_id: UUID) -> tuple[Any, Dict[str, Any]]:
    with get_db_session() as db:
        course = (
            db.query(HatchCourse)
            .filter(HatchCourse.id == course_id, HatchCourse.organization_id == org_id)
            .first()
        )
        if not course or not getattr(course, "blueprint", None):
            raise ValueError("Course blueprint not found")
        return course, dict(course.blueprint)


def _save(course_id: UUID, org_id: UUID, blueprint: Dict[str, Any]) -> Dict[str, Any]:
    CourseBlueprint.model_validate(blueprint)
    with get_db_session() as db:
        course = (
            db.query(HatchCourse)
            .options(joinedload(HatchCourse.modules).joinedload(HatchModule.content_blocks))
            .filter(HatchCourse.id == course_id, HatchCourse.organization_id == org_id)
            .first()
        )
        if not course:
            raise ValueError("Course not found")
        course.blueprint = blueprint
        course.updated_at = datetime.utcnow()
        existing = {
            str((row.module_metadata or {}).get("blueprintModuleId") or ""): row
            for row in (course.modules or [])
        }
        keep_ids = set()
        for index, module in enumerate(blueprint.get("modules") or []):
            module_id = str(module.get("id") or "")
            keep_ids.add(module_id)
            lessons = module.get("lessons") or []
            row = existing.get(module_id)
            if row is None:
                row = HatchModule(
                    id=uuid4(),
                    course_id=course_id,
                    title=str(module.get("title") or f"Module {index + 1}")[:255],
                    description=str(module.get("objective") or "")[:2000],
                    order_index=index,
                    is_required=True,
                    status="ready",
                )
                db.add(row)
                db.flush()
            row.title = str(module.get("title") or row.title)[:255]
            row.description = str(module.get("objective") or "")[:2000]
            row.order_index = index
            row.block_flow = ["course_lesson"] * len(lessons)
            row.module_metadata = {
                **(row.module_metadata or {}),
                "course_engine": True,
                "code": module.get("code"),
                "blueprintModuleId": module_id,
            }
            row.estimated_minutes = sum(int(les.get("durationMinutes") or 8) for les in lessons)
            for block in list(row.content_blocks or []):
                db.delete(block)
            db.flush()
            for lesson_index, lesson in enumerate(lessons):
                db.add(
                    HatchModuleContentBlock(
                        id=uuid4(),
                        module_id=row.id,
                        block_type="course_lesson",
                        order_index=lesson_index,
                        title=clamp_hatch_block_title(str(lesson.get("title") or "Lesson")),
                        content=lesson,
                        provenance="admin",
                        status="ready",
                        estimated_seconds=int(lesson.get("durationMinutes") or 8) * 60,
                        lesson_key=str(lesson.get("id") or f"lesson-{lesson_index + 1}")[:128],
                        lesson_title=str(lesson.get("title") or "Lesson")[:255],
                        sort_order=lesson_index,
                        required=True,
                    )
                )
        for module_id, row in existing.items():
            if module_id and module_id not in keep_ids:
                db.delete(row)
        db.flush()
    return blueprint


def _module(blueprint: Dict[str, Any], module_id: str) -> Dict[str, Any]:
    for module in blueprint.get("modules") or []:
        if str(module.get("id")) == module_id:
            return module
    raise ValueError("Module not found")


def _mark_admin(module: Dict[str, Any]) -> None:
    tags = [str(tag).strip() for tag in (module.get("skillTags") or []) if str(tag).strip()]
    if "admin-edited" not in tags:
        tags.append("admin-edited")
    module["skillTags"] = tags


def add_module(course_id: UUID, org_id: UUID, payload: Dict[str, Any]) -> Dict[str, Any]:
    _, blueprint = _load_course(course_id, org_id)
    modules = list(blueprint.get("modules") or [])
    if len(modules) >= MAX_MODULES:
        raise ValueError("This course already has the maximum number of modules.")
    lesson = draft_lesson_content(
        blueprint=blueprint,
        mode=str(payload.get("mode") or "write"),
        title=str(payload.get("lessonTitle") or payload.get("title") or "Lesson"),
        prompt=str(payload.get("prompt") or ""),
        source_text=str(payload.get("sourceText") or ""),
    )
    modules.append(
        {
            "id": f"mod-{uuid4().hex[:10]}",
            "code": f"M{len(modules) + 1}",
            "title": str(payload.get("title") or "New module").strip(),
            "objective": str(
                payload.get("objective") or payload.get("title") or "New module"
            ).strip(),
            "skillTags": ["admin", "admin-edited"],
            "lessons": [lesson],
        }
    )
    blueprint["modules"] = modules
    return _save(course_id, org_id, blueprint)


def update_module(
    course_id: UUID, org_id: UUID, module_id: str, payload: Dict[str, Any]
) -> Dict[str, Any]:
    _, blueprint = _load_course(course_id, org_id)
    module = _module(blueprint, module_id)
    if payload.get("title"):
        module["title"] = str(payload["title"]).strip()
    if payload.get("objective") is not None:
        module["objective"] = str(payload.get("objective") or module.get("objective") or "").strip()
    _mark_admin(module)
    return _save(course_id, org_id, blueprint)


def delete_module(course_id: UUID, org_id: UUID, module_id: str) -> Dict[str, Any]:
    _, blueprint = _load_course(course_id, org_id)
    modules = [
        module for module in (blueprint.get("modules") or []) if str(module.get("id")) != module_id
    ]
    if len(modules) == len(blueprint.get("modules") or []):
        raise ValueError("Module not found")
    if not modules:
        raise ValueError("A course must keep at least one module.")
    for index, module in enumerate(modules):
        module["code"] = f"M{index + 1}"
        _mark_admin(module)
    blueprint["modules"] = modules
    return _save(course_id, org_id, blueprint)


def add_lesson(
    course_id: UUID, org_id: UUID, module_id: str, payload: Dict[str, Any]
) -> Dict[str, Any]:
    _, blueprint = _load_course(course_id, org_id)
    module = _module(blueprint, module_id)
    lessons = list(module.get("lessons") or [])
    if len(lessons) >= MAX_LESSONS:
        raise ValueError("This module already has the maximum number of lessons.")
    lessons.append(
        draft_lesson_content(
            blueprint=blueprint,
            mode=str(payload.get("mode") or "write"),
            title=str(payload.get("lessonTitle") or payload.get("title") or "Lesson"),
            prompt=str(payload.get("prompt") or ""),
            source_text=str(payload.get("sourceText") or ""),
        )
    )
    module["lessons"] = lessons
    _mark_admin(module)
    return _save(course_id, org_id, blueprint)


def update_lesson(
    course_id: UUID,
    org_id: UUID,
    module_id: str,
    lesson_id: str,
    payload: Dict[str, Any],
) -> Dict[str, Any]:
    _, blueprint = _load_course(course_id, org_id)
    module = _module(blueprint, module_id)
    lesson = next(
        (item for item in (module.get("lessons") or []) if str(item.get("id")) == lesson_id), None
    )
    if not lesson:
        raise ValueError("Lesson not found")
    title = str(payload.get("title") or lesson.get("title") or "Lesson").strip()
    mode = str(payload.get("mode") or "").strip()
    if mode in {"write", "upload", "generate"}:
        drafted = draft_lesson_content(
            blueprint=blueprint,
            mode=mode,
            title=title,
            prompt=str(payload.get("prompt") or payload.get("body") or ""),
            source_text=str(payload.get("sourceText") or payload.get("body") or ""),
        )
        lesson["title"] = drafted["title"]
        lesson["learn"] = drafted["learn"]
        lesson["podcastBrief"] = drafted["podcastBrief"]
    else:
        if payload.get("title"):
            lesson["title"] = title
        learn = dict(lesson.get("learn") or {})
        if payload.get("headline"):
            learn["headline"] = str(payload["headline"]).strip()
        if payload.get("body"):
            learn["body"] = str(payload["body"]).strip()
        if payload.get("keyPoints"):
            learn["keyPoints"] = [
                str(item).strip() for item in payload["keyPoints"] if str(item).strip()
            ]
        lesson["learn"] = learn
    _mark_admin(module)
    return _save(course_id, org_id, blueprint)


def delete_lesson(course_id: UUID, org_id: UUID, module_id: str, lesson_id: str) -> Dict[str, Any]:
    _, blueprint = _load_course(course_id, org_id)
    module = _module(blueprint, module_id)
    lessons = [item for item in (module.get("lessons") or []) if str(item.get("id")) != lesson_id]
    if len(lessons) == len(module.get("lessons") or []):
        raise ValueError("Lesson not found")
    if not lessons:
        raise ValueError("A module must keep at least one lesson.")
    module["lessons"] = lessons
    _mark_admin(module)
    return _save(course_id, org_id, blueprint)
