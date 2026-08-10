"""Step 6 — upload MP4 and attach lesson_video immediately before a theory lesson."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.features.course_video.adapters.storage import storage_key_for_module, upload_mp4
from app.features.course_video.lesson_targets import (
    LESSON_VIDEO_BLOCK_TYPE,
    preceding_video_for_theory,
    sync_block_flow_from_blocks,
)
from app.features.course_video.schemas.scenes import VideoScript
from app.models.hatch_module_content_blocks import HatchModuleContentBlock, clamp_hatch_block_title
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)


def attach_video_to_module(
    db: Session,
    *,
    org_id: UUID,
    course_id: UUID,
    module_id: UUID,
    job_id: UUID,
    local_mp4: Path,
    script: VideoScript,
    source_block_id: Optional[UUID] = None,
) -> dict[str, Any]:
    """
    Upload MP4 and place/update a lesson_video block.

    When source_block_id is set (per-lesson mode), the video is inserted
    immediately before that theory/read block and tagged with sourceBlockId.
    """
    key = storage_key_for_module(org_id, course_id, module_id, job_id)
    url = upload_mp4(local_mp4, key)
    # Bust browser cache when the same storage key is overwritten across re-renders.
    cache_bust = str(job_id).replace("-", "")[:12]
    if "?" in url:
        url = f"{url}&v={cache_bust}"
    else:
        url = f"{url}?v={cache_bust}"

    duration = sum(
        float(s.audio_duration_seconds or s.duration_hint_seconds) for s in script.scenes
    )

    content: dict[str, Any] = {
        "title": script.module_title,
        "videoUrl": url,
        "storageKey": key,
        "durationSec": round(duration, 1),
        "sceneCount": len(script.scenes),
        "source": "course_video_pipeline",
        "jobId": str(job_id),
        "captions": [
            {
                "sceneId": s.id,
                "narration": s.narration,
                "words": [w.model_dump() for w in s.words],
            }
            for s in script.scenes
        ],
    }
    if source_block_id:
        content["sourceBlockId"] = str(source_block_id)

    module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
    if not module:
        raise ValueError("Module missing during attach")

    title = clamp_hatch_block_title(f"Watch: {script.module_title}")
    theory: Optional[HatchModuleContentBlock] = None
    if source_block_id:
        theory = (
            db.query(HatchModuleContentBlock)
            .filter(
                HatchModuleContentBlock.id == source_block_id,
                HatchModuleContentBlock.module_id == module_id,
            )
            .first()
        )
        if not theory:
            raise ValueError(f"Theory block {source_block_id} missing during attach")

    if theory is not None:
        existing = preceding_video_for_theory(db, theory)
        if existing:
            # Always bind the video slot to this theory so heal/enqueue stay consistent.
            content["sourceBlockId"] = str(source_block_id)
            existing.content = content
            existing.title = title
            flag_modified(existing, "content")
            block = existing
        else:
            order_index = int(theory.order_index)
            later = (
                db.query(HatchModuleContentBlock)
                .filter(
                    HatchModuleContentBlock.module_id == module_id,
                    HatchModuleContentBlock.order_index >= order_index,
                )
                .all()
            )
            for b in later:
                b.order_index = int(b.order_index) + 1
            block = HatchModuleContentBlock(
                module_id=module_id,
                block_type=LESSON_VIDEO_BLOCK_TYPE,
                order_index=order_index,
                title=title,
                content=content,
            )
            db.add(block)
    else:
        # Legacy: single module-level video after intro
        existing = (
            db.query(HatchModuleContentBlock)
            .filter(
                HatchModuleContentBlock.module_id == module_id,
                HatchModuleContentBlock.block_type == LESSON_VIDEO_BLOCK_TYPE,
            )
            .order_by(HatchModuleContentBlock.order_index.asc())
            .first()
        )
        if existing:
            existing.content = content
            existing.title = title
            flag_modified(existing, "content")
            block = existing
        else:
            intro = (
                db.query(HatchModuleContentBlock)
                .filter(
                    HatchModuleContentBlock.module_id == module_id,
                    HatchModuleContentBlock.block_type == "intro",
                )
                .first()
            )
            order_index = (intro.order_index + 1) if intro else 0
            later = (
                db.query(HatchModuleContentBlock)
                .filter(
                    HatchModuleContentBlock.module_id == module_id,
                    HatchModuleContentBlock.order_index >= order_index,
                )
                .all()
            )
            for b in later:
                b.order_index = int(b.order_index) + 1
            block = HatchModuleContentBlock(
                module_id=module_id,
                block_type=LESSON_VIDEO_BLOCK_TYPE,
                order_index=order_index,
                title=title,
                content=content,
            )
            db.add(block)

    db.flush()
    blocks = (
        db.query(HatchModuleContentBlock)
        .filter(HatchModuleContentBlock.module_id == module_id)
        .order_by(HatchModuleContentBlock.order_index.asc())
        .all()
    )
    sync_block_flow_from_blocks(module, blocks)
    flag_modified(module, "block_flow")

    db.flush()
    logger.info(
        "Attached lesson_video block=%s module=%s source=%s url=%s",
        block.id,
        module_id,
        source_block_id,
        url,
    )
    return {
        "content_block_id": block.id,
        "video_url": url,
        "storage_key": key,
        "duration_seconds": duration,
        "source_block_id": source_block_id,
    }
