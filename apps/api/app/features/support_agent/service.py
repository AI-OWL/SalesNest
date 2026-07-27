"""
Support agent orchestrator — chat + ticket creation with tenant isolation.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.config import settings
from app.features.hatch_ai.llm import openai_chat_text
from app.features.support_agent.context_builder import build_context, format_context_for_prompt
from app.features.support_agent.intent import detect_intent, suggest_priority
from app.features.support_agent.jira_client import create_jira_issue
from app.features.support_agent.policy import SYSTEM_POLICY, normalize_role
from app.features.support_agent.schemas import (
    ChatResponse,
    CitationOut,
    ConversationMessageOut,
    ConversationOut,
    CreateTicketRequest,
    Priority,
    TicketOut,
)
from app.features.support_agent.slack_client import notify_support_ticket
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.support_agent import SupportConversation, SupportMessage, SupportTicket

logger = logging.getLogger(__name__)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _get_or_create_conversation(
    db: Session,
    *,
    org_id: UUID,
    user_id: UUID,
    role: str,
    conversation_id: Optional[UUID],
) -> SupportConversation:
    if conversation_id:
        convo = (
            db.query(SupportConversation)
            .filter(
                SupportConversation.id == conversation_id,
                SupportConversation.organization_id == org_id,
                SupportConversation.user_id == user_id,
            )
            .first()
        )
        if convo:
            return convo
    convo = SupportConversation(
        organization_id=org_id,
        user_id=user_id,
        role=role,
        status="open",
    )
    db.add(convo)
    db.flush()
    return convo


def _history_for_prompt(db: Session, conversation_id: UUID, org_id: UUID, limit: int = 8) -> str:
    rows = (
        db.query(SupportMessage)
        .filter(
            SupportMessage.conversation_id == conversation_id,
            SupportMessage.organization_id == org_id,
        )
        .order_by(SupportMessage.created_at.desc())
        .limit(limit)
        .all()
    )
    rows = list(reversed(rows))
    return "\n".join(f"{m.role.upper()}: {m.content}" for m in rows)


async def create_ticket(
    db: Session,
    *,
    org_id: UUID,
    user_id: UUID,
    role: str,
    payload: CreateTicketRequest,
) -> TicketOut:
    org = db.query(Organization).filter(Organization.id == org_id).first()
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    org_name = getattr(org, "name", str(org_id))
    email = getattr(profile, "email", str(user_id))

    if payload.conversation_id:
        # Ensure conversation belongs to this org+user
        owned = (
            db.query(SupportConversation.id)
            .filter(
                SupportConversation.id == payload.conversation_id,
                SupportConversation.organization_id == org_id,
                SupportConversation.user_id == user_id,
            )
            .first()
        )
        if not owned:
            payload.conversation_id = None

    desc = (
        f"{payload.description}\n\n"
        f"---\nOrg: {org_name} ({org_id})\n"
        f"Reporter: {email} ({role})\n"
        f"User id: {user_id}\n"
    )
    jira = await create_jira_issue(
        summary=f"[{payload.priority}] {payload.summary}",
        description=desc,
        priority=payload.priority,
        labels=["salesnest-support", f"role-{role}", f"priority-{payload.priority.lower()}"],
    )

    ticket = SupportTicket(
        organization_id=org_id,
        user_id=user_id,
        conversation_id=payload.conversation_id,
        priority=payload.priority,
        summary=payload.summary,
        description=payload.description,
        status="open",
        jira_key=jira.get("key"),
        jira_url=jira.get("url"),
        slack_notified="no",
        meta={"jira_error": jira.get("error")},
    )
    db.add(ticket)
    db.flush()

    slack_ok = await notify_support_ticket(
        priority=payload.priority,
        summary=payload.summary,
        org_name=org_name,
        user_email=email or "unknown",
        role=role,
        jira_key=jira.get("key"),
        jira_url=jira.get("url"),
        ticket_id=str(ticket.id),
    )
    ticket.slack_notified = "yes" if slack_ok else "no"
    db.flush()

    return TicketOut(
        id=ticket.id,
        priority=payload.priority,  # type: ignore[arg-type]
        summary=ticket.summary,
        jira_key=ticket.jira_key,
        jira_url=ticket.jira_url,
        slack_notified=slack_ok,
    )


async def handle_chat(
    db: Session,
    *,
    org_id: UUID,
    user_id: UUID,
    role_raw: str,
    message: str,
    conversation_id: Optional[UUID] = None,
    create_ticket_flag: bool = False,
    priority: Optional[Priority] = None,
    ticket_summary: Optional[str] = None,
) -> ChatResponse:
    role = normalize_role(role_raw)
    intent = detect_intent(message, force_ticket=create_ticket_flag)
    convo = _get_or_create_conversation(
        db,
        org_id=org_id,
        user_id=user_id,
        role=role,
        conversation_id=conversation_id,
    )

    db.add(
        SupportMessage(
            conversation_id=convo.id,
            organization_id=org_id,
            role="user",
            content=message.strip(),
            meta={"intent": intent},
        )
    )
    db.flush()

    ticket_out: Optional[TicketOut] = None
    if intent == "ticket" or create_ticket_flag:
        pri: Priority = priority or suggest_priority(message)  # type: ignore[assignment]
        summary = (ticket_summary or message).strip()[:200]
        ticket_out = await create_ticket(
            db,
            org_id=org_id,
            user_id=user_id,
            role=role,
            payload=CreateTicketRequest(
                conversation_id=convo.id,
                summary=summary if len(summary) >= 5 else f"Support request ({pri})",
                description=message.strip(),
                priority=pri,
            ),
        )

    chunks = build_context(db, org_id=org_id, user_id=user_id, role=role, query=message)
    context_block = format_context_for_prompt(chunks)
    history = _history_for_prompt(db, convo.id, org_id)

    system = (
        f"{SYSTEM_POLICY}\n\nROLE: {role}\nORG_ID: {org_id}\n"
        "If a ticket was just created, confirm it briefly with the priority and Jira key if present.\n"
    )
    if role == "admin":
        system += (
            "ADMIN MODE: Answer with concrete names and numbers from CONTEXT — "
            "roster, sales-rep status, seat limit, seats used/remaining, plan type, "
            "DNA, integrations. Never refuse tenant facts that appear in CONTEXT. "
            "Never tell an admin to ask an admin. Never say you lack seat-limit numbers "
            "when Billing / plan / seats is present.\n"
        )
    user_prompt = (
        f"CONTEXT:\n{context_block}\n\n"
        f"RECENT_CHAT:\n{history or '(none)'}\n\n"
        f"USER_MESSAGE:\n{message.strip()}\n"
    )
    if ticket_out:
        user_prompt += (
            f"\nTICKET_CREATED: id={ticket_out.id} priority={ticket_out.priority} "
            f"jira={ticket_out.jira_key or 'pending'} slack={ticket_out.slack_notified}\n"
        )

    if not (settings.OPENAI_API_KEY or "").strip():
        reply = (
            "I'm Nestor — I can help with your workspace, but the AI model "
            "is not configured yet (OPENAI_API_KEY). "
        )
        if ticket_out:
            reply += (
                f"I created a {ticket_out.priority} ticket"
                + (f" ({ticket_out.jira_key})" if ticket_out.jira_key else "")
                + "."
            )
        else:
            reply += "Ask me how to assign courses, find Programs, or create a support ticket."
    else:
        reply = await openai_chat_text(system, user_prompt, temperature=0.15)

    suggested: list[str] = []
    if role == "admin":
        suggested = [
            "What is my sales reps' status?",
            "What plan am I on?",
            "Create a support ticket",
        ]
    else:
        suggested = [
            "Where are my courses?",
            "How do I start a voice call?",
            "Create a support ticket",
        ]

    citations = [
        CitationOut(source=c.source, title=c.title)
        for c in chunks
        if c.source in ("product_help", "company_dna")
    ][:6]

    db.add(
        SupportMessage(
            conversation_id=convo.id,
            organization_id=org_id,
            role="assistant",
            content=reply,
            meta={
                "intent": intent,
                "citations": [c.model_dump() for c in citations],
                "ticket_id": str(ticket_out.id) if ticket_out else None,
            },
        )
    )
    convo.updated_at = _utcnow()
    db.flush()

    return ChatResponse(
        conversation_id=convo.id,
        reply=reply,
        intent=intent,
        citations=citations,
        suggested_actions=suggested,
        ticket=ticket_out,
        meta={"role": role, "chunk_count": len(chunks)},
    )


def get_conversation(
    db: Session, *, org_id: UUID, user_id: UUID, conversation_id: UUID
) -> Optional[ConversationOut]:
    convo = (
        db.query(SupportConversation)
        .filter(
            SupportConversation.id == conversation_id,
            SupportConversation.organization_id == org_id,
            SupportConversation.user_id == user_id,
        )
        .first()
    )
    if not convo:
        return None
    messages = (
        db.query(SupportMessage)
        .filter(
            SupportMessage.conversation_id == convo.id,
            SupportMessage.organization_id == org_id,
        )
        .order_by(SupportMessage.created_at.asc())
        .all()
    )
    return ConversationOut(
        id=convo.id,
        status=convo.status,
        messages=[
            ConversationMessageOut(
                id=m.id,
                role=m.role,
                content=m.content,
                created_at=m.created_at.isoformat() if m.created_at else "",
            )
            for m in messages
        ],
    )
