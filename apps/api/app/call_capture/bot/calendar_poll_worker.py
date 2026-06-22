"""Background loop — poll calendars and schedule Meet bots."""

from __future__ import annotations

import asyncio
import logging

from app.call_capture.bot.calendar_scheduler import GoogleMeetCalendarScheduler
from app.config import settings

logger = logging.getLogger(__name__)

_poll_task: asyncio.Task | None = None


async def _poll_loop() -> None:
    interval = max(60, int(settings.CALL_CAPTURE_CALENDAR_POLL_INTERVAL_SECONDS))
    # Stagger first run so API startup is not blocked.
    await asyncio.sleep(min(30, interval))
    scheduler = GoogleMeetCalendarScheduler()
    while True:
        try:
            await scheduler.run_poll_cycle()
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("calendar poll loop error")
        await asyncio.sleep(interval)


def start_calendar_poll_worker() -> None:
    global _poll_task
    if _poll_task and not _poll_task.done():
        return
    _poll_task = asyncio.create_task(_poll_loop(), name="call-capture-calendar-poll")
    logger.info(
        "call capture calendar poll worker started (interval=%ss)",
        settings.CALL_CAPTURE_CALENDAR_POLL_INTERVAL_SECONDS,
    )


async def stop_calendar_poll_worker() -> None:
    global _poll_task
    if _poll_task is None:
        return
    _poll_task.cancel()
    try:
        await _poll_task
    except asyncio.CancelledError:
        pass
    _poll_task = None
