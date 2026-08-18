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


_MEDIA_PATH_MARKER = "/api/hatch/course-video/media/"
_LOCAL_STATIC_MARKER = "/media/course-video/"


def _is_same_origin_media_url(url: str) -> bool:
    """HMAC media route — playable in prod and local (may be absolute localhost)."""
    if not url:
        return False
    normalized = url.replace("\\", "/")
    if normalized.startswith(_MEDIA_PATH_MARKER):
        return True
    lower = normalized.lower()
    return _MEDIA_PATH_MARKER in lower and "cloudfront.net" not in lower


def _is_local_static_media_url(url: str) -> bool:
    """FastAPI StaticFiles mount at /media/course-video (local/dev)."""
    return bool(url) and _LOCAL_STATIC_MARKER in url.replace("\\", "/")


def _is_unplayable_remote_url(url: str) -> bool:
    """True for localhost / loopback / CloudFront URLs browsers should not keep."""
    if not url:
        return False
    # Same-origin HMAC or local static media are playable even on localhost hosts.
    if _is_same_origin_media_url(url) or _is_local_static_media_url(url):
        return False
    lower = url.lower()
    return (
        "://localhost" in lower
        or "://127.0.0.1" in lower
        or "://0.0.0.0" in lower
        or "://[::1]" in lower
        or "cloudfront.net" in lower
        or "key-pair-id=" in lower
    )


def _is_browser_playable_url(url: str) -> bool:
    """http(s) or same-origin HMAC / local static media path a browser can load."""
    if not url:
        return False
    if _is_same_origin_media_url(url) or _is_local_static_media_url(url):
        return True
    if _is_unplayable_remote_url(url):
        return False
    return url.startswith("https://") or url.startswith("http://")


def _media_root() -> Path:
    return Path(
        (getattr(settings, "COURSE_VIDEO_LOCAL_MEDIA_DIR", None) or "").strip()
        or str(Path(__file__).resolve().parents[3] / "storage" / "course_video_media")
    )


def _work_mp4_for_job_id(job_id: UUID) -> Optional[Path]:
    if not job_id or job_id.int == 0:
        return None
    work = (
        Path(
            (getattr(settings, "COURSE_VIDEO_WORK_DIR", None) or "").strip()
            or str(Path(__file__).resolve().parents[3] / "storage" / "course_video")
        )
        / str(job_id)
        / "output.mp4"
    )
    return work if work.is_file() else None


def _local_file_for_key(key: str, job_id: UUID) -> Optional[Path]:
    candidate = _media_root() / key.lstrip("/")
    if candidate.is_file():
        return candidate
    return _work_mp4_for_job_id(job_id)


def _local_public_url_for_key(key: str) -> str:
    public_base = (getattr(settings, "COURSE_VIDEO_PUBLIC_BASE_URL", None) or "").strip()
    if not public_base:
        public_base = "http://127.0.0.1:8000/media/course-video"
    return f"{public_base.rstrip('/')}/{key.lstrip('/')}"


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
    # HMAC URLs are /api/hatch/course-video/media/course-video/... — check that
    # marker first. "/media/course-video/" is a substring of the HMAC path and
    # would strip the required course-video/ prefix from the object key.
    hmac_idx = path.find(_MEDIA_PATH_MARKER)
    if hmac_idx >= 0:
        return path[hmac_idx + len(_MEDIA_PATH_MARKER) :].lstrip("/").split("?", 1)[0]
    marker = _LOCAL_STATIC_MARKER
    idx = path.find(marker)
    if idx >= 0:
        return path[idx + len(marker) :].lstrip("/")
    if "course-video/" in path:
        return path[path.find("course-video/") :].lstrip("/")
    return ""


def _public_url_for_key(storage_key: str, job_id: UUID, *, verify_object: bool = True) -> str:
    """Build a browser-playable URL for an existing storage key (local or S3).

    Never return a bare object key — browsers resolve it against the current page
    (`/hatch/learn/modules/course-video/...`) and show MEDIA_ELEMENT_ERROR.

    When ``verify_object`` is True (heal / attach), skip minting if the object is
    missing from S3 and disk. When False (course/module serialize for library),
    mint a same-origin HMAC URL without a sync S3 HEAD — the media route checks
    existence at play time. Skipping HEAD on GET /courses/{id} avoids 45s+ stalls.
    """
    key = (storage_key or "").strip().lstrip("/")
    bucket = (getattr(settings, "COURSE_VIDEO_S3_BUCKET", None) or "").strip()
    local = _local_file_for_key(key, job_id)

    if bucket:
        from app.features.course_video.adapters.storage import hmac_media_url, s3_object_exists

        if not verify_object:
            # Fast path for curriculum serialization — do not block the event loop.
            signed = signed_playback_url(key, expires_seconds=7 * 24 * 3600)
            if signed and _is_browser_playable_url(signed):
                return signed
            return hmac_media_url(key, expires_seconds=7 * 24 * 3600)

        on_s3 = False
        try:
            on_s3 = bool(s3_object_exists(key))
        except Exception as exc:
            logger.warning("s3_object_exists failed for %s: %s", key, exc)

        if on_s3:
            signed = signed_playback_url(key, expires_seconds=7 * 24 * 3600)
            if signed and _is_browser_playable_url(signed):
                return signed
            raise RuntimeError(
                f"Could not mint an S3 playback URL for {key}. "
                "Set COURSE_VIDEO_S3_BUCKET on the API."
            )

        # Bucket configured but object missing (common in local after renders
        # that never uploaded). Prefer a real local file over a broken S3 link.
        if local and local.is_file():
            dest = _media_root() / key
            if local.resolve() != dest.resolve():
                dest.parent.mkdir(parents=True, exist_ok=True)
                if not dest.is_file():
                    import shutil

                    shutil.copy2(local, dest)
            return _local_public_url_for_key(key)

        raise RuntimeError(f"Video object missing from S3 and disk: {key}")

    public_base = (getattr(settings, "COURSE_VIDEO_PUBLIC_BASE_URL", None) or "").strip()
    if public_base:
        return f"{public_base.rstrip('/')}/{key}"
    if local and local.is_file():
        return _local_public_url_for_key(key)
    raise RuntimeError(f"No playback host configured for storage key {key}")


def _local_mp4_for_job(job: HatchModuleVideoJob) -> Optional[Path]:
    if job.local_mp4_path:
        p = Path(job.local_mp4_path)
        if p.is_file():
            return p
    if job.storage_key:
        candidate = _media_root() / job.storage_key
        if candidate.is_file():
            return candidate
    return _work_mp4_for_job_id(job.id)


def heal_module_video_attachments(db: Session, module_id: UUID) -> int:
    """
    For each theory lesson whose preceding lesson_video is empty or unplayable,
    reattach the latest succeeded job (and remint a same-origin media URL).

    Common prod failure: MP4 is already on S3 but the content block never got
    storageKey/videoUrl (or still has a dead CloudFront URL).
    """
    from app.features.course_video.adapters.storage import s3_object_exists

    healed = 0
    theories = list_theory_lessons(db, module_id)
    claimed_job_ids: set[UUID] = set()

    def _job_usable(job: HatchModuleVideoJob | None) -> bool:
        return bool(
            job
            and job.id not in claimed_job_ids
            and (job.storage_key or job.video_url or job.local_mp4_path)
        )

    def _pick_job(theory_id: UUID, video_id: UUID, content: dict) -> HatchModuleVideoJob | None:
        job = (
            db.query(HatchModuleVideoJob)
            .filter(
                HatchModuleVideoJob.module_id == module_id,
                HatchModuleVideoJob.source_block_id == theory_id,
                HatchModuleVideoJob.status == "succeeded",
            )
            .order_by(HatchModuleVideoJob.created_at.desc())
            .first()
        )
        if _job_usable(job):
            return job

        job = (
            db.query(HatchModuleVideoJob)
            .filter(
                HatchModuleVideoJob.module_id == module_id,
                HatchModuleVideoJob.content_block_id == video_id,
                HatchModuleVideoJob.status == "succeeded",
            )
            .order_by(HatchModuleVideoJob.created_at.desc())
            .first()
        )
        if _job_usable(job):
            return job

        raw_job_id = str(content.get("jobId") or content.get("job_id") or "").strip()
        if raw_job_id:
            try:
                jid = UUID(raw_job_id)
            except ValueError:
                jid = None
            if jid:
                job = (
                    db.query(HatchModuleVideoJob)
                    .filter(
                        HatchModuleVideoJob.id == jid,
                        HatchModuleVideoJob.status == "succeeded",
                    )
                    .first()
                )
                if _job_usable(job):
                    return job

        # Oldest unused succeeded job for this module (FIFO = lesson order).
        orphans = (
            db.query(HatchModuleVideoJob)
            .filter(
                HatchModuleVideoJob.module_id == module_id,
                HatchModuleVideoJob.status == "succeeded",
            )
            .order_by(HatchModuleVideoJob.created_at.asc())
            .all()
        )
        for candidate in orphans:
            if _job_usable(candidate):
                return candidate
        return None

    for theory in theories:
        video = preceding_video_for_theory(db, theory)
        if not video:
            continue
        content = dict(video.content) if isinstance(video.content, dict) else {}
        existing_url = str(content.get("videoUrl") or content.get("video_url") or "").strip()
        existing_key = str(content.get("storageKey") or content.get("storage_key") or "").strip()

        key_ok = False
        if existing_key:
            try:
                key_ok = bool(s3_object_exists(existing_key))
            except Exception:
                key_ok = False
            if not key_ok:
                # Local disk fallback for keys that never uploaded.
                local = _local_file_for_key(existing_key, UUID(int=0))
                key_ok = bool(local and local.is_file())

        playable = (
            existing_url
            and _is_browser_playable_url(existing_url)
            and "cloudfront.net" not in existing_url.lower()
            and "Key-Pair-Id=" not in existing_url
            and (key_ok or not existing_key)
        )
        # Healthy attach: keep it. Missing storageKey still falls through to remint from job.
        if playable and existing_key and key_ok:
            if not content.get("sourceBlockId"):
                content["sourceBlockId"] = str(theory.id)
                video.content = content
                flag_modified(video, "content")
            raw_jid = str(content.get("jobId") or "").strip()
            if raw_jid:
                try:
                    claimed_job_ids.add(UUID(raw_jid))
                except ValueError:
                    pass
            continue

        job = _pick_job(theory.id, video.id, content)
        if not job:
            continue
        claimed_job_ids.add(job.id)

        storage_key = (job.storage_key or "").strip()
        local_mp4 = _local_mp4_for_job(job)
        try:
            if local_mp4 and not storage_key:
                storage_key = storage_key_for_module(
                    job.organization_id, job.course_id, module_id, job.id
                )
                url = upload_mp4(local_mp4, storage_key)
            elif storage_key:
                bucket = (getattr(settings, "COURSE_VIDEO_S3_BUCKET", None) or "").strip()
                if local_mp4 and bucket:
                    if not s3_object_exists(storage_key):
                        url = upload_mp4(local_mp4, storage_key)
                    else:
                        url = _public_url_for_key(storage_key, job.id, verify_object=True)
                elif local_mp4 and not bucket:
                    url = upload_mp4(local_mp4, storage_key)
                else:
                    url = _public_url_for_key(storage_key, job.id, verify_object=True)
            elif job.video_url and not str(job.video_url).startswith("s3://"):
                # Prefer reminting from storage when possible; keep absolute only as last resort.
                recovered = _storage_key_from_media_url(str(job.video_url))
                if recovered:
                    storage_key = recovered
                    url = _public_url_for_key(storage_key, job.id, verify_object=True)
                else:
                    url = str(job.video_url)
                    storage_key = storage_key or ""
            else:
                continue
        except Exception:
            logger.exception("Heal attach failed for module=%s theory=%s", module_id, theory.id)
            continue

        if not url or not _is_browser_playable_url(url):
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
        if not job.video_url or "cloudfront.net" in str(job.video_url).lower():
            job.video_url = url
        if storage_key and not job.storage_key:
            job.storage_key = storage_key
        if not job.source_block_id:
            job.source_block_id = theory.id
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
    """Mark long-stuck rendering/queued jobs as failed so heal/enqueue can recover."""
    cutoff = datetime.now(timezone.utc) - timedelta(hours=older_than_hours)
    queued_cutoff = datetime.now(timezone.utc) - timedelta(hours=min(2, older_than_hours))
    stuck = (
        db.query(HatchModuleVideoJob)
        .filter(
            HatchModuleVideoJob.status.in_(
                ("rendering", "narrating", "captioning", "composing", "uploading", "scripting")
            ),
            HatchModuleVideoJob.updated_at < cutoff,
        )
        .all()
    )
    stuck_queued = (
        db.query(HatchModuleVideoJob)
        .filter(
            HatchModuleVideoJob.status == "queued",
            HatchModuleVideoJob.updated_at < queued_cutoff,
        )
        .all()
    )
    for job in stuck:
        job.status = "failed"
        job.step_label = "Stale render abandoned"
        job.error_detail = (job.error_detail or "")[:400] or "Render exceeded time limit"
    for job in stuck_queued:
        job.status = "failed"
        job.step_label = "Worker never started"
        job.error_detail = (job.error_detail or "")[
            :400
        ] or "Job stayed queued too long — render worker may be offline. Click Generate again."
    total = len(stuck) + len(stuck_queued)
    if total:
        db.flush()
        logger.warning("Marked %s stale course-video jobs failed", total)
    return total


def refresh_lesson_video_playback_url(content: dict, *, verify_object: bool = False) -> dict:
    """
    When serving a lesson_video block, refresh signed/local playback URLs from storageKey.
    Never leave browsers with unplayable s3:// or localhost URLs in production.

    ``verify_object=False`` (default for course/module JSON) skips sync S3 HEAD so
    library and course detail stay under the frontend timeout. The media route still
    verifies the object when the learner presses play. Use ``verify_object=True``
    when healing/attaching jobs.
    """
    if not isinstance(content, dict):
        return content
    out = dict(content)
    key = str(out.get("storageKey") or out.get("storage_key") or "").strip()
    url = str(out.get("videoUrl") or out.get("video_url") or "").strip()
    logger.warning(
        "[course-video-debug] refresh_playback in verify=%s key=%s url=%s playable=%s",
        verify_object,
        (key or "")[:120],
        (url or "")[:160],
        _is_browser_playable_url(url),
    )

    if url.startswith("s3://") and not key:
        parts = url[5:].split("/", 1)
        if len(parts) == 2:
            key = parts[1]
            out["storageKey"] = key
            logger.warning(
                "[course-video-debug] refresh recovered key from s3:// url → %s", key[:120]
            )

    if not key:
        recovered = _storage_key_from_media_url(url)
        if recovered:
            key = recovered
            out["storageKey"] = key
            logger.warning(
                "[course-video-debug] refresh recovered key from media url → %s", key[:120]
            )
    elif not _is_browser_playable_url(url):
        recovered = _storage_key_from_media_url(url)
        if recovered:
            key = recovered
            out["storageKey"] = key
            logger.warning(
                "[course-video-debug] refresh recovered key from unplayable url → %s",
                key[:120],
            )

    # Already a same-origin HMAC media URL — remint only when verifying, otherwise
    # keep as-is for fast course list serialization.
    if key and _is_same_origin_media_url(url) and not verify_object:
        out["videoUrl"] = _strip_broken_cache_bust(url)
        logger.warning(
            "[course-video-debug] refresh keep existing HMAC (no verify) url=%s",
            (out["videoUrl"] or "")[:160],
        )
        return out

    if key:
        try:
            job_id_raw = out.get("jobId") or out.get("job_id")
            try:
                job_id = UUID(str(job_id_raw)) if job_id_raw else UUID(int=0)
            except (ValueError, TypeError):
                job_id = UUID(int=0)
            fresh = _public_url_for_key(key, job_id, verify_object=verify_object)
            playable = _is_browser_playable_url(fresh)
            out["videoUrl"] = fresh if playable else ""
            logger.warning(
                "[course-video-debug] refresh minted verify=%s playable=%s fresh=%s",
                verify_object,
                playable,
                (fresh or "")[:160],
            )
        except Exception as exc:
            # Warning only — exception traces per block blocked the event loop and
            # made GET /hatch/courses/{id} miss the frontend library timeout.
            logger.warning(
                "[course-video-debug] Failed to refresh playback URL for key=%s: %s",
                key,
                exc,
            )
            # Missing S3 object / heal failure → clear URL so learner UI shows Generate
            # instead of MEDIA_ELEMENT_ERROR: Format error on a dead HMAC link.
            out["videoUrl"] = ""
    elif not _is_browser_playable_url(url):
        logger.warning(
            "[course-video-debug] refresh cleared unplayable url with no key url=%s",
            url[:160],
        )
        out["videoUrl"] = ""
    else:
        # Legacy rows may have signed CF/S3 URLs with a trailing &v= cache-bust that
        # invalidates the signature — strip it so already-stored URLs can play.
        out["videoUrl"] = _strip_broken_cache_bust(url)
        logger.warning(
            "[course-video-debug] refresh kept legacy url after cache-bust strip url=%s",
            (out["videoUrl"] or "")[:160],
        )
    return out


def _strip_broken_cache_bust(url: str) -> str:
    """Remove trailing v= cache-bust params that break CloudFront/S3 signatures."""
    if not url or ("Signature=" not in url and "X-Amz-Signature=" not in url):
        return url
    from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

    parts = urlsplit(url)
    pairs = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if k != "v"]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(pairs), parts.fragment))
