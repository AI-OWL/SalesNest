"""Step 1 — LLM emits structured VideoScript JSON."""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.features.course_video.content_extractor import company_context_blob, extract_module_source
from app.features.course_video.schemas.scenes import SceneType, VideoScene, VideoScript
from app.features.hatch_ai.llm import openai_chat_json
from app.prompts.loader import render_prompt

logger = logging.getLogger(__name__)


def _normalize_llm_payload(raw: dict[str, Any], module_id: str, module_title: str) -> dict[str, Any]:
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
        if isinstance(visuals, dict) and "kind" not in visuals:
            visuals = {**visuals, "kind": stype}
        # Ensure kind matches type
        if isinstance(visuals, dict):
            visuals["kind"] = stype
        normalized.append(
            {
                "id": sid,
                "type": stype,
                "narration": sc.get("narration") or sc.get("voiceover") or "",
                "duration_hint_seconds": sc.get("duration_hint_seconds")
                or sc.get("duration")
                or 8,
                "visuals": visuals,
            }
        )
    return {
        "version": "1",
        "module_id": module_id,
        "module_title": raw.get("module_title") or module_title,
        "course_title": raw.get("course_title"),
        "brand_accent": raw.get("brand_accent") or "#2563EB",
        "scenes": normalized,
    }


async def generate_scene_script(db: Session, module_id: UUID, organization_id: UUID) -> VideoScript:
    source = extract_module_source(db, module_id)
    module = source["module"]
    course = source["course"]
    company = company_context_blob(db, organization_id)

    system = render_prompt("course_video/scene_script_system.j2", {})
    user = render_prompt(
        "course_video/scene_script_user.j2",
        {
            "course_title": course.title if course else "Course",
            "module_title": module.title,
            "module_description": module.description or "",
            "company_context": company,
            "module_content": source["content_text"],
            "target_minutes": 3,
        },
    )

    raw = await openai_chat_json(system=system, user=user, temperature=0.35, timeout=120.0)
    payload = _normalize_llm_payload(raw, str(module_id), module.title)
    if course:
        payload["course_title"] = course.title

    try:
        script = VideoScript.model_validate(payload)
    except ValidationError as exc:
        logger.error("Scene script validation failed: %s", exc)
        # Repair common mismatches: drop invalid scenes, keep rest
        good = []
        for sc in payload.get("scenes") or []:
            try:
                # Force bullets fallback visual if broken
                if not isinstance(sc.get("visuals"), dict):
                    sc["visuals"] = {
                        "kind": "bullets",
                        "headline": module.title,
                        "bullets": ["Key point one", "Key point two"],
                    }
                    sc["type"] = "bullets"
                good.append(VideoScene.model_validate(sc))
            except ValidationError:
                continue
        if len(good) < 3:
            good = _fallback_scenes(str(module_id), module.title)
        script = VideoScript(
            module_id=str(module_id),
            module_title=module.title,
            course_title=course.title if course else None,
            scenes=good,
        )

    return script


def _fallback_scenes(module_id: str, title: str) -> list[VideoScene]:
    """Deterministic minimal script if LLM output is unusable."""
    return [
        VideoScene(
            id="scene_01",
            type=SceneType.TITLE,
            narration=f"Welcome to {title}. Let's lock in the essentials.",
            duration_hint_seconds=6,
            visuals={"kind": "title", "headline": title, "subhead": "Module overview", "badge": "Training"},
        ),
        VideoScene(
            id="scene_02",
            type=SceneType.BULLETS,
            narration="Focus on the core ideas from this module and how they show up on real calls.",
            duration_hint_seconds=10,
            visuals={
                "kind": "bullets",
                "headline": "What matters",
                "bullets": ["Know the buyer", "Speak outcomes", "Practice under pressure"],
            },
        ),
        VideoScene(
            id="scene_03",
            type=SceneType.RECAP,
            narration="Take these points into your next practice round and make them sound like you.",
            duration_hint_seconds=8,
            visuals={
                "kind": "recap",
                "headline": "Key takeaways",
                "takeaways": ["Apply it today", "Keep language plain", "Measure what works"],
            },
        ),
    ]
