"""HTTP routes for the tenant-safe support agent."""

from __future__ import annotations

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.context import AuthContext, require_org
from app.features.support_agent import service
from app.features.support_agent.schemas import (
    ChatRequest,
    ChatResponse,
    ConversationOut,
    CreateTicketRequest,
    TicketOut,
)

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/chat", response_model=ChatResponse)
async def support_chat(
    payload: ChatRequest,
    auth: AuthContext = Depends(require_org()),
    db: Session = Depends(get_db),
) -> ChatResponse:
    """
    Chat with SalesNest Support.

    organization_id and role are taken from the JWT profile only — never from the body.
    """
    try:
        out = await service.handle_chat(
            db,
            org_id=auth.org_id,
            user_id=auth.user_id,
            role_raw=auth.role,
            message=payload.message,
            conversation_id=payload.conversation_id,
            create_ticket_flag=payload.create_ticket,
            priority=payload.priority,
            ticket_summary=payload.ticket_summary,
        )
        db.commit()
        return out
    except Exception as exc:
        db.rollback()
        logger.exception("support_chat_failed user_id=%s", auth.user_id)
        raise HTTPException(status_code=500, detail="Support agent failed") from exc


@router.get("/conversations/{conversation_id}", response_model=ConversationOut)
def get_support_conversation(
    conversation_id: UUID,
    auth: AuthContext = Depends(require_org()),
    db: Session = Depends(get_db),
) -> ConversationOut:
    out = service.get_conversation(
        db,
        org_id=auth.org_id,
        user_id=auth.user_id,
        conversation_id=conversation_id,
    )
    if not out:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return out


@router.post("/tickets", response_model=TicketOut)
async def create_support_ticket(
    payload: CreateTicketRequest,
    auth: AuthContext = Depends(require_org()),
    db: Session = Depends(get_db),
) -> TicketOut:
    try:
        out = await service.create_ticket(
            db,
            org_id=auth.org_id,
            user_id=auth.user_id,
            role=auth.role,
            payload=payload,
        )
        db.commit()
        return out
    except Exception as exc:
        db.rollback()
        logger.exception("support_ticket_failed user_id=%s", auth.user_id)
        raise HTTPException(status_code=500, detail="Could not create support ticket") from exc
