"""Deals, coaching, review queue, live coaching, and hiring — mounted at /api."""

from __future__ import annotations

import logging
from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.exc import ProgrammingError

from app.features.admin_portal.routes import _call as portal_call
from app.features.auth import AuthContext, require_admin, require_org

from . import coach, hiring, practice, review
from . import schemas as s
from . import scoring, service, whisper

logger = logging.getLogger(__name__)

router = APIRouter()
member = Depends(require_org())
admin = Depends(require_admin())
OK = {"ok": True}


def _call(fn, *args):
    try:
        return portal_call(fn, *args)
    except HTTPException as e:
        cause = e.__cause__
        if e.status_code == 503 and isinstance(cause, ProgrammingError):
            logger.error("Run apply_revenue_coaching_migration.py: %s", cause.orig)
            raise HTTPException(
                503, "The revenue coaching database migration hasn't been applied yet."
            ) from cause
        raise


def _done(fn, *args):
    _call(fn, *args)
    return OK


# --- coaching ---


@router.get("/coaching/context")
def get_context(auth: AuthContext = member):
    return _call(service.get_context, auth)


@router.get("/coaching/kpis")
def get_kpis(days: int = Query(30, ge=7, le=365), auth: AuthContext = member):
    return _call(scoring.kpis, auth, days)


@router.get("/coaching/calls")
def list_calls(
    source: Literal["all", "real", "practice"] = "real",
    days: int = Query(90, ge=1, le=365),
    unlinked: bool = False,
    auth: AuthContext = member,
):
    return _call(scoring.list_calls, auth, source, days, unlinked)


@router.get("/coaching/calls/{call_id}")
def get_call(call_id: UUID, auth: AuthContext = member):
    return _call(scoring.get_call, auth, call_id)


@router.post("/coaching/evaluations")
def evaluate(body: s.EvaluateIn, auth: AuthContext = member):
    return _call(scoring.evaluate, auth, body)


@router.get("/coaching/practice")
def get_practice(auth: AuthContext = member):
    return _call(practice.overview, auth)


@router.post("/coaching/bots", status_code=201)
def create_bot(body: s.RepBotIn, auth: AuthContext = member):
    return _call(practice.create_bot, auth, body)


@router.delete("/coaching/bots/{bot_id}")
def delete_bot(bot_id: UUID, auth: AuthContext = member):
    return _done(practice.delete_bot, auth, bot_id)


@router.post("/coaching/drills", status_code=201)
def start_drill(body: s.DrillIn, auth: AuthContext = member):
    return _call(practice.start_drill, auth, body.skill_id)


# --- deals ---


@router.get("/deals")
def list_deals(status: Optional[s.DealStatus] = None, auth: AuthContext = member):
    return _call(service.list_deals, auth, status)


@router.post("/deals", status_code=201)
def create_deal(body: s.DealCreate, auth: AuthContext = member):
    return _call(service.create_deal, auth, body)


@router.patch("/deals/{deal_id}")
def update_deal(deal_id: UUID, body: s.DealUpdate, auth: AuthContext = member):
    return _call(service.update_deal, auth, deal_id, body)


@router.delete("/deals/{deal_id}")
def delete_deal(deal_id: UUID, auth: AuthContext = member):
    return _done(service.delete_deal, auth, deal_id)


@router.get("/deals/{deal_id}/coach")
def get_coach(deal_id: UUID, auth: AuthContext = member):
    return _call(coach.get_coach, auth, deal_id)


@router.post("/deals/{deal_id}/coach/refresh")
def refresh_coach(deal_id: UUID, auth: AuthContext = member):
    return _call(coach.refresh, auth, deal_id)


@router.post("/deals/{deal_id}/kota-chat")
def kota_chat(deal_id: UUID, body: s.DealChatIn, auth: AuthContext = member):
    return _call(coach.chat, auth, deal_id, body.message)


@router.post("/deals/{deal_id}/stakeholders", status_code=201)
def add_stakeholder(deal_id: UUID, body: s.StakeholderIn, auth: AuthContext = member):
    return _call(service.add_stakeholder, auth, deal_id, body)


@router.put("/deals/{deal_id}/stakeholders/{sid}")
def update_stakeholder(deal_id: UUID, sid: UUID, body: s.StakeholderIn, auth: AuthContext = member):
    return _call(service.update_stakeholder, auth, deal_id, sid, body)


@router.delete("/deals/{deal_id}/stakeholders/{sid}")
def delete_stakeholder(deal_id: UUID, sid: UUID, auth: AuthContext = member):
    return _done(service.delete_stakeholder, auth, deal_id, sid)


@router.post("/deals/{deal_id}/touchpoints", status_code=201)
def add_touchpoint(deal_id: UUID, body: s.TouchpointIn, auth: AuthContext = member):
    return _call(service.add_touchpoint, auth, deal_id, body)


@router.delete("/deals/{deal_id}/touchpoints/{tid}")
def delete_touchpoint(deal_id: UUID, tid: UUID, auth: AuthContext = member):
    return _done(service.delete_touchpoint, auth, deal_id, tid)


@router.post("/deals/{deal_id}/calls")
def link_call(deal_id: UUID, body: s.LinkCallIn, auth: AuthContext = member):
    return _done(service.link_call, auth, deal_id, body.call_id)


@router.post("/deals/{deal_id}/rehearsal", status_code=201)
def rehearse(deal_id: UUID, body: s.DemoPrepIn, auth: AuthContext = member):
    return _call(practice.demo_prep, auth, deal_id, body)


# --- review queue ---


@router.get("/review-queue")
def list_reviews(
    status: Optional[Literal["pending", "approved", "rejected"]] = None, auth: AuthContext = member
):
    return _call(review.list_items, auth, status)


@router.post("/review-queue", status_code=201)
def create_review(body: s.ReviewCreate, auth: AuthContext = member):
    return _call(review.create_item, auth, body)


@router.post("/review-queue/{item_id}/approve")
def approve(item_id: UUID, body: Optional[s.ApproveIn] = None, auth: AuthContext = member):
    return _call(review.approve, auth, item_id, body or s.ApproveIn())


@router.post("/review-queue/{item_id}/reject")
def reject(item_id: UUID, auth: AuthContext = member):
    return _call(review.reject, auth, item_id)


# --- whisper ---

WhisperToken = Header("", alias="X-Whisper-Token", max_length=100)


@router.get("/whisper/collateral")
def list_collateral(auth: AuthContext = member):
    return _call(whisper.list_collateral, auth)


@router.post("/whisper/collateral", status_code=201)
def add_collateral(body: s.CollateralIn, auth: AuthContext = admin):
    return _call(whisper.add_collateral, auth, body)


@router.delete("/whisper/collateral/{cid}")
def remove_collateral(cid: UUID, auth: AuthContext = admin):
    return _done(whisper.remove_collateral, auth, cid)


@router.post("/whisper/sessions", status_code=201)
def start_whisper(body: s.WhisperStartIn, auth: AuthContext = member):
    return _call(whisper.start, auth, body.deal_id)


@router.post("/whisper/sessions/{sid}/stream")
def whisper_stream(
    sid: UUID, body: s.WhisperPromptIn, token: str = WhisperToken, auth: AuthContext = member
):
    job = _call(whisper.prepare, auth, sid, token, body)
    return StreamingResponse(
        whisper.stream(job),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/whisper/sessions/{sid}/collateral", status_code=201)
def dispatch(sid: UUID, body: s.DispatchIn, token: str = WhisperToken, auth: AuthContext = member):
    return _call(whisper.dispatch, auth, sid, token, body)


@router.delete("/whisper/sessions/{sid}")
def end_whisper(sid: UUID, token: str = WhisperToken, auth: AuthContext = member):
    return _done(whisper.end, auth, sid, token)


# --- hiring ---


@router.get("/hiring/assessments")
def list_assessments(auth: AuthContext = admin):
    return _call(hiring.list_all, auth)


@router.post("/hiring/assessments", status_code=201)
def create_assessment(body: s.AssessmentIn, auth: AuthContext = admin):
    return _call(hiring.create, auth, body)


@router.delete("/hiring/assessments/{aid}")
def revoke_assessment(aid: UUID, auth: AuthContext = admin):
    return _done(hiring.revoke, auth, aid)


# The candidate token travels in a header so it stays out of access logs.
AssessToken = Header("", alias="X-Assessment-Token", max_length=100)


def _public(response: Response, fn, *args):
    response.headers["Cache-Control"] = "no-store"
    return _call(fn, *args)


@router.get("/assess")
def assess_view(response: Response, token: str = AssessToken):
    return _public(response, hiring.view, token)


@router.post("/assess/start")
def assess_start(response: Response, token: str = AssessToken):
    return _public(response, hiring.begin, token)


@router.post("/assess/reply")
def assess_reply(body: s.TurnIn, response: Response, token: str = AssessToken):
    return _public(response, hiring.reply, token, body)


@router.post("/assess/finish")
def assess_finish(response: Response, token: str = AssessToken):
    return _public(response, hiring.finish, token)
