"""Background work for visual assets (called by the advisory-lock scheduler).

1. Generation queue: queued → submit to provider → generating → poll → store output → ready.
2. Auto-attach: linked assets (attach_state=pending) attach once the course's lessons exist
   and no library generation job is still writing them.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List
from uuid import UUID

from app.core.config import settings
from app.core.database import get_db_session
from app.models.hatch_library_course_generation_job import HatchLibraryCourseGenerationJob
from app.models.hatch_visual_assets import HatchVisualAsset

from . import providers
from .analysis import glb_ok, splat_ok
from .media import VisualAssetMedia, new_name

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 2
_BATCH = 5


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _parse(ts: Any) -> datetime | None:
    try:
        dt = datetime.fromisoformat(str(ts))
    except (TypeError, ValueError):
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _patch(asset_id: UUID, *, status: str | None = None, **gen: Any) -> None:
    with get_db_session() as db:
        asset = db.query(HatchVisualAsset).filter(HatchVisualAsset.id == asset_id).first()
        if not asset:
            return
        asset.generation = {**(asset.generation or {}), **gen}
        if status:
            asset.status = status


def _inputs(asset: Dict[str, Any], store: VisualAssetMedia) -> List[providers.InputFile]:
    media = [m for m in asset["media"] if isinstance(m, dict)]
    images = [m for m in media if m.get("kind") == "image"]
    videos = [m for m in media if m.get("kind") == "video"]
    picked = asset["generation"].get("views") or list(range(len(images)))
    chosen = [images[i] for i in picked if isinstance(i, int) and 0 <= i < len(images)]
    if asset["generation"].get("pipeline") == "splatfacto":
        chosen = videos[:1] + images
    out: List[providers.InputFile] = []
    for m in chosen:
        data = store.read(asset["org_id"], asset["id"], m["name"])
        if data:
            out.append(providers.InputFile(m["name"], m["content_type"], data))
    return out


def _fail_or_retry(asset_id: UUID, gen: Dict[str, Any], error: str) -> None:
    attempts = int(gen.get("attempts") or 0) + 1
    if attempts < MAX_ATTEMPTS:
        logger.warning("visual asset %s attempt %s failed: %s; retrying", asset_id, attempts, error)
        _patch(asset_id, status="queued", attempts=attempts, external_id=None, error=error)
    else:
        logger.error("visual asset %s generation failed: %s", asset_id, error)
        _patch(
            asset_id,
            status="failed",
            attempts=attempts,
            error=error[:500],
            finished_at=_now().isoformat(),
        )


def _store_output(asset: Dict[str, Any], result: providers.PollResult) -> None:
    fmt = "splat" if result.output_format in ("splat", "ksplat") else "glb"
    data = result.output or b""
    if (fmt == "glb" and not glb_ok(data)) or (fmt == "splat" and not splat_ok(data)):
        raise ValueError(f"Provider returned an unreadable {fmt} file")
    name = new_name(fmt)
    VisualAssetMedia().save(asset["org_id"], asset["id"], name, data)
    with get_db_session() as db:
        row = db.query(HatchVisualAsset).filter(HatchVisualAsset.id == asset["id"]).first()
        if not row:
            return
        row.model_name = name
        row.model_format = fmt
        row.status = "ready"
        row.generation = {
            **(row.generation or {}),
            "progress": 100,
            "error": None,
            "finished_at": _now().isoformat(),
            "output_bytes": len(data),
        }


def process_generation_queue() -> None:
    with get_db_session() as db:
        rows = (
            db.query(HatchVisualAsset)
            .filter(HatchVisualAsset.status.in_(("queued", "generating")))
            .order_by(HatchVisualAsset.updated_at)
            .limit(_BATCH)
            .all()
        )
        work = [
            {
                "id": r.id,
                "org_id": r.organization_id,
                "status": r.status,
                "media": list(r.media or []),
                "generation": dict(r.generation or {}),
            }
            for r in rows
        ]
    store = VisualAssetMedia()
    timeout = timedelta(minutes=settings.VISUAL_3D_JOB_TIMEOUT_MINUTES)
    for asset in work:
        gen = asset["generation"]
        provider = gen.get("provider") or ""
        try:
            if asset["status"] == "queued":
                inputs = _inputs(asset, store)
                job_id = providers.submit(
                    provider,
                    asset_id=str(asset["id"]),
                    pipeline=gen.get("pipeline") or "trellis2",
                    inputs=inputs,
                )
                calls = list(gen.get("provider_calls") or []) + [
                    {"provider": provider, "job_id": job_id, "at": _now().isoformat()}
                ]
                _patch(
                    asset["id"],
                    status="generating",
                    external_id=job_id,
                    started_at=_now().isoformat(),
                    progress=0,
                    provider_calls=calls,
                )
                logger.info("visual asset %s submitted to %s job=%s", asset["id"], provider, job_id)
                continue
            started = _parse(gen.get("started_at"))
            if started and _now() - started > timeout:
                _fail_or_retry(asset["id"], gen, "Generation timed out")
                continue
            result = providers.poll(provider, str(gen.get("external_id") or ""))
            if result.status == "succeeded":
                _store_output(asset, result)
                logger.info("visual asset %s ready", asset["id"])
            elif result.status == "failed":
                _fail_or_retry(asset["id"], gen, result.error or "Generation failed")
            elif result.progress != gen.get("progress"):
                _patch(asset["id"], progress=max(0, min(99, result.progress)))
        except Exception as exc:
            logger.exception("visual asset %s job step failed", asset["id"])
            _fail_or_retry(asset["id"], gen, str(exc)[:300] or type(exc).__name__)


def process_pending_attachments() -> None:
    from .service import VisualAssetService

    with get_db_session() as db:
        rows = (
            db.query(HatchVisualAsset)
            .filter(
                HatchVisualAsset.attach_state == "pending",
                HatchVisualAsset.status == "ready",
                HatchVisualAsset.course_id.isnot(None),
            )
            .limit(_BATCH)
            .all()
        )
        candidates = [(r.id, r.organization_id, r.course_id) for r in rows]
        busy_courses = (
            {
                cid
                for (cid,) in db.query(HatchLibraryCourseGenerationJob.course_id)
                .filter(
                    HatchLibraryCourseGenerationJob.course_id.in_([c for _a, _o, c in candidates]),
                    HatchLibraryCourseGenerationJob.status.in_(("queued", "running")),
                )
                .all()
            }
            if candidates
            else set()
        )
    service = VisualAssetService()
    for asset_id, org_id, course_id in candidates:
        if course_id in busy_courses:
            continue
        try:
            res = service.attach(org_id, asset_id, course_id)
            logger.info(
                "visual asset %s auto-attached course=%s lessons=%s practice=%s",
                asset_id,
                course_id,
                res.lessons_updated,
                res.practice_blocks_updated,
            )
        except Exception:
            logger.exception("visual asset %s auto-attach failed", asset_id)
