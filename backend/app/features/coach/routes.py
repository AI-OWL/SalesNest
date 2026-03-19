"""
AI Coach Chat — post-call debrief with GPT-4o streaming.

Routes:
  POST /api/coach/{call_id}/chat         → send message, stream response
  GET  /api/coach/{call_id}/history      → get conversation history
  POST /api/coach/{call_id}/start        → initialize coach context
"""
from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.config import settings
from app.database import get_db_session
from app.features.auth.routes import get_current_user
from app.models import SessionScore, TrainingSession

logger = logging.getLogger(__name__)
router = APIRouter()

# In-memory chat history (keyed by call_id; in production: persist to DB)
_chat_histories: dict[str, list[dict]] = {}
_coach_contexts: dict[str, str] = {}


# ─── DTOs ─────────────────────────────────────────────────────────────────────

class ChatMessage(BaseModel):
    role: str
    content: str
    timestamp: Optional[str] = None


class ChatRequest(BaseModel):
    message: str


class ChatHistoryResponse(BaseModel):
    call_id: str
    messages: List[ChatMessage]


# ─── Context builder ──────────────────────────────────────────────────────────

def _build_coach_context(session, score, emotion_summary: dict) -> str:
    """Build the GPT-4o system prompt for the coaching session."""
    persona_name = "Unknown Persona"
    persona_brief = ""
    if hasattr(session, 'persona') and session.persona:
        persona_name = getattr(session.persona, 'name', persona_name)
        persona_brief = getattr(session.persona, 'description', '')

    ocean_score = score.overall_score if score else "N/A"
    grade = "N/A"
    if isinstance(ocean_score, (int, float)):
        grade = "A" if ocean_score > 85 else "B" if ocean_score > 70 else "C" if ocean_score > 55 else "D"

    # Format skill deltas from emotion summary
    strongest = emotion_summary.get("strongest_dimension", "confidence")
    weakest = emotion_summary.get("weakest_dimension", "hesitation")
    dim_scores = emotion_summary.get("dimension_scores", {})
    dim_text = "\n".join([f"  - {k}: {v*100:.0f}%" for k, v in dim_scores.items()]) if dim_scores else "  - No emotion data"

    return f"""You are an expert sales coach reviewing a practice call that just happened.
You have full context of this session. Your role is to help the rep improve through Socratic questioning.

CALL SUMMARY:
- Persona: {persona_name}
- Brief: {persona_brief}
- Score: {ocean_score}/100 (Grade {grade})
- Strongest emotional dimension: {strongest}
- Weakest emotional dimension: {weakest}

EMOTION PROFILE:
{dim_text}

COACHING STYLE RULES:
1. Use Socratic questioning — ask questions that make them discover insights themselves
2. Be specific — reference exact dimensions or moments when possible
3. Celebrate what worked before addressing what didn't
4. Keep responses under 100 words unless asked to elaborate
5. Never say "As an AI coach"
6. Never give generic advice not grounded in THIS call
7. Never give more than 3 pieces of feedback at once
8. Ask "What do you think you could have done differently?" before giving the answer

Start by acknowledging one thing they did well, then ask one Socratic question about their weakest area.
"""


async def _get_or_build_context(call_id: str, user_id: str) -> str:
    """Get cached context or build from DB."""
    if call_id in _coach_contexts:
        return _coach_contexts[call_id]

    with get_db_session() as db:
        session = db.query(TrainingSession).filter(
            TrainingSession.id == call_id,
            TrainingSession.user_id == user_id,
        ).first()

        score = None
        if session:
            score = db.query(SessionScore).filter(
                SessionScore.session_id == call_id
            ).order_by(SessionScore.created_at.desc()).first()

    # Get emotion summary if available
    try:
        from app.features.emotion.routes import get_session_frames
        from voice.emotion.analyzer import compute_ocean_match
        frames = get_session_frames(call_id)
        emotion_summary = compute_ocean_match(frames, {"O": 50, "C": 60, "E": 65, "A": 60, "N": 40}) if frames else {}
    except Exception:
        emotion_summary = {}

    context = _build_coach_context(session, score, emotion_summary)
    _coach_contexts[call_id] = context
    return context


# ─── Routes ───────────────────────────────────────────────────────────────────

@router.post("/coach/{call_id}/start")
async def start_coach_session(call_id: str, current_user=Depends(get_current_user)):
    """Initialize coach context and get opening message."""
    user_id = current_user.get("sub") if isinstance(current_user, dict) else str(current_user.id)

    context = await _get_or_build_context(call_id, user_id)

    # Send opening message
    if call_id not in _chat_histories:
        _chat_histories[call_id] = []
        # Generate opening message
        try:
            from openai import AsyncOpenAI
            client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
            resp = await client.chat.completions.create(
                model="gpt-4o",
                messages=[
                    {"role": "system", "content": context},
                    {"role": "user", "content": "Please give me an opening debrief of my call."},
                ],
                max_tokens=150,
                temperature=0.7,
            )
            opening = resp.choices[0].message.content or "Let's review your call! What stood out to you?"
        except Exception as e:
            logger.warning(f"Could not generate opening message: {e}")
            opening = "Great call! Let's review what happened. What moment stood out most to you?"

        _chat_histories[call_id].append({
            "role": "assistant",
            "content": opening,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        })

    return {
        "status": "ready",
        "messages": _chat_histories[call_id],
    }


@router.post("/coach/{call_id}/chat")
async def coach_chat(call_id: str, body: ChatRequest, current_user=Depends(get_current_user)):
    """Stream a coach response to the rep's message."""
    user_id = current_user.get("sub") if isinstance(current_user, dict) else str(current_user.id)

    context = await _get_or_build_context(call_id, user_id)

    # Add user message to history
    if call_id not in _chat_histories:
        _chat_histories[call_id] = []
    _chat_histories[call_id].append({
        "role": "user",
        "content": body.message,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })

    # Build messages for API call
    messages = [{"role": "system", "content": context}]
    messages += [{"role": m["role"], "content": m["content"]} for m in _chat_histories[call_id]]

    async def stream_response():
        full_response = ""
        try:
            from openai import AsyncOpenAI
            client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
            async with client.chat.completions.stream(
                model="gpt-4o",
                messages=messages,
                max_tokens=200,
                temperature=0.7,
            ) as stream:
                async for chunk in stream:
                    delta = chunk.choices[0].delta.content if chunk.choices else None
                    if delta:
                        full_response += delta
                        yield f"data: {json.dumps({'delta': delta})}\n\n"

            # Store assistant response
            _chat_histories[call_id].append({
                "role": "assistant",
                "content": full_response,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            })
            yield f"data: {json.dumps({'done': True})}\n\n"

        except ImportError:
            msg = "AI coaching requires OpenAI to be configured."
            yield f"data: {json.dumps({'delta': msg})}\n\n"
            yield f"data: {json.dumps({'done': True})}\n\n"
        except Exception as e:
            logger.error(f"Coach stream error: {e}")
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(stream_response(), media_type="text/event-stream")


@router.get("/coach/{call_id}/history", response_model=ChatHistoryResponse)
async def get_chat_history(call_id: str, current_user=Depends(get_current_user)):
    """Return the coaching conversation history."""
    messages = _chat_histories.get(call_id, [])
    return ChatHistoryResponse(
        call_id=call_id,
        messages=[ChatMessage(**m) for m in messages],
    )
