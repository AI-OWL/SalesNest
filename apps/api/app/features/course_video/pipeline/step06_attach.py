"""Step 6 — upload MP4 and attach lesson_video block to the Hatch module."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.course_video.adapters.storage import storage_key_for_module, upload_mp4
from app.features.course_video.schemas.scenes import VideoScript
from app.models.hatch_module_content_blocks import (
    HatchModuleContentBlock,
    clamp_hatch_block_title,
)
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)

LESSON_VIDEO_BLOCK_TYPE = "lesson_video"


def attach_video_to_module(
    db: Session,
    *,
    org_id: UUID,
    course_id: UUID,
    module_id: UUID,
    job_id: UUID,
    local_mp4: Path,
    script: VideoScript,
) -> dict[str, Any]:
    key = storage_key_for_module(org_id, course_id, module_id, job_id)
    url = upload_mp4(local_mp4, key)

    duration = sum(float(s.audio_duration_seconds or s.duration_hint_seconds) for s in script.scenes)

    content = {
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

    module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
    if not module:
        raise ValueError("Module missing during attach")

    existing = (
        db.query(HatchModuleContentBlock)
        .filter(
            HatchModuleContentBlock.module_id == module_id,
            HatchModuleContentBlock.block_type == LESSON_VIDEO_BLOCK_TYPE,
        )
        .order_by(HatchModuleContentBlock.order_index.asc())
        .first()
    )

    title = clamp_hatch_block_title(f"Watch: {script.module_title}")
    if existing:
        existing.content = content
        existing.title = title
        block = existing
    else:
        # Insert after intro if present, else at start
        intro = (
            db.query(HatchModuleContentBlock)
            .filter(
                HatchModuleContentBlock.module_id == module_id,
                HatchModuleContentBlock.block_type == "intro",
            )
            .first()
        )
        order_index = (intro.order_index + 1) if intro else 0
        # Shift later blocks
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

    # Keep block_flow in sync when present
    flow = list(module.block_flow or [])
    if LESSON_VIDEO_BLOCK_TYPE not in flow:
        if "intro" in flow:
            idx = flow.index("intro") + 1
            flow.insert(idx, LESSON_VIDEO_BLOCK_TYPE)
        else:
            flow.insert(0, LESSON_VIDEO_BLOCK_TYPE)
        module.block_flow = flow

    db.flush()
    logger.info("Attached lesson_video block=%s module=%s url=%s", block.id, module_id, url)
    return {
        "content_block_id": block.id,
        "video_url": url,
        "storage_key": key,
        "duration_seconds": duration,
    }
