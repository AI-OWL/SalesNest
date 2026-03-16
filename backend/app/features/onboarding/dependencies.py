"""
Onboarding Dependencies - FastAPI dependency injection
"""

from fastapi import Depends, HTTPException, status

from app.features.auth import AuthContext, get_auth_context


def require_onboarding_completed(auth: AuthContext = Depends(get_auth_context)):
    """Require the current user to have completed onboarding."""
    if not auth.profile.onboarding_completed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Onboarding not completed",
        )
    return auth.profile
