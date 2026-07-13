"""Map LiveKit room names ↔ SalesNest training session IDs."""

from __future__ import annotations

import os

CONSOLE_ROOM_NAMES = frozenset({"console", "console-room"})


def is_console_room(room_name: str) -> bool:
    return room_name.strip().lower() in CONSOLE_ROOM_NAMES


def session_id_from_room(room_name: str) -> str | None:
    prefix = (os.getenv("VOICE_ROOM_PREFIX") or "salesnest").strip()
    if room_name.startswith(f"{prefix}-"):
        return room_name[len(prefix) + 1 :]
    return None
