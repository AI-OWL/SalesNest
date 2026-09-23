"""Auth dependency: only salesnest-admin may call platform ops APIs."""

from __future__ import annotations

import logging

from fastapi import Depends, HTTPException, Request, status

from app.features.auth.context import AuthContext, get_auth_context
from app.features.auth.role_model import is_platform_admin_role

logger = logging.getLogger(__name__)


def _client_hint(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


async def require_salesnest_admin(
    request: Request,
    auth: AuthContext = Depends(get_auth_context),
) -> AuthContext:
    """Require authenticated JWT + profile.role == salesnest-admin."""
    if not is_platform_admin_role(auth.role) and not is_platform_admin_role(
        getattr(auth.profile, "role", None)
    ):
        logger.warning(
            "platform_ops_auth_failed path=%s method=%s client=%s role=%s user=%s",
            request.url.path,
            request.method,
            _client_hint(request),
            auth.role,
            auth.user_id,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="SalesNest admin access required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return auth
