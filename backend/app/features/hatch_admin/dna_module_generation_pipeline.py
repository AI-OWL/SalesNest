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
    log_prefix = "[dna_module_generation]"
    logger.info(
        "%s start org_id=%s user_id=%s",
        log_prefix,
        org_id,
        user_id,
    )
    admin = HatchAdminService()
    dna_model = admin.get_company_dna(org_id)
    if not dna_model or dna_model.is_prefilled:
        raise ValueError("Complete Company DNA first")

    cfg = admin.get_or_create_config(org_id)
    dna_dict = dna_model.model_dump(mode="json")
    cfg_dict = cfg.model_dump(mode="json")

    logger.info("%s calling OpenAI for DNA scaffolding (one request; ~9 module titles/descriptions)", log_prefix)
    scaffolding = await build_scaffolding_from_dna(dna_dict, cfg_dict)
    mod_list = scaffolding.get("modules") or []
    logger.info(
        "%s scaffolding ready: course_title=%r module_count=%s",
        log_prefix,
        (scaffolding.get("title") or "")[:80],
        len(mod_list),
    )
    for i, m in enumerate(mod_list, start=1):
        title = (m.get("title") or "")[:120]
        n_blocks = len(m.get("content_types") or []) if isinstance(m.get("content_types"), list) else 0
        logger.info(
            "%s   module %s/%s title=%r planned_block_flow_len=%s",
            log_prefix,
            i,
            len(mod_list),
            title,
            n_blocks,
        )

    course_service = HatchCourseService()
    draft = course_service.get_draft_course(org_id)
    if not draft:
        logger.info("%s no draft course; creating new course", log_prefix)
        draft = course_service.create_course(
            org_id,
            user_id,
            title=scaffolding.get("title") or "Generated course",
            description=scaffolding.get("description"),
        )
    else:
        logger.info("%s using existing draft course_id=%s", log_prefix, draft.get("id"))

    course_id = UUID(str(draft["id"]))
    logger.info("%s persisting modules to DB course_id=%s", log_prefix, course_id)
    full_course = course_service.create_modules_from_scaffolding(course_id, org_id, scaffolding)
    modules = full_course.get("modules") or []
    logger.info(
        "%s done course_id=%s persisted_module_count=%s (lesson copy lives in blocks after separate generate-content if used)",
        log_prefix,
        course_id,
        len(modules),
    )
    return {
        "course_id": str(course_id),
        "modules": modules,
        "count": len(modules),
    }
