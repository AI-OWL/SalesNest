"""Visual asset service: upload → analysis → approval/generation → attach to lessons."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple
from urllib.parse import urlparse
from uuid import UUID

from starlette.concurrency import run_in_threadpool

from app.core.database import get_db_session
from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_modules import HatchModule
from app.models.hatch_visual_assets import HatchVisualAsset

from . import analysis as va
from .media import (
    MAX_IMAGES,
    MAX_MODEL_BYTES,
    MAX_VIDEOS,
    VisualAssetMedia,
    classify_upload,
    media_type_for,
    new_name,
    validate_bytes,
)
from .providers import available_providers, choose_provider
from .remote import fetch_public_file
from .schemas import (
    AttachResult,
    HotspotOut,
    VisualAssetCreate,
    VisualAssetOut,
    VisualAssetUpdate,
    VisualMediaOut,
)

logger = logging.getLogger(__name__)

SOURCE_TEXT_MAX = 400_000
_ANALYSIS_STALE_AFTER = timedelta(minutes=5)
_BUSY = ("queued", "generating")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _media(asset: HatchVisualAsset, kind: Optional[str] = None) -> List[Dict[str, Any]]:
    rows = [m for m in (asset.media or []) if isinstance(m, dict)]
    return [m for m in rows if kind is None or m.get("kind") == kind]


def to_out(asset: HatchVisualAsset) -> VisualAssetOut:
    return VisualAssetOut(
        id=asset.id,
        kind=asset.kind,
        title=asset.title,
        status=asset.status,
        course_id=asset.course_id,
        media=[VisualMediaOut(**m) for m in _media(asset)],
        analysis=asset.analysis,
        hotspots=[HotspotOut(**h) for h in (asset.hotspots or []) if isinstance(h, dict)],
        generation=dict(asset.generation or {}),
        model_name=asset.model_name,
        model_format=asset.model_format,
        attach_state=asset.attach_state or "none",
        has_source_text=bool((asset.source_text or "").strip()),
        providers=available_providers(),
        created_at=asset.created_at,
        updated_at=asset.updated_at,
    )


class VisualAssetService:
    def __init__(self) -> None:
        self.store = VisualAssetMedia()

    # -- reads -------------------------------------------------------------

    def _get(self, db, org_id: UUID, asset_id: UUID) -> HatchVisualAsset:
        asset = (
            db.query(HatchVisualAsset)
            .filter(HatchVisualAsset.id == asset_id, HatchVisualAsset.organization_id == org_id)
            .first()
        )
        if not asset:
            raise ValueError("Visual asset not found")
        return asset

    def _course(self, db, org_id: UUID, course_id: UUID) -> HatchCourse:
        course = (
            db.query(HatchCourse)
            .filter(HatchCourse.id == course_id, HatchCourse.organization_id == org_id)
            .first()
        )
        if not course:
            raise ValueError("Course not found")
        return course

    def list_assets(
        self, org_id: UUID, *, course_id: Optional[UUID] = None, kind: Optional[str] = None
    ) -> List[VisualAssetOut]:
        with get_db_session() as db:
            q = db.query(HatchVisualAsset).filter(HatchVisualAsset.organization_id == org_id)
            if course_id:
                q = q.filter(HatchVisualAsset.course_id == course_id)
            if kind:
                q = q.filter(HatchVisualAsset.kind == kind)
            return [to_out(a) for a in q.order_by(HatchVisualAsset.created_at.desc()).limit(100)]

    def get_asset(self, org_id: UUID, asset_id: UUID) -> VisualAssetOut:
        with get_db_session() as db:
            return to_out(self._get(db, org_id, asset_id))

    def open_file(
        self, org_id: UUID, asset_id: UUID, name: str
    ) -> Tuple[Optional[Path], str, Optional[bytes]]:
        """Bytes (or local path) for one of this asset's own files. Org-scoped."""
        with get_db_session() as db:
            asset = self._get(db, org_id, asset_id)
            names = {m.get("name") for m in _media(asset)}
            names.add(asset.model_name)
        if not name or name not in names:
            raise ValueError("File not found")
        path = self.store.local_path(org_id, asset_id, name)
        if path is not None:
            return path, media_type_for(name), None
        blob = self.store.read(org_id, asset_id, name)
        if blob is None:
            raise ValueError("File not found")
        return None, media_type_for(name), blob

    # -- writes ------------------------------------------------------------

    def create_asset(
        self, org_id: UUID, user_id: UUID, payload: VisualAssetCreate
    ) -> VisualAssetOut:
        with get_db_session() as db:
            if payload.course_id:
                self._course(db, org_id, payload.course_id)
            asset = HatchVisualAsset(
                organization_id=org_id,
                created_by=user_id,
                course_id=payload.course_id,
                kind=payload.kind,
                title=payload.title.strip(),
                source_text=(payload.source_text or "")[:SOURCE_TEXT_MAX] or None,
                media=[],
                hotspots=[],
                generation={},
                status="draft",
                attach_state="none",
            )
            db.add(asset)
            db.flush()
            return to_out(asset)

    def update_asset(
        self, org_id: UUID, asset_id: UUID, payload: VisualAssetUpdate
    ) -> VisualAssetOut:
        reattach: Optional[UUID] = None
        with get_db_session() as db:
            asset = self._get(db, org_id, asset_id)
            if payload.title is not None:
                asset.title = payload.title.strip()
            if payload.source_text is not None:
                asset.source_text = payload.source_text[:SOURCE_TEXT_MAX] or None
            if payload.hotspots is not None or payload.source_text is not None:
                raw = (
                    [h.model_dump() for h in payload.hotspots]
                    if payload.hotspots is not None
                    else list(asset.hotspots or [])
                )
                asset.hotspots = va.normalize_hotspots(raw, context=asset.source_text or "")
            if asset.course_id and asset.attach_state == "done" and asset.status == "ready":
                reattach = asset.course_id
        if reattach:
            self.attach(org_id, asset_id, reattach)
        return self.get_asset(org_id, asset_id)

    def delete_asset(self, org_id: UUID, asset_id: UUID) -> None:
        with get_db_session() as db:
            asset = self._get(db, org_id, asset_id)
            course_id = asset.course_id
            names = [m.get("name") for m in _media(asset)] + [asset.model_name]
        if course_id:
            self.detach(org_id, asset_id, course_id)
        with get_db_session() as db:
            db.delete(self._get(db, org_id, asset_id))
        for name in names:
            if name:
                self.store.delete(org_id, asset_id, name)

    def add_media(
        self,
        org_id: UUID,
        asset_id: UUID,
        files: Sequence[Tuple[str, Optional[str], bytes]],
    ) -> VisualAssetOut:
        if not files:
            raise ValueError("Choose at least one file.")
        with get_db_session() as db:
            asset = self._get(db, org_id, asset_id)
            if asset.status in _BUSY:
                raise ValueError("Wait for 3D generation to finish before adding files.")
            current = _media(asset)
        prepared: List[Tuple[Dict[str, Any], bytes]] = []
        for filename, content_type, data in files:
            kind, ext, ct = classify_upload(filename, content_type)
            validate_bytes(kind, ext, data, filename)
            name = new_name(ext)
            label = filename.rsplit("/", 1)[-1][:120]
            prepared.append(
                (
                    {
                        "name": name,
                        "kind": kind,
                        "content_type": ct,
                        "bytes": len(data),
                        "label": label,
                    },
                    data,
                )
            )
        new_models = [m for m, _ in prepared if m["kind"] == "model"]
        if len(new_models) > 1:
            raise ValueError("Upload one 3D model at a time.")
        images = sum(1 for m in current if m["kind"] == "image") + sum(
            1 for m, _ in prepared if m["kind"] == "image"
        )
        videos = sum(1 for m in current if m["kind"] == "video") + sum(
            1 for m, _ in prepared if m["kind"] == "video"
        )
        if images > MAX_IMAGES:
            raise ValueError(f"Up to {MAX_IMAGES} photos per asset.")
        if videos > MAX_VIDEOS:
            raise ValueError(f"Up to {MAX_VIDEOS} videos per asset.")
        for meta, data in prepared:
            self.store.save(org_id, asset_id, meta["name"], data)
        replaced: List[str] = []
        with get_db_session() as db:
            asset = self._get(db, org_id, asset_id)
            media = _media(asset)
            if new_models:
                replaced = [m["name"] for m in media if m["kind"] == "model"]
                media = [m for m in media if m["kind"] != "model"]
            asset.media = media + [m for m, _ in prepared]
            if asset.analysis:
                asset.analysis = {**asset.analysis, "stale": True}
            if asset.status in ("analyzed", "ready", "failed"):
                asset.status = "draft"
            out = to_out(asset)
        for name in replaced:
            self.store.delete(org_id, asset_id, name)
        return out

    def _set_source(self, org_id: UUID, asset_id: UUID, source: Dict[str, Any]) -> None:
        with get_db_session() as db:
            asset = self._get(db, org_id, asset_id)
            asset.generation = {**dict(asset.generation or {}), "source": source}

    async def import_model_url(self, org_id: UUID, asset_id: UUID, url: str) -> VisualAssetOut:
        """Pull a GLB / .splat from a public link (your CDN, a model library) into the asset."""
        await run_in_threadpool(self.get_asset, org_id, asset_id)
        data = await run_in_threadpool(fetch_public_file, url, max_bytes=MAX_MODEL_BYTES)
        if va.glb_ok(data):
            ext = "glb"
        elif urlparse(url).path.lower().endswith(".splat"):
            ext = "splat"
        else:
            raise ValueError("That link isn't a .glb or .splat model file.")
        base = (urlparse(url).path.rsplit("/", 1)[-1] or "model").rsplit(".", 1)[0][:80]
        await run_in_threadpool(self.add_media, org_id, asset_id, [(f"{base}.{ext}", "", data)])
        await run_in_threadpool(
            self._set_source, org_id, asset_id, {"type": "link", "url": url[:500]}
        )
        return await run_in_threadpool(self.get_asset, org_id, asset_id)

    def remove_media(self, org_id: UUID, asset_id: UUID, name: str) -> VisualAssetOut:
        with get_db_session() as db:
            asset = self._get(db, org_id, asset_id)
            if asset.status in _BUSY:
                raise ValueError("Wait for 3D generation to finish before removing files.")
            media = _media(asset)
            if not any(m["name"] == name for m in media):
                raise ValueError("File not found")
            asset.media = [m for m in media if m["name"] != name]
            if asset.analysis:
                asset.analysis = {**asset.analysis, "stale": True}
            out = to_out(asset)
        self.store.delete(org_id, asset_id, name)
        return out

    def link_course(
        self, org_id: UUID, asset_id: UUID, course_id: UUID, *, auto_attach: bool
    ) -> VisualAssetOut:
        with get_db_session() as db:
            self._course(db, org_id, course_id)
            asset = self._get(db, org_id, asset_id)
            asset.course_id = course_id
            asset.attach_state = "pending" if auto_attach else "none"
            return to_out(asset)

    # -- analysis ----------------------------------------------------------

    def _begin_analysis(self, org_id: UUID, asset_id: UUID) -> Dict[str, Any]:
        with get_db_session() as db:
            asset = self._get(db, org_id, asset_id)
            if asset.status in _BUSY:
                raise ValueError("3D generation is running; analyze again when it finishes.")
            updated = asset.updated_at
            if updated is not None and updated.tzinfo is None:
                updated = updated.replace(tzinfo=timezone.utc)
            if (
                asset.status == "analyzing"
                and updated is not None
                and _now() - updated < _ANALYSIS_STALE_AFTER
            ):
                raise ValueError("Analysis is already running.")
            asset.status = "analyzing"
            if not (asset.source_text or "").strip() and asset.course_id:
                # No pasted material: ground on the course's own (document-generated) lessons.
                text = "\n\n".join(
                    va.lesson_text(b.content)
                    for b in self._course_blocks(db, asset.course_id, None)
                    if va.is_lesson_block(b.block_type) and isinstance(b.content, dict)
                )
                asset.source_text = text[:SOURCE_TEXT_MAX] or None
            return {
                "title": asset.title,
                "kind": asset.kind,
                "source_text": asset.source_text or "",
                "media": _media(asset),
                "hotspots": list(asset.hotspots or []),
            }

    def _finish_analysis(
        self,
        org_id: UUID,
        asset_id: UUID,
        *,
        status: str,
        analysis_: Dict[str, Any],
        hotspots: Optional[List[Dict[str, Any]]] = None,
        model: Optional[Tuple[str, str]] = None,
    ) -> VisualAssetOut:
        with get_db_session() as db:
            asset = self._get(db, org_id, asset_id)
            asset.analysis = analysis_
            asset.status = status
            if hotspots is not None:
                asset.hotspots = hotspots
            if model:
                asset.model_name, asset.model_format = model
            return to_out(asset)

    async def analyze(self, org_id: UUID, asset_id: UUID) -> VisualAssetOut:
        snap = await run_in_threadpool(self._begin_analysis, org_id, asset_id)
        try:
            return await self._analyze(org_id, asset_id, snap)
        except Exception:
            await run_in_threadpool(
                self._finish_analysis,
                org_id,
                asset_id,
                status="draft",
                analysis_={"error": "Analysis failed. Try again in a moment."},
            )
            raise

    async def _analyze(self, org_id: UUID, asset_id: UUID, snap: Dict[str, Any]) -> VisualAssetOut:
        from .vision import MAX_VISION_IMAGES, analyze_upload

        media = snap["media"]
        images = [m for m in media if m["kind"] == "image"]
        videos = [m for m in media if m["kind"] == "video"]
        models = [m for m in media if m["kind"] == "model"]
        stamp = {"analyzed_at": _now().isoformat(), "providers": available_providers()}

        image_bytes: List[bytes] = []
        for m in images[:MAX_VISION_IMAGES]:
            blob = await run_in_threadpool(self.store.read, org_id, asset_id, m["name"])
            if blob:
                image_bytes.append(blob)

        vision_error = ""
        try:
            report = await analyze_upload(
                title=snap["title"],
                kind=snap["kind"],
                source_text=snap["source_text"],
                images=image_bytes,
            )
        except Exception:
            logger.exception("visual asset vision analysis failed asset=%s", asset_id)
            vision_error = (
                "Vision analysis was unavailable; coverage is estimated from file counts."
            )
            report = {
                "is_product_related": bool(images or videos or models),
                "subject": snap["title"],
                "subject_category": "other",
                "views": [
                    {"index": i, "angle": "unknown", "quality": 0.6, "subject_visible": True}
                    for i in range(len(image_bytes))
                ],
                "hotspots": [],
                "reasoning": "",
            }

        views = va.normalize_views(report.get("views"))
        for v, m in zip(views, images):
            v["name"] = m["name"]
        coverage = va.coverage_report(
            views,
            image_count=len(images),
            video_count=len(videos),
            kind=snap["kind"],
            is_product_related=bool(report.get("is_product_related")),
            has_uploaded_model=bool(models),
        )
        pipeline = coverage.get("recommended_pipeline")
        provider = choose_provider(pipeline) if pipeline else None
        analysis_ = {
            **stamp,
            **coverage,
            "is_product_related": bool(report.get("is_product_related")),
            "subject": str(report.get("subject") or "")[:120],
            "subject_category": str(report.get("subject_category") or "")[:40],
            "reasoning": str(report.get("reasoning") or "")[:600],
            "views": views,
            "provider": provider,
            "generation_possible": bool(models) or bool(provider and coverage["use_3d"]),
            "labeled_images_possible": bool(images),
            "vision_error": vision_error,
        }
        suggested = va.normalize_hotspots(report.get("hotspots"), context=snap["source_text"])
        existing = va.normalize_hotspots(snap["hotspots"], context=snap["source_text"])
        return await run_in_threadpool(
            self._finish_analysis,
            org_id,
            asset_id,
            status="analyzed",
            analysis_=analysis_,
            hotspots=va.merge_hotspots(existing, suggested),
        )

    # -- approval / generation --------------------------------------------

    def approve(
        self, org_id: UUID, asset_id: UUID, *, mode: str, allow_rough_preview: bool = False
    ) -> VisualAssetOut:
        with get_db_session() as db:
            asset = self._get(db, org_id, asset_id)
            if asset.status in _BUSY:
                raise ValueError("Generation is already running.")
            a = dict(asset.analysis or {})
            models = _media(asset, "model")
            images = _media(asset, "image")
            if models:
                m = models[0]
                asset.model_name = m["name"]
                asset.model_format = m["name"].rsplit(".", 1)[-1]
                asset.generation = {"provider": "upload", "finished_at": _now().isoformat()}
                asset.status = "ready"
                return to_out(asset)
            if mode == "images":
                if not images:
                    raise ValueError("Upload photos first.")
                asset.model_name = None
                asset.model_format = "images"
                asset.generation = {"provider": "labeled_images", "finished_at": _now().isoformat()}
                asset.status = "ready"
                return to_out(asset)
            if not a or a.get("stale"):
                raise ValueError("Run the analysis on the current files first.")
            viability = a.get("viability")
            if not (
                viability in va.VIABILITY_3D
                or (viability == "single_image_preview" and allow_rough_preview)
            ):
                raise ValueError(
                    "There isn't enough coverage for a 3D model yet. "
                    + (a.get("recommendation") or "Add more photos.")
                )
            pipeline = a.get("recommended_pipeline") or "trellis2"
            provider = choose_provider(pipeline)
            if not provider:
                raise ValueError(
                    "No 3D generator is configured for this capture. Use labeled photos, "
                    "or upload a GLB/.splat you made with Polycam, Luma, or Nerfstudio."
                )
            asset.generation = {
                "provider": provider,
                "pipeline": pipeline,
                "external_id": None,
                "progress": 0,
                "attempts": 0,
                "queued_at": _now().isoformat(),
                "error": None,
                "views": va.pick_views(a.get("views") or [], 12),
            }
            asset.status = "queued"
            return to_out(asset)

    # -- lesson attachment -------------------------------------------------

    def _course_blocks(
        self, db, course_id: UUID, module_id: Optional[UUID]
    ) -> List[HatchModuleContentBlock]:
        q = (
            db.query(HatchModuleContentBlock)
            .join(HatchModule, HatchModule.id == HatchModuleContentBlock.module_id)
            .filter(HatchModule.course_id == course_id)
        )
        if module_id:
            q = q.filter(HatchModule.id == module_id)
        return q.all()

    def attach(
        self, org_id: UUID, asset_id: UUID, course_id: UUID, module_id: Optional[UUID] = None
    ) -> AttachResult:
        result = AttachResult()
        with get_db_session() as db:
            self._course(db, org_id, course_id)
            asset = self._get(db, org_id, asset_id)
            if asset.status != "ready":
                raise ValueError("Finish analysis/approval before attaching this asset.")
            aid = str(asset.id)
            hotspots = list(asset.hotspots or [])
            subject = va.asset_terms(asset.title, asset.analysis)
            images = [m["name"] for m in _media(asset, "image")]
            for b in self._course_blocks(db, course_id, module_id):
                if not va.is_lesson_block(b.block_type) or not isinstance(b.content, dict):
                    continue
                chosen = va.select_hotspots_for_lesson(
                    hotspots, va.lesson_text(b.content), subject_terms=subject
                )
                if chosen is None:
                    if va.core_visual_asset_id(b.content) == aid:
                        b.content = va.with_core_visual(b.content, None)
                    result.lessons_skipped += 1
                    continue
                b.content = va.with_core_visual(
                    b.content,
                    va.build_visual(
                        asset_id=aid,
                        title=asset.title,
                        model_format=asset.model_format or "images",
                        hotspots=chosen,
                        image_names=images,
                        model_name=asset.model_name,
                    ),
                )
                result.lessons_updated += 1
            asset.course_id = course_id
            asset.attach_state = "done"
        return result

    def detach(self, org_id: UUID, asset_id: UUID, course_id: UUID) -> AttachResult:
        result = AttachResult()
        aid = str(asset_id)
        with get_db_session() as db:
            self._course(db, org_id, course_id)
            asset = self._get(db, org_id, asset_id)
            for b in self._course_blocks(db, course_id, None):
                if not isinstance(b.content, dict):
                    continue
                if va.is_lesson_block(b.block_type) and va.core_visual_asset_id(b.content) == aid:
                    b.content = va.with_core_visual(b.content, None)
                    result.lessons_updated += 1
            asset.attach_state = "none"
        return result
