"""Library course wizard helpers: suggest Details fields + plan outline (no content gen)."""

from __future__ import annotations

import asyncio
import logging
from typing import Any, Dict, List, Optional
from uuid import UUID

from starlette.concurrency import run_in_threadpool

from app.core.config import settings
from app.features.company_dna.dna_generation_context import build_generation_context_from_wire
from app.features.company_dna.library_course_gen import generate_library_course_outline
from app.features.company_dna.library_course_grounding import (
    SOURCE_PRIORITY,
    sanitize_improved_text,
    split_company_vs_web,
)
from app.features.company_dna.rag_supplement import fetch_rag_context_for_course
from app.features.company_dna.schemas import (
    LibraryCourseGenResponse,
    LibraryCourseImproveFieldRequest,
    LibraryCourseImproveFieldResponse,
    LibraryCourseLessonOutline,
    LibraryCourseModuleOutline,
    LibraryCoursePlanOutlineResponse,
    LibraryCourseSuggestDetailsRequest,
    LibraryCourseSuggestDetailsResponse,
    LibraryLessonPlan,
    LibraryLessonPreviewRequest,
    LibraryLessonPreviewResponse,
)
from app.features.hatch_admin.doc_extract import extract_text
from app.features.hatch_ai.llm import openai_chat_json, openai_chat_text
from app.features.hatch_courses.context_builder import build_company_context
from app.features.hatch_courses.course_pedagogy import normalize_library_format_pref
from app.prompts.loader import render_prompt

logger = logging.getLogger(__name__)

# Wizard copy: low temp for grounded rewrite; JSON suggest slightly higher for chip variety.
_IMPROVE_TEMP = 0.2
_SUGGEST_TEMP = 0.25
_IMPROVE_RETRY_TEMP = 0.0
_SUGGEST_MATERIAL_CHARS = 6000


def derive_structure_counts(
    outline: LibraryCourseGenResponse,
    format_pref: str,
) -> Dict[str, int]:
    """Derive quiz/cert counts from format + modules (matches persist auto-additions)."""
    modules = outline.modules or []
    module_count = len(modules)
    lesson_count = sum(len(m.lessons or []) for m in modules)
    fmt = normalize_library_format_pref(format_pref)
    if settings.HATCH_LESSON_SEQUENCE_ENABLED:
        # Every library format now uses the lesson journey, which ends in recall and a voice certification.
        quiz_count, cert_count = module_count, module_count
    elif fmt == "quiz":
        quiz_count, cert_count = module_count, 0
    elif fmt == "roleplay":
        quiz_count, cert_count = 0, module_count
    elif fmt == "drill":
        quiz_count, cert_count = 0, 0
    else:
        quiz_count, cert_count = module_count, module_count
    return {
        "module_count": module_count,
        "lesson_count": lesson_count,
        "quiz_count": quiz_count,
        "cert_count": cert_count,
        "course_count": 1,
    }


def _dna_blocks(wire: Any) -> tuple[str, str]:
    try:
        full = build_generation_context_from_wire(wire)
    except Exception as e:
        logger.warning("full DNA context failed, thin fallback: %s", e)
        full = f"COMPANY: {getattr(wire, 'company_name', '') or 'Unknown'}"
    return split_company_vs_web(full)


def _join_list(items: List[str] | None, empty: str = "(none)") -> str:
    cleaned = [str(x).strip() for x in (items or []) if str(x).strip()]
    return ", ".join(cleaned) if cleaned else empty


async def suggest_course_details(
    wire: Any,
    body: LibraryCourseSuggestDetailsRequest,
    *,
    organization_id: Optional[UUID] = None,
) -> LibraryCourseSuggestDetailsResponse:
    company, web = _dna_blocks(wire)
    name = (body.course_name or "").strip()[:200]
    audience = (body.audience or "").strip()[:200]
    difficulty = (body.difficulty or "standard").strip()[:32]
    fill_goal = body.fill_goal
    fill_expectations = body.fill_expectations
    course_material = await collect_course_source_excerpt(
        pasted_text=body.source_context or "",
        rag_session_id=body.rag_session_id,
        query=name,
        organization_id=organization_id,
    )

    system = render_prompt(
        "hatch/generation/wizard_suggest_details.j2",
        {
            "course_name": name,
            "audience": audience or "(not specified)",
            "difficulty": difficulty,
            "fill_goal": "true" if fill_goal else "false",
            "fill_expectations": "true" if fill_expectations else "false",
            "course_material": course_material[:_SUGGEST_MATERIAL_CHARS] or "(none provided)",
            "company_information": f"{SOURCE_PRIORITY}\n\n{company}",
            "web_secondary": web,
        },
    )
    user = (
        f"Suggest goal/expectations for course «{name}». The course is about the subject "
        "in its title — stay on that subject. Return JSON only."
    )
    try:
        raw = await openai_chat_json(
            system,
            user,
            temperature=_SUGGEST_TEMP,
            timeout=40.0,
        )
    except Exception as e:
        # Empty beats generic filler: the admin types or clicks Improve instead.
        logger.warning("suggest_course_details LLM failed: %s", e)
        return LibraryCourseSuggestDetailsResponse()

    if not isinstance(raw, dict):
        raw = {}

    goal = (
        sanitize_improved_text(str(raw.get("goal") or ""), field="goal", fallback="")
        if fill_goal
        else ""
    )
    expectations = (
        sanitize_improved_text(
            str(raw.get("expectations") or ""),
            field="expectations",
            fallback="",
        )
        if fill_expectations
        else ""
    )

    def _chips(key: str, limit: int) -> List[str]:
        val = raw.get(key) or []
        if not isinstance(val, list):
            return []
        out: List[str] = []
        for x in val:
            s = str(x or "").strip()[:80]
            if s and s not in out:
                out.append(s)
            if len(out) >= limit:
                break
        return out

    return LibraryCourseSuggestDetailsResponse(
        goal=goal,
        expectations=expectations,
        selling_situations=_chips("selling_situations", 3),
        skill_focus=_chips("skill_focus", 4),
        topics=_chips("topics", 8),
    )


async def improve_wizard_field(
    wire: Any,
    body: LibraryCourseImproveFieldRequest,
) -> LibraryCourseImproveFieldResponse:
    """DNA-grounded Improve for goal / expectations / notes."""
    company, web = _dna_blocks(wire)
    draft = (body.text or "").strip()
    field = body.field
    system = render_prompt(
        "hatch/generation/wizard_improve_field.j2",
        {
            "field": field,
            "course_name": (body.course_name or "").strip() or "(untitled)",
            "audience": (body.audience or "").strip() or "(not specified)",
            "difficulty": (body.difficulty or "standard").strip(),
            "practice_format": (body.practice_format or "").strip() or "(not set)",
            "selling_situations": _join_list(body.selling_situations),
            "skill_focus": _join_list(body.skill_focus),
            "topics": _join_list(body.topics),
            "sibling_goal": (body.sibling_goal or "").strip(),
            "company_information": f"{SOURCE_PRIORITY}\n\n{company}",
            "web_secondary": web,
            "draft_text": draft or "(empty)",
        },
    )
    user = (
        f"Improve the {field} draft. Return plain text only. "
        "Company Information is primary; do not invent product facts."
    )

    async def _call(temp: float) -> str:
        return await openai_chat_text(
            system,
            user,
            temperature=temp,
        )

    try:
        raw = await _call(_IMPROVE_TEMP)
        improved = sanitize_improved_text(raw, field=field, fallback=draft)
        # Harness: empty/meta after sanitize → one deterministic retry
        if not improved.strip() or improved.strip() == draft.strip():
            # Identical is OK when draft was already clean; retry only if model returned fluff
            low = (raw or "").lower()
            if (not improved.strip()) or any(
                x in low for x in ("as an ai", "here is", "improved version", "sure,")
            ):
                raw2 = await _call(_IMPROVE_RETRY_TEMP)
                improved = sanitize_improved_text(raw2, field=field, fallback=draft)
        if not improved.strip():
            improved = draft
        return LibraryCourseImproveFieldResponse(improved=improved, field=field)
    except Exception as e:
        logger.warning("improve_wizard_field failed: %s", e)
        cleaned = sanitize_improved_text(draft, field=field, fallback=draft)
        return LibraryCourseImproveFieldResponse(improved=cleaned or draft, field=field)


async def plan_library_course_outline(
    wire: Any,
    *,
    pasted_text: str,
    wizard_brief: str,
    extract_goals: List[str],
    audience: List[str],
    outcome: str,
    format_pref: str,
    difficulty: str,
    audience_type: str,
    team: str,
    expectations: str,
    num_modules: Optional[int],
    lessons_per_module: Optional[int],
    duration_per_lesson: Optional[int],
    rag_session_id: Optional[str],
    course_title: str = "",
) -> LibraryCoursePlanOutlineResponse:
    outline = await generate_library_course_outline(
        wire,
        pasted_text=pasted_text or "",
        wizard_brief=wizard_brief or "",
        file_name=None,
        file_bytes=None,
        file_content_type=None,
        extract_goals=extract_goals,
        audience=audience,
        outcome=outcome or "",
        format_pref=format_pref or "mixed",
        difficulty=difficulty or "standard",
        audience_type=audience_type or "",
        team=team or "",
        num_modules=num_modules,
        lessons_per_module=lessons_per_module,
        duration_per_lesson=duration_per_lesson,
        rag_session_id=rag_session_id,
        course_title=course_title,
        expectations=expectations,
    )
    counts = derive_structure_counts(outline, format_pref)
    return LibraryCoursePlanOutlineResponse(
        course_title=outline.course_title,
        course_description=outline.course_description,
        modules=outline.modules,
        course_count=counts["course_count"],
        module_count=counts["module_count"],
        lesson_count=counts["lesson_count"],
        quiz_count=counts["quiz_count"],
        cert_count=counts["cert_count"],
        expectations_echo=(expectations or "")[:2000],
    )


def coerce_approved_outline(raw: Dict[str, Any] | None) -> LibraryCourseGenResponse | None:
    """Validate client-approved outline JSON into LibraryCourseGenResponse."""
    if not raw or not isinstance(raw, dict):
        return None
    modules_raw = raw.get("modules")
    if not isinstance(modules_raw, list) or len(modules_raw) < 1:
        return None
    try:
        modules: List[LibraryCourseModuleOutline] = []
        for i, m in enumerate(modules_raw[:24]):
            if not isinstance(m, dict):
                continue
            title = str(m.get("title") or "").strip()
            if not title:
                continue
            lessons_in = m.get("lessons") or []
            lessons: List[LibraryCourseLessonOutline] = []
            if isinstance(lessons_in, list):
                for j, lr in enumerate(lessons_in[:12]):
                    if not isinstance(lr, dict):
                        continue
                    lt = str(lr.get("title") or "").strip()
                    if not lt:
                        continue
                    ltype = str(lr.get("type") or "reading").strip()
                    if ltype not in ("voice_drill", "ai_scored", "reading"):
                        ltype = "reading"
                    try:
                        dur = int(lr.get("duration_minutes") or 8)
                    except (TypeError, ValueError):
                        dur = 8
                    plan: Optional[LibraryLessonPlan] = None
                    if isinstance(lr.get("plan"), dict):
                        try:
                            plan = LibraryLessonPlan.model_validate(lr["plan"])
                        except Exception as plan_exc:
                            logger.warning("approved lesson plan dropped (%s): %s", lt, plan_exc)
                    lessons.append(
                        LibraryCourseLessonOutline(
                            title=lt[:200],
                            type=ltype,  # type: ignore[arg-type]
                            duration_minutes=max(3, min(45, dur)),
                            order=j,
                            plan=plan,
                        )
                    )
            modules.append(
                LibraryCourseModuleOutline(
                    title=title[:200],
                    description=str(m.get("description") or "")[:2000],
                    lessons=lessons,
                )
            )
        if not modules:
            return None
        return LibraryCourseGenResponse(
            course_title=str(raw.get("course_title") or "").strip()[:200] or modules[0].title,
            course_description=str(raw.get("course_description") or "").strip()[:4000],
            modules=modules,
        )
    except Exception as e:
        logger.warning("coerce_approved_outline failed: %s", e)
        return None


# Course material (paste/upload/RAG) kept on each module for lesson grounding.
COURSE_SOURCE_EXCERPT_CHARS = 12000
_PREVIEW_CONCURRENCY = 4


async def collect_course_source_excerpt(
    *,
    pasted_text: str = "",
    file_name: Optional[str] = None,
    file_bytes: Optional[bytes] = None,
    file_content_type: Optional[str] = None,
    rag_session_id: Optional[str] = None,
    query: str = "",
    organization_id: Optional[UUID] = None,
) -> str:
    """Admin-supplied course material as one capped excerpt (empty when none)."""
    parts: List[str] = []
    pt = (pasted_text or "").strip()
    if pt:
        parts.append(pt)
    if file_bytes and file_name:
        try:
            extracted = (
                extract_text(file_name, file_bytes, file_content_type or "application/octet-stream")
                or ""
            ).strip()
        except Exception as e:
            logger.warning("course source extract failed (%s): %s", file_name, e)
            extracted = ""
        if extracted:
            parts.append(f"--- {file_name} ---\n{extracted}")
    try:
        rag_block = await fetch_rag_context_for_course(
            rag_session_id, query=query, organization_id=organization_id
        )
    except Exception as e:
        logger.warning("course source RAG fetch failed: %s", e)
        rag_block = ""
    if rag_block:
        parts.append(rag_block)
    return "\n\n".join(parts).strip()[:COURSE_SOURCE_EXCERPT_CHARS]


def _plan_to_wire(plan: Dict[str, Any]) -> LibraryLessonPlan:
    return LibraryLessonPlan.model_validate(
        {
            "situation": plan.get("situation") or "",
            "key_points": [
                {
                    "id": kp.get("id") or "",
                    "text": kp.get("text") or "",
                    "source": kp.get("source") or "",
                    "grounded": bool(kp.get("grounded")),
                }
                for kp in plan.get("key_points") or []
                if (kp.get("text") or "").strip()
            ],
            "guided_format": plan.get("guided_format") or "best_response",
            "open_format": plan.get("open_format") or "scenario_response",
            "check_kinds": list(plan.get("check_kinds") or []),
        }
    )


async def preview_library_lesson_plans(
    org_id: UUID, body: LibraryLessonPreviewRequest
) -> LibraryLessonPreviewResponse:
    """Plan key points, situation and practice types per lesson (no screen content)."""
    from app.features.hatch_courses.lesson_sequence_generator import plan_lessons_for_module

    try:
        company_context = await run_in_threadpool(build_company_context, org_id)
    except Exception as e:
        logger.warning("lesson preview: company context failed, continuing thin: %s", e)
        company_context = ""
    source = await collect_course_source_excerpt(
        pasted_text=body.pasted_text,
        rag_session_id=body.rag_session_id,
        query=body.wizard_brief[:800],
        organization_id=org_id,
    )
    semaphore = asyncio.Semaphore(_PREVIEW_CONCURRENCY)

    async def _plan_module(mod: LibraryCourseModuleOutline) -> LibraryCourseModuleOutline:
        titles = [
            (lesson.title or "").strip() or f"Lesson {i + 1}"
            for i, lesson in enumerate(mod.lessons)
        ]
        if not titles:
            return mod
        plans = await plan_lessons_for_module(
            api_key=settings.OPENAI_API_KEY,
            module_title=mod.title,
            module_description=mod.description,
            lesson_titles=titles,
            company_context=company_context,
            source_document=source or None,
            admin_subject=body.wizard_brief,
            semaphore=semaphore,
        )
        lessons = [
            lesson.model_copy(update={"plan": _plan_to_wire(plan)})
            for lesson, plan in zip(mod.lessons, plans)
        ]
        return mod.model_copy(update={"lessons": lessons})

    modules = list(await asyncio.gather(*(_plan_module(m) for m in body.modules)))
    key_points = [
        kp for m in modules for lesson in m.lessons if lesson.plan for kp in lesson.plan.key_points
    ]
    return LibraryLessonPreviewResponse(
        modules=modules,
        grounded_key_points=sum(1 for kp in key_points if kp.grounded),
        total_key_points=len(key_points),
    )
