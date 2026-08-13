"""Step 2 — Kokoro narration (one WAV per scene)."""

from __future__ import annotations

from pathlib import Path

from app.features.course_video.adapters import kokoro
from app.features.course_video.schemas.scenes import VideoScript


async def generate_narration(script: VideoScript, audio_dir: Path) -> VideoScript:
    audio_dir.mkdir(parents=True, exist_ok=True)
    updated = []
    for scene in script.scenes:
        out = audio_dir / f"{scene.id}.wav"
        seconds = await kokoro.synthesize_scene_wav(
            scene.narration,
            out,
            duration_hint=scene.duration_hint_seconds,
        )
        updated.append(
            scene.model_copy(
                update={
                    "audio_path": str(out),
                    "audio_duration_seconds": seconds,
                }
            )
        )
    return script.model_copy(update={"scenes": updated})
