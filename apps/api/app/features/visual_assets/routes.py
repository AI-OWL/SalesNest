"""Visual asset routes: admin upload/analysis/approval/attach; org members read files."""

from __future__ import annotations

import logging
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, Response
from starlette.concurrency import run_in_threadpool

from app.features.auth import AuthContext, require_admin, require_org

from .schemas import (
    ApproveRequest,
    AttachRequest,
    AttachResult,
    ImportUrlRequest,
    LinkCourseRequest,
    VisualAssetCreate,
    VisualAssetListResponse,
    VisualAssetOut,
    VisualAssetUpdate,
)
from .service import VisualAssetService

logger = logging.getLogger(__name__)

router = APIRouter()
_MAX_FILES_PER_REQUEST = 24
_PRIVATE_CACHE = {"Cache-Control": "private, max-age=3600"}


def _err(e: Exception) -> HTTPException:
    msg = str(e)
    if isinstance(e, PermissionError):
        return HTTPException(status_code=403, detail=msg)
    if "not found" in msg.lower():
        return HTTPException(status_code=404, detail=msg)
    return HTTPException(status_code=400, detail=msg)


@router.get("", response_model=VisualAssetListResponse)
def list_assets(
    course_id: Optional[UUID] = Query(default=None),
    kind: Optional[str] = Query(default=None),
    auth: AuthContext = Depends(require_admin()),
):
    return VisualAssetListResponse(
        assets=VisualAssetService().list_assets(auth.org_id, course_id=course_id, kind=kind)
    )


@router.post("", response_model=VisualAssetOut)
def create_asset(payload: VisualAssetCreate, auth: AuthContext = Depends(require_admin())):
    try:
        return VisualAssetService().create_asset(auth.org_id, auth.user_id, payload)
    except ValueError as e:
        raise _err(e) from e


@router.get("/{asset_id}", response_model=VisualAssetOut)
def get_asset(asset_id: UUID, auth: AuthContext = Depends(require_admin())):
    try:
        return VisualAssetService().get_asset(auth.org_id, asset_id)
    except ValueError as e:
        raise _err(e) from e


@router.patch("/{asset_id}", response_model=VisualAssetOut)
def update_asset(
    asset_id: UUID, payload: VisualAssetUpdate, auth: AuthContext = Depends(require_admin())
):
    try:
        return VisualAssetService().update_asset(auth.org_id, asset_id, payload)
    except ValueError as e:
        raise _err(e) from e


@router.delete("/{asset_id}")
def delete_asset(asset_id: UUID, auth: AuthContext = Depends(require_admin())):
    try:
        VisualAssetService().delete_asset(auth.org_id, asset_id)
    except ValueError as e:
        raise _err(e) from e
    return {"ok": True}


@router.post("/{asset_id}/media", response_model=VisualAssetOut)
async def upload_media(
    asset_id: UUID,
    files: List[UploadFile] = File(...),
    auth: AuthContext = Depends(require_admin()),
):
    if len(files) > _MAX_FILES_PER_REQUEST:
        raise HTTPException(
            status_code=400, detail=f"Upload up to {_MAX_FILES_PER_REQUEST} files at a time."
        )
    payload = [(f.filename or "upload", f.content_type, await f.read()) for f in files]
    try:
        return await run_in_threadpool(
            VisualAssetService().add_media, auth.org_id, asset_id, payload
        )
    except ValueError as e:
        raise _err(e) from e


@router.post("/{asset_id}/import-url", response_model=VisualAssetOut)
async def import_url(
    asset_id: UUID, payload: ImportUrlRequest, auth: AuthContext = Depends(require_admin())
):
    try:
        return await VisualAssetService().import_model_url(auth.org_id, asset_id, payload.url)
    except ValueError as e:
        raise _err(e) from e
    except Exception as e:
        logger.exception("visual asset url import failed asset=%s", asset_id)
        raise HTTPException(
            status_code=502, detail="Couldn't download that link. Check it opens a .glb file."
        ) from e


@router.delete("/{asset_id}/media/{name}", response_model=VisualAssetOut)
def remove_media(asset_id: UUID, name: str, auth: AuthContext = Depends(require_admin())):
    try:
        return VisualAssetService().remove_media(auth.org_id, asset_id, name)
    except ValueError as e:
        raise _err(e) from e


@router.post("/{asset_id}/analyze", response_model=VisualAssetOut)
async def analyze_asset(asset_id: UUID, auth: AuthContext = Depends(require_admin())):
    try:
        return await VisualAssetService().analyze(auth.org_id, asset_id)
    except ValueError as e:
        raise _err(e) from e
    except Exception as e:
        logger.exception("visual asset analysis failed asset=%s", asset_id)
        raise HTTPException(
            status_code=502, detail="Analysis failed. Try again in a moment."
        ) from e


@router.post("/{asset_id}/approve", response_model=VisualAssetOut)
def approve_asset(
    asset_id: UUID, payload: ApproveRequest, auth: AuthContext = Depends(require_admin())
):
    try:
        return VisualAssetService().approve(
            auth.org_id,
            asset_id,
            mode=payload.mode,
            allow_rough_preview=payload.allow_rough_preview,
        )
    except ValueError as e:
        raise _err(e) from e


@router.post("/{asset_id}/link", response_model=VisualAssetOut)
def link_course(
    asset_id: UUID, payload: LinkCourseRequest, auth: AuthContext = Depends(require_admin())
):
    try:
        return VisualAssetService().link_course(
            auth.org_id, asset_id, payload.course_id, auto_attach=payload.auto_attach
        )
    except ValueError as e:
        raise _err(e) from e


@router.post("/{asset_id}/attach", response_model=AttachResult)
def attach_asset(
    asset_id: UUID, payload: AttachRequest, auth: AuthContext = Depends(require_admin())
):
    try:
        return VisualAssetService().attach(
            auth.org_id, asset_id, payload.course_id, payload.module_id
        )
    except ValueError as e:
        raise _err(e) from e


@router.post("/{asset_id}/detach", response_model=AttachResult)
def detach_asset(
    asset_id: UUID, payload: AttachRequest, auth: AuthContext = Depends(require_admin())
):
    try:
        return VisualAssetService().detach(auth.org_id, asset_id, payload.course_id)
    except ValueError as e:
        raise _err(e) from e


@router.get("/{asset_id}/files/{name}")
def read_file(asset_id: UUID, name: str, auth: AuthContext = Depends(require_org())):
    """Model / photo bytes for the lesson player (org members)."""
    try:
        path, media_type, blob = VisualAssetService().open_file(auth.org_id, asset_id, name)
    except ValueError as e:
        raise _err(e) from e
    if path is not None:
        return FileResponse(path, media_type=media_type, headers=_PRIVATE_CACHE)
    return Response(content=blob, media_type=media_type, headers=_PRIVATE_CACHE)
