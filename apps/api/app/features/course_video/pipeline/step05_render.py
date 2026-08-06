"""Step 5 — headless render → MP4."""

from __future__ import annotations

from pathlib import Path

from app.features.course_video.adapters.remotion_cli import render_mp4
from app.features.course_video.schemas.scenes import VideoScript


def render_video(script: VideoScript, work_dir: Path) -> Path:
    out = work_dir / "output.mp4"
    return render_mp4(script, work_dir, out)
