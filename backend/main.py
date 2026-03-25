"""
SalesNest FastAPI Application Entry Point
"""

import logging

import app.models

# Configure logging FIRST
logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
# Set our app modules to INFO level
logging.getLogger("app").setLevel(logging.INFO)

# Create logger instance
logger = logging.getLogger(__name__)

# IMPORTANT: Apply httpx compatibility patch BEFORE any Supabase imports
from app.utils.httpx_compat import ensure_proxy_keyword_support

ensure_proxy_keyword_support()

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import settings
from app.features.admin import routes as admin_routes
from app.features.audit import routes as audit_routes
from app.features.auth import routes as auth_routes
from app.features.crm import routes as crm_routes
from app.features.daily_challenge import routes as daily_challenge_routes
from app.features.gamification import routes as gamification_routes
from app.features.hatch_admin import monitoring_routes as hatch_monitoring_routes
from app.features.hatch_admin import routes as hatch_admin_routes
from app.features.hatch_courses import routes as hatch_courses_routes
from app.features.hatch_learning import routes as hatch_learning_routes
from app.features.hatch_placement import routes as hatch_placement_routes
from app.features.health import routes as health_routes
from app.features.heatmap import routes as heatmap_routes
from app.features.intelligence import routes as intelligence_routes
from app.features.invitations import routes as invitation_routes
from app.features.notifications import routes as notifications_routes
from app.features.onboarding import routes as onboarding_routes
from app.features.personality import routes as personality_routes
from app.features.personas import routes as persona_routes
from app.features.playground import routes as playground_routes
from app.features.scoring import routes as scoring_routes
from app.features.training import routes as training_routes
from voice.compat_router import router as voice_compat_router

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
logging.info(f"CORS allowed origins: {allowed_origins}")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins in development
    allow_credentials=True,
    allow_methods=["*"],  # Allow all methods
    allow_headers=["*"],  # Allow all headers
    expose_headers=["*"],
    max_age=600,
)


# Global exception handlers to ensure CORS headers are always sent
@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    """Ensure CORS headers are sent even on HTTP exceptions"""
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Credentials": "true",
            "Access-Control-Allow-Methods": "*",
            "Access-Control-Allow-Headers": "*",
        },
    )


@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    """Ensure CORS headers are sent even on unhandled exceptions"""
    import traceback

    logger.error(f"Unhandled exception: {exc}\n{traceback.format_exc()}")
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal server error: {str(exc)}"},
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Credentials": "true",
            "Access-Control-Allow-Methods": "*",
            "Access-Control-Allow-Headers": "*",
        },
    )


# Health check
@app.get("/")
async def root():
    return {"status": "healthy", "service": "SalesNest API"}


@app.get("/health")
async def health_check():
    return {"status": "ok"}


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
app.include_router(persona_routes.router, prefix="/api/personas", tags=["Personas"])
app.include_router(training_routes.router, prefix="/api/training", tags=["Training"])
app.include_router(scoring_routes.router, prefix="/api/scoring", tags=["Scoring"])
app.include_router(intelligence_routes.router, prefix="/api/intelligence", tags=["Intelligence"])
app.include_router(crm_routes.router, prefix="/api/crm", tags=["CRM Integrations"])
app.include_router(gamification_routes.router, prefix="/api/gamification", tags=["Gamification"])
app.include_router(
    daily_challenge_routes.router, prefix="/api/daily-challenge", tags=["Daily Challenge"]
)
app.include_router(heatmap_routes.router, prefix="/api/heatmap", tags=["Skill Heatmaps"])
app.include_router(
    personality_routes.router, prefix="/api/personality", tags=["Personality Profiling"]
)
app.include_router(health_routes.router, prefix="/api/health", tags=["Health"])
app.include_router(onboarding_routes.router, prefix="/api/onboarding", tags=["Onboarding"])
app.include_router(
    notifications_routes.router,
    prefix="/api/notifications",
    tags=["Notifications"],
)
app.include_router(hatch_admin_routes.router, prefix="/api/hatch/admin", tags=["Hatch Admin"])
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
app.include_router(
    hatch_courses_routes.router,
    prefix="/api/hatch/courses",
    tags=["Hatch Courses"],
)
app.include_router(
    playground_routes.router,
    prefix="/api/playground",
    tags=["Playground"],
)
app.include_router(admin_routes.router, prefix="/api/admin", tags=["Admin"])
app.include_router(audit_routes.router, prefix="/api/audit", tags=["Audit"])

# Human-parity voice agent — WebSocket at /api/voice/agent/ws/{session_id}
app.include_router(voice_compat_router)
