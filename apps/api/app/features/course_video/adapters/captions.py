"""
Word-level caption timing.

Backends (COURSE_VIDEO_CAPTION_BACKEND):
  heuristic  — even distribution (always available)
  whisperx   — CapCut-style alignment via WhisperX (CPU or CUDA)
  stable_ts  — stable-ts forced alignment

Workers should install extras from requirements-course-video-worker.txt
and set COURSE_VIDEO_CAPTION_BACKEND=whisperx.
"""

from __future__ import annotations

import json
import logging
import re
import subprocess
import tempfile
from pathlib import Path
from typing import Any, Optional

from app.config import settings
from app.features.course_video.schemas.scenes import WordTimestamp

logger = logging.getLogger(__name__)

_whisperx_asr = None
_whisperx_align_cache: dict[str, Any] = {}


def _tokenize(text: str) -> list[str]:
    return [t for t in re.findall(r"\S+", text.strip()) if t]


def heuristic_word_timestamps(narration: str, duration_seconds: float) -> list[WordTimestamp]:
    words = _tokenize(narration)
    if not words:
        return []
    dur = max(0.5, float(duration_seconds))
    pad = min(0.15, dur * 0.05)
    usable = max(0.3, dur - 2 * pad)
    slot = usable / len(words)
    out: list[WordTimestamp] = []
    t = pad
    for w in words:
        start = t
        end = min(dur, t + slot * 0.92)
        out.append(WordTimestamp(word=w, start=round(start, 3), end=round(end, 3)))
        t += slot
    return out


def align_words_with_audio(
    narration: str,
    audio_path: Path,
    duration_seconds: float,
) -> list[WordTimestamp]:
    backend = (
        (getattr(settings, "COURSE_VIDEO_CAPTION_BACKEND", "heuristic") or "heuristic")
        .strip()
        .lower()
    )
    if backend in ("whisperx", "stable_ts", "stable-ts"):
        try:
            words = _align_external(backend, narration, Path(audio_path), duration_seconds)
            if words:
                return words
            logger.warning("Caption backend %s returned no words; using heuristic", backend)
        except Exception as exc:
            logger.warning("Caption backend %s failed (%s); using heuristic", backend, exc)
    return heuristic_word_timestamps(narration, duration_seconds)


def _align_external(
    backend: str,
    narration: str,
    audio_path: Path,
    duration_seconds: float,
) -> list[WordTimestamp]:
    if not audio_path.is_file():
        raise FileNotFoundError(f"Audio missing for alignment: {audio_path}")

    custom_cmd = (getattr(settings, "COURSE_VIDEO_WHISPERX_CMD", None) or "").strip()
    if custom_cmd:
        return _align_via_cli(custom_cmd, narration, audio_path)

    if backend in ("stable_ts", "stable-ts"):
        return _align_stable_ts(narration, audio_path, duration_seconds)

    return _align_whisperx(narration, audio_path, duration_seconds)


def _align_via_cli(cmd_template: str, narration: str, audio_path: Path) -> list[WordTimestamp]:
    """
    Shell out to a custom aligner.

    Template may include {audio} and {narration_file}.
    Expects JSON on stdout: {"words":[{"word","start","end"}, ...]}
    """
    with tempfile.TemporaryDirectory() as tmp:
        narr_path = Path(tmp) / "narration.txt"
        narr_path.write_text(narration, encoding="utf-8")
        cmd = cmd_template.format(audio=str(audio_path), narration_file=str(narr_path))
        proc = subprocess.run(
            cmd,
            shell=True,
            check=True,
            capture_output=True,
            text=True,
            timeout=float(getattr(settings, "COURSE_VIDEO_WHISPERX_TIMEOUT_SECONDS", 300) or 300),
        )
        data = json.loads(proc.stdout)
        return [
            WordTimestamp(
                word=str(w["word"]),
                start=float(w["start"]),
                end=float(w["end"]),
            )
            for w in (data.get("words") or [])
            if w.get("word") is not None
        ]


def _whisperx_device() -> str:
    return (getattr(settings, "COURSE_VIDEO_WHISPERX_DEVICE", None) or "cpu").strip() or "cpu"


def _whisperx_compute() -> str:
    return (
        getattr(settings, "COURSE_VIDEO_WHISPERX_COMPUTE_TYPE", None) or "int8"
    ).strip() or "int8"


def _whisperx_model_name() -> str:
    return (getattr(settings, "COURSE_VIDEO_WHISPERX_MODEL", None) or "base").strip() or "base"


def _get_whisperx_asr():
    global _whisperx_asr
    if _whisperx_asr is not None:
        return _whisperx_asr
    import whisperx  # type: ignore

    device = _whisperx_device()
    compute = _whisperx_compute()
    model_name = _whisperx_model_name()
    logger.info(
        "Loading WhisperX ASR model=%s device=%s compute=%s",
        model_name,
        device,
        compute,
    )
    _whisperx_asr = whisperx.load_model(model_name, device, compute_type=compute)
    return _whisperx_asr


def _get_whisperx_align(language: str):
    if language in _whisperx_align_cache:
        return _whisperx_align_cache[language]
    import whisperx  # type: ignore

    device = _whisperx_device()
    model_a, metadata = whisperx.load_align_model(language_code=language, device=device)
    _whisperx_align_cache[language] = (model_a, metadata)
    return model_a, metadata


def _align_whisperx(
    narration: str,
    audio_path: Path,
    duration_seconds: float,
) -> list[WordTimestamp]:
    """
    Transcribe + align with WhisperX, then prefer word timings.
    If ASR drifts, fall back to aligning the known narration as one segment.
    """
    import whisperx  # type: ignore

    audio = whisperx.load_audio(str(audio_path))
    asr = _get_whisperx_asr()
    batch = int(getattr(settings, "COURSE_VIDEO_WHISPERX_BATCH_SIZE", 8) or 8)
    result = asr.transcribe(audio, batch_size=batch)
    language = (result.get("language") or "en").split("-")[0]

    # Forced alignment of known script (better for LMS voiceover we already authored)
    dur = float(duration_seconds) if duration_seconds and duration_seconds > 0 else 0.0
    script_segments = [
        {
            "text": narration,
            "start": 0.0,
            **({"end": dur} if dur > 0 else {}),
        }
    ]
    model_a, metadata = _get_whisperx_align(language)
    aligned = whisperx.align(
        script_segments,
        model_a,
        metadata,
        audio,
        _whisperx_device(),
        return_char_alignments=False,
    )

    words = _words_from_whisperx(aligned)
    if words:
        return words

    # Fallback: align ASR segments
    aligned_asr = whisperx.align(
        result.get("segments") or [],
        model_a,
        metadata,
        audio,
        _whisperx_device(),
        return_char_alignments=False,
    )
    return _words_from_whisperx(aligned_asr)


def _words_from_whisperx(aligned: dict[str, Any]) -> list[WordTimestamp]:
    out: list[WordTimestamp] = []
    for w in aligned.get("word_segments") or []:
        word = str(w.get("word") or "").strip()
        if not word:
            continue
        start = w.get("start")
        end = w.get("end")
        if start is None or end is None:
            continue
        out.append(
            WordTimestamp(
                word=word,
                start=round(float(start), 3),
                end=round(float(end), 3),
            )
        )
    return out


def _align_stable_ts(
    narration: str,
    audio_path: Path,
    duration_seconds: float,
) -> list[WordTimestamp]:
    import stable_whisper  # type: ignore

    model_name = _whisperx_model_name()
    device = _whisperx_device()
    model = stable_whisper.load_model(model_name, device=device)
    result = model.align(str(audio_path), narration, language="en")
    out: list[WordTimestamp] = []
    for seg in result.segments or []:
        for w in getattr(seg, "words", None) or []:
            word = str(getattr(w, "word", "") or "").strip()
            if not word:
                continue
            out.append(
                WordTimestamp(
                    word=word,
                    start=round(float(w.start), 3),
                    end=round(float(w.end), 3),
                )
            )
    if not out:
        # Some versions expose flat words
        for w in getattr(result, "words", None) or []:
            word = str(getattr(w, "word", "") or "").strip()
            if not word:
                continue
            out.append(
                WordTimestamp(
                    word=word,
                    start=round(float(w.start), 3),
                    end=round(float(w.end), 3),
                )
            )
    return out or heuristic_word_timestamps(narration, duration_seconds)
