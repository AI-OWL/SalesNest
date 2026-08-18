"""Ensure every theory/read block has a lesson_video slot immediately before it."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.features.course_video.lesson_targets import (
    LESSON_VIDEO_BLOCK_TYPE,
    list_theory_lessons,
    preceding_video_for_theory,
    sync_block_flow_from_blocks,
)
from app.models.hatch_module_content_blocks import HatchModuleContentBlock, clamp_hatch_block_title
from app.models.hatch_modules import HatchModule


def ensure_lesson_video_slots(
    db: Session, module_id: UUID, *, heal_existing: bool = True
) -> int:
    """
    Insert placeholder lesson_video blocks before any theory lesson that lacks one.
    Tags existing unpaired videos to the first theory lesson when needed.
    Returns number of placeholders inserted.

    heal_existing=False after lesson content rewrite so old MP4s are not glued
    back onto empty Watch slots (that made regenerate skip a new render).
    """
    module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
    if not module:
        return 0

    theories = list_theory_lessons(db, module_id)
    if not theories:
        return 0

    # Tag the first preceding video (legacy module-level) onto the first theory
    first = theories[0]
    first_vid = preceding_video_for_theory(db, first)
    if first_vid and isinstance(first_vid.content, dict):
        if not first_vid.content.get("sourceBlockId"):
            c = dict(first_vid.content)
            c["sourceBlockId"] = str(first.id)
            first_vid.content = c
            flag_modified(first_vid, "content")

    inserted = 0
    # Re-query theories each time since order_index shifts
    theories = list_theory_lessons(db, module_id)
    for theory in theories:
        if preceding_video_for_theory(db, theory):
            continue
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
        title = clamp_hatch_block_title(f"Watch: {theory.title or 'Lesson'}")
        db.add(
            HatchModuleContentBlock(
                module_id=module_id,
                block_type=LESSON_VIDEO_BLOCK_TYPE,
                order_index=order_index,
                title=title,
                content={
                    "title": theory.title or "Lesson",
                    "videoUrl": "",
                    "durationSec": 0,
                    "source": "course_video_pipeline",
                    "sourceBlockId": str(theory.id),
                },
            )
        )
        inserted += 1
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

    if heal_existing:
        # Reconnect succeeded jobs onto empty placeholders (missing files, not content regen).
        from app.features.course_video.heal_attachments import heal_module_video_attachments

        heal_module_video_attachments(db, module_id)
    return inserted
