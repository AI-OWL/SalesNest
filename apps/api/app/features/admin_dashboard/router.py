"""
Admin dashboard router — flagged alerts and course graph actions.

Aggregates admin-facing endpoints that operators use from the dashboard.
"""

from fastapi import APIRouter

from app.features.admin import routes as admin_routes
from app.features.hatch_admin import monitoring_routes as hatch_monitoring_routes

from . import course_actions

router = APIRouter()

# Core RBAC user management
router.include_router(admin_routes.router, tags=["Admin Dashboard"])

# Rep progress, flags, and analytics
router.include_router(
    hatch_monitoring_routes.router,
    prefix="/monitoring",
    tags=["Admin Dashboard Monitoring"],
)

# DNA → Hatch course graph resume
router.include_router(
    course_actions.router,
    prefix="/actions",
    tags=["Admin Dashboard Actions"],
)
