"""Identify theory lessons and their paired lesson_video blocks."""

from __future__ import annotations

from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.hatch_module_content_blocks import HatchModuleContentBlock

LESSON_VIDEO_BLOCK_TYPE = "lesson_video"

# Theory / "lesson" screens that should be preceded by a short training video.
_THEORY_PREFIXES = ("read",)


def is_theory_lesson_type(block_type: Optional[str]) -> bool:
    bt = (block_type or "").strip().lower()
    if not bt:
        return False
    return any(bt == p or bt.startswith(f"{p}_") for p in _THEORY_PREFIXES)


def list_theory_lessons(db: Session, module_id: UUID) -> list[HatchModuleContentBlock]:
    """Ordered theory/read blocks inside a module (each is one 'lesson')."""
    blocks = (
        db.query(HatchModuleContentBlock)
        .filter(HatchModuleContentBlock.module_id == module_id)
        .order_by(HatchModuleContentBlock.order_index.asc())
        .all()
    )
    return [b for b in blocks if is_theory_lesson_type(b.block_type)]


def _video_url(block: Optional[HatchModuleContentBlock]) -> str:
    if not block or not isinstance(block.content, dict):
        return ""
    return str(block.content.get("videoUrl") or block.content.get("video_url") or "").strip()


def _source_id_from_video(block: HatchModuleContentBlock) -> Optional[UUID]:
    if not isinstance(block.content, dict):
        return None
    raw = block.content.get("sourceBlockId") or block.content.get("source_block_id")
    if not raw:
        return None
    try:
        return UUID(str(raw))
    except (ValueError, TypeError):
        return None


def preceding_video_for_theory(
    db: Session,
    theory: HatchModuleContentBlock,
) -> Optional[HatchModuleContentBlock]:
    """
    Find the lesson_video that belongs to this theory lesson.
    Prefer explicit sourceBlockId; else the immediately preceding lesson_video.
    """
    blocks = (
        db.query(HatchModuleContentBlock)
        .filter(HatchModuleContentBlock.module_id == theory.module_id)
        .order_by(HatchModuleContentBlock.order_index.asc())
        .all()
    )
    for b in blocks:
        if b.block_type == LESSON_VIDEO_BLOCK_TYPE and _source_id_from_video(b) == theory.id:
            return b

    # Immediate predecessor
    prev: Optional[HatchModuleContentBlock] = None
    for b in blocks:
        if b.id == theory.id:
            if prev and prev.block_type == LESSON_VIDEO_BLOCK_TYPE:
                return prev
            return None
        prev = b
    return None


def theory_has_playable_video(db: Session, theory: HatchModuleContentBlock) -> bool:
    return bool(_video_url(preceding_video_for_theory(db, theory)))


def module_lessons_missing_video(db: Session, module_id: UUID) -> list[HatchModuleContentBlock]:
    return [t for t in list_theory_lessons(db, module_id) if not theory_has_playable_video(db, t)]


def module_all_lessons_have_video(db: Session, module_id: UUID) -> bool:
    lessons = list_theory_lessons(db, module_id)
    if not lessons:
        return False
    return all(theory_has_playable_video(db, t) for t in lessons)


def ensure_video_before_each_read_in_flow(content_types: list[str]) -> list[str]:
    """
    Transform a block_flow so every theory/read is preceded by lesson_video:
      intro, lesson_video, read, lesson_video, read, quiz, …
    """
    out: list[str] = []
    for bt in content_types:
        s = str(bt)
        if s == LESSON_VIDEO_BLOCK_TYPE:
            continue  # re-insert in front of each read
        if is_theory_lesson_type(s):
            out.append(LESSON_VIDEO_BLOCK_TYPE)
        out.append(s)
    return out


def sync_block_flow_from_blocks(module: Any, blocks: list[HatchModuleContentBlock]) -> None:
    """Rewrite module.block_flow from ordered content blocks."""
    module.block_flow = [str(b.block_type) for b in blocks]
