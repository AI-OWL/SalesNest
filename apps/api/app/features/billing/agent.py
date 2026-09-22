"""
Payment-gated LangGraph agent stream.

The org must be active or trialing. past_due / canceled → HTTP 402.
Tokens are streamed as SSE so the Next.js UI can render them live.
"""

from __future__ import annotations

import json
import logging
from typing import Any, AsyncIterator, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database import DATABASE_URL, get_db
from app.features.auth.context import AuthContext, require_org
from app.models.billing import MeetingAnalysis

from .entitlements import is_access_allowed, resolve_billing_for_org
from .errors import record_processing_error
from .schemas import AgentStreamRequest

logger = logging.getLogger(__name__)

router = APIRouter()

try:
    from sse_starlette.sse import EventSourceResponse
except ImportError:  # pragma: no cover - fallback uses StreamingResponse
    EventSourceResponse = None  # type: ignore[misc, assignment]


def _assert_paid(db: Session, org_id: UUID) -> None:
    resolved = resolve_billing_for_org(db, org_id)
    status = (
        resolved.account.subscription_status if resolved and resolved.account else "none"
    ) or "none"
    if not is_access_allowed(status):
        raise HTTPException(
            status_code=402,
            detail=(
                "Payment required. This workspace is "
                f"'{status}'. An admin or owner needs an active SalesNest subscription."
            ),
        )


def _async_postgres_url() -> str:
    url = DATABASE_URL or ""
    url = url.replace("postgresql+psycopg2://", "postgresql://")
    url = url.replace("postgresql+asyncpg://", "postgresql://")
    return url


_compiled_graph = None
_graph_lock_error: str | None = None


async def _get_graph():
    """Compile a tiny LangGraph with AsyncPostgresSaver when the extras are installed."""
    global _compiled_graph, _graph_lock_error
    if _compiled_graph is not None:
        return _compiled_graph
    if _graph_lock_error:
        return None
    try:
        from typing import TypedDict

        from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
        from langgraph.graph import END, START, StateGraph

        class AgentState(TypedDict):
            org_id: str
            user_id: str
            prompt: str
            answer: str

        async def reply_node(state: AgentState) -> dict[str, Any]:
            answer = await _complete_prompt(state["prompt"], state["org_id"])
            return {"answer": answer}

        builder = StateGraph(AgentState)
        builder.add_node("reply", reply_node)
        builder.add_edge(START, "reply")
        builder.add_edge("reply", END)

        from psycopg_pool import AsyncConnectionPool

        pool = AsyncConnectionPool(
            conninfo=_async_postgres_url(),
            min_size=1,
            max_size=4,
            kwargs={"autocommit": True},
            open=False,
        )
        await pool.open()
        checkpointer = AsyncPostgresSaver(pool)
        await checkpointer.setup()
        _compiled_graph = builder.compile(checkpointer=checkpointer)
        return _compiled_graph
    except Exception as exc:
        _graph_lock_error = str(exc)
        logger.warning("langgraph_checkpointer_unavailable: %s", exc)
        return None


async def _complete_prompt(prompt: str, org_id: str) -> str:
    api_key = (settings.OPENAI_API_KEY or "").strip()
    if not api_key:
        return (
            "SalesNest agent is ready, but OPENAI_API_KEY is not set. "
            f"Your organization {org_id} is on a paid plan."
        )
    try:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=api_key)
        response = await client.chat.completions.create(
            model=settings.DEFAULT_CHAT_MODEL or "gpt-4o-mini",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are the SalesNest workspace agent. Help with coaching, "
                        "meeting recaps, objections, and next actions. If the user "
                        "pastes a meeting transcript, return: executive summary, "
                        "action items, objections, and sentiment."
                    ),
                },
                {"role": "user", "content": prompt},
            ],
            temperature=0.3,
        )
        return (response.choices[0].message.content or "").strip()
    except Exception as exc:
        logger.exception("agent_llm_failed")
        return f"The agent hit an error: {exc}"


def _sse(event: str, data: dict[str, Any]) -> dict[str, str]:
    return {"event": event, "data": json.dumps(data, default=str)}


async def _stream_tokens(
    *,
    db: Session,
    auth: AuthContext,
    prompt: str,
    thread_id: Optional[str],
) -> AsyncIterator[dict[str, str]]:
    org_id = str(auth.org_id)
    yield _sse("status", {"stage": "start", "org_id": org_id})
    graph = await _get_graph()
    answer = ""
    try:
        if graph is not None:
            config = {
                "configurable": {
                    "thread_id": thread_id or f"{org_id}:{auth.user_id}",
                    "user_id": str(auth.user_id),
                    "org_id": org_id,
                }
            }
            yield _sse("tool", {"name": "langgraph", "state": "running"})
            result = await graph.ainvoke(
                {
                    "org_id": org_id,
                    "user_id": str(auth.user_id),
                    "prompt": prompt,
                    "answer": "",
                },
                config=config,
            )
            answer = str(result.get("answer") or "")
        else:
            yield _sse("tool", {"name": "direct_llm", "state": "running"})
            answer = await _complete_prompt(prompt, org_id)

        # Stream the answer in small chunks so the UI can type it out.
        chunk_size = 24
        for i in range(0, len(answer), chunk_size):
            piece = answer[i : i + chunk_size]
            yield _sse("token", {"text": piece})

        if _looks_like_meeting(prompt):
            row = MeetingAnalysis(
                org_id=auth.org_id,
                created_by_id=auth.user_id,
                executive_summary=answer[:4000],
                action_items=[],
                objections=[],
                sentiment=None,
                source="agent_stream",
            )
            db.add(row)
            db.commit()
            yield _sse("saved", {"meeting_analysis_id": str(row.id)})

        yield _sse("done", {"ok": True})
    except Exception as exc:
        record_processing_error(
            None,
            stage="agent_stream",
            exc=exc,
            organization_id=auth.org_id,
        )
        yield _sse("error", {"message": "Agent failed. The error was recorded."})


def _looks_like_meeting(prompt: str) -> bool:
    lower = prompt.lower()
    return any(word in lower for word in ("transcript", "meeting", "call recap", "discovery call"))


@router.post("/stream")
async def agent_stream(
    payload: AgentStreamRequest,
    request: Request,
    auth: AuthContext = Depends(require_org()),
    db: Session = Depends(get_db),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    _assert_paid(db, auth.org_id)

    async def event_publisher():
        if await request.is_disconnected():
            return
        async for item in _stream_tokens(
            db=db,
            auth=auth,
            prompt=payload.message,
            thread_id=payload.thread_id,
        ):
            yield item

    if EventSourceResponse is not None:
        return EventSourceResponse(event_publisher())

    async def raw():
        async for item in event_publisher():
            yield f"event: {item['event']}\ndata: {item['data']}\n\n"

    return StreamingResponse(
        raw(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )
