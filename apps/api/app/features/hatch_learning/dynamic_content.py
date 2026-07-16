"""Inject per-learner LLM content (quizzes) when loading module detail."""

from __future__ import annotations

import logging
from types import SimpleNamespace
from uuid import UUID

from app.database import get_db_session
from app.features.company_dna.company_overview_module import is_company_overview_module
from app.features.hatch_learning.data import HatchLearningData
from app.features.hatch_learning.schemas import ContentBlockResponse, ModuleDetailResponse

logger = logging.getLogger(__name__)


async def enrich_module_detail_with_dynamic_quizzes(
    user_id: str,
    module_id: UUID,
    detail: ModuleDetailResponse,
    organization_id: UUID,
) -> ModuleDetailResponse:
    if not is_company_overview_module(detail.title or ""):
        return detail

    from hatch.company_dna.dynamic_quiz import resolve_quiz_payload_for_learner
    from hatch.module_assessment.voice_digest import build_module_lesson_digest

    from app.models.hatch_module_content_blocks import HatchModuleContentBlock

    lesson_digest = ""
    # Snapshot ORM fields while the session is open — async quiz work must not touch
    # a detached HatchModuleProgress after get_db_session() exits.
    progress_snapshot = None
    with get_db_session() as db:
        blocks = (
            db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.module_id == module_id)
            .order_by(HatchModuleContentBlock.order_index)
            .all()
        )
        lesson_digest = build_module_lesson_digest(blocks)
        data = HatchLearningData(db)
        module = data.get_module_by_id(module_id)
        if not module:
            return detail
        enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
        progress = data.get_module_progress(enrollment.id, module_id) if enrollment else None
        if progress is not None:
            progress_snapshot = SimpleNamespace(
                module_practice=dict(progress.module_practice or {}),
            )

    updated_blocks = []
    cache_updates: dict = {}
    mp = dict(detail.module_practice_progress or {})

    for block in detail.content_blocks:
        if block.block_type != "quiz":
            updated_blocks.append(block)
            continue
        static = block.content if isinstance(block.content, dict) else {}
        quiz = await resolve_quiz_payload_for_learner(
            organization_id,
            user_id,
            block.id,
            static,
            progress_snapshot,
            lesson_digest=lesson_digest,
        )
        cache_updates[str(block.id)] = quiz
        updated_blocks.append(
            ContentBlockResponse(
                id=block.id,
                block_type=block.block_type,
                order_index=block.order_index,
                title=block.title,
                content=quiz,
                is_completed=block.is_completed,
            )
        )

    if cache_updates:
        with get_db_session() as db:
            data = HatchLearningData(db)
            module = data.get_module_by_id(module_id)
            enrollment = data.get_active_enrollment_for_course(user_id, module.course_id)
            if enrollment:
                progress = data.get_module_progress(enrollment.id, module_id)
                if progress:
                    mp = dict(progress.module_practice or {})
                    dq = dict(mp.get("dynamic_quizzes") or {})
                    dq.update(cache_updates)
                    mp["dynamic_quizzes"] = dq
                    progress.module_practice = mp
                    db.flush()

    return detail.model_copy(
        update={
            "content_blocks": updated_blocks,
            "module_practice_progress": mp,
        }
    )
