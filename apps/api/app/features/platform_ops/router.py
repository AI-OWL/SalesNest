"""Platform ops API router mounted at /api/v1 — secured except health."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.features.platform_ops.deps import require_salesnest_admin
from app.features.platform_ops.endpoints import (
    assistant,
    clients,
    command_center,
    dashboard,
    engagement,
    generation,
    health,
    infra_cost,
    metering,
    notifications,
    reliability,
    support,
    voice_leads,
)

api_router = APIRouter()

# Public health probes (no auth) — Phase 0 DoD allows GET /health unauthenticated.
api_router.include_router(health.router, tags=["platform-ops-health"])

# All sensitive routes require salesnest-admin JWT.
_secured = APIRouter(dependencies=[Depends(require_salesnest_admin)])
_secured.include_router(dashboard.router, tags=["platform-ops-dashboard"])
_secured.include_router(command_center.router, tags=["platform-ops-command-center"])
_secured.include_router(assistant.router, tags=["platform-ops-assistant"])
_secured.include_router(clients.router, tags=["platform-ops-clients"])
_secured.include_router(generation.router, tags=["platform-ops-generation"])
_secured.include_router(engagement.router, tags=["platform-ops-engagement"])
_secured.include_router(metering.router, tags=["platform-ops-metering"])
_secured.include_router(infra_cost.router, tags=["platform-ops-infra-cost"])
_secured.include_router(support.router, tags=["platform-ops-support"])
_secured.include_router(voice_leads.router, tags=["platform-ops-voice-leads"])
_secured.include_router(reliability.router, tags=["platform-ops-reliability"])
_secured.include_router(notifications.router, tags=["platform-ops-notifications"])

api_router.include_router(_secured)
