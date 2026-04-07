"""In-process task store for async company DNA deep research (no Redis)."""

from __future__ import annotations

import threading
import uuid
from typing import Any, Dict, Optional

_lock = threading.Lock()
_tasks: Dict[str, Dict[str, Any]] = {}


def create_research_task() -> str:
    tid = str(uuid.uuid4())
    with _lock:
        _tasks[tid] = {
            "status": "pending",
            "progress_pct": 0,
            "error": None,
            "completed_at": None,
        }
    return tid


def update_research_task(task_id: str, **kwargs: Any) -> None:
    with _lock:
        if task_id in _tasks:
            _tasks[task_id].update(kwargs)


def get_research_task(task_id: str) -> Optional[Dict[str, Any]]:
    with _lock:
        t = _tasks.get(task_id)
        return dict(t) if t else None
