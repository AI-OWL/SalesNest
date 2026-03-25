"""Daily challenge API."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.features.auth.routes import get_current_user

from . import service

router = APIRouter()


class SubmitBody(BaseModel):
    session_id: str
    score: int = Field(..., ge=0, le=100)


@router.get("/today")
async def today_challenge(current_user=Depends(get_current_user)) -> Dict[str, Any]:
    return service.get_today_payload(str(current_user.id))


@router.get("/leaderboard")
async def today_leaderboard(current_user=Depends(get_current_user)) -> List[Dict[str, Any]]:
    rows = service.leaderboard_today(50)
    uid = str(current_user.id)
    for r in rows:
        r["is_you"] = r.get("user_id") == uid
    return rows


@router.get("/dashboard")
async def dashboard(current_user=Depends(get_current_user)) -> Dict[str, Any]:
    return service.dashboard_payload(str(current_user.id))


@router.post("/submit")
async def submit(body: SubmitBody, current_user=Depends(get_current_user)) -> Dict[str, Any]:
    out = service.submit_daily_challenge(str(current_user.id), body.session_id, body.score)
    if not out.get("ok"):
        raise HTTPException(status_code=400, detail=out.get("detail", "Submit failed"))
    return out
