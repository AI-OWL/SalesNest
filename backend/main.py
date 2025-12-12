"""
SalesNest FastAPI Application Entry Point
"""
# IMPORTANT: Apply httpx compatibility patch BEFORE any Supabase imports
from app.utils.httpx_compat import ensure_proxy_keyword_support
ensure_proxy_keyword_support()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.features.auth import routes as auth_routes
from app.features.personas import routes as persona_routes
from app.features.training import routes as training_routes
from app.features.scoring import routes as scoring_routes
from app.features.hubspot_integration.routes import router as hubspot_router


app = FastAPI(
    title="SalesNest API",
    description="AI-powered sales training platform",
    version="1.0.0",
)

# CORS configuration - allow both ports for development
allowed_origins = [
    "http://localhost:3000",
    "http://localhost:3001",
    settings.FRONTEND_URL,
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Health check
@app.get("/")
async def root():
    return {"status": "healthy", "service": "SalesNest API"}


@app.get("/health")
async def health_check():
    return {"status": "ok"}


# Include feature routers
app.include_router(auth_routes.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(persona_routes.router, prefix="/api/personas", tags=["Personas"])
app.include_router(training_routes.router, prefix="/api/training", tags=["Training"])
app.include_router(scoring_routes.router, prefix="/api/scoring", tags=["Scoring"])
app.include_router(hubspot_router, prefix="/hubspot", tags=["HubSpot"])