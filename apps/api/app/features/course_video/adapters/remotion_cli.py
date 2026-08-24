"""Remotion CLI + ffmpeg fallback renderer."""

from __future__ import annotations

import json
import logging
import re
import shutil
import subprocess
from functools import lru_cache
from pathlib import Path
from typing import Optional

from app.config import settings
from app.features.course_video.schemas.scenes import VideoScript

logger = logging.getLogger(__name__)


@lru_cache(maxsize=1)
def _ffmpeg_major_version() -> Optional[int]:
    try:
        out = subprocess.run(
            ["ffmpeg", "-version"],
            capture_output=True,
            text=True,
            timeout=8,
        )
        first = ((out.stdout or out.stderr or "").splitlines() or [""])[0]
        m = re.search(r"version\s+n?(\d+)", first, re.IGNORECASE)
        return int(m.group(1)) if m else None
    except (OSError, subprocess.SubprocessError, ValueError):
        return None


def _still_concat_timestamp_args() -> list[str]:
    """Honor concat `duration` lines. FFmpeg 9 removed `-vsync` (exit 8)."""
    major = _ffmpeg_major_version()
    if major is not None and major < 6:
        return ["-vsync", "vfr"]
    return ["-fps_mode", "vfr"]


def _run_ffmpeg(cmd: list[str], *, label: str) -> None:
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode == 0:
        return
    err = (result.stderr or result.stdout or "").strip()[-2000:]
    raise RuntimeError(f"{label} failed (exit {result.returncode}): {err}")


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
    """
    Render via Remotion CLI.
    Copies scene WAVs into the Remotion `public/` folder so Audio can use staticFile().
    """
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    out_abs = out_mp4.resolve()
    props_abs = props_path.resolve()

    public_dir = project / "public" / "pipeline-audio"
    public_dir.mkdir(parents=True, exist_ok=True)
    try:
        props = json.loads(props_abs.read_text(encoding="utf-8"))
        for scene in props.get("scenes") or []:
            ap = scene.get("audio_path")
            if not ap or not isinstance(ap, str):
                continue
            src = Path(ap.replace("file://", ""))
            if not src.is_file():
                continue
            dest_name = f"{scene.get('id') or src.stem}{src.suffix}"
            dest = public_dir / dest_name
            shutil.copy2(src, dest)
            # staticFile path is relative to public/
            scene["audio_path"] = f"pipeline-audio/{dest_name}"
        props_abs.write_text(json.dumps(props, indent=2), encoding="utf-8")
    except (OSError, json.JSONDecodeError) as exc:
        logger.warning("Could not stage Remotion audio into public/: %s", exc)

    cmd = [
        "npx",
        "remotion",
        "render",
        "CourseModuleVideo",
        str(out_abs),
        f"--props={props_abs}",
    ]
    logger.info("Running Remotion: %s (cwd=%s)", " ".join(cmd), project)
    try:
        result = subprocess.run(cmd, cwd=str(project), capture_output=True, text=True)
        if result.returncode != 0:
            err = (result.stderr or result.stdout or "")[-2000:]
            raise RuntimeError(f"Remotion exited {result.returncode}: {err}")
        if not out_abs.exists():
            raise RuntimeError("Remotion finished but MP4 missing")
        if out_abs != out_mp4.resolve() and not out_mp4.exists():
            shutil.copy2(out_abs, out_mp4)
        return out_mp4
    finally:
        # Keep public clean between jobs
        if public_dir.is_dir():
            shutil.rmtree(public_dir, ignore_errors=True)


def _render_ffmpeg_fallback(script: VideoScript, work_dir: Path, out_mp4: Path) -> Path:
    """
    CPU-only path: concat scene WAVs → audio, render readable slide PNGs, mux MP4.
    Used when Remotion is unavailable; must never produce a blank/black-only video.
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
        lines.append(f"file '{wav.resolve()}'")
    list_file.write_text("\n".join(lines) + "\n", encoding="utf-8")

    audio_out = work_dir / "narration.wav"
    _run_ffmpeg(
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
        label="ffmpeg audio concat",
    )

    slides_dir = work_dir / "slides"
    slides_dir.mkdir(parents=True, exist_ok=True)
    concat_vid = work_dir / "slides_concat.txt"
    concat_lines: list[str] = []

    for i, scene in enumerate(script.scenes):
        dur = max(1.0, float(scene.audio_duration_seconds or scene.duration_hint_seconds or 3.0))
        png = slides_dir / f"{i:02d}_{scene.id}.png"
        headline = ""
        body_lines: list[str] = []
        vis = scene.visuals
        vis_dict: dict = {}
        if hasattr(vis, "model_dump"):
            vis_dict = vis.model_dump()
        elif isinstance(vis, dict):
            vis_dict = vis
        headline = str(
            vis_dict.get("headline")
            or vis_dict.get("title")
            or vis_dict.get("setting")
            or script.module_title
            or ""
        )
        kind = str(vis_dict.get("kind") or "")
        if kind == "role_play":
            left = vis_dict.get("left") or {}
            right = vis_dict.get("right") or {}
            if isinstance(left, dict) and isinstance(right, dict):
                beat = vis_dict.get("beat")
                if beat:
                    body_lines.append(str(beat))
                body_lines.append(
                    f"{left.get('name') or 'Rep'} ({left.get('role') or 'rep'}): {left.get('line') or ''}".strip()
                )
                body_lines.append(
                    f"{right.get('name') or 'Buyer'} ({right.get('role') or 'buyer'}): {right.get('line') or ''}".strip()
                )
            if not headline:
                headline = f"Role play — {vis_dict.get('setting') or 'Call'}"
        elif kind == "glimpse":
            body_lines.append(f"💡 {vis_dict.get('thought') or ''}")
            if vis_dict.get("action"):
                body_lines.append(str(vis_dict.get("action")))
            if not headline:
                headline = str(vis_dict.get("headline") or "Glimpse")
        if not body_lines:
            for key in ("bullets", "takeaways", "points", "left_points", "right_points", "nodes"):
                raw = vis_dict.get(key)
                if isinstance(raw, list) and raw:
                    body_lines = []
                    for x in raw[:6]:
                        if isinstance(x, dict):
                            body_lines.append(str(x.get("label") or x.get("id") or x))
                        else:
                            body_lines.append(str(x))
                    if body_lines:
                        break
        if not body_lines and vis_dict.get("subhead"):
            body_lines = [str(vis_dict.get("subhead"))]
        if not body_lines and vis_dict.get("quote"):
            q = str(vis_dict.get("quote"))
            attr = vis_dict.get("attribution")
            body_lines = [q] + ([f"— {attr}"] if attr else [])
        if not body_lines and vis_dict.get("stat"):
            body_lines = [f"{vis_dict.get('stat')} — {vis_dict.get('label') or ''}".strip(" —")]
            if vis_dict.get("context"):
                body_lines.append(str(vis_dict.get("context")))
        scene_type = scene.type.value if hasattr(scene.type, "value") else str(scene.type)
        if not headline:
            headline = script.module_title or scene_type or "Lesson"
        if not body_lines:
            body_lines = [scene.narration[:220] + ("…" if len(scene.narration) > 220 else "")]
        phase = getattr(scene, "phase", None)
        phase_s = phase.value if hasattr(phase, "value") else (str(phase) if phase else "")
        _write_slide_png(
            png,
            headline=headline,
            lines=body_lines,
            badge=scene_type,
            phase=phase_s,
            kind=kind or scene_type,
        )
        # For image2 demuxer with duration, use concat demuxer with duration directives
        concat_lines.append(f"file '{png.resolve()}'")
        concat_lines.append(f"duration {dur:.3f}")

    # Repeat last file for concat demuxer quirk
    if script.scenes:
        last = slides_dir / f"{len(script.scenes)-1:02d}_{script.scenes[-1].id}.png"
        concat_lines.append(f"file '{last.resolve()}'")
    concat_vid.write_text("\n".join(concat_lines) + "\n", encoding="utf-8")

    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    video_only = work_dir / "slides.mp4"
    slide_cmd_base = [
        "ffmpeg",
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(concat_vid),
    ]
    slide_cmd_tail = ["-pix_fmt", "yuv420p", "-c:v", "libx264", "-an", str(video_only)]
    ts_args = _still_concat_timestamp_args()
    try:
        _run_ffmpeg([*slide_cmd_base, *ts_args, *slide_cmd_tail], label="ffmpeg slide concat")
    except RuntimeError as exc:
        if "Unrecognized option" not in str(exc):
            raise
        alt = ["-vsync", "vfr"] if ts_args[:1] == ["-fps_mode"] else ["-fps_mode", "vfr"]
        logger.warning("Retrying slide concat without %s → %s", ts_args, alt)
        _run_ffmpeg([*slide_cmd_base, *alt, *slide_cmd_tail], label="ffmpeg slide concat")
    _run_ffmpeg(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(video_only),
            "-i",
            str(audio_out),
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-shortest",
            str(out_mp4),
        ],
        label="ffmpeg mux",
    )
    return out_mp4


def _tutor_png_path() -> Path | None:
    """Cartoon tutor asset shipped with the course-video feature."""
    candidates = [
        Path(__file__).resolve().parents[1] / "assets" / "tutor.png",
        Path(__file__).resolve().parents[4] / "course-video-remotion" / "public" / "tutor.png",
    ]
    for p in candidates:
        if p.is_file():
            return p
    return None


def _write_slide_png(
    path: Path,
    *,
    headline: str,
    lines: list[str],
    badge: str = "",
    phase: str = "",
    kind: str = "",
    width: int = 1920,
    height: int = 1080,
) -> None:
    """Full-bleed motion-graphic slide — no tutor, no whiteboard."""
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError as exc:
        raise RuntimeError("Pillow is required for ffmpeg slide fallback") from exc

    img = Image.new("RGBA", (width, height), (8, 12, 20, 255))
    draw = ImageDraw.Draw(img, "RGBA")
    # Ambient orbs
    draw.ellipse([-120, -180, 620, 560], fill=(26, 60, 90, 90))
    draw.ellipse([width - 700, height - 520, width + 80, height + 120], fill=(90, 60, 20, 70))

    font_paths = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    title_font = ImageFont.load_default()
    body_font = ImageFont.load_default()
    small_font = ImageFont.load_default()
    title_font_path: Optional[str] = None
    for fp in font_paths:
        if Path(fp).is_file():
            try:
                title_font = ImageFont.truetype(fp, 64)
                body_font = ImageFont.truetype(fp, 36)
                small_font = ImageFont.truetype(fp, 24)
                title_font_path = fp
                break
            except OSError:
                continue

    phase_label = (phase or badge or "lesson").replace("_", " ").upper()[:18]
    draw.rounded_rectangle(
        [40, 36, 40 + 220, 78], radius=18, fill=(15, 23, 42), outline=(34, 211, 238)
    )
    draw.text((58, 46), phase_label, fill=(34, 211, 238), font=small_font)

    kind_l = (kind or "").lower()
    display_headline = headline.strip() or "Lesson"
    if kind_l == "role_play" and not display_headline.lower().startswith(("role", "live")):
        display_headline = f"Role play · {display_headline}"
    elif kind_l == "glimpse":
        display_headline = display_headline or "Insight"
    elif kind_l == "comparison":
        display_headline = display_headline or "Wrong vs right"

    pad_x = 96
    max_headline_px = width - pad_x * 2
    items = [ln.strip() for ln in lines[:5] if ln.strip()]
    title_font, headline_chunks, title_size = _fit_headline(
        draw,
        display_headline,
        font_path=title_font_path,
        start_size=64,
        max_width=max_headline_px,
    )
    line_gap = max(36, int(title_size * 1.12))

    # Center content vertically
    title_h = len(headline_chunks) * line_gap + (24 if items else 0)
    card_h = 110 if items else 0
    gap = 16
    cards_h = len(items) * card_h + max(0, len(items) - 1) * gap
    content_h = title_h + cards_h
    y = max(120, (height - content_h) // 2)

    for chunk in headline_chunks:
        bbox = draw.textbbox((0, 0), chunk, font=title_font)
        tw = bbox[2] - bbox[0]
        draw.text(((width - tw) // 2, y), chunk, fill=(248, 250, 252), font=title_font)
        y += line_gap
    y += 24 if items else 0

    if kind_l == "comparison" and len(items) >= 2:
        accent_colors = [(251, 113, 133), (34, 211, 238)] + [(56, 189, 248)] * 4
    elif kind_l == "role_play":
        accent_colors = [(34, 211, 238), (245, 158, 11), (56, 189, 248)]
    else:
        accent_colors = [(245, 158, 11), (34, 211, 238), (56, 189, 248), (52, 211, 153)]

    card_left, card_right = pad_x, width - pad_x
    for i, line in enumerate(items):
        if y + 40 > height - 60:
            break
        accent = accent_colors[i % len(accent_colors)]
        draw.rounded_rectangle(
            [card_left, y, card_right, y + card_h],
            radius=20,
            fill=(20, 30, 48),
            outline=accent,
            width=3,
        )
        # Mini cartoon orb for role-play rows
        if kind_l == "role_play":
            ox, oy = card_left + 48, y + card_h // 2
            draw.ellipse(
                [ox - 22, oy - 22, ox + 22, oy + 22],
                fill=(186, 230, 253) if i == 0 else (253, 230, 138),
            )
            draw.ellipse([ox - 8, oy - 6, ox - 2, oy], fill=(15, 23, 42))
            draw.ellipse([ox + 2, oy - 6, ox + 8, oy], fill=(15, 23, 42))
            text_x = card_left + 90
        else:
            badge_r = 22
            bx, by = card_left + 40, y + card_h // 2
            draw.ellipse([bx - badge_r, by - badge_r, bx + badge_r, by + badge_r], fill=accent)
            num = str(i + 1)
            nb = draw.textbbox((0, 0), num, font=body_font)
            nw, nh = nb[2] - nb[0], nb[3] - nb[1]
            draw.text((bx - nw // 2, by - nh // 2 - 2), num, fill=(11, 14, 20), font=body_font)
            text_x = card_left + 84

        chunks = _wrap_text_px(draw, line, body_font, max(40, card_right - text_x - 36))[:3]
        line_h = 34
        text_block_h = len(chunks) * line_h
        ty = y + max(16, (card_h - text_block_h) // 2)
        for chunk in chunks:
            draw.text((text_x, ty), chunk, fill=(248, 250, 252), font=body_font)
            ty += line_h
        y += card_h + gap

    path.parent.mkdir(parents=True, exist_ok=True)
    # Flatten alpha for RGB save
    if img.mode == "RGBA":
        base = Image.new("RGB", img.size, (8, 12, 20))
        base.paste(img, mask=img.split()[3])
        img = base
    else:
        img = img.convert("RGB")
    img.save(path, format="PNG")


def _text_width(draw, text: str, font) -> int:
    bbox = draw.textbbox((0, 0), text, font=font)
    return max(0, bbox[2] - bbox[0])


def _wrap_text_px(draw, text: str, font, max_width: int) -> list[str]:
    """Word-wrap so each line's measured width stays within max_width."""
    words = (text or "").split()
    if not words:
        return [""]
    rows: list[str] = []
    cur = words[0]
    for w in words[1:]:
        trial = f"{cur} {w}"
        if _text_width(draw, trial, font) <= max_width:
            cur = trial
        else:
            rows.append(cur)
            cur = w
    rows.append(cur)
    return rows


def _fit_headline(
    draw,
    text: str,
    *,
    font_path: Optional[str],
    start_size: int,
    max_width: int,
    max_lines: int = 3,
) -> tuple:
    """Shrink + wrap until the headline fits inside the frame."""
    from PIL import ImageFont

    size = start_size
    while size >= 28:
        font = ImageFont.truetype(font_path, size) if font_path else ImageFont.load_default()
        lines = _wrap_text_px(draw, text, font, max_width)
        too_wide = any(_text_width(draw, ln, font) > max_width for ln in lines)
        if not too_wide and len(lines) <= max_lines:
            return font, lines, size
        size -= 4
    font = ImageFont.truetype(font_path, 28) if font_path else ImageFont.load_default()
    return font, _wrap_text_px(draw, text, font, max_width)[:max_lines], 28


def _wrap_text(text: str, max_chars: int) -> list[str]:
    words = text.split()
    if not words:
        return [""]
    rows: list[str] = []
    cur = words[0]
    for w in words[1:]:
        if len(cur) + 1 + len(w) <= max_chars:
            cur = f"{cur} {w}"
        else:
            rows.append(cur)
            cur = w
    rows.append(cur)
    return rows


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
