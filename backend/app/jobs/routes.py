"""
Internal job endpoints — designed to be called by an external scheduler
(system cron / Render Cron / Fly schedule / Kubernetes CronJob / GitHub
Actions / Supabase pg_cron, etc.).

Auth model: a single shared secret in the ``X-Internal-Job-Token`` header,
compared against ``settings.INTERNAL_JOB_TOKEN`` with a constant-time
comparison. The endpoints fail closed: if the server-side token is unset,
all requests are rejected.

These endpoints intentionally do NOT use the regular Supabase JWT auth
dependency — they're meant to be machine-to-machine.
"""

from __future__ import annotations

import hmac
import logging
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, status

from app.config import settings
from app.jobs.weekly_deficit_check import run_weekly_training_deficit_check

logger = logging.getLogger(__name__)

router = APIRouter()


def _require_internal_job_token(
    x_internal_job_token: Optional[str] = Header(default=None, alias="X-Internal-Job-Token"),
) -> None:
    """
    Reject the request unless ``X-Internal-Job-Token`` matches the configured
    shared secret. Fails closed when ``INTERNAL_JOB_TOKEN`` is unset.
    """
    expected = settings.INTERNAL_JOB_TOKEN or ""
    provided = x_internal_job_token or ""

    if not expected:
        logger.warning("Internal job endpoint hit but INTERNAL_JOB_TOKEN is unset")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="internal_jobs_disabled",
        )

    if not hmac.compare_digest(expected, provided):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="invalid_internal_job_token",
        )


@router.post("/weekly-deficit-check", status_code=status.HTTP_200_OK)
async def weekly_deficit_check_endpoint(
    x_internal_job_token: Optional[str] = Header(default=None, alias="X-Internal-Job-Token"),
) -> dict:
    """
    Run the weekly training-time deficit sweep.

    Intended caller: an external scheduler firing every Monday at 09:00 UTC,
    e.g.::

        curl -fsS -X POST \\
          -H "X-Internal-Job-Token: $INTERNAL_JOB_TOKEN" \\
          https://api.example.com/internal/jobs/weekly-deficit-check
    """
    _require_internal_job_token(x_internal_job_token)

    logger.info("weekly_deficit_check endpoint invoked")
    summary = run_weekly_training_deficit_check()
    if not summary.get("ok"):
        # Job crashed before completing — surface as 500 so cron retries / alerts.
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=summary,
        )
    return summary
