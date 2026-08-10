"""
Rewrite Library course aliases to Hatch course routes.

The frontend Library UI calls `/api/library/courses/*` (originally Next.js proxies).
In production the ALB routes `/api/*` to this FastAPI service, so those paths 404
unless rewritten to `/api/hatch/courses/*`.

Mapping (matches `frontend/src/app/api/library/courses/*`):
- GET  /api/library/courses      → GET  /api/hatch/courses/list
- POST /api/library/courses      → POST /api/hatch/courses/create
- *    /api/library/courses/{…} → *    /api/hatch/courses/{…}
"""

from __future__ import annotations

from typing import Callable


def rewrite_library_courses_path(path: str, method: str) -> str:
    if path == "/api/library/courses" or path == "/api/library/courses/":
        if (method or "GET").upper() == "POST":
            return "/api/hatch/courses/create"
        return "/api/hatch/courses/list"
    prefix = "/api/library/courses/"
    if path.startswith(prefix):
        return "/api/hatch/courses/" + path[len(prefix) :]
    return path


class LibraryCoursesPathRewriteMiddleware:
    """Pure ASGI middleware — mutates scope path before FastAPI routing."""

    def __init__(self, app: Callable) -> None:
        self.app = app

    async def __call__(self, scope, receive, send):  # type: ignore[no-untyped-def]
        if scope["type"] == "http":
            path = scope.get("path") or ""
            method = scope.get("method") or "GET"
            rewritten = rewrite_library_courses_path(path, method)
            if rewritten != path:
                scope = dict(scope)
                scope["path"] = rewritten
                scope["raw_path"] = rewritten.encode("utf-8")
        await self.app(scope, receive, send)
