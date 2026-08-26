"""
Pipeline orchestrator — runs steps 1→6 for one job.

Status progression:
  queued → scripting → narrating → captioning → composing → rendering → uploading → succeeded
                                                                                 ↘ failed
"""

from __future__ import annotations

import json
import logging
import traceback
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from sqlalchemy.orm import Session

from app.database import get_db_session
from app.features.course_video.adapters.storage import work_dir_for_job
from app.features.course_video.pipeline import (
    step01_script,
    step02_narration,
    step03_captions,
    step04_compose,
    step05_render,
    step06_attach,
)
from app.models.hatch_module_video_job import HatchModuleVideoJob

logger = logging.getLogger(__name__)


def _set_job(
    db: Session,
    job: HatchModuleVideoJob,
    *,
    status: str,
    step_label: str,
    progress_pct: int,
    **extra,
) -> None:
    job.status = status
    job.step_label = step_label
    job.progress_pct = progress_pct
    job.updated_at = datetime.now(timezone.utc)
    for k, v in extra.items():
        setattr(job, k, v)
    db.commit()


def run_video_job_sync(job_id: UUID) -> None:
    """Run the async pipeline on a worker thread (own event loop). Never call on uvicorn's loop."""
    import asyncio

    asyncio.run(run_video_job(job_id))


async def run_video_job(job_id: UUID) -> None:
    """Execute the full pipeline for a queued job (threadpool BackgroundTasks or worker)."""
    with get_db_session() as db:
        job = db.query(HatchModuleVideoJob).filter(HatchModuleVideoJob.id == job_id).first()
        if not job:
            logger.error("Video job not found: %s", job_id)
            return
        # Atomic claim so SQS worker + API delayed fallback cannot double-run.
        claimed = (
            db.query(HatchModuleVideoJob)
            .filter(
                HatchModuleVideoJob.id == job_id,
                HatchModuleVideoJob.status.in_(("queued", "failed")),
            )
            .update(
                {
                    "status": "scripting",
                    "step_label": "Generating scene script",
                    "progress_pct": 5,
                    "updated_at": datetime.now(timezone.utc),
                    "error_detail": None,
                },
                synchronize_session=False,
            )
        )
        db.commit()
        if not claimed:
            fresh = db.query(HatchModuleVideoJob).filter(HatchModuleVideoJob.id == job_id).first()
            logger.info(
                "Skipping job %s status=%s (already claimed)",
                job_id,
                fresh.status if fresh else "missing",
            )
            return

        job = db.query(HatchModuleVideoJob).filter(HatchModuleVideoJob.id == job_id).first()
        if not job:
            return

        work_dir = work_dir_for_job(job.id)
        try:
            script = await step01_script.generate_scene_script(
                db,
                job.module_id,
                job.organization_id,
                source_block_id=getattr(job, "source_block_id", None),
                use_llm=getattr(job, "use_llm_script", False),
            )
            script_path = work_dir / "script.json"
            script_path.write_text(script.model_dump_json(indent=2), encoding="utf-8")
            job.scene_count = len(script.scenes)
            job.script_path = str(script_path)
            db.commit()

            try:
                from app.enterprise.lineage import ARTIFACT_VIDEO_SCRIPT, record_from_company_dna

                record_from_company_dna(
                    db,
                    organization_id=job.organization_id,
                    artifact_kind=ARTIFACT_VIDEO_SCRIPT,
                    artifact_id=job.id,
                )
                db.commit()
            except Exception:
                logger.warning("video script lineage skipped job=%s", job.id, exc_info=True)

            _set_job(
                db,
                job,
                status="narrating",
                step_label="Generating narration (Kokoro)",
                progress_pct=25,
            )
            script = await step02_narration.generate_narration(script, work_dir / "audio")
            script_path.write_text(script.model_dump_json(indent=2), encoding="utf-8")

            _set_job(
                db,
                job,
                status="captioning",
                step_label="Aligning word-level captions",
                progress_pct=45,
            )
            script = step03_captions.align_captions(script)
            script_path.write_text(script.model_dump_json(indent=2), encoding="utf-8")

            _set_job(
                db, job, status="composing", step_label="Writing Remotion props", progress_pct=55
            )
            props = step04_compose.compose_props(script, work_dir)
            job.props_path = str(props)
            db.commit()

            _set_job(db, job, status="rendering", step_label="Rendering MP4", progress_pct=70)
            mp4 = step05_render.render_video(script, work_dir)
            job.local_mp4_path = str(mp4)
            db.commit()

            _set_job(
                db,
                job,
                status="uploading",
                step_label="Uploading & attaching to module",
                progress_pct=90,
            )
            attached = step06_attach.attach_video_to_module(
                db,
                org_id=job.organization_id,
                course_id=job.course_id,
                module_id=job.module_id,
                job_id=job.id,
                local_mp4=Path(mp4),
                script=script,
                source_block_id=getattr(job, "source_block_id", None),
            )
            _set_job(
                db,
                job,
                status="succeeded",
                step_label="Ready",
                progress_pct=100,
                video_url=attached["video_url"],
                storage_key=attached["storage_key"],
                duration_seconds=attached["duration_seconds"],
                content_block_id=attached["content_block_id"],
                completed_at=datetime.now(timezone.utc),
                error_detail=None,
            )
            logger.info("Course video job %s succeeded → %s", job_id, attached["video_url"])
        except Exception as exc:
            logger.exception("Course video job %s failed", job_id)
            job = db.query(HatchModuleVideoJob).filter(HatchModuleVideoJob.id == job_id).first()
            if job:
                job.status = "failed"
                job.step_label = "Failed"
                job.error_detail = f"{exc}\n{traceback.format_exc()[-2000:]}"
                job.updated_at = datetime.now(timezone.utc)
                db.commit()
