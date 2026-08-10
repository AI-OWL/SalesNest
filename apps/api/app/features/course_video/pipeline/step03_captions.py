"""Step 3 — word-level caption alignment."""

from __future__ import annotations

from pathlib import Path

from app.features.course_video.adapters.captions import align_words_with_audio
from app.features.course_video.schemas.scenes import VideoScript


def align_captions(script: VideoScript) -> VideoScript:
    updated = []
    for scene in script.scenes:
        audio = Path(scene.audio_path) if scene.audio_path else None
        dur = float(scene.audio_duration_seconds or scene.duration_hint_seconds)
        words = align_words_with_audio(
            scene.narration,
            audio or Path("."),
            dur,
        )
        updated.append(scene.model_copy(update={"words": words}))
    return script.model_copy(update={"scenes": updated})
