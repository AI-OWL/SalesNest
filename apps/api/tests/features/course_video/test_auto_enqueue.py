"""Auto-enqueue gating."""

from uuid import uuid4

import pytest

from app.features.course_video import auto_enqueue


def test_auto_enqueue_respects_enabled_flag(monkeypatch):
    monkeypatch.setattr(auto_enqueue.settings, "COURSE_VIDEO_ENABLED", False)
    monkeypatch.setattr(auto_enqueue.settings, "COURSE_VIDEO_AUTO_ENQUEUE", True)
    assert auto_enqueue.auto_enqueue_enabled() is False

    monkeypatch.setattr(auto_enqueue.settings, "COURSE_VIDEO_ENABLED", True)
    monkeypatch.setattr(auto_enqueue.settings, "COURSE_VIDEO_AUTO_ENQUEUE", False)
    assert auto_enqueue.auto_enqueue_enabled() is False

    monkeypatch.setattr(auto_enqueue.settings, "COURSE_VIDEO_AUTO_ENQUEUE", True)
    assert auto_enqueue.auto_enqueue_enabled() is True


@pytest.mark.asyncio
async def test_auto_enqueue_background_jobs_do_not_block_event_loop(monkeypatch):
    import asyncio
    import time

    def fake_thread_job(_job_id):
        time.sleep(0.2)

    monkeypatch.setattr(auto_enqueue, "_run_video_job_in_thread", fake_thread_job)
    ticks = 0

    async def ticker():
        nonlocal ticks
        end = time.monotonic() + 0.15
        while time.monotonic() < end:
            ticks += 1
            await asyncio.sleep(0.01)

    await asyncio.gather(
        auto_enqueue._run_video_jobs_off_event_loop([uuid4()]),
        ticker(),
    )
    assert ticks > 5
