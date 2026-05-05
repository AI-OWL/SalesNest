"""REST API for SalesNest Company DNA (workspace-scoped)."""

from __future__ import annotations

import logging
from typing import Any, List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from app.features.auth import AuthContext, require_minimum_role_ctx
from app.features.auth.rbac import UserRole
from app.features.company_dna.schemas import (
    AddTextBody,
    AnalyzeFileResponse,
    CompanyDnaPatch,
    CompanyDnaWire,
    ModuleSuggestion,
    RegenerateJobResponse,
    SectionUpdateBody,
)
from app.features.company_dna.service import _REGEN_JOBS, CompanyDnaSalesnestService

logger = logging.getLogger(__name__)

router = APIRouter()
_service = CompanyDnaSalesnestService()


def _require_manager():
    return require_minimum_role_ctx(UserRole.MANAGER)


@router.get("", response_model=CompanyDnaWire)
async def get_company_dna(auth: AuthContext = Depends(_require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    return await run_in_threadpool(_service.get_or_create, auth.org_id)


@router.patch("", response_model=CompanyDnaWire)
async def patch_company_dna(
    body: CompanyDnaPatch,
    auth: AuthContext = Depends(_require_manager()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    return await run_in_threadpool(_service.patch, auth.org_id, body)


@router.post("/regenerate", response_model=RegenerateJobResponse)
async def regenerate_company_dna(auth: AuthContext = Depends(_require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    job_id = await run_in_threadpool(_service.start_regenerate_job, auth.org_id)
    return RegenerateJobResponse(job_id=job_id)


@router.post("/analyze-file", response_model=AnalyzeFileResponse)
async def analyze_file(
    file: UploadFile = File(...),
    auth: AuthContext = Depends(_require_manager()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty file")
    name = file.filename or "upload.bin"
    ct = file.content_type or "application/octet-stream"

    def _run():
        return _service.analyze_file(auth.org_id, name, raw, ct)

    wire, sections, n_new = await run_in_threadpool(_run)
    return AnalyzeFileResponse(
        company_dna=wire,
        extracted_sections=sections,
        new_objections_found=n_new,
    )


@router.post("/add-text", response_model=CompanyDnaWire)
async def add_text(body: AddTextBody, auth: AuthContext = Depends(_require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    return await run_in_threadpool(_service.add_text, auth.org_id, body.text, body.label)


@router.get("/module-suggestions", response_model=List[ModuleSuggestion])
async def module_suggestions(auth: AuthContext = Depends(_require_manager())):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    raw = await run_in_threadpool(_service.module_suggestions, auth.org_id)
    return [ModuleSuggestion.model_validate(x) for x in raw]


@router.post("/section/{section_key}", response_model=CompanyDnaWire)
async def update_section(
    section_key: str,
    body: SectionUpdateBody,
    auth: AuthContext = Depends(_require_manager()),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="No organization")
    try:
        return await run_in_threadpool(
            _service.update_section, auth.org_id, section_key, body.content
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/jobs/{job_id}")
async def regenerate_job_status(job_id: str, auth: AuthContext = Depends(_require_manager())):
    job = _REGEN_JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if not auth.org_id or str(auth.org_id) != job.get("organization_id"):
        raise HTTPException(status_code=403, detail="Not allowed")
    return await run_in_threadpool(_service.tick_regenerate_job, job_id)
