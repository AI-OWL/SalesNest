"""Recall.ai — schedule meeting bots and normalize webhooks."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import UUID

import httpx

from app.call_capture.contracts import BotJoinRequestV1
from app.config import settings

logger = logging.getLogger(__name__)

RECALL_API_BASE = "https://api.recall.ai/api/v1"


class RecallBotAdapter:
    def __init__(self, api_key: Optional[str] = None):
        self.api_key = (api_key or settings.RECALL_API_KEY or "").strip()

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key)

    async def schedule_bot(
        self,
        request: BotJoinRequestV1,
        *,
        session_id: UUID,
        gateway_ws_url: str,
    ) -> Dict[str, Any]:
        if not self.is_configured:
            return {"status": "skipped", "reason": "recall_not_configured"}

        bot_name = getattr(settings, "RECALL_BOT_NAME", "AI Insights Agent") or "AI Insights Agent"
        payload = {
            "meeting_url": request.meeting_url,
            "bot_name": bot_name,
            "real_time_transcription": {
                "destination_url": gateway_ws_url,
                "partial_results": True,
            },
            "metadata": {
                "session_id": str(session_id),
                "provider": request.provider,
            },
        }
        if request.scheduled_start:
            payload["join_at"] = request.scheduled_start.astimezone(timezone.utc).isoformat()

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                f"{RECALL_API_BASE}/bot/",
                headers={"Authorization": f"Token {self.api_key}"},
                json=payload,
            )
        if resp.status_code not in (200, 201):
            logger.error("Recall bot create failed: %s", resp.text)
            return {"status": "failed", "error": resp.text}
        data = resp.json()
        return {"status": "scheduled", "bot_id": data.get("id"), "raw": data}

    def parse_realtime_event(self, payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Normalize Recall realtime transcript event → gateway chunk."""
        event = payload.get("event") or payload.get("type")
        if event not in ("transcript", "transcript.data", "bot.transcript"):
            text = payload.get("text") or (payload.get("data") or {}).get("text")
            if not text:
                return None
        words = payload.get("words") or (payload.get("data") or {}).get("words") or []
        text = payload.get("text") or " ".join(
            w.get("text", "") for w in words if isinstance(w, dict)
        )
        if not text:
            return None
        speaker = payload.get("speaker") or (payload.get("data") or {}).get("speaker") or "unknown"
        return {
            "speaker": speaker,
            "text": text.strip(),
            "start_ms": payload.get("start_ms") or payload.get("start_time"),
            "end_ms": payload.get("end_ms") or payload.get("end_time"),
            "confidence": payload.get("confidence"),
            "source": "recall",
            "is_final": payload.get("is_final", True),
        }

    def parse_bot_done(self, payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        status = (payload.get("status") or {}).get("code") if isinstance(payload.get("status"), dict) else payload.get("status")
        if str(status).lower() not in ("done", "completed", "call_ended"):
            return None
        meta = payload.get("metadata") or {}
        return {
            "session_id": meta.get("session_id"),
            "bot_id": payload.get("bot_id") or payload.get("id"),
            "recording_url": payload.get("recording_url"),
        }
