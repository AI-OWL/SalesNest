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


def _storage_key_from_block(block: Optional[HatchModuleContentBlock]) -> str:
    if not block or not isinstance(block.content, dict):
        return ""
    key = str(block.content.get("storageKey") or block.content.get("storage_key") or "").strip()
    if key:
        return key.lstrip("/")
    url = _video_url(block)
    if "course-video/" in url:
        from urllib.parse import unquote, urlsplit

        path = unquote(urlsplit(url).path or url)
        idx = path.find("course-video/")
        if idx >= 0:
            return path[idx:].lstrip("/").split("?", 1)[0]
    return ""


def _media_object_exists(storage_key: str, job_id: Optional[UUID] = None) -> bool:
    """True when the MP4 is on S3 or local disk — not merely referenced."""
    key = (storage_key or "").strip().lstrip("/")
    if not key:
        return False
    try:
        from app.config import settings
        from app.features.course_video.adapters.storage import s3_object_exists

        bucket = (getattr(settings, "COURSE_VIDEO_S3_BUCKET", None) or "").strip()
        if bucket and s3_object_exists(key):
            return True
    except Exception:
        pass
    try:
        from pathlib import Path

        from app.config import settings

        media_root = Path(
            (getattr(settings, "COURSE_VIDEO_LOCAL_MEDIA_DIR", None) or "").strip()
            or str(Path(__file__).resolve().parents[3] / "storage" / "course_video_media")
        )
        if (media_root / key).is_file():
            return True
        if job_id:
            work = (
                Path(
                    (getattr(settings, "COURSE_VIDEO_WORK_DIR", None) or "").strip()
                    or str(Path(__file__).resolve().parents[3] / "storage" / "course_video")
                )
                / str(job_id)
                / "output.mp4"
            )
            if work.is_file():
                return True
    except Exception:
        pass
    return False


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


def resolve_source_block_id(
    db: Session,
    module_id: UUID,
    *,
    source_block_id: Optional[UUID] = None,
    block_id: Optional[UUID] = None,
) -> Optional[UUID]:
    """
    Map a video (or theory) block to the theory lesson that should be rendered.

    Prefer an explicit source_block_id; otherwise infer from the current screen's block.
    """
    if source_block_id is not None:
        return source_block_id
    if block_id is None:
        return None
    block = (
        db.query(HatchModuleContentBlock)
        .filter(
            HatchModuleContentBlock.id == block_id,
            HatchModuleContentBlock.module_id == module_id,
        )
        .first()
    )
    if not block:
        return None
    if is_theory_lesson_type(block.block_type):
        return block.id
    if (block.block_type or "").strip().lower() != LESSON_VIDEO_BLOCK_TYPE:
        return None
    tagged = _source_id_from_video(block)
    if tagged:
        return tagged
    later = (
        db.query(HatchModuleContentBlock)
        .filter(
            HatchModuleContentBlock.module_id == module_id,
            HatchModuleContentBlock.order_index > int(block.order_index),
        )
        .order_by(HatchModuleContentBlock.order_index.asc())
        .all()
    )
    for nxt in later:
        if is_theory_lesson_type(nxt.block_type):
            return nxt.id
        if (nxt.block_type or "").strip().lower() == LESSON_VIDEO_BLOCK_TYPE:
            break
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
    """
    True only when a preceding lesson_video points at a real playable file.

    Non-empty broken URLs (localhost 404, CloudFront, missing S3 keys) must return
    False so Generate/regenerate still enqueues jobs.
    """
    video = preceding_video_for_theory(db, theory)
    if not video:
        return False
    url = _video_url(video)
    key = _storage_key_from_block(video)
    job_id = None
    if isinstance(video.content, dict):
        raw = video.content.get("jobId") or video.content.get("job_id")
        if raw:
            try:
                job_id = UUID(str(raw))
            except (ValueError, TypeError):
                job_id = None

    if key:
        return _media_object_exists(key, job_id)

    if not url:
        return False
    lower = url.lower()
    if "cloudfront.net" in lower or "key-pair-id=" in lower:
        return False
    if "://localhost" in lower or "://127.0.0.1" in lower:
        return False
    return (
        url.startswith("https://")
        or url.startswith("http://")
        or url.startswith("/api/hatch/course-video/media/")
    )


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
