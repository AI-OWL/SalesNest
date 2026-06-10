from fastapi import APIRouter

from .team_routes import router as team_router

router = APIRouter(prefix="/settings", tags=["Settings"])
router.include_router(team_router)
