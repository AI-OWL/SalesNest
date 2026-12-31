"""
SalesNest FastAPI application entry point — initialization and lifespan hooks.

Package layout: ``app/core`` (config, DB, security), ``app/features`` (routers),
``app/voice``. Training Hub catalogs live in ``apps/training-hub/`` (imported by
playground/voice — not mounted as HTTP routes). LangGraph / Hatch AI live in
``apps/ai-orchestrator/``.
"""

from app.bootstrap_paths import ensure_app_paths

ensure_app_paths()

import logging

from app.config import settings
from app.core.logging_config import configure_logging

_log_level = getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO)
configure_logging(level=_log_level, json_logs=bool(settings.LOG_JSON))

import app.models

# Create logger instance (stdlib; goes through configured root handler)
logger = logging.getLogger(__name__)

# IMPORTANT: Apply httpx compatibility patch BEFORE any Supabase imports
from app.utils.httpx_compat import ensure_proxy_keyword_support

ensure_proxy_keyword_support()

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import Response

from app.core.http_helpers import (
    correlation_id_from_request,
    internal_error_message,
    json_error_body,
)
from app.features.adaptive_review import admin_routes as adaptive_review_admin_routes
from app.features.adaptive_review import internal_routes as adaptive_review_internal_routes
from app.features.adaptive_review import routes as adaptive_review_routes
from app.features.admin_dashboard import router as admin_dashboard_router
from app.features.admin_portal import connector_routes as admin_connector_routes
from app.features.admin_portal import routes as admin_portal_routes
from app.features.admin_stores import routes as admin_stores_routes
from app.features.analytics import routes as analytics_routes
from app.features.analytics_hub import routes as analytics_hub_routes
from app.features.auth import routes as auth_routes
from app.features.billing import router as billing_router
from app.features.billing import v1_router as billing_v1_router
from app.features.billing.agent import router as billing_agent_router
from app.features.call_capture.routes import router as call_capture_router
from app.features.call_review import routes as call_review_routes
from app.features.client_compat import routes as client_compat_routes
from app.features.company_dna import routes as company_dna_routes
from app.features.course_engine import routes as course_engine_routes
from app.features.crm import routes as crm_routes
from app.features.dashboard import routes as dashboard_routes
from app.features.deal_feed import routes as deal_feed_routes
from app.features.delivery_coaching import routes as delivery_coaching_routes
from app.features.digests import routes as digest_routes
from app.features.gamification import routes as gamification_routes
from app.features.hatch_admin import monitoring_routes as hatch_monitoring_routes
from app.features.hatch_admin import routes as hatch_admin_routes
from app.features.hatch_ai import routes as hatch_ai_routes
from app.features.hatch_courses import routes as hatch_courses_routes
from app.features.hatch_leaderboard import routes as hatch_leaderboard_routes
from app.features.hatch_learning import routes as hatch_learning_routes
from app.features.hatch_placement import routes as hatch_placement_routes
from app.features.health import routes as health_routes
from app.features.heatmap import routes as heatmap_routes
from app.features.intelligence import routes as intelligence_routes
from app.features.intelligence.company_intelligence_routes import (
    router as company_intelligence_router,
)
from app.features.intelligence.location_routes import router as location_intel_router
from app.features.invitations import routes as invitation_routes
from app.features.landing import routes as landing_routes
from app.features.morning_huddle import routes as morning_huddle_routes
from app.features.onboarding import routes as onboarding_routes
from app.features.onboarding_rag import company_information_routes
from app.features.onboarding_rag import routes as onboarding_rag_routes
from app.features.open_house import routes as open_house_routes
from app.features.org_provision import routes as org_provision_routes
from app.features.owner_portfolio import router as owner_portfolio_router
from app.features.personas import routes as persona_routes
from app.features.platform_ops import api_router as platform_ops_router
from app.features.playground import routes as playground_routes
from app.features.practice_desk import routes as practice_desk_routes
from app.features.practice_personas import routes as practice_persona_routes
from app.features.pulse import routes as pulse_routes
from app.features.rep_goals import routes as rep_goals_routes
from app.features.rep_overview import routes as rep_overview_routes
from app.features.scoring import routes as scoring_routes
from app.features.settings import routes as settings_routes
from app.features.support_agent import routes as support_agent_routes
from app.features.team import calls_routes as team_calls_routes
from app.features.teams import routes as teams_routes
from app.features.training import routes as training_routes
from app.features.user import routes as user_routes
from app.features.visual_assets import routes as visual_assets_routes
from app.features.webhooks import router as webhooks_router
from app.features.work_board import routes as work_board_routes
from app.features.workspace import routes as workspace_routes
from app.middleware.library_courses_path_rewrite import LibraryCoursesPathRewriteMiddleware
from app.middleware.request_tracing import CORRELATION_HEADER, RequestTracingMiddleware
from app.voice.livekit.routes import router as voice_livekit_router

app = FastAPI(
    title="SalesNest API",
    description="AI-powered sales training platform",
    version="1.0.0",
)

# CORS configuration - allow both ports for development
allowed_origins = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
]

# Add FRONTEND_URL if it's set and not already in the list
if settings.FRONTEND_URL and settings.FRONTEND_URL not in allowed_origins:
    allowed_origins.append(settings.FRONTEND_URL)

# Remove duplicates and None values
allowed_origins = list(set([origin for origin in allowed_origins if origin]))

# Log CORS configuration for debugging
logger.info("CORS allowed origins: %s", allowed_origins)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins in development
    allow_credentials=True,
    allow_methods=["*"],  # Allow all methods
    allow_headers=["*"],  # Allow all headers
    expose_headers=[
        "*",
        "X-Correlation-ID",
        "X-Trace-ID",
        "traceparent",
        "X-Response-Time",
        "X-Total-Count",
        "Accept-Ranges",
        "Content-Range",
        "Content-Length",
    ],
    max_age=600,
)


class _SkipMediaGZipMiddleware(GZipMiddleware):
    """Do not gzip /media/* or call recordings — browsers cannot play gzip-wrapped media."""

    async def __call__(self, scope, receive, send):  # type: ignore[no-untyped-def]
        if scope["type"] == "http":
            path = scope.get("path") or ""
            if (
                path.startswith("/media/")
                or path.endswith("/recording/audio")
                or path == "/api/v1/analytics/stream"
                or (path.startswith("/api/whisper/") and path.endswith("/stream"))
            ):
                await self.app(scope, receive, send)
                return
        await super().__call__(scope, receive, send)


# Compress JSON responses larger than 1KB (outer middleware runs first on request)
app.add_middleware(_SkipMediaGZipMiddleware, minimum_size=1000)
app.add_middleware(RequestTracingMiddleware)
# Library UI aliases → Hatch (prod ALB sends /api/* here; Next proxies are not reached)
app.add_middleware(LibraryCoursesPathRewriteMiddleware)


@app.on_event("startup")
async def prewarm_voice_stack() -> None:
    """Voice runs on LiveKit worker (apps/voice-agent) — no VAD preload on API."""
    return


@app.on_event("startup")
async def start_pulse_jobs() -> None:
    from app.features.pulse.scheduler import start_pulse_scheduler

    start_pulse_scheduler()


@app.on_event("startup")
async def start_work_board_jobs() -> None:
    from app.features.morning_huddle.scheduler import start_morning_huddle_scheduler
    from app.features.work_board.scheduler import start_work_board_scheduler

    start_work_board_scheduler()
    start_morning_huddle_scheduler()

    from app.features.admin_portal.scheduler import start_admin_portal_scheduler

    start_admin_portal_scheduler()

    from app.features.digests.scheduler import start_digest_scheduler

    start_digest_scheduler()

    from app.features.revenue.meetings import start_scheduler as start_revenue_scheduler

    start_revenue_scheduler()


@app.on_event("startup")
async def start_dna_sync_jobs() -> None:
    from app.features.company_dna.scheduler import start_dna_sync_scheduler

    start_dna_sync_scheduler()


@app.on_event("startup")
async def start_teams_jobs() -> None:
    from app.features.teams.scheduler import start_teams_reminder_scheduler

    start_teams_reminder_scheduler()


@app.on_event("startup")
async def start_adaptive_review_jobs() -> None:
    from app.features.adaptive_review.scheduler import start_adaptive_review_scheduler

    start_adaptive_review_scheduler()


@app.on_event("startup")
async def start_visual_asset_jobs() -> None:
    from app.features.visual_assets.scheduler import start_visual_asset_scheduler

    start_visual_asset_scheduler()


def _error_cors_headers(request: Request) -> dict[str, str]:
    """CORS + tracing headers on error responses (middleware may have set correlation_id)."""
    h = {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "*",
        "Access-Control-Allow-Headers": "*",
    }
    cid = correlation_id_from_request(request)
    if cid:
        h[CORRELATION_HEADER] = cid
    return h


# Global exception handlers to ensure CORS headers are always sent
@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    """Ensure CORS headers are sent even on HTTP exceptions"""
    return JSONResponse(
        status_code=exc.status_code,
        content=json_error_body(exc.detail, request),
        headers=_error_cors_headers(request),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content=json_error_body(exc.errors(), request, code="VALIDATION_ERROR"),
        headers=_error_cors_headers(request),
    )


@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    """Ensure CORS headers are sent even on unhandled exceptions"""
    import traceback

    cid = correlation_id_from_request(request)
    logger.error(
        "Unhandled exception%s: %s\n%s",
        f" [correlation_id={cid}]" if cid else "",
        exc,
        traceback.format_exc(),
    )
    return JSONResponse(
        status_code=500,
        content=json_error_body(internal_error_message(exc), request, code="INTERNAL_ERROR"),
        headers=_error_cors_headers(request),
    )


# Health check (short public cache — safe: no auth, version only)
_HEALTH_CACHE = {"Cache-Control": "public, max-age=15"}


# Health check
@app.get("/")
async def root():
    return JSONResponse(
        content={"status": "healthy", "service": "SalesNest API", "version": app.version},
        headers=_HEALTH_CACHE,
    )


@app.get("/health")
async def health_check():
    return JSONResponse(
        content={"status": "ok", "version": app.version},
        headers=_HEALTH_CACHE,
    )


@app.head("/")
async def root_head():
    """Support curl -I / (no body)."""
    return Response(status_code=200)


@app.head("/health")
async def health_head():
    """Support curl -I /health (no body)."""
    return Response(status_code=200)


@app.get("/api/cors-test")
async def cors_test():
    """Test endpoint to verify CORS is working"""
    return {
        "status": "ok",
        "message": "CORS is configured correctly",
        "allowed_origins": allowed_origins,
    }


# Include feature routers
app.include_router(auth_routes.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(webhooks_router.router, prefix="/api/webhooks", tags=["Webhooks"])
app.include_router(
    admin_dashboard_router.router,
    prefix="/api/admin-dashboard",
    tags=["Admin Dashboard"],
)
app.include_router(
    owner_portfolio_router,
    prefix="/api/owner",
    tags=["Owner Portfolio"],
)
app.include_router(user_routes.router, prefix="/api/user", tags=["User"])
app.include_router(persona_routes.router, prefix="/api/personas", tags=["Personas"])
app.include_router(training_routes.router, prefix="/api/training", tags=["Training"])
app.include_router(scoring_routes.router, prefix="/api/scoring", tags=["Scoring"])
app.include_router(
    delivery_coaching_routes.router,
    prefix="/api/delivery-coaching",
    tags=["Delivery Coaching"],
)
app.include_router(deal_feed_routes.router, prefix="/api/feed", tags=["Deal Feed"])
app.include_router(pulse_routes.router, prefix="/api/pulse", tags=["Pulse"])
app.include_router(open_house_routes.router, prefix="/api/open-house", tags=["Open House"])
app.include_router(practice_desk_routes.router, prefix="/api/practice-desk", tags=["Practice Desk"])
app.include_router(
    adaptive_review_routes.router, prefix="/api/practice", tags=["Adaptive Practice"]
)
app.include_router(
    adaptive_review_admin_routes.router,
    prefix="/api/practice/admin",
    tags=["Adaptive Practice Admin"],
)
app.include_router(
    adaptive_review_internal_routes.router,
    prefix="/api/internal/adaptive-review",
    tags=["Adaptive Review Jobs"],
)
app.include_router(intelligence_routes.router, prefix="/api/intelligence", tags=["Intelligence"])
app.include_router(
    location_intel_router, prefix="/api/intelligence", tags=["Location Intelligence"]
)
app.include_router(crm_routes.router, prefix="/api/crm", tags=["CRM Integrations"])
app.include_router(
    dashboard_routes.router,
    prefix="/api/dashboard",
    tags=["Dashboard Hero Chart"],
)
app.include_router(
    workspace_routes.router,
    prefix="/api/workspace",
    tags=["Workspace Integrations"],
)
app.include_router(
    call_capture_router,
    prefix="/api/call-capture",
    tags=["Call Capture"],
)
app.include_router(gamification_routes.router, prefix="/api/gamification", tags=["Gamification"])
app.include_router(analytics_routes.router, prefix="/api/analytics", tags=["Analytics"])
app.include_router(heatmap_routes.router, prefix="/api/heatmap", tags=["Skill Heatmaps"])
app.include_router(health_routes.router, prefix="/api/health", tags=["Health"])
app.include_router(onboarding_routes.router, prefix="/api/onboarding", tags=["Onboarding"])
app.include_router(
    onboarding_rag_routes.router,
    prefix="/api/onboarding/rag",
    tags=["Onboarding RAG Autofill"],
)
app.include_router(
    company_dna_routes.router, prefix="/api/company-dna", tags=["Company Information"]
)
app.include_router(
    company_information_routes.router,
    prefix="/api/company-information",
    tags=["Company Information"],
)
app.include_router(hatch_admin_routes.router, prefix="/api/hatch/admin", tags=["Hatch Admin"])
app.include_router(work_board_routes.router, prefix="/api/work-board", tags=["Work Board"])
app.include_router(teams_routes.router, prefix="/api/teams", tags=["Teams"])
app.include_router(teams_routes.internal_router, prefix="/api", tags=["Teams Jobs"])
app.include_router(rep_goals_routes.router, prefix="/api/rep-goals", tags=["Rep Goals"])
app.include_router(rep_overview_routes.router, prefix="/api/overview", tags=["Rep Overview"])
app.include_router(digest_routes.router, prefix="/api/digests", tags=["Daily Digests"])
app.include_router(digest_routes.cron_router, prefix="/api/internal/cron", tags=["Daily Digests"])
app.include_router(
    company_intelligence_router,
    prefix="/api/hatch/admin",
    tags=["Hatch Company Intelligence"],
)
app.include_router(hatch_ai_routes.router, prefix="/api/hatch/ai", tags=["Hatch AI"])
app.include_router(
    hatch_leaderboard_routes.router,
    prefix="/api/hatch",
    tags=["Hatch Leaderboard"],
)
app.include_router(hatch_learning_routes.router, prefix="/api/hatch/learn", tags=["Hatch Learning"])
app.include_router(
    hatch_monitoring_routes.router,
    prefix="/api/hatch/admin",
    tags=["Hatch Admin Monitoring"],
)
app.include_router(
    hatch_placement_routes.router,
    prefix="/api/hatch/placement",
    tags=["Hatch Placement"],
)
app.include_router(invitation_routes.router, prefix="/api/invitations", tags=["Team Invitations"])
app.include_router(billing_router, prefix="/api/billing", tags=["Billing"])
app.include_router(billing_v1_router, prefix="/api/v1", tags=["Stripe"])
app.include_router(morning_huddle_routes.router, prefix="/api/v1", tags=["Morning Huddle"])
app.include_router(admin_portal_routes.router, prefix="/api/admin", tags=["Admin Portal"])
app.include_router(admin_connector_routes.router, prefix="/api/admin", tags=["Admin Portal"])
from app.features.revenue import connect_routes as revenue_connect_routes
from app.features.revenue import routes as revenue_routes

app.include_router(revenue_routes.router, prefix="/api", tags=["Revenue Coaching"])
app.include_router(revenue_connect_routes.router)
app.include_router(call_review_routes.router, prefix="/api/v1", tags=["Call Review"])
app.include_router(analytics_hub_routes.router, prefix="/api/v1", tags=["Analytics Hub"])
app.include_router(admin_stores_routes.router, prefix="/api/v1", tags=["Admin Stores"])
app.include_router(billing_agent_router, prefix="/api/v1/agent", tags=["Paid Agent"])
# Internal SalesNest ops console (clients / engagement / metering / …)
app.include_router(platform_ops_router, prefix="/api/v1", tags=["Platform Ops"])
app.include_router(
    org_provision_routes.router,
    prefix="/api/internal",
    tags=["Internal Provisioning"],
)
app.include_router(settings_routes.router, prefix="/api", tags=["Settings"])
app.include_router(team_calls_routes.router, prefix="/api/team", tags=["Team Calls"])
app.include_router(support_agent_routes.router, prefix="/api/support", tags=["Support Agent"])
app.include_router(
    hatch_courses_routes.router,
    prefix="/api/hatch/courses",
    tags=["Hatch Courses"],
)
app.include_router(
    course_engine_routes.router,
    prefix="/api/courses",
    tags=["Course Engine"],
)
app.include_router(
    visual_assets_routes.router,
    prefix="/api/hatch/visual-assets",
    tags=["Hatch Visual Assets"],
)
# Browser calls /api/landing/* (same-origin). Prod ALB routes /api/* to this
# service, so those paths must exist here — Next.js landing proxies are local-only.
app.include_router(
    landing_routes.router,
    prefix="/api/landing",
    tags=["Landing"],
)
app.include_router(
    landing_routes.router,
    prefix="/api/public/landing",
    tags=["Landing"],
)
app.include_router(
    playground_routes.router,
    prefix="/api/playground",
    tags=["Playground"],
)
app.include_router(
    practice_persona_routes.router,
    prefix="/api/practice/personas",
    tags=["Practice personas"],
)
app.include_router(client_compat_routes.router)

# Voice training — LiveKit token + internal agent hooks (worker: apps/voice-agent)
app.include_router(voice_livekit_router, prefix="/api")
