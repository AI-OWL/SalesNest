"""HTTP API for the RAG course builder. Mounted at /api/v1."""

from __future__ import annotations

import json
import logging
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from app.features.auth import AuthContext
from app.features.company_dna.deps import require_manager

from . import assign as assign_svc
from . import connectors as connector_svc
from . import service
from .guardrails import closed_book_blocked
from .schemas import (
    ChunkExcerptOut,
    ConnectorImportCreate,
    ConnectorOAuthStartOut,
    ConnectorOut,
    CourseDraftCreate,
    CourseDraftOut,
    CourseDraftUpdate,
    ModuleOut,
    ModuleUpdate,
    PublishAssignCreate,
    PublishAssignOut,
    ReadinessOut,
    SourceOut,
    UrlSourceCreate,
)

logger = logging.getLogger(__name__)
router = APIRouter()


def _uuid(value: str, field: str) -> UUID:
    try:
        return UUID(str(value).strip())
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid {field}") from exc


def _http(exc: Exception) -> HTTPException:
    if isinstance(exc, PermissionError):
        return HTTPException(status_code=403, detail=str(exc))
    message = str(exc)
    if "not found" in message.lower():
        return HTTPException(status_code=404, detail=message)
    return HTTPException(status_code=400, detail=message)


@router.post("/courses/drafts", response_model=CourseDraftOut)
def create_draft(payload: CourseDraftCreate, auth: AuthContext = Depends(require_manager())):
    try:
        return service.create_draft(auth.org_id, auth.user_id, payload)
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.get("/courses/{course_id}/draft", response_model=CourseDraftOut)
def get_draft(course_id: str, auth: AuthContext = Depends(require_manager())):
    try:
        return service.get_draft(auth.org_id, _uuid(course_id, "course_id"))
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.patch("/courses/{course_id}/draft", response_model=CourseDraftOut)
def patch_draft(
    course_id: str,
    payload: CourseDraftUpdate,
    auth: AuthContext = Depends(require_manager()),
):
    try:
        return service.update_draft(auth.org_id, _uuid(course_id, "course_id"), payload)
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.get("/courses/{course_id}/sources", response_model=List[SourceOut])
def list_sources(course_id: str, auth: AuthContext = Depends(require_manager())):
    try:
        return service.list_sources(auth.org_id, _uuid(course_id, "course_id"))
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.post("/sources/upload", response_model=SourceOut)
async def upload_source(
    course_draft_id: str = Form(...),
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_manager()),
):
    content = await file.read()
    try:
        return await run_in_threadpool(
            service.ingest_upload,
            organization_id=auth.org_id,
            course_id=_uuid(course_draft_id, "course_draft_id"),
            filename=file.filename or "upload.txt",
            content=content,
            mime_type=file.content_type,
        )
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.post("/sources/url", response_model=SourceOut)
async def ingest_url(payload: UrlSourceCreate, auth: AuthContext = Depends(require_manager())):
    try:
        return await run_in_threadpool(
            service.ingest_url,
            organization_id=auth.org_id,
            course_id=payload.course_draft_id,
            url=str(payload.url),
            allowed_domains=payload.allowed_domains,
            blocked_domains=payload.blocked_domains,
        )
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.get("/connectors", response_model=List[ConnectorOut])
def list_connectors(auth: AuthContext = Depends(require_manager())):
    try:
        rows = connector_svc.list_connectors(auth.org_id)
        return [
            {
                "provider": row["provider"],
                "status": row["status"],
                "last_synced_at": row["last_synced_at"],
                "live_oauth": row["live_oauth"],
                "message": row["message"],
            }
            for row in rows
        ]
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.post("/connectors/{provider}/oauth/start", response_model=ConnectorOAuthStartOut)
async def start_oauth(provider: str, auth: AuthContext = Depends(require_manager())):
    try:
        return await connector_svc.start_oauth(auth.org_id, auth.user_id, auth.role, provider)
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.post("/connectors/{provider}/disconnect")
def disconnect_connector(provider: str, auth: AuthContext = Depends(require_manager())):
    try:
        return connector_svc.disconnect_connector(auth.org_id, provider)
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.post("/connectors/{provider}/sync")
async def sync_connector(provider: str, auth: AuthContext = Depends(require_manager())):
    try:
        from app.features.integrations.service import IntegrationsService

        if provider in connector_svc.LIVE_OAUTH:
            await IntegrationsService().sync(auth.org_id, auth.user_id, provider)
        connector_svc.list_connectors(auth.org_id)
        return {"provider": provider, "status": "synced"}
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/connectors/{provider}/items")
async def browse_connector(
    provider: str,
    q: str = Query(default=""),
    auth: AuthContext = Depends(require_manager()),
):
    try:
        return {"items": await connector_svc.browse_connector(auth.org_id, provider, q)}
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.post("/connectors/{provider}/import")
async def import_connector(
    provider: str,
    payload: ConnectorImportCreate,
    auth: AuthContext = Depends(require_manager()),
):
    if payload.cancelled:
        return {"imported": [], "cancelled": True}
    imported = []
    try:
        for item in payload.items:
            text_value = await run_in_threadpool(
                connector_svc.load_import_text, auth.org_id, provider, item.model_dump()
            )
            imported.append(
                service.ingest_text_source(
                    organization_id=auth.org_id,
                    course_id=payload.course_draft_id,
                    title=item.title,
                    text_value=text_value or item.title,
                    source_type="connector",
                    provider=provider,
                    external_id=item.external_id,
                )
            )
        return {"imported": imported, "cancelled": False}
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.get("/courses/{course_id}/readiness", response_model=ReadinessOut)
def readiness(course_id: str, auth: AuthContext = Depends(require_manager())):
    try:
        draft = service.get_draft(auth.org_id, _uuid(course_id, "course_id"))
        connectors = connector_svc.list_connectors(auth.org_id)
        blocked = closed_book_blocked(draft["grounding_mode"], draft["indexed_chunk_count"])
        return {
            "course_id": draft["id"],
            "indexed_chunk_count": draft["indexed_chunk_count"],
            "ready_source_count": draft["ready_source_count"],
            "failed_source_count": draft["failed_source_count"],
            "citation_coverage": draft["citation_coverage"],
            "connector_health": [
                {
                    "provider": row["provider"],
                    "status": row["status"],
                    "last_synced_at": row["last_synced_at"],
                    "live_oauth": row["live_oauth"],
                    "message": row["message"],
                }
                for row in connectors
            ],
            "selected_assignees": {},
            "can_generate": not blocked,
            "block_reason": "Closed book needs at least one indexed source." if blocked else None,
        }
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.post("/courses/{course_id}/generate/stream")
async def generate_stream(course_id: str, auth: AuthContext = Depends(require_manager())):
    cid = _uuid(course_id, "course_id")

    async def events():
        import asyncio
        import threading

        queue: asyncio.Queue = asyncio.Queue()
        loop = asyncio.get_running_loop()

        def progress(event: dict) -> None:
            loop.call_soon_threadsafe(queue.put_nowait, event)

        def run() -> None:
            try:
                result = service.generate_course(auth.org_id, cid, progress)
                loop.call_soon_threadsafe(
                    queue.put_nowait,
                    {
                        "type": "course_complete",
                        "status": "complete",
                        "course_id": str(cid),
                        "coverage": result.get("coverage"),
                    },
                )
            except Exception as exc:
                logger.exception("course builder generate failed")
                loop.call_soon_threadsafe(
                    queue.put_nowait,
                    {"type": "error", "status": "error", "message": str(exc)},
                )
            finally:
                loop.call_soon_threadsafe(queue.put_nowait, None)

        yield ": stream-open\n\n"
        worker = threading.Thread(target=run, daemon=True)
        worker.start()
        while True:
            event = await queue.get()
            if event is None:
                break
            yield f"data: {json.dumps(event, default=str)}\n\n"

    return StreamingResponse(
        events(),
        media_type="text/event-stream; charset=utf-8",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


@router.get("/courses/{course_id}/modules", response_model=List[ModuleOut])
def list_modules(course_id: str, auth: AuthContext = Depends(require_manager())):
    try:
        return service.list_modules(auth.org_id, _uuid(course_id, "course_id"))
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.patch("/courses/{course_id}/modules/{module_id}", response_model=ModuleOut)
def patch_module(
    course_id: str,
    module_id: str,
    payload: ModuleUpdate,
    auth: AuthContext = Depends(require_manager()),
):
    try:
        cid = _uuid(course_id, "course_id")
        mid = _uuid(module_id, "module_id")
        if payload.regenerate:
            return service.regenerate_module(auth.org_id, cid, mid, payload.extra_queries)
        data = payload.model_dump(exclude_none=True)
        data.pop("regenerate", None)
        data.pop("extra_queries", None)
        return service.update_module(auth.org_id, cid, mid, data)
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.get("/courses/{course_id}/chunks/{chunk_id}", response_model=ChunkExcerptOut)
def get_chunk(course_id: str, chunk_id: str, auth: AuthContext = Depends(require_manager())):
    try:
        service.get_draft(auth.org_id, _uuid(course_id, "course_id"))
        return service.get_chunk(auth.org_id, _uuid(chunk_id, "chunk_id"))
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.post("/courses/{course_id}/assignments/preview")
def preview_assign(
    course_id: str,
    payload: PublishAssignCreate,
    auth: AuthContext = Depends(require_manager()),
):
    try:
        service.get_draft(auth.org_id, _uuid(course_id, "course_id"))
        return assign_svc.preview_assignment(auth.org_id, payload.team_ids, payload.user_ids)
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc


@router.post("/courses/{course_id}/publish-and-assign", response_model=PublishAssignOut)
def publish_and_assign(
    course_id: str,
    payload: PublishAssignCreate,
    auth: AuthContext = Depends(require_manager()),
):
    try:
        return assign_svc.publish_and_assign(
            organization_id=auth.org_id,
            user_id=auth.user_id,
            course_id=_uuid(course_id, "course_id"),
            team_ids=payload.team_ids,
            user_ids=payload.user_ids,
            due_at=payload.due_at,
            notify_channels=list(payload.notify_channels),
        )
    except (ValueError, PermissionError) as exc:
        raise _http(exc) from exc
