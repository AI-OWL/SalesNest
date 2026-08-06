"""Remotion CLI + ffmpeg fallback renderer."""

from __future__ import annotations

import json
import logging
import shutil
import subprocess
from pathlib import Path
from typing import Optional

from app.config import settings
from app.features.course_video.schemas.scenes import VideoScript

logger = logging.getLogger(__name__)


def remotion_project_dir() -> Optional[Path]:
    configured = (getattr(settings, "COURSE_VIDEO_REMOTION_DIR", None) or "").strip()
    if configured:
        p = Path(configured)
        return p if p.is_dir() else None
    # Monorepo default
    here = Path(__file__).resolve()
    candidate = here.parents[5] / "course-video-remotion"
    # parents: adapters(0) course_video(1) features(2) app(3) api(4) apps(5) — wait
    # __file__ = .../apps/api/app/features/course_video/adapters/storage.py
    # parents[0]=adapters, [1]=course_video, [2]=features, [3]=app, [4]=api, [5]=apps
    candidate = Path(__file__).resolve().parents[5] / "course-video-remotion"
    return candidate if candidate.is_dir() else None


def write_props(script: VideoScript, work_dir: Path) -> Path:
    props_path = work_dir / "remotion-props.json"
    props_path.write_text(json.dumps(script.to_remotion_props(), indent=2), encoding="utf-8")
    return props_path


def render_mp4(script: VideoScript, work_dir: Path, out_mp4: Path) -> Path:
    """
    Prefer Remotion CLI when project + node are available.
    Else ffmpeg_fallback: concat audio + generate solid-color slides (still a real MP4).
    """
    mode = (getattr(settings, "COURSE_VIDEO_RENDER_MODE", None) or "auto").strip().lower()
    props_path = write_props(script, work_dir)
    project = remotion_project_dir()

    use_remotion = mode == "remotion" or (
        mode == "auto" and project is not None and shutil.which("npx")
    )
    if mode == "ffmpeg_fallback":
        use_remotion = False

    if use_remotion and project is not None:
        try:
            return _render_remotion(project, props_path, out_mp4)
        except Exception as exc:
            logger.warning("Remotion render failed (%s); falling back to ffmpeg", exc)

    return _render_ffmpeg_fallback(script, work_dir, out_mp4)


def _render_remotion(project: Path, props_path: Path, out_mp4: Path) -> Path:
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "npx",
        "remotion",
        "render",
        "CourseModuleVideo",
        str(out_mp4),
        f"--props={props_path}",
    ]
    logger.info("Running Remotion: %s (cwd=%s)", " ".join(cmd), project)
    subprocess.run(cmd, cwd=str(project), check=True, capture_output=True, text=True)
    if not out_mp4.exists():
        raise RuntimeError("Remotion finished but MP4 missing")
    return out_mp4


def _render_ffmpeg_fallback(script: VideoScript, work_dir: Path, out_mp4: Path) -> Path:
    """
    CPU-only path: concat scene WAVs → audio track, then ffmpeg color slides.
    Quality is lower than Remotion but proves the full pipeline locally.
    """
    if not shutil.which("ffmpeg"):
        raise RuntimeError(
            "ffmpeg not found on PATH. Install ffmpeg or set up Remotion "
            "(apps/course-video-remotion) with COURSE_VIDEO_RENDER_MODE=remotion."
        )

    audio_dir = work_dir / "audio"
    list_file = work_dir / "audio_concat.txt"
    lines = []
    for scene in script.scenes:
        wav = Path(scene.audio_path) if scene.audio_path else audio_dir / f"{scene.id}.wav"
        if not wav.exists():
            raise RuntimeError(f"Missing scene audio: {wav}")
        # ffmpeg concat demuxer needs escaped paths
        lines.append(f"file '{wav.resolve()}'")
    list_file.write_text("\n".join(lines) + "\n", encoding="utf-8")

    audio_out = work_dir / "narration.wav"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(list_file),
            "-c",
            "copy",
            str(audio_out),
        ],
        check=True,
        capture_output=True,
        text=True,
    )

    total = sum(float(s.audio_duration_seconds or s.duration_hint_seconds) for s in script.scenes)
    total = max(3.0, total)
    # Accent as ffmpeg color name isn't reliable — use solid dark navy
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    subtitle = work_dir / "captions.srt"
    _write_srt(script, subtitle)

    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "lavfi",
        "-i",
        f"color=c=0x0B1220:s=1280x720:d={total:.3f}",
        "-i",
        str(audio_out),
        "-vf",
        f"drawtext=text='{script.module_title[:60].replace(chr(39), '')}':fontsize=36:fontcolor=white:x=(w-text_w)/2:y=(h-text_h)/2,"
        f"subtitles={subtitle}",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-shortest",
        str(out_mp4),
    ]
    # Subtitles path may break drawtext — try simpler if needed
    try:
        subprocess.run(cmd, check=True, capture_output=True, text=True)
    except subprocess.CalledProcessError:
        simple = [
            "ffmpeg",
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"color=c=0x0B1220:s=1280x720:d={total:.3f}",
            "-i",
            str(audio_out),
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-shortest",
            str(out_mp4),
        ]
        subprocess.run(simple, check=True, capture_output=True, text=True)

    return out_mp4


def _write_srt(script: VideoScript, path: Path) -> None:
    def fmt(t: float) -> str:
        h = int(t // 3600)
        m = int((t % 3600) // 60)
        s = int(t % 60)
        ms = int((t - int(t)) * 1000)
        return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

    cursor = 0.0
    blocks = []
    idx = 1
    for scene in script.scenes:
        dur = float(scene.audio_duration_seconds or scene.duration_hint_seconds)
        start, end = cursor, cursor + dur
        text = scene.narration
        blocks.append(f"{idx}\n{fmt(start)} --> {fmt(end)}\n{text}\n")
        cursor = end
        idx += 1
    path.write_text("\n".join(blocks), encoding="utf-8")
