"""Shared helpers for JSON error responses and correlation IDs."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import Request

from app.config import settings


def correlation_id_from_request(request: Request) -> Optional[str]:
    return getattr(request.state, "correlation_id", None)


def json_error_body(
    detail: Any,
    request: Request,
    *,
    code: Optional[str] = None,
) -> dict:
    """Structured error body; keeps FastAPI-compatible ``detail`` plus tracing."""
    body: dict = {"detail": detail}
    cid = correlation_id_from_request(request)
    if cid:
        body["correlation_id"] = cid
    if code:
        body["error"] = {"code": code}
    return body


def internal_error_message(exc: Exception) -> str:
    """Avoid leaking internals when DEBUG is off."""
    from app.core.database import DATABASE_URL
    from app.core.db_config_check import database_config_error_message

    msg = str(exc)
    if "could not translate host name" in msg and "REGION.pooler.supabase.com" in msg:
        hint = database_config_error_message(settings.DB_MODE, DATABASE_URL)
        if hint:
            return hint

    if settings.DEBUG:
        return f"Internal server error: {exc!s}"

    lower = msg.lower()
    if "no module named 'hatch'" in lower or 'no module named "hatch"' in lower:
        from app.features.company_dna.job_errors import humanize_library_course_job_error

        return humanize_library_course_job_error(exc)

    return "Internal server error"
