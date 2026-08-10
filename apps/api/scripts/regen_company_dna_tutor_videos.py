#!/usr/bin/env python3
"""Re-render Company DNA — Overview lesson videos with cartoon tutor + teaching script."""
import asyncio
import os
from pathlib import Path
from uuid import UUID

os.environ["COURSE_VIDEO_SQS_QUEUE_URL"] = ""
os.environ["COURSE_VIDEO_S3_BUCKET"] = ""
os.environ["COURSE_VIDEO_CAPTION_BACKEND"] = "heuristic"
os.environ["COURSE_VIDEO_KOKORO_URL"] = ""
# Prefer Remotion for animated classroom; falls back to ffmpeg+tutor PNG automatically.
os.environ.setdefault("COURSE_VIDEO_RENDER_MODE", "remotion")
os.environ["COURSE_VIDEO_PUBLIC_BASE_URL"] = "http://localhost:8000/media/course-video"

from app.database import get_db_session
from app.models.hatch_modules import HatchModule
from app.models.hatch_module_video_job import HatchModuleVideoJob
from app.features.course_video.lesson_targets import list_theory_lessons
from app.features.course_video.content_extractor import extract_module_source
from app.features.course_video.teaching_script import build_full_teaching_script
from app.features.course_video.adapters import kokoro
from app.features.course_video.adapters.remotion_cli import render_mp4
from app.features.course_video.pipeline.step06_attach import attach_video_to_module

COURSE = UUID("1be8a05d-51fe-40cb-86c3-c891309aef47")
MODULE = UUID("67d00c83-828d-44a9-aef3-7b534ccf712f")
ORG = UUID("57cfe880-b3cc-4167-9b9e-cb0526767af5")


async def render_lesson(db, mod, theory):
    source = extract_module_source(db, mod.id, source_block_id=theory.id)
    lesson_title = source["lesson_title"]
    script = build_full_teaching_script(
        lesson_title=lesson_title,
        module_id=str(mod.id),
        theory_text=source["content_text"],
        course_title=source["course"].title if source["course"] else None,
    )
    job = HatchModuleVideoJob(
        organization_id=ORG,
        course_id=mod.course_id,
        module_id=mod.id,
        status="rendering",
        step_label="Cartoon tutor classroom render",
        progress_pct=40,
        source_block_id=theory.id,
        scene_count=len(script.scenes),
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    work = Path(f"storage/course_video/{job.id}")
    (work / "audio").mkdir(parents=True, exist_ok=True)
    print(f"  TTS {len(script.scenes)} scenes · {lesson_title[:56]}")
    for s in script.scenes:
        wav = work / "audio" / f"{s.id}.wav"
        dur = await kokoro.synthesize_scene_wav(
            s.narration, wav, duration_hint=s.duration_hint_seconds
        )
        s.audio_path = str(wav.resolve())
        s.audio_duration_seconds = dur
    (work / "script.json").write_text(script.model_dump_json(indent=2))
    out = work / "output.mp4"
    print(f"  Render job={job.id}")
    render_mp4(script, work, out)
    attached = attach_video_to_module(
        db,
        org_id=ORG,
        course_id=mod.course_id,
        module_id=mod.id,
        job_id=job.id,
        local_mp4=out,
        script=script,
        source_block_id=theory.id,
    )
    job.status = "succeeded"
    job.progress_pct = 100
    job.step_label = "Ready"
    job.video_url = attached["video_url"]
    job.storage_key = attached["storage_key"]
    job.duration_seconds = attached["duration_seconds"]
    job.content_block_id = attached["content_block_id"]
    job.local_mp4_path = str(out)
    db.commit()
    kinds = [
        (s.visuals.kind if hasattr(s.visuals, "kind") else s.type)
        for s in script.scenes
    ]
    print(
        f"  OK {len(script.scenes)} scenes · {attached['duration_seconds']:.0f}s · "
        f"kinds={sorted(set(str(k) for k in kinds))} · url={attached['video_url'][-60:]}"
    )


async def main():
    with get_db_session() as db:
        mod = db.query(HatchModule).filter(HatchModule.id == MODULE).first()
        if not mod:
            raise SystemExit(f"Module {MODULE} not found")
        print("MODULE", mod.title)
        for theory in list_theory_lessons(db, mod.id):
            await render_lesson(db, mod, theory)
    print("ALL DONE")


if __name__ == "__main__":
    asyncio.run(main())
