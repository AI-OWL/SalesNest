"""Heal empty lesson_video slots from succeeded jobs (reattach URLs)."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.config import settings
from app.features.course_video.adapters.storage import (
    signed_playback_url,
    storage_key_for_module,
    upload_mp4,
)
from app.features.course_video.lesson_targets import (
    LESSON_VIDEO_BLOCK_TYPE,
    list_theory_lessons,
    preceding_video_for_theory,
)
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_module_video_job import HatchModuleVideoJob

logger = logging.getLogger(__name__)

_STALE_RENDER_HOURS = 6


def _is_unplayable_remote_url(url: str) -> bool:
    """True for localhost / loopback URLs that browsers on salesnest.org cannot load."""
    if not url:
        return False
    lower = url.lower()
    return (
        "://localhost" in lower
        or "://127.0.0.1" in lower
        or "://0.0.0.0" in lower
        or "://[::1]" in lower
    )


def _is_browser_playable_url(url: str) -> bool:
    """Absolute http(s) URL that a production browser can load."""
    if not url or _is_unplayable_remote_url(url):
        return False
    return url.startswith("https://") or url.startswith("http://")


def _storage_key_from_media_url(url: str) -> str:
    """
    Extract object key from a persisted local/media/relative URL, e.g.:
      http://localhost:8000/media/course-video/course-video/org/course/module/job.mp4
      course-video/org/course/module/job.mp4
      https://salesnest.org/hatch/learn/modules/course-video/org/course/module/job.mp4
    """
    if not url:
        return ""
    from urllib.parse import unquote, urlsplit

    raw = url.strip()
    if raw.startswith("course-video/"):
        return raw.split("?", 1)[0].lstrip("/")
    path = unquote(urlsplit(raw).path or raw)
    marker = "/media/course-video/"
    idx = path.find(marker)
    if idx >= 0:
        return path[idx + len(marker) :].lstrip("/")
    if "course-video/" in path:
        return path[path.find("course-video/") :].lstrip("/")
    return ""


def _public_url_for_key(storage_key: str, job_id: UUID) -> str:
    """Build a browser-playable URL for an existing storage key (local or S3).

    Never return a bare object key — browsers resolve it against the current page
    (`/hatch/learn/modules/course-video/...`) and show MEDIA_ELEMENT_ERROR.
    Never append extra query params to CloudFront/S3 signed URLs.
    """
    _ = job_id  # kept for call-site compatibility
    key = (storage_key or "").strip().lstrip("/")
    bucket = (getattr(settings, "COURSE_VIDEO_S3_BUCKET", None) or "").strip()
    cdn = (getattr(settings, "COURSE_VIDEO_CLOUDFRONT_DOMAIN", None) or "").strip()
    if bucket or cdn:
        signed = signed_playback_url(key, expires_seconds=7 * 24 * 3600)
        if signed and _is_browser_playable_url(signed):
            return signed
        raise RuntimeError(
            f"Could not mint a signed CloudFront/S3 playback URL for {key}. "
            "Set COURSE_VIDEO_S3_BUCKET and COURSE_VIDEO_CLOUDFRONT_* on the API."
        )
    public_base = (getattr(settings, "COURSE_VIDEO_PUBLIC_BASE_URL", None) or "").strip()
    if public_base:
        return f"{public_base.rstrip('/')}/{key}"
    raise RuntimeError(f"No playback host configured for storage key {key}")


def _local_mp4_for_job(job: HatchModuleVideoJob) -> Optional[Path]:
    if job.local_mp4_path:
        p = Path(job.local_mp4_path)
        if p.is_file():
            return p
    if job.storage_key:
        media_root = Path(
            (getattr(settings, "COURSE_VIDEO_LOCAL_MEDIA_DIR", None) or "").strip()
            or str(Path(__file__).resolve().parents[3] / "storage" / "course_video_media")
        )
        candidate = media_root / job.storage_key
        if candidate.is_file():
            return candidate
    work = (
        Path(
            (getattr(settings, "COURSE_VIDEO_WORK_DIR", None) or "").strip()
            or str(Path(__file__).resolve().parents[3] / "storage" / "course_video")
        )
        / str(job.id)
        / "output.mp4"
    )
    return work if work.is_file() else None


def heal_module_video_attachments(db: Session, module_id: UUID) -> int:
    """
    For each theory lesson whose preceding lesson_video has an empty URL,
    reattach the latest succeeded job for that source block.
    Returns number of blocks healed.
    """
    healed = 0
    theories = list_theory_lessons(db, module_id)
    for theory in theories:
        video = preceding_video_for_theory(db, theory)
        if not video:
            continue
        content = dict(video.content) if isinstance(video.content, dict) else {}
        existing_url = str(content.get("videoUrl") or content.get("video_url") or "").strip()
        # Only skip heal when the stored URL is already browser-playable HTTPS/HTTP.
        if existing_url and _is_browser_playable_url(existing_url):
            # Ensure sourceBlockId is tagged even when URL already present
            if not content.get("sourceBlockId"):
                content["sourceBlockId"] = str(theory.id)
                video.content = content
                flag_modified(video, "content")
            continue

        job = (
            db.query(HatchModuleVideoJob)
            .filter(
                HatchModuleVideoJob.module_id == module_id,
                HatchModuleVideoJob.source_block_id == theory.id,
                HatchModuleVideoJob.status == "succeeded",
            )
            .order_by(HatchModuleVideoJob.created_at.desc())
            .first()
        )
        if not job or not (job.storage_key or job.video_url or job.local_mp4_path):
            continue

        storage_key = (job.storage_key or "").strip()
        local_mp4 = _local_mp4_for_job(job)
        try:
            if local_mp4 and not storage_key:
                storage_key = storage_key_for_module(
                    job.organization_id, job.course_id, module_id, job.id
                )
                url = upload_mp4(local_mp4, storage_key)
            elif storage_key:
                # Prefer re-minting playable URL from key (local or signed S3/CF).
                url = _public_url_for_key(storage_key, job.id)
                # If local disk missing but we still have a local file path, re-copy.
                if (
                    not (getattr(settings, "COURSE_VIDEO_S3_BUCKET", None) or "").strip()
                    and local_mp4
                ):
                    url = upload_mp4(local_mp4, storage_key)
            elif job.video_url and not str(job.video_url).startswith("s3://"):
                url = str(job.video_url)
                storage_key = storage_key or ""
            else:
                continue
        except Exception:
            logger.exception("Heal attach failed for module=%s theory=%s", module_id, theory.id)
            continue

        content.update(
            {
                "title": content.get("title") or theory.title or "Lesson",
                "videoUrl": url,
                "storageKey": storage_key or content.get("storageKey") or "",
                "durationSec": float(job.duration_seconds or content.get("durationSec") or 0),
                "source": "course_video_pipeline",
                "jobId": str(job.id),
                "sourceBlockId": str(theory.id),
            }
        )
        video.content = content
        video.title = video.title or f"Watch: {theory.title or 'Lesson'}"
        flag_modified(video, "content")
        if not job.content_block_id:
            job.content_block_id = video.id
        if not job.video_url:
            job.video_url = url
        if storage_key and not job.storage_key:
            job.storage_key = storage_key
        healed += 1
        logger.info(
            "Healed lesson_video block=%s theory=%s url=%s",
            video.id,
            theory.id,
            url[:80],
        )

    if healed:
        db.flush()
    return healed


def fail_stale_rendering_jobs(db: Session, *, older_than_hours: int = _STALE_RENDER_HOURS) -> int:
    """Mark long-stuck rendering jobs as failed so heal/enqueue can recover."""
    cutoff = datetime.now(timezone.utc) - timedelta(hours=older_than_hours)
    stuck = (
        db.query(HatchModuleVideoJob)
        .filter(
            HatchModuleVideoJob.status.in_(
                ("rendering", "narrating", "captioning", "composing", "uploading")
            ),
            HatchModuleVideoJob.updated_at < cutoff,
        )
        .all()
    )
    for job in stuck:
        job.status = "failed"
        job.step_label = "Stale render abandoned"
        job.error_detail = (job.error_detail or "")[:400] or "Render exceeded time limit"
    if stuck:
        db.flush()
        logger.warning("Marked %s stale course-video jobs failed", len(stuck))
    return len(stuck)


def refresh_lesson_video_playback_url(content: dict) -> dict:
    """
    When serving a lesson_video block, refresh signed/local playback URLs from storageKey.
    Never leave browsers with unplayable s3:// or localhost URLs in production.
    """
    if not isinstance(content, dict):
        return content
    out = dict(content)
    key = str(out.get("storageKey") or out.get("storage_key") or "").strip()
    url = str(out.get("videoUrl") or out.get("video_url") or "").strip()

    if url.startswith("s3://") and not key:
        parts = url[5:].split("/", 1)
        if len(parts) == 2:
            key = parts[1]
            out["storageKey"] = key

    if not key or not _is_browser_playable_url(url):
        recovered = _storage_key_from_media_url(url)
        if recovered:
            key = recovered
            out["storageKey"] = key

    if key:
        try:
            job_id_raw = out.get("jobId") or out.get("job_id")
            try:
                job_id = UUID(str(job_id_raw)) if job_id_raw else UUID(int=0)
            except (ValueError, TypeError):
                job_id = UUID(int=0)
            fresh = _public_url_for_key(key, job_id)
            out["videoUrl"] = fresh if _is_browser_playable_url(fresh) else ""
        except Exception:
            logger.exception("Failed to refresh playback URL for key=%s", key)
            out["videoUrl"] = (
                "" if not _is_browser_playable_url(url) else _strip_broken_cache_bust(url)
            )
    elif not _is_browser_playable_url(url):
        out["videoUrl"] = ""
    else:
        # Legacy rows may have signed CF/S3 URLs with a trailing &v= cache-bust that
        # invalidates the signature — strip it so already-stored URLs can play.
        out["videoUrl"] = _strip_broken_cache_bust(url)
    return out


def _strip_broken_cache_bust(url: str) -> str:
    """Remove trailing v= cache-bust params that break CloudFront/S3 signatures."""
    if not url or ("Signature=" not in url and "X-Amz-Signature=" not in url):
        return url
    from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

    parts = urlsplit(url)
    pairs = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if k != "v"]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(pairs), parts.fragment))
