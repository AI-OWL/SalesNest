"""FFmpeg 9 removed -vsync; slide concat must use -fps_mode."""

from __future__ import annotations

from app.features.course_video.adapters import remotion_cli as cli


def test_still_concat_uses_fps_mode_on_ffmpeg_9(monkeypatch):
    monkeypatch.setattr(cli, "_ffmpeg_major_version", lambda: 9)
    assert cli._still_concat_timestamp_args() == ["-fps_mode", "vfr"]


def test_still_concat_uses_vsync_on_ffmpeg_4(monkeypatch):
    monkeypatch.setattr(cli, "_ffmpeg_major_version", lambda: 4)
    assert cli._still_concat_timestamp_args() == ["-vsync", "vfr"]


def test_run_ffmpeg_includes_stderr(monkeypatch):
    class _Result:
        returncode = 8
        stderr = "Unrecognized option 'vsync'.\nError splitting the argument list: Option not found"
        stdout = ""

    monkeypatch.setattr(cli.subprocess, "run", lambda *_a, **_k: _Result())
    try:
        cli._run_ffmpeg(["ffmpeg", "-vsync", "vfr"], label="ffmpeg slide concat")
    except RuntimeError as exc:
        msg = str(exc)
        assert "exit 8" in msg
        assert "Unrecognized option" in msg
        return
    raise AssertionError("expected RuntimeError")
