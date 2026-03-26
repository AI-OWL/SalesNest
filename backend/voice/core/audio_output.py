"""
Audio Output — WebSocket message helpers.

All message types match the existing frontend voiceSessionStore protocol so
that every existing UI component (FloatingCallWindow, CallModal, PlacementCallUI,
ArenaCallLive …) works without modification.

Frontend-expected message shapes:
  {type: "ready",            persona_name: "..."}
  {type: "audio",            data: "<b64_pcm16>"}     ← sets isAISpeaking
  {type: "transcript",       role, data: "..."}        ← field must be `data`
  {type: "response_complete"}                          ← clears isAISpeaking
  {type: "barge_in"}
  {type: "session_ended",    data: {...}}
  {type: "error",            message: "..."}
  {type: "pong"}
"""

import json
from datetime import datetime, timezone
from typing import Any, Dict, Optional


async def send_json(ws, payload: Dict[str, Any]) -> None:
    """Send a JSON control message to the client."""
    try:
        await ws.send_text(json.dumps(payload))
    except Exception:
        pass  # WS already closed


async def send_state(ws, state: str) -> None:
    """
    Map internal state transitions to frontend-understood messages.

    - LISTENING  →  response_complete  (AI finished speaking)
    - BOT_SPEAKING → no-op (frontend infers speaking from audio chunks)
    - PROCESSING →  no-op (frontend infers from absence of audio)
    - BARGE_IN   →  barge_in
    """
    if state in ("listening", "barge_in"):
        if state == "listening":
            await send_json(ws, {"type": "response_complete"})
        else:
            await send_json(ws, {"type": "barge_in"})


async def send_response_complete(ws) -> None:
    """Explicit shortcut: AI has finished speaking."""
    await send_json(ws, {"type": "response_complete"})


async def send_transcript(ws, text: str, role: str = "assistant") -> None:
    """
    Send a transcript entry.  Field is `data` (not `text`) to match
    the frontend store's transcript handler.
    """
    await send_json(
        ws,
        {
            "type": "transcript",
            "role": role,
            "data": text,
            "metadata": {"timestamp": datetime.now(timezone.utc).isoformat()},
        },
    )


async def send_barge_in(ws) -> None:
    await send_json(ws, {"type": "barge_in"})


async def send_session_end(ws, data: Optional[Dict[str, Any]] = None) -> None:
    await send_json(ws, {"type": "session_ended", "data": data or {}})
