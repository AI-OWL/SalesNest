"""Lead ingestion webhooks + authenticated pipeline & intelligence APIs."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session
from starlette.responses import Response

from app.config import settings
from app.database import get_db, get_db_session
from app.features.auth.context import AuthContext, get_auth_context
from app.features.leads.ai_enrichment import run_full_intelligence_pipeline
from app.features.leads.authz import user_can_access_lead
from app.features.leads.persistence import get_org_google_lead_webhook_key
from app.features.leads.sources.google_source import GoogleLeadSource
from app.features.leads.sources.meta_source import MetaLeadSource
from app.features.leads.sources.tiktok_source import TikTokLeadSource
from app.models.leads import Lead

logger = logging.getLogger(__name__)

router = APIRouter()


def _lead_scope_query(db: Session, auth: AuthContext):
    if auth.org_id:
        return db.query(Lead).filter(Lead.organization_id == auth.org_id)
    return db.query(Lead).filter(Lead.user_id == auth.user_id)


async def _intel_background(lead_id: UUID) -> None:
    with get_db_session() as db:
        await run_full_intelligence_pipeline(lead_id, db)


def _schedule_pipeline(background_tasks: BackgroundTasks, lead_ids: list[str]) -> None:
    for lid in lead_ids:
        try:
            background_tasks.add_task(_intel_background, UUID(lid))
        except ValueError:
            continue


# --- Authenticated pipeline (declare before /{lead_id} routes) ---


@router.get("/pipeline/stats")
async def lead_pipeline_stats(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    """Aggregates for dashboard header (60s refresh)."""
    q = _lead_scope_query(db, auth)
    rows = q.order_by(Lead.created_at.desc()).limit(2000).all()
    start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    today = 0
    hot = 0
    scores: list[float] = []
    for lead in rows:
        ca = lead.created_at
        if ca is not None:
            c = ca if ca.tzinfo else ca.replace(tzinfo=timezone.utc)
            if c >= start:
                today += 1
        md = lead.lead_metadata or {}
        if md.get("priority") == "hot":
            hot += 1
        s = md.get("ai_score")
        if isinstance(s, (int, float)):
            scores.append(float(s))
    avg = round(sum(scores) / len(scores)) if scores else 0
    return {
        "today_leads": today,
        "hot_leads": hot,
        "avg_score": min(100, max(0, int(avg))),
        "response_minutes": 3,
        "total_in_view": len(rows),
    }


@router.get("/pipeline")
async def lead_pipeline_list(
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
    limit: int = Query(100, ge=1, le=500),
):
    """Org- or user-scoped leads with intelligence preview fields."""
    q = _lead_scope_query(db, auth)
    leads = q.order_by(Lead.created_at.desc()).limit(limit).all()
    out: list[dict[str, Any]] = []
    for lead in leads:
        md = lead.lead_metadata or {}
        bp = md.get("buyer_persona") if isinstance(md.get("buyer_persona"), dict) else {}
        out.append(
            {
                "id": str(lead.id),
                "first_name": lead.first_name,
                "last_name": lead.last_name,
                "source": lead.source,
                "created_at": lead.created_at.isoformat() if lead.created_at else None,
                "enrichment_status": lead.enrichment_status,
                "ai_score": md.get("ai_score"),
                "ai_urgency": md.get("ai_urgency"),
                "priority": md.get("priority"),
                "persona_name": bp.get("name"),
                "persona_emoji": bp.get("emoji"),
                "one_line_summary": bp.get("summary") or md.get("ai_summary"),
                "estimated_annual_income": bp.get("estimated_income"),
                "estimated_credit_tier": bp.get("credit_tier"),
                "max_vehicle_price": bp.get("max_vehicle_price"),
                "top_vehicle_match": bp.get("top_vehicle_match"),
            }
        )
    return {"leads": out}


@router.get("/{lead_id}/intelligence")
async def get_lead_intelligence(
    lead_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    lead = db.query(Lead).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    if not user_can_access_lead(lead, user_id=auth.user_id, org_id=auth.org_id):
        raise HTTPException(status_code=403, detail="Not authorized")

    md = lead.lead_metadata or {}
    if not md.get("buyer_persona"):
        await run_full_intelligence_pipeline(lead_id, db)
        db.refresh(lead)
        md = lead.lead_metadata or {}

    priority = md.get("priority") or "warm"
    return {
        "lead_id": str(lead.id),
        "first_name": lead.first_name,
        "last_name": lead.last_name,
        "source": lead.source,
        "created_at": lead.created_at.isoformat() if lead.created_at else None,
        "ai_score": md.get("ai_score"),
        "ai_urgency": md.get("ai_urgency"),
        "priority": priority,
        "enriched_profile": md.get("enriched_profile", {}),
        "buyer_persona": md.get("buyer_persona", {}),
        "enrichment_status": lead.enrichment_status,
        "intelligence_timeline": md.get("intelligence_timeline", []),
    }


# --- Public webhooks ---


@router.get("/webhook/facebook")
async def meta_lead_webhook_verify(request: Request):
    """Meta subscription verification (Graph sends GET with hub.* query params)."""
    params = dict(request.query_params)
    if params.get("hub.verify_token") != settings.META_VERIFY_TOKEN:
        raise HTTPException(status_code=403, detail="Invalid verify token")
    return Response(content=params.get("hub.challenge", ""), media_type="text/plain")


@router.post("/webhook/facebook")
async def meta_lead_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    org_id: UUID = Query(
        ..., description="SalesNest organization that owns this Meta page connection"
    ),
    db: Session = Depends(get_db),
):
    raw = await request.body()
    try:
        payload = json.loads(raw.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as e:
        raise HTTPException(status_code=400, detail="Invalid JSON body") from e

    sig = request.headers.get("X-Hub-Signature-256", "")
    source = MetaLeadSource()
    try:
        ids = await source.handle_webhook(
            raw, payload, sig, settings.META_APP_SECRET or "", db, org_id
        )
    except ValueError as e:
        raise HTTPException(status_code=401, detail=str(e)) from e
    db.commit()
    _schedule_pipeline(background_tasks, ids)
    return {"created": len(ids), "lead_ids": ids}


@router.post("/webhook/tiktok")
async def tiktok_lead_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    org_id: UUID = Query(...),
    db: Session = Depends(get_db),
):
    try:
        payload = await request.json()
    except Exception as e:
        raise HTTPException(status_code=400, detail="Invalid JSON body") from e

    source = TikTokLeadSource()
    ids = await source.handle_webhook(payload, org_id, db)
    db.commit()
    _schedule_pipeline(background_tasks, ids)
    return {"created": len(ids), "lead_ids": ids}


@router.post("/webhook/google")
async def google_lead_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
    org_id: UUID = Query(...),
    db: Session = Depends(get_db),
):
    try:
        payload = await request.json()
    except Exception as e:
        raise HTTPException(status_code=400, detail="Invalid JSON body") from e

    expected = get_org_google_lead_webhook_key(db, org_id)
    if not expected or payload.get("google_key") != expected:
        raise HTTPException(status_code=403, detail="Invalid google_key")

    source = GoogleLeadSource()
    ids = await source.handle_webhook(payload, org_id, db)
    db.commit()
    _schedule_pipeline(background_tasks, ids)
    return {"lead_ids": ids}
