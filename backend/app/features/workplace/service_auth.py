"""Shared service-token verification for internal workplace APIs."""

from __future__ import annotations

from fastapi import Header, HTTPException

from app.config import settings


def verify_workplace_service_token(
    authorization: str | None = Header(default=None),
    x_service_token: str = Header(default="", alias="X-Service-Token"),
) -> None:
    expected = (settings.WORKPLACE_INTERNAL_SERVICE_TOKEN or "").strip()
    token = (x_service_token or "").strip()
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if not expected or token != expected:
        raise HTTPException(status_code=401, detail="Invalid service token")
