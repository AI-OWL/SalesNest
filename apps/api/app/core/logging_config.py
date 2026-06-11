"""
Central logging setup for the API process.

- Routes structlog (voice + other structured logs) and stdlib logging (uvicorn, httpx, SQLAlchemy)
  through one StreamHandler with readable console output.
- Tune per-library levels so failures stay visible without drowning in noise.
"""

from __future__ import annotations

import logging
import sys
from typing import Any

import structlog


def configure_logging(*, level: int = logging.INFO, json_logs: bool = False) -> None:
    """
    Call once at process startup, before importing modules that emit logs.

    json_logs: if True, emit JSON lines (for log aggregators); else colored console for local dev.
    """
    root = logging.getLogger()
    root.handlers.clear()
    root.setLevel(level)

    timestamper = structlog.processors.TimeStamper(fmt="%Y-%m-%d %H:%M:%S", utc=False)

    def _service_name(_logger: Any, _name: str, event_dict: dict[str, Any]) -> dict[str, Any]:
        event_dict["service"] = "salesnest-api"
        return event_dict

    foreign_pre_chain: list[Any] = [
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_log_level,
        _service_name,
        structlog.stdlib.add_logger_name,
        timestamper,
    ]

    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.stdlib.filter_by_level,
            structlog.stdlib.add_logger_name,
            structlog.stdlib.add_log_level,
            structlog.stdlib.PositionalArgumentsFormatter(),
            _service_name,
            timestamper,
            structlog.processors.StackInfoRenderer(),
            structlog.processors.format_exc_info,
            structlog.processors.UnicodeDecoder(),
            structlog.stdlib.ProcessorFormatter.wrap_for_formatter,
        ],
        context_class=dict,
        logger_factory=structlog.stdlib.LoggerFactory(),
        wrapper_class=structlog.stdlib.BoundLogger,
        cache_logger_on_first_use=True,
    )

    if json_logs:
        inner_renderer: Any = structlog.processors.JSONRenderer()
    else:
        inner_renderer = structlog.dev.ConsoleRenderer(colors=sys.stdout.isatty())

    formatter = structlog.stdlib.ProcessorFormatter(
        processor=inner_renderer,
        foreign_pre_chain=foreign_pre_chain,
    )

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(formatter)
    root.addHandler(handler)

    # Warnings → logging (DeprecationWarning, ResourceWarning, etc.)
    logging.captureWarnings(True)

    # App + voice: follow root level
    logging.getLogger("app").setLevel(level)
    logging.getLogger("voice").setLevel(level)
    logging.getLogger("training_hub").setLevel(level)

    # Uvicorn / Starlette — keep request + server errors visible
    logging.getLogger("uvicorn").setLevel(level)
    logging.getLogger("uvicorn.error").setLevel(level)
    logging.getLogger("uvicorn.access").setLevel(logging.INFO)
    logging.getLogger("starlette").setLevel(level)

    # HTTP clients: INFO only when debugging (very noisy)
    if level <= logging.DEBUG:
        logging.getLogger("httpx").setLevel(logging.DEBUG)
        logging.getLogger("httpcore").setLevel(logging.DEBUG)
        logging.getLogger("httpcore.connection").setLevel(logging.DEBUG)
    else:
        logging.getLogger("httpx").setLevel(logging.WARNING)
        logging.getLogger("httpcore").setLevel(logging.WARNING)

    # SQLAlchemy: query logs only at DEBUG
    if level <= logging.DEBUG:
        logging.getLogger("sqlalchemy.engine").setLevel(logging.INFO)
    else:
        logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)

    logging.getLogger("sqlalchemy.pool").setLevel(logging.WARNING)

    # Asyncio debug can flood the console
    logging.getLogger("asyncio").setLevel(logging.WARNING)

    bootstrap = logging.getLogger("app.bootstrap")
    bootstrap.info(
        "Logging ready: root_level=%s json_logs=%s",
        logging.getLevelName(level),
        json_logs,
    )
