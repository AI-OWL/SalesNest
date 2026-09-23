from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.schemas.assistant import AssistantChatRequest, AssistantChatResponse
from app.features.platform_ops.services.assistant.context import build_platform_context
from app.features.platform_ops.services.assistant.llm import generate_reply


async def chat(db: AsyncSession, payload: AssistantChatRequest) -> AssistantChatResponse:
    context = await build_platform_context(db, message=payload.message.strip())
    reply, used_llm = await generate_reply(
        user_message=payload.message.strip(),
        history=payload.history,
        context=context,
    )
    return AssistantChatResponse(
        reply=reply,
        generated_at=datetime.now(timezone.utc),
        used_llm=used_llm,
    )
