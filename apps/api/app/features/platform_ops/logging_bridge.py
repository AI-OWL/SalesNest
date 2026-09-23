"""structlog-compatible logger for ported platform ops services."""

from __future__ import annotations

from typing import Optional

import structlog


def get_logger(name: Optional[str] = None) -> structlog.stdlib.BoundLogger:
    return structlog.get_logger(name)
