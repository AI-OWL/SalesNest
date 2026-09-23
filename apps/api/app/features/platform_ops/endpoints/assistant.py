from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.platform_ops.db import get_db
from app.features.platform_ops.schemas.assistant import AssistantChatRequest, AssistantChatResponse
from app.features.platform_ops.services.assistant import chat

router = APIRouter(prefix="/assistant")


@router.post("/chat", response_model=AssistantChatResponse)
async def assistant_chat_endpoint(
    payload: AssistantChatRequest,
    db: AsyncSession = Depends(get_db),
) -> AssistantChatResponse:
    return await chat(db, payload)
