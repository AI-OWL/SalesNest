"""
Company Information API that outlives onboarding (mounted at /api/company-information).

Authenticated and org-scoped: organization_id always comes from the auth context.
"""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.database import get_db_session
from app.features.auth import AuthContext, get_auth_context
from app.features.company_dna.deps import require_manager

from . import company_information_service as svc
from .schemas import (
    CompanyFieldCatalogResponse,
    ConflictItem,
    ConflictListResponse,
    FieldFlagListResponse,
    FlagOutdatedRequest,
    FlagOutdatedResponse,
    OrgCompanyHealthResponse,
    ResolveConflictRequest,
    ResolveFlagsRequest,
    ResolveFlagsResponse,
)

router = APIRouter()


def _org_id(auth: AuthContext) -> str:
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    return str(auth.org_id)


def _conflict_id(raw: str) -> str:
    try:
        return str(UUID(raw))
    except ValueError:
        raise HTTPException(status_code=404, detail="Conflict not found")


@router.get("/conflicts", response_model=ConflictListResponse)
def list_conflicts(auth: AuthContext = Depends(require_manager())) -> ConflictListResponse:
    with get_db_session() as db:
        return svc.list_conflicts(db, _org_id(auth))


@router.post("/conflicts/defer-all", response_model=ConflictListResponse)
def defer_all_conflicts(auth: AuthContext = Depends(require_manager())) -> ConflictListResponse:
    with get_db_session() as db:
        return svc.defer_conflicts(db, _org_id(auth), str(auth.user_id))


@router.post("/conflicts/{conflict_id}/resolve", response_model=ConflictItem)
def resolve_conflict(
    conflict_id: str,
    body: ResolveConflictRequest,
    auth: AuthContext = Depends(require_manager()),
) -> ConflictItem:
    cid = _conflict_id(conflict_id)
    try:
        with get_db_session() as db:
            return svc.resolve_conflict(db, _org_id(auth), str(auth.user_id), cid, body)
    except svc.NotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except svc.InvalidRequest as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.get("/fields", response_model=CompanyFieldCatalogResponse)
def field_catalog(auth: AuthContext = Depends(get_auth_context)) -> CompanyFieldCatalogResponse:
    """Field keys and labels so any member can pick what to flag."""
    _org_id(auth)
    return svc.field_catalog()


@router.post("/fields/{field_key}/flag-outdated", response_model=FlagOutdatedResponse)
def flag_field_outdated(
    field_key: str,
    body: FlagOutdatedRequest,
    auth: AuthContext = Depends(get_auth_context),
) -> FlagOutdatedResponse:
    """Any member of the org (rep or admin) can flag; only admins resolve."""
    org_id = _org_id(auth)
    full_name = getattr(auth.profile, "full_name", None)
    try:
        with get_db_session() as db:
            return svc.flag_field_outdated(
                db, org_id, str(auth.user_id), full_name, field_key, body
            )
    except svc.NotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except svc.InvalidRequest as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@router.get("/fields/health", response_model=OrgCompanyHealthResponse)
def field_health(auth: AuthContext = Depends(require_manager())) -> OrgCompanyHealthResponse:
    with get_db_session() as db:
        return svc.org_company_health(db, _org_id(auth))


@router.get("/fields/flags", response_model=FieldFlagListResponse)
def field_flags(
    field_key: Optional[str] = Query(None, max_length=128),
    auth: AuthContext = Depends(require_manager()),
) -> FieldFlagListResponse:
    try:
        with get_db_session() as db:
            return svc.list_field_flags(db, _org_id(auth), field_key)
    except svc.NotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/fields/{field_key}/flags/resolve", response_model=ResolveFlagsResponse)
def resolve_field_flags(
    field_key: str,
    body: ResolveFlagsRequest,
    auth: AuthContext = Depends(require_manager()),
) -> ResolveFlagsResponse:
    try:
        with get_db_session() as db:
            return svc.resolve_field_flags(db, _org_id(auth), str(auth.user_id), field_key, body)
    except svc.NotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/conflicts/{conflict_id}/defer", response_model=ConflictListResponse)
def defer_conflict(
    conflict_id: str, auth: AuthContext = Depends(require_manager())
) -> ConflictListResponse:
    cid = _conflict_id(conflict_id)
    try:
        with get_db_session() as db:
            return svc.defer_conflicts(db, _org_id(auth), str(auth.user_id), cid)
    except svc.NotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc))
