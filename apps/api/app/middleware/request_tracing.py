"""
Correlation ID + response timing for observability.

Sets request.state.correlation_id and response headers:
- X-Correlation-ID (echo client value or generate UUID)
- X-Response-Time (wall time for the request handler chain)

Binds structlog contextvars (correlation_id, http_*) for the request task so app/voice logs
include the same correlation ID. Emits one structured line per request: http.request.
"""

from __future__ import annotations

import time
import uuid

import structlog
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

CORRELATION_HEADER = "X-Correlation-ID"
RESPONSE_TIME_HEADER = "X-Response-Time"

log = structlog.get_logger(__name__)


class RequestTracingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        cid = request.headers.get(CORRELATION_HEADER) or str(uuid.uuid4())
        request.state.correlation_id = cid

        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(
            correlation_id=cid,
            http_method=request.method,
            http_path=request.url.path,
        )

        start = time.perf_counter()
        try:
            response = await call_next(request)
        except BaseException:
            duration_ms = (time.perf_counter() - start) * 1000
            try:
                log.exception(
                    "http.request.exception",
                    duration_ms=round(duration_ms, 2),
                )
            except Exception:
                pass
            structlog.contextvars.clear_contextvars()
            raise

        duration_ms = (time.perf_counter() - start) * 1000
        response.headers[CORRELATION_HEADER] = cid
        response.headers[RESPONSE_TIME_HEADER] = f"{duration_ms:.2f}ms"

        # Skip high-volume noise (optional tuning): health probes
        path = request.url.path
        if path not in ("/", "/health") or request.method != "GET":
            try:
                log.info(
                    "http.request",
                    status_code=response.status_code,
                    duration_ms=round(duration_ms, 2),
                )
            except Exception:
                # Never let observability logging fail the user request.
                pass
        structlog.contextvars.clear_contextvars()
        return response
