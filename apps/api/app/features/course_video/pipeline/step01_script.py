"""Step 1 — build structured VideoScript for Remotion / ffmpeg.

Default path uses the mid-paced sales-training teaching script so every course
gets the same professional animated style. Optional LLM mode remains available
via COURSE_VIDEO_SCRIPT_MODE=llm for experiments.
"""

from __future__ import annotations

import logging
from typing import Any, Optional
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.config import settings
from app.features.course_video.content_extractor import company_context_blob, extract_module_source
from app.features.course_video.schemas.scenes import VideoScene, VideoScript
from app.features.course_video.teaching_script import build_full_teaching_script
from app.features.hatch_ai.llm import openai_chat_json
from app.llm_guardrails import GuardrailFailure, deliver_course_script
from app.llm_guardrails.shapes import LlmVideoScriptShape
from app.prompts.loader import render_prompt

logger = logging.getLogger(__name__)


def _script_mode() -> str:
    mode = (
        (getattr(settings, "COURSE_VIDEO_SCRIPT_MODE", None) or "teaching_script").strip().lower()
    )
    if mode in ("llm", "openai", "generative"):
        return "llm"
    return "teaching_script"


def _normalize_llm_payload(
    raw: dict[str, Any], module_id: str, module_title: str
) -> dict[str, Any]:
    scenes = raw.get("scenes") or raw.get("Scenes") or []
    if isinstance(raw.get("script"), dict):
        scenes = raw["script"].get("scenes") or scenes
        raw = {**raw, **raw["script"]}

    normalized = []
    for i, sc in enumerate(scenes):
        if not isinstance(sc, dict):
            continue
        sid = sc.get("id") or f"scene_{i + 1:02d}"
        stype = (sc.get("type") or sc.get("kind") or "bullets").lower()
        visuals = sc.get("visuals") or {}
        if not isinstance(visuals, dict) or "kind" not in visuals:
            headline = str(sc.get("headline") or module_title)
            bullets = sc.get("bullets") if isinstance(sc.get("bullets"), list) else []
            if stype == "title":
                visuals = {"kind": "title", "headline": headline}
            elif stype == "quote":
                visuals = {"kind": "quote", "quote": headline}
            elif stype == "key_stat":
                visuals = {"kind": "key_stat", "stat": headline[:40], "label": headline}
            elif stype == "recap":
                visuals = {
                    "kind": "recap",
                    "headline": headline,
                    "takeaways": [str(b) for b in bullets[:5]] or [headline],
                }
            else:
                visuals = {
                    "kind": "bullets",
                    "headline": headline,
                    "bullets": [str(b) for b in bullets[:6]] or [headline],
                }
                stype = "bullets"
        if isinstance(visuals, dict):
            visuals["kind"] = stype if visuals.get("kind") in (None, "") else visuals.get("kind")
        normalized.append(
            {
                "id": sid,
                "type": stype,
                "narration": sc.get("narration") or sc.get("voiceover") or "",
                "duration_hint_seconds": sc.get("duration_hint_seconds") or sc.get("duration") or 8,
                "visuals": visuals,
                "phase": sc.get("phase"),
            }
        )
    return {
        "version": "1",
        "module_id": module_id,
        "module_title": raw.get("module_title") or module_title,
        "course_title": raw.get("course_title"),
        "brand_accent": raw.get("brand_accent") or "#22D3EE",
        "scenes": normalized,
    }


def _teaching_script_for_source(source: dict[str, Any], module_id: UUID) -> VideoScript:
    module = source["module"]
    course = source["course"]
    lesson_title = source.get("lesson_title") or module.title
    return build_full_teaching_script(
        lesson_title=lesson_title,
        module_id=str(module_id),
        theory_text=source["content_text"],
        course_title=course.title if course else None,
    )


async def generate_scene_script(
    db: Session,
    module_id: UUID,
    organization_id: UUID,
    *,
    source_block_id: Optional[UUID] = None,
    use_llm: bool = False,
) -> VideoScript:
    source = extract_module_source(db, module_id, source_block_id=source_block_id)
    module = source["module"]
    course = source["course"]
    lesson_title = source.get("lesson_title") or module.title

    use_llm_path = bool(use_llm) or _script_mode() == "llm"
    # Canonical product path: mid-paced animated sales training for every course.
    if not use_llm_path:
        script = _teaching_script_for_source(source, module_id)
        logger.info(
            "Course video script mode=teaching_script module=%s lesson=%s scenes=%s",
            module_id,
            lesson_title[:64],
            len(script.scenes),
        )
        return script

    company = company_context_blob(db, organization_id)
    system = render_prompt("course_video/scene_script_system.j2", {})
    user = render_prompt(
        "course_video/scene_script_user.j2",
        {
            "course_title": course.title if course else "Course",
            "module_title": lesson_title,
            "module_description": module.description or "",
            "company_context": company,
            "module_content": source["content_text"],
            "target_minutes": 7 if source_block_id else 8,
        },
    )

    try:
        raw = await openai_chat_json(
            system=system,
            user=user,
            temperature=0.35,
            timeout=120.0,
            schema_model=LlmVideoScriptShape,
            schema_name="course_video_script",
        )
        payload = _normalize_llm_payload(raw, str(module_id), lesson_title)
        if course:
            payload["course_title"] = course.title
        payload["module_title"] = lesson_title
        script = VideoScript.model_validate(payload)
        deliver_course_script([s.narration for s in script.scenes], hard=True)
        logger.info(
            "Course video script mode=llm module=%s scenes=%s",
            module_id,
            len(script.scenes),
        )
        return script
    except (ValidationError, GuardrailFailure, Exception) as exc:
        logger.warning(
            "LLM scene script failed (%s); falling back to teaching_script for module=%s",
            exc,
            module_id,
        )
        return _teaching_script_for_source(source, module_id)


def _fallback_scenes(module_id: str, title: str) -> list[VideoScene]:
    """Legacy helper — prefer teaching_script for full coverage."""
    return list(
        build_full_teaching_script(
            lesson_title=title,
            module_id=module_id,
            theory_text=title,
        ).scenes
    )
