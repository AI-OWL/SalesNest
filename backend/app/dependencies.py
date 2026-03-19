"""
Shared Dependencies for Dependency Injection
"""

from typing import Generator


# Database session dependency (used by some features, e.g. invitations, onboarding)
def get_db() -> Generator:
    """
    Dependency for database sessions.
    Implement this when you set up your database.
    """
    # db = SessionLocal()
    # try:
    #     yield db
    # finally:
    #     db.close()
    pass


# Auth: use app.features.auth (get_current_user, get_auth_context, require_admin, require_org, etc.)
