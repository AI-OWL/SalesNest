"""FastAPI routers: public workplace API, internal service API, intelligence routes."""

from .routes import router as workplace_router
from .internal_routes import router as workplace_internal_router
from .intelligence_routes import router as workplace_intelligence_router

__all__ = [
    "workplace_router",
    "workplace_internal_router",
    "workplace_intelligence_router",
]
