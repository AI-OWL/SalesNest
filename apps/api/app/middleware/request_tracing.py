"""
Correlation ID + response timing for observability.

Sets request.state.correlation_id and response headers:
- X-Correlation-ID (echo client value or generate UUID)
- X-Response-Time (wall time for the request handler chain)
- traceparent / X-Trace-ID (W3C trace context, as OpenTelemetry propagates it)

Binds structlog contextvars (correlation_id, http_*) for the request task so app/voice logs
include the same correlation ID. Emits one structured line per request: http.request.
"""

from __future__ import annotations

import re
import secrets
import time
import uuid

import structlog
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

CORRELATION_HEADER = "X-Correlation-ID"
RESPONSE_TIME_HEADER = "X-Response-Time"
TRACE_HEADER = "traceparent"
TRACE_ID_HEADER = "X-Trace-ID"
_TRACEPARENT = re.compile(r"00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})")


def trace_context(header: str | None) -> tuple[str, str, str]:
    """(trace id, parent span id, traceparent for this hop). Invalid input starts a new trace."""
    m = _TRACEPARENT.fullmatch((header or "").strip().lower())
    if m and int(m[1], 16) and int(m[2], 16):
        trace_id, parent, flags = m[1], m[2], m[3]
    else:
        trace_id, parent, flags = secrets.token_hex(16), "", "01"
    return trace_id, parent, f"00-{trace_id}-{secrets.token_hex(8)}-{flags}"


log = structlog.get_logger(__name__)


class RequestTracingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        trace_id, parent, traceparent = trace_context(request.headers.get(TRACE_HEADER))
        cid = request.headers.get(CORRELATION_HEADER) or (trace_id if parent else str(uuid.uuid4()))
        request.state.correlation_id = cid
        request.state.trace_id = trace_id

        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(
            correlation_id=cid,
            trace_id=trace_id,
            parent_span_id=parent or None,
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
        response.headers[TRACE_HEADER] = traceparent
        response.headers[TRACE_ID_HEADER] = trace_id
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
