"""Persist an LLM library-course outline as a Hatch draft course + draft modules.

Pre-assessment knowledge-check (Prompt A) is applied when content is generated
via ``ContentGenerator.generate_content`` — not at outline persist time — so
decisions are grounded in lesson topics / content rather than empty shells.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.core.config import settings
from app.database import get_db_session
from app.features.company_dna.schemas import LibraryCourseGenResponse
from app.features.hatch_courses.course_pedagogy import (
    build_module_block_flow_for_format,
    lesson_titles_from_module,
    normalize_course_difficulty,
    pedagogy_module_metadata,
    pick_module_activity,
)
from app.features.hatch_courses.lesson_sequence import (
    COURSE_SOURCE_EXCERPT_META_KEY,
    LESSON_PLANS_META_KEY,
    flow_uses_lesson_sequence,
)
from app.features.hatch_courses.service import HatchCourseService
from app.lib.human_copy import humanize_course_label
from app.models.hatch_courses import HatchCourse
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)

_GENERIC_COURSE_TITLES = frozenset(
    {
        "Generating course…",
        "Generating course...",
        "Generated course",
    }
)


def derive_library_audience_tag(audience: List[str]) -> Optional[str]:
    """Map upload / wizard audience labels to a short tag for library cards."""
    if not audience:
        return None
    blob = " ".join(str(x) for x in audience if str(x).strip()).lower()
    normalized = normalize_library_audience_tag(blob)
    if normalized:
        return normalized
    if "new hire" in blob or "onboarding" in blob or "ramp" in blob:
        return "new_hire"
    if "existing" in blob:
        return "existing"
    if "experienced" in blob or "tenured" in blob:
        return "experienced"
    if "manager" in blob:
        return "manager"
    if "all rep" in blob:
        return "all_reps"
    return "mixed"


_LIBRARY_AUDIENCE_ALIASES = {
    "new_hire": "new_hire",
    "newhire": "new_hire",
    "new hire": "new_hire",
    "brand_new_hire": "new_hire",
    "experienced": "experienced",
    "experienced_new_hire": "experienced",
    "experienced new hire": "experienced",
    "experienced reps": "experienced",
    "existing": "existing",
    "existing_employee": "existing",
    "existing employee": "existing",
    "existing reps": "existing",
    "manager": "manager",
    "managers": "manager",
    "all_reps": "all_reps",
    "all reps": "all_reps",
    "mixed": "mixed",
    "custom": "mixed",
}


def normalize_library_audience_tag(tag: Optional[str]) -> Optional[str]:
    """Canonicalize wizard / legacy audience ids to filter tags."""
    raw = (tag or "").strip().lower()
    if not raw:
        return None
    return _LIBRARY_AUDIENCE_ALIASES.get(raw) or _LIBRARY_AUDIENCE_ALIASES.get(
        raw.replace("-", "_")
    )


def title_from_wizard_brief(wizard_brief: str, *, fallback: str = "Generating course…") -> str:
    """Parse admin-chosen title from wizard brief (Create lesson / chat flows)."""
    text = wizard_brief or ""
    for line in text.splitlines():
        m = re.match(r"^\s*course\s*:\s*(.+)\s*$", line, re.I)
        if m:
            t = m.group(1).strip()
            if len(t) >= 2:
                return t[:255]

    m = re.search(r"^\s*(?:-\s*)?Program title:\s*(.+)\s*$", text, re.I | re.M)
    if m:
        t = m.group(1).strip()
        if len(t) >= 2 and not re.match(r"^\(edit", t, re.I):
            return t[:255]

    m = re.search(r"^\s*(?:-\s*)?Outcome:\s*(.+)\s*$", text, re.I | re.M)
    if m:
        t = m.group(1).strip()
        if len(t) >= 2:
            return t[:255]

    return (fallback or "Generating course…")[:255]


def resolve_user_course_title(
    *,
    user_course_title: str = "",
    creation_brief: str = "",
    existing_title: Optional[str] = None,
) -> str:
    """Best-effort admin-entered title — never fall through to LLM here."""
    explicit = (user_course_title or "").strip()
    if explicit and explicit not in _GENERIC_COURSE_TITLES:
        return explicit[:255]

    from_brief = title_from_wizard_brief(creation_brief, fallback="").strip()
    if from_brief and from_brief not in _GENERIC_COURSE_TITLES:
        return from_brief[:255]

    if existing_title:
        existing = str(existing_title).strip()
        if existing and existing not in _GENERIC_COURSE_TITLES:
            return existing[:255]

    return ""


def _resolve_persist_course_title(
    outline: LibraryCourseGenResponse,
    *,
    creation_brief: str = "",
    existing_title: Optional[str] = None,
    user_course_title: str = "",
) -> str:
    """
    Prefer the name the admin entered in the create-lesson wizard over the LLM outline title.
    """
    user_title = resolve_user_course_title(
        user_course_title=user_course_title,
        creation_brief=creation_brief,
        existing_title=existing_title,
    )
    if user_title:
        return user_title

    llm_title = humanize_course_label(outline.course_title or "")
    if llm_title and llm_title not in _GENERIC_COURSE_TITLES:
        return llm_title[:255]
    return "Generated course"


def _approved_lesson_plans(mod: Any) -> List[Optional[Dict[str, Any]]]:
    """Admin-edited lesson plans aligned with ``lesson_titles_from_module`` (None = plan later)."""
    out: List[Optional[Dict[str, Any]]] = []
    for lesson in getattr(mod, "lessons", None) or []:
        title = str(getattr(lesson, "title", "") or "").strip()
        if not title:
            continue
        plan = getattr(lesson, "plan", None)
        out.append(
            {**plan.model_dump(), "title": title[:200], "admin_approved": True} if plan else None
        )
    return out


def persist_outline_to_hatch(
    organization_id: UUID,
    user_id: UUID,
    outline: LibraryCourseGenResponse,
    *,
    course_id: Optional[UUID] = None,
    library_audience: Optional[str] = None,
    creation_brief: str = "",
    difficulty: str = "standard",
    expectations: str = "",
    user_course_title: str = "",
    format_pref: str = "mixed",
    course_source_excerpt: str = "",
) -> Dict[str, Any]:
    """
    Create or update a HatchCourse and one HatchModule per outline module.
    When course_id is set, replaces existing modules on that course (early-persist flow).
    """
    svc = HatchCourseService()
    source_excerpt = (course_source_excerpt or "").strip()
    cd = (outline.course_description or "").strip()
    la = (library_audience or "").strip()[:32] or None
    brief = (creation_brief or "").strip()
    user_title = (user_course_title or "").strip()
    depth = normalize_course_difficulty(difficulty)

    if course_id is None:
        title = _resolve_persist_course_title(
            outline,
            creation_brief=brief,
            user_course_title=user_title,
        )
        course = svc.create_course(
            organization_id=organization_id,
            created_by=user_id,
            title=title,
            description=cd[:8000] if cd else None,
            library_audience=la,
        )
        course_id = UUID(str(course["id"]))
        with get_db_session() as db:
            created = (
                db.query(HatchCourse)
                .filter(HatchCourse.id == course_id, HatchCourse.organization_id == organization_id)
                .first()
            )
            if created:
                created.difficulty = depth
    else:
        with get_db_session() as db:
            row = (
                db.query(HatchCourse)
                .filter(HatchCourse.id == course_id, HatchCourse.organization_id == organization_id)
                .first()
            )
            if not row:
                raise ValueError("Course not found for organization")
            title = _resolve_persist_course_title(
                outline,
                creation_brief=brief,
                existing_title=row.title,
                user_course_title=user_title,
            )
            row.title = title
            row.description = cd[:8000] if cd else row.description
            row.difficulty = depth
            if la:
                row.library_audience = la
            for existing in list(row.modules or []):
                db.delete(existing)
            db.flush()

    count = 0
    for i, mod in enumerate(outline.modules):
        md = (mod.description or "").strip()
        titles = lesson_titles_from_module(mod)
        num_lessons = len(titles) if titles else 3
        activity = pick_module_activity(mod.title or "")
        flow = build_module_block_flow_for_format(
            num_lessons,
            format_pref,
            activity=activity,
            module_title=mod.title or "",
            lesson_sequence_enabled=settings.HATCH_LESSON_SEQUENCE_ENABLED,
        )
        meta = pedagogy_module_metadata(
            creation_brief=brief,
            lesson_topics=titles,
            difficulty=depth,
            expectations=expectations,
            format_pref=format_pref,
        )
        if flow_uses_lesson_sequence(flow):
            plans = _approved_lesson_plans(mod)
            if any(plans):
                meta[LESSON_PLANS_META_KEY] = plans
            if source_excerpt:
                meta[COURSE_SOURCE_EXCERPT_META_KEY] = source_excerpt
        svc.add_module(
            course_id,
            organization_id,
            {
                "title": humanize_course_label(mod.title or f"Module {i + 1}")[:255],
                "description": humanize_course_label(md)[:8000] if md else None,
                "order_index": i + 1,
                "status": "draft",
                "block_flow": flow,
                "has_milestone_call": False,
                "has_assessment_quiz": False,
                "module_metadata": meta,
            },
        )
        count += 1
    logger.info("library_course_hatch_persist: course=%s modules=%s", course_id, count)
    try:
        from app.enterprise.lineage import ARTIFACT_COURSE, record_from_company_dna

        with get_db_session() as db:
            record_from_company_dna(
                db,
                organization_id=organization_id,
                artifact_kind=ARTIFACT_COURSE,
                artifact_id=course_id,
            )
    except Exception:
        logger.warning("library course lineage skipped course=%s", course_id, exc_info=True)
    return {"course_id": str(course_id), "module_count": count}
