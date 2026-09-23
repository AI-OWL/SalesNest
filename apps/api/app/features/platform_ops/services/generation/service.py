from __future__ import annotations

from typing import List, Optional
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.schemas.generation import (
    GenerationJobOut,
    GenerationJobsListResponse,
    GenerationOverviewOut,
    JobActionResponse,
    JobBulkAction,
    JobBulkActionResponse,
    JobBulkActionResult,
    ModuleRegenerateResponse,
    QualityIssueOut,
    QualityIssuesResponse,
    QueueTelemetryOut,
)
from app.features.platform_ops.services.clients import audit
from app.features.platform_ops.services.generation import repository


def _job_out(row: dict) -> GenerationJobOut:
    return GenerationJobOut(
        id=row["id"],
        source=row["source"],
        status=row["status"],
        progress_pct=row.get("progress_pct") or 0,
        ticks=row.get("ticks") or 0,
        current_step=row.get("current_step") or 1,
        error=row.get("error"),
        created_at=row["created_at"],
        duration_seconds=row.get("duration_seconds") or 0,
        organization_id=row.get("organization_id"),
        organization_name=row.get("organization_name"),
        module_id=row.get("module_id"),
        module_title=row.get("module_title"),
        is_stalled=bool(row.get("is_stalled")),
    )


def _telemetry_out(data: dict) -> QueueTelemetryOut:
    stalled = data.get("stalled_count") or 0
    running = data.get("running_count") or 0
    dead_letter = data.get("dead_letter_24h") or 0
    healthy = stalled == 0 and dead_letter < 20 and running < 100

    if stalled > 0 or dead_letter >= 20:
        worker_status = "degraded"
    elif running >= 100:
        worker_status = "busy"
    else:
        worker_status = "healthy"

    return QueueTelemetryOut(
        queued_count=data.get("queued_count") or 0,
        running_count=running,
        completed_count=data.get("completed_count") or 0,
        failed_count=data.get("failed_count") or 0,
        stalled_count=stalled,
        dead_letter_24h=dead_letter,
        worker_healthy=healthy,
        worker_status=worker_status,
        oldest_queued_seconds=data.get("oldest_queued_seconds"),
    )


async def get_overview(db: AsyncSession) -> GenerationOverviewOut:
    telemetry_data = await repository.get_telemetry(db)
    telemetry = _telemetry_out(telemetry_data)

    _, failed_total = await repository.list_jobs(db, page=1, limit=1, status="failed")
    _, stalled_total = await repository.list_jobs(db, page=1, limit=1, inbox_only=True)
    quality = await repository.list_quality_issues(db, limit=1000)

    return GenerationOverviewOut(
        telemetry=telemetry,
        failed_jobs=failed_total,
        stalled_jobs=stalled_total,
        quality_issues=len(quality),
        active_generations=telemetry.queued_count + telemetry.running_count,
    )


async def list_jobs(
    db: AsyncSession,
    *,
    page: int = 1,
    limit: int = 20,
    status: Optional[str] = None,
    source: Optional[str] = None,
    organization_id: Optional[str] = None,
    inbox_only: bool = False,
    search: Optional[str] = None,
) -> GenerationJobsListResponse:
    rows, total = await repository.list_jobs(
        db,
        page=page,
        limit=limit,
        status=status,
        source=source,
        organization_id=organization_id,
        inbox_only=inbox_only,
        search=search,
    )
    return GenerationJobsListResponse(
        items=[_job_out(row) for row in rows],
        total=total,
        page=page,
        limit=limit,
    )


async def get_quality_issues(db: AsyncSession, *, limit: int = 50) -> QualityIssuesResponse:
    rows = await repository.list_quality_issues(db, limit=limit)
    items = [
        QualityIssueOut(
            id=row["id"],
            issue_type=row["issue_type"],
            severity=row["severity"],
            organization_id=row["organization_id"],
            organization_name=row["organization_name"],
            course_id=row.get("course_id"),
            course_title=row.get("course_title"),
            module_id=row.get("module_id"),
            module_title=row.get("module_title"),
            message=row["message"],
            detected_at=row["detected_at"],
        )
        for row in rows
    ]
    return QualityIssuesResponse(items=items, total=len(items))


async def get_telemetry(db: AsyncSession) -> QueueTelemetryOut:
    data = await repository.get_telemetry(db)
    return _telemetry_out(data)


async def _retry_job_record(db: AsyncSession, job_id: str, *, commit: bool) -> JobActionResponse:
    job = await repository.get_job(db, job_id)
    if not job:
        raise ValueError("Job not found")

    updated = await repository.retry_job(db, job_id)
    if not updated:
        raise ValueError("Job cannot be retried in its current state")

    await audit.write_audit_log(
        db,
        action="generation.job_retried",
        target_id=job.get("organization_id"),
        metadata={"job_id": job_id},
    )
    if commit:
        await db.commit()

    return JobActionResponse(success=True, message="Job queued for retry", job_id=job_id)


async def _cancel_job_record(db: AsyncSession, job_id: str, *, commit: bool) -> JobActionResponse:
    job = await repository.get_job(db, job_id)
    if not job:
        raise ValueError("Job not found")

    updated = await repository.cancel_job(db, job_id)
    if not updated:
        raise ValueError("Only queued or running jobs can be cancelled")

    await audit.write_audit_log(
        db,
        action="generation.job_cancelled",
        target_id=job.get("organization_id"),
        metadata={"job_id": job_id},
    )
    if commit:
        await db.commit()

    return JobActionResponse(success=True, message="Job cancelled", job_id=job_id)


async def retry_job(db: AsyncSession, job_id: str) -> JobActionResponse:
    return await _retry_job_record(db, job_id, commit=True)


async def cancel_job(db: AsyncSession, job_id: str) -> JobActionResponse:
    return await _cancel_job_record(db, job_id, commit=True)


async def regenerate_module(db: AsyncSession, module_id: UUID) -> ModuleRegenerateResponse:
    row = await repository.regenerate_module(db, str(module_id))
    if not row:
        raise ValueError("Module not found")

    await audit.write_audit_log(
        db,
        action="generation.module_regenerated",
        metadata={"module_id": str(module_id), "title": row.get("title")},
    )
    await db.commit()

    return ModuleRegenerateResponse(
        success=True,
        message=f"Module '{row['title']}' reset for regeneration",
        module_id=module_id,
    )


async def bulk_job_action(
    db: AsyncSession,
    action: JobBulkAction,
    job_ids: List[str],
) -> JobBulkActionResponse:
    results: List[JobBulkActionResult] = []

    for job_id in job_ids:
        try:
            if action == "retry":
                result = await _retry_job_record(db, job_id, commit=False)
            else:
                result = await _cancel_job_record(db, job_id, commit=False)
            results.append(
                JobBulkActionResult(
                    job_id=job_id,
                    success=result.success,
                    message=result.message,
                )
            )
        except Exception as exc:
            results.append(
                JobBulkActionResult(
                    job_id=job_id,
                    success=False,
                    message=str(exc),
                )
            )

    await db.commit()

    succeeded = sum(1 for item in results if item.success)
    return JobBulkActionResponse(
        results=results,
        succeeded=succeeded,
        failed=len(results) - succeeded,
    )
