"""
Shared pipeline: Company DNA → OpenAI scaffolding → draft Hatch course modules.
Used by the synchronous API path and by the SQS worker.
"""

import logging
from typing import Any, Dict
from uuid import UUID

from app.features.hatch_admin.dna_course_generator import build_scaffolding_from_dna
from app.features.hatch_admin.service import HatchAdminService
from app.features.hatch_courses.service import HatchCourseService

logger = logging.getLogger(__name__)


async def execute_dna_course_module_generation(org_id: UUID, user_id: UUID) -> Dict[str, Any]:
    """
    Validate DNA, call OpenAI, persist draft course + modules.

    Raises:
        ValueError: DNA missing or not ready.
        OpenAIRateLimitError: OpenAI 429 after retries.
        Exception: Other failures (DB, OpenAI, etc.).
    """
    admin = HatchAdminService()
    dna_model = admin.get_company_dna(org_id)
    if not dna_model or dna_model.is_prefilled:
        raise ValueError("Complete Company DNA first")

    cfg = admin.get_or_create_config(org_id)
    dna_dict = dna_model.model_dump(mode="json")
    cfg_dict = cfg.model_dump(mode="json")

    scaffolding = await build_scaffolding_from_dna(dna_dict, cfg_dict)

    course_service = HatchCourseService()
    draft = course_service.get_draft_course(org_id)
    if not draft:
        draft = course_service.create_course(
            org_id,
            user_id,
            title=scaffolding.get("title") or "Generated course",
            description=scaffolding.get("description"),
            library_audience="new_hire",
        )
    else:
        course_service.update_course(
            UUID(str(draft["id"])),
            org_id,
            {"library_audience": "new_hire"},
        )

    course_id = UUID(str(draft["id"]))
    full_course = course_service.create_modules_from_scaffolding(course_id, org_id, scaffolding)
    modules = full_course.get("modules") or []
    if modules:
        from app.features.hatch_courses.ai_content_generator import ContentGenerator

        generator = ContentGenerator(course_id, org_id)
        gen_result = await generator.generate_content(module_id=None)
        logger.info(
            "execute_dna_course_module_generation: wrote content for %s module(s) course=%s",
            gen_result.get("modules_generated", 0),
            course_id,
        )
        try:
            from app.features.course_video.auto_enqueue import enqueue_module_videos_async

            video_jobs = await enqueue_module_videos_async(
                organization_id=org_id,
                course_id=course_id,
                initiated_by_id=user_id,
            )
            if video_jobs:
                logger.info(
                    "execute_dna_course_module_generation: auto-enqueued %d video job(s)",
                    len(video_jobs),
                )
        except Exception as video_err:
            logger.warning(
                "execute_dna_course_module_generation: video auto-enqueue failed (non-fatal): %s",
                video_err,
            )
        refreshed = course_service.get_course(course_id)
        if refreshed:
            full_course = refreshed
    return {
        "course_id": str(course_id),
        "modules": full_course.get("modules") or [],
        "count": len(full_course.get("modules") or []),
    }
