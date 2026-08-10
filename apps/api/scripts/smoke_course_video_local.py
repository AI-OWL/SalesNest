#!/usr/bin/env python3
"""
Local smoke: create + run one course-video job in-process (no SQS/S3).

Usage (from apps/api, with local overrides exported):
  python scripts/smoke_course_video_local.py
  python scripts/smoke_course_video_local.py <module_uuid>
"""

from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path
from uuid import UUID

# apps/api on path
API_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(API_ROOT))
os.chdir(API_ROOT)


def _pick_module(db, module_id: UUID | None):
    from app.features.course_video.content_extractor import extract_module_source
    from app.models.hatch_courses import HatchCourse
    from app.models.hatch_modules import HatchModule

    if module_id:
        payload = extract_module_source(db, module_id)
        mod = payload["module"]
        course = payload["course"]
        text = payload["content_text"]
        if not course:
            raise SystemExit("Course missing for module")
        if len(text.strip()) < 40:
            raise SystemExit(
                f"Module {mod.id} has too little theory text ({len(text)} chars). "
                "Generate content first."
            )
        return course, mod, text

    # Prefer a module with enough theory text
    rows = (
        db.query(HatchModule, HatchCourse)
        .join(HatchCourse, HatchCourse.id == HatchModule.course_id)
        .order_by(HatchModule.updated_at.desc())
        .limit(40)
        .all()
    )
    for mod, course in rows:
        payload = extract_module_source(db, mod.id)
        text = payload["content_text"]
        if len(text.strip()) >= 80:
            return course, mod, text
    raise SystemExit(
        "No Hatch module with enough theory content found. "
        "Pass a module UUID after generating content."
    )


async def main() -> None:
    from app.config import settings
    from app.database import get_db_session
    from app.features.course_video.pipeline.orchestrator import run_video_job
    from app.features.course_video.service import CourseVideoService

    print("Local smoke settings:")
    print(f"  SQS={getattr(settings, 'COURSE_VIDEO_SQS_QUEUE_URL', None)!r}")
    print(f"  S3={getattr(settings, 'COURSE_VIDEO_S3_BUCKET', None)!r}")
    print(f"  KOKORO={getattr(settings, 'COURSE_VIDEO_KOKORO_URL', None)!r}")
    print(f"  CAPTIONS={getattr(settings, 'COURSE_VIDEO_CAPTION_BACKEND', None)!r}")
    print(f"  RENDER={getattr(settings, 'COURSE_VIDEO_RENDER_MODE', None)!r}")

    if (getattr(settings, "COURSE_VIDEO_SQS_QUEUE_URL", None) or "").strip():
        print(
            "WARNING: COURSE_VIDEO_SQS_QUEUE_URL is set — job will enqueue to AWS, "
            "not run locally. Source .env.course-video.local first.",
            file=sys.stderr,
        )

    module_arg = UUID(sys.argv[1]) if len(sys.argv) > 1 else None

    with get_db_session() as db:
        course, mod, text = _pick_module(db, module_arg)
        print(f"Module: {mod.id}  ({mod.title})")
        print(f"Course: {course.id}  org={course.organization_id}")
        print(f"Source text chars: {len(text)}")
        svc = CourseVideoService(db)
        job = svc.create_job(
            org_id=course.organization_id,
            module_id=mod.id,
            initiated_by_id=None,
            force=True,
        )
        job_id = job.id
        print(f"Created job: {job_id}")

    print("Running pipeline…")
    await run_video_job(job_id)

    with get_db_session() as db:
        from app.models.hatch_module_video_job import HatchModuleVideoJob

        job = db.query(HatchModuleVideoJob).filter(HatchModuleVideoJob.id == job_id).first()
        assert job
        print("--- result ---")
        print(f"status={job.status} progress={job.progress_pct}% step={job.step_label}")
        print(f"scenes={job.scene_count} duration={job.duration_seconds}")
        print(f"local_mp4={job.local_mp4_path}")
        print(f"video_url={job.video_url}")
        print(f"error={job.error_detail}")
        if job.status != "succeeded":
            raise SystemExit(1)
        if job.local_mp4_path and Path(job.local_mp4_path).is_file():
            size = Path(job.local_mp4_path).stat().st_size
            print(f"mp4 bytes={size}")
        print("SMOKE OK")


if __name__ == "__main__":
    asyncio.run(main())
