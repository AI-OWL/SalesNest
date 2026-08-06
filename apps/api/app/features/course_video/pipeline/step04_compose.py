"""Step 4 — write Remotion composition props (JSON)."""

from __future__ import annotations

from pathlib import Path

from app.features.course_video.adapters.remotion_cli import write_props
from app.features.course_video.schemas.scenes import VideoScript


def compose_props(script: VideoScript, work_dir: Path) -> Path:
    return write_props(script, work_dir)
