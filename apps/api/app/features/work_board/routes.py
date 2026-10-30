"""Work Board routes — org-wide for admins, "my work" for reps."""

from __future__ import annotations

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query

from app.features.auth import AuthContext, require_org

from .schemas import (
    WorkBoardAssigneeAdd,
    WorkBoardItemCreate,
    WorkBoardItemListResponse,
    WorkBoardItemOut,
    WorkBoardItemUpdate,
    WorkBoardSummaryOut,
)
from .service import WorkBoardService

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/items", response_model=WorkBoardItemListResponse)
def list_items(
    status: Optional[str] = Query(default=None),
    mine: bool = Query(default=False),
    auth: AuthContext = Depends(require_org()),
):
    service = WorkBoardService()
    items = service.list_items(auth.org_id, auth.user_id, auth.role, status=status, mine=mine)
    return WorkBoardItemListResponse(items=items)


@router.get("/summary", response_model=WorkBoardSummaryOut)
def get_summary(auth: AuthContext = Depends(require_org())):
    service = WorkBoardService()
    return service.get_summary(auth.org_id, auth.user_id, auth.role)


@router.post("/items", response_model=WorkBoardItemOut)
def create_item(
    payload: WorkBoardItemCreate,
    auth: AuthContext = Depends(require_org()),
):
    service = WorkBoardService()
    try:
        return service.create_manual_item(auth.org_id, auth.user_id, auth.role, payload)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.patch("/items/{item_id}", response_model=WorkBoardItemOut)
def update_item(
    item_id: UUID,
    payload: WorkBoardItemUpdate,
    auth: AuthContext = Depends(require_org()),
):
    service = WorkBoardService()
    try:
        return service.update_item(auth.org_id, auth.user_id, auth.role, item_id, payload)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e


@router.delete("/items/{item_id}")
def delete_item(item_id: UUID, auth: AuthContext = Depends(require_org())):
    service = WorkBoardService()
    try:
        service.delete_item(auth.org_id, auth.user_id, auth.role, item_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    return {"ok": True}


@router.post("/items/{item_id}/assignees", response_model=WorkBoardItemOut)
def add_assignee(
    item_id: UUID,
    payload: WorkBoardAssigneeAdd,
    auth: AuthContext = Depends(require_org()),
):
    service = WorkBoardService()
    try:
        return service.add_assignee(
            auth.org_id, auth.user_id, auth.role, item_id, payload.profile_id
        )
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e


@router.delete("/items/{item_id}/assignees/{profile_id}", response_model=WorkBoardItemOut)
def remove_assignee(
    item_id: UUID,
    profile_id: UUID,
    auth: AuthContext = Depends(require_org()),
):
    service = WorkBoardService()
    try:
        return service.remove_assignee(auth.org_id, auth.user_id, auth.role, item_id, profile_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
