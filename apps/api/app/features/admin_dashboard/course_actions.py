"""
Course graph actions — single-click endpoints to resume paused execution graphs.
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from app.core.database import get_db_session
from app.features.auth import AuthContext, require_admin
from app.features.hatch_admin.dna_module_generation_sqs import (
    enqueue_dna_module_generation_message,
    sqs_dna_generation_enabled,
)
from app.models import HatchModuleGenerationJob

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("/courses/{job_id}/resume")
async def resume_paused_course_graph(
    job_id: UUID,
    auth: AuthContext = Depends(require_admin()),
):
    """
    Re-enqueue a failed or stalled DNA → Hatch module generation job.
    """
    if not sqs_dna_generation_enabled():
        raise HTTPException(
            status_code=503,
            detail="DNA module generation queue is not configured",
        )

    with get_db_session() as db:
        job = (
            db.query(HatchModuleGenerationJob)
            .filter(
                HatchModuleGenerationJob.id == job_id,
                HatchModuleGenerationJob.organization_id == auth.org_id,
            )
            .first()
        )
        if not job:
            raise HTTPException(status_code=404, detail="Job not found")
        if job.status not in ("failed", "queued"):
            raise HTTPException(
                status_code=409,
                detail=f"Job status '{job.status}' cannot be resumed",
            )
        job.status = "queued"
        job.error_detail = None

    enqueue_dna_module_generation_message(job_id, auth.org_id, auth.user_id)
    logger.info("Resumed course graph job_id=%s org=%s", job_id, auth.org_id)
    return {"ok": True, "job_id": str(job_id), "status": "queued"}
