"""Recall.ai — schedule meeting bots and normalize webhooks."""

from __future__ import annotations

import asyncio
import logging
import time
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from uuid import UUID

import httpx

from app.call_capture.contracts import BotJoinRequestV1
from app.config import settings

logger = logging.getLogger(__name__)

RECALL_API_BASE = "https://us-west-2.recall.ai/api/v1"

# Recall lifecycle: call_ended = bot left; done = media ready for download.
_BOT_DONE_CODES = frozenset({"done", "completed"})
_BOT_LEFT_CALL_CODES = frozenset({"call_ended", "done", "completed", "fatal"})

_BOT_FAILURE_MESSAGES: dict[str, str] = {
    "timeout_exceeded_waiting_room": (
        "The AI bot never joined your meeting — it waited in the Google Meet lobby until "
        "the timeout. When the bot asks to join, click Admit. For recurring team calls, "
        "consider turning off the waiting room or allowing guests to join directly."
    ),
    "bot_kicked_from_waiting_room": (
        "The AI bot was removed from the Google Meet waiting room before it could join. "
        "Admit the bot when it requests to join so we can capture the call."
    ),
    "bot_kicked_from_call": (
        "The AI bot was removed from the meeting after joining, so no transcript was saved."
    ),
    "timeout_exceeded_max_duration": (
        "The meeting hit the platform time limit before the bot could finish processing."
    ),
}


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
    ) -> Dict[str, Any]:
        if not self.is_configured:
            return {"status": "skipped", "reason": "recall_not_configured"}

        bot_name = getattr(settings, "RECALL_BOT_NAME", "AI Insights Agent") or "AI Insights Agent"
        payload: Dict[str, Any] = {
            "meeting_url": request.meeting_url,
            "bot_name": bot_name,
            "metadata": {
                "session_id": str(session_id),
                "provider": request.provider,
            },
            "recording_config": {
                "transcript": {
                    "provider": {
                        "recallai_streaming": {
                            "mode": "prioritize_accuracy",
                            "language_code": "en",
                        }
                    }
                }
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

    async def get_bot(self, bot_id: str) -> Dict[str, Any]:
        if not self.is_configured:
            return {"error": "recall_not_configured"}
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.get(
                f"{RECALL_API_BASE}/bot/{bot_id}/",
                headers={"Authorization": f"Token {self.api_key}"},
            )
        if resp.status_code != 200:
            logger.error("Recall get bot failed: %s", resp.text)
            return {"error": resp.text}
        return resp.json()

    async def fetch_transcript_chunks(
        self,
        bot_id: str,
        *,
        bot: Optional[Dict[str, Any]] = None,
    ) -> list[Dict[str, Any]]:
        if not self.is_configured:
            return []

        bot_data = bot or await self.get_bot(bot_id)
        if bot_data.get("error"):
            return []

        download_url = self.extract_transcript_download_url(bot_data)
        if not download_url:
            transcript_id = self.extract_transcript_id(bot_data)
            if transcript_id:
                artifact = await self.get_transcript_artifact(transcript_id)
                if not artifact.get("error"):
                    download_url = (artifact.get("data") or {}).get("download_url")

        if download_url:
            return await self._fetch_transcript_from_download_url(download_url)

        if self.transcript_is_pending(bot_data):
            transcript_id = self.extract_transcript_id(bot_data)
            if transcript_id:
                download_url = await self.wait_for_transcript_download(
                    str(transcript_id),
                    max_wait_s=90,
                )
                if download_url:
                    return await self._fetch_transcript_from_download_url(download_url)

        recording_id = self.extract_recording_id(bot_data)
        if recording_id:
            backfill_url = await self.ensure_recording_transcript(recording_id)
            if backfill_url:
                return await self._fetch_transcript_from_download_url(backfill_url)

        logger.warning(
            "Recall transcript unavailable for bot=%s (no download_url; recordings=%s pending=%s sub_code=%s)",
            bot_id,
            len(bot_data.get("recordings") or []),
            self.transcript_is_pending(bot_data),
            self.bot_call_ended_sub_code(bot_data),
        )
        return []

    async def ensure_recording_transcript(
        self,
        recording_id: str,
        *,
        max_wait_s: float = 45,
    ) -> Optional[str]:
        """Request async transcription for a completed recording and return download_url when ready."""
        done = await self.list_transcripts(recording_id, status_code="done")
        if done:
            url = (done[0].get("data") or {}).get("download_url")
            return str(url) if url else None

        processing = await self.list_transcripts(recording_id, status_code="processing")
        transcript_id = processing[0]["id"] if processing else None
        if not transcript_id:
            created = await self.create_async_transcript(recording_id)
            if created.get("error"):
                return None
            transcript_id = created.get("id")

        if not transcript_id:
            return None
        return await self.wait_for_transcript_download(str(transcript_id), max_wait_s=max_wait_s)

    async def list_transcripts(
        self,
        recording_id: str,
        *,
        status_code: Optional[str] = None,
    ) -> list[Dict[str, Any]]:
        if not self.is_configured:
            return []
        params: Dict[str, str] = {"recording_id": recording_id}
        if status_code:
            params["status_code"] = status_code
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.get(
                f"{RECALL_API_BASE}/transcript/",
                headers={"Authorization": f"Token {self.api_key}"},
                params=params,
            )
        if resp.status_code != 200:
            logger.error("Recall list transcripts failed: %s", resp.text)
            return []
        data = resp.json()
        if isinstance(data, dict):
            return list(data.get("results") or [])
        return list(data) if isinstance(data, list) else []

    async def create_async_transcript(self, recording_id: str) -> Dict[str, Any]:
        if not self.is_configured:
            return {"error": "recall_not_configured"}
        payload = {
            "provider": {
                "recallai_async": {
                    "language_code": "en",
                }
            }
        }
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                f"{RECALL_API_BASE}/recording/{recording_id}/create_transcript/",
                headers={"Authorization": f"Token {self.api_key}"},
                json=payload,
            )
        if resp.status_code not in (200, 201):
            logger.error("Recall create_transcript failed: %s", resp.text)
            return {"error": resp.text}
        logger.info("Recall async transcript requested recording=%s", recording_id)
        return resp.json()

    async def wait_for_transcript_download(
        self,
        transcript_id: str,
        *,
        max_wait_s: float = 45,
    ) -> Optional[str]:
        deadline = time.monotonic() + max_wait_s
        while time.monotonic() < deadline:
            artifact = await self.get_transcript_artifact(transcript_id)
            if artifact.get("error"):
                return None
            status = (artifact.get("status") or {}).get("code")
            if status == "done":
                url = (artifact.get("data") or {}).get("download_url")
                return str(url) if url else None
            if status == "failed":
                logger.error("Recall transcript failed transcript_id=%s", transcript_id)
                return None
            await asyncio.sleep(3)
        return None

    async def get_transcript_artifact(self, transcript_id: str) -> Dict[str, Any]:
        if not self.is_configured:
            return {"error": "recall_not_configured"}
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.get(
                f"{RECALL_API_BASE}/transcript/{transcript_id}/",
                headers={"Authorization": f"Token {self.api_key}"},
            )
        if resp.status_code != 200:
            logger.error("Recall transcript artifact fetch failed: %s", resp.text)
            return {"error": resp.text}
        return resp.json()

    async def _fetch_transcript_from_download_url(self, download_url: str) -> list[Dict[str, Any]]:
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.get(download_url)
        if resp.status_code != 200:
            logger.error("Recall transcript download failed: %s", resp.text[:500])
            return []
        return self.normalize_transcript(resp.json())

    @staticmethod
    def extract_recording_id(bot: Dict[str, Any]) -> Optional[str]:
        for recording in bot.get("recordings") or []:
            if isinstance(recording, dict) and recording.get("id"):
                return str(recording["id"])
        legacy = bot.get("recording")
        if isinstance(legacy, dict) and legacy.get("id"):
            return str(legacy["id"])
        if isinstance(legacy, str) and legacy:
            return legacy
        return None

    @staticmethod
    def extract_transcript_download_url(bot: Dict[str, Any]) -> Optional[str]:
        for recording in bot.get("recordings") or []:
            if not isinstance(recording, dict):
                continue
            transcript = (recording.get("media_shortcuts") or {}).get("transcript") or {}
            if not isinstance(transcript, dict):
                continue
            status = transcript.get("status")
            if isinstance(status, dict):
                code = str(status.get("code") or "").lower()
                if code in ("failed", "deleted"):
                    continue
            url = (transcript.get("data") or {}).get("download_url")
            if url:
                return str(url)
        return None

    @staticmethod
    def extract_transcript_id(bot: Dict[str, Any]) -> Optional[str]:
        for recording in bot.get("recordings") or []:
            if not isinstance(recording, dict):
                continue
            transcript = (recording.get("media_shortcuts") or {}).get("transcript") or {}
            if isinstance(transcript, dict) and transcript.get("id"):
                return str(transcript["id"])
        return None

    @staticmethod
    def _normalize_status_code(code: Optional[str]) -> str:
        return str(code or "").lower().replace("-", "_")

    @classmethod
    def _iter_status_codes(cls, bot: Dict[str, Any]):
        code = cls.bot_status_code(bot)
        if code:
            yield code
        for change in bot.get("status_changes") or []:
            if isinstance(change, dict) and change.get("code"):
                yield str(change["code"])

    @staticmethod
    def bot_status_code(bot: Dict[str, Any]) -> Optional[str]:
        status = bot.get("status")
        if isinstance(status, dict):
            code = status.get("code")
            if code:
                return str(code)
        changes = bot.get("status_changes") or []
        if changes and isinstance(changes[-1], dict):
            return str(changes[-1].get("code") or "")
        return None

    @classmethod
    def bot_has_left_call(cls, bot: Dict[str, Any]) -> bool:
        """True once Recall reports the bot left the meeting (media may still be processing)."""
        for code in cls._iter_status_codes(bot):
            if cls._normalize_status_code(code) in _BOT_LEFT_CALL_CODES:
                return True
        return False

    @classmethod
    def bot_is_done(cls, bot: Dict[str, Any]) -> bool:
        """True when Recall finished uploading media and transcript can be fetched."""
        for code in cls._iter_status_codes(bot):
            if cls._normalize_status_code(code) in _BOT_DONE_CODES:
                return True
        return False

    @classmethod
    def bot_call_ended_sub_code(cls, bot: Dict[str, Any]) -> Optional[str]:
        for change in reversed(bot.get("status_changes") or []):
            if isinstance(change, dict) and str(change.get("code") or "") == "call_ended":
                sub = change.get("sub_code")
                return str(sub) if sub else None
        return None

    @classmethod
    def bot_ended_at(cls, bot: Dict[str, Any]) -> Optional[datetime]:
        """When the bot left the call, which can be long before we sync it."""
        for change in bot.get("status_changes") or []:
            if not isinstance(change, dict):
                continue
            if cls._normalize_status_code(change.get("code")) not in _BOT_LEFT_CALL_CODES:
                continue
            try:
                ended = datetime.fromisoformat(str(change.get("created_at")).replace("Z", "+00:00"))
            except ValueError:
                continue
            return ended if ended.tzinfo else ended.replace(tzinfo=timezone.utc)
        return None

    @classmethod
    def bot_has_recording(cls, bot: Dict[str, Any]) -> bool:
        for recording in bot.get("recordings") or []:
            if isinstance(recording, dict) and recording.get("id"):
                return True
        legacy = bot.get("recording")
        if isinstance(legacy, dict) and legacy.get("id"):
            return True
        return bool(isinstance(legacy, str) and legacy)

    @classmethod
    def bot_failure_message(cls, bot: Dict[str, Any]) -> Optional[str]:
        sub = cls.bot_call_ended_sub_code(bot)
        if sub and sub in _BOT_FAILURE_MESSAGES:
            return _BOT_FAILURE_MESSAGES[sub]
        if cls.bot_is_done(bot) and not cls.bot_has_recording(bot):
            return (
                "The AI bot did not record this meeting — it may never have been admitted "
                "to the call, or the meeting ended before recording started."
            )
        return None

    @staticmethod
    def transcript_is_pending(bot: Dict[str, Any]) -> bool:
        for recording in bot.get("recordings") or []:
            if not isinstance(recording, dict):
                continue
            transcript = (recording.get("media_shortcuts") or {}).get("transcript") or {}
            if not isinstance(transcript, dict):
                continue
            status = transcript.get("status")
            if isinstance(status, dict):
                code = str(status.get("code") or "").lower()
                if code in ("processing", "queued", "pending"):
                    return True
            if transcript.get("id") and not (transcript.get("data") or {}).get("download_url"):
                return True
        return False

    @staticmethod
    def normalize_transcript(data: Any) -> list[Dict[str, Any]]:
        """Convert Recall transcript payloads into unified session chunks."""
        items: list[Any]
        if isinstance(data, list):
            items = data
        elif isinstance(data, dict):
            items = data.get("transcript") or data.get("results") or data.get("segments") or []
        else:
            return []

        chunks: list[Dict[str, Any]] = []
        for item in items:
            if not isinstance(item, dict):
                continue
            participant = (
                item.get("participant") if isinstance(item.get("participant"), dict) else {}
            )
            speaker = (
                participant.get("name")
                or item.get("speaker")
                or item.get("speaker_name")
                or "unknown"
            )
            words = item.get("words") or []
            if words:
                text = " ".join(
                    str(w.get("text", "")).strip()
                    for w in words
                    if isinstance(w, dict) and w.get("text")
                ).strip()
                start_ms = RecallBotAdapter._word_time_ms(words[0], "start")
                end_ms = RecallBotAdapter._word_time_ms(words[-1], "end")
            else:
                text = str(item.get("text") or item.get("transcript") or "").strip()
                start_ms = item.get("start_ms")
                end_ms = item.get("end_ms")
            if not text:
                continue
            chunk: Dict[str, Any] = {
                "speaker": str(speaker),
                "text": text,
                "source": "recall",
                "is_final": True,
            }
            if start_ms is not None:
                chunk["start_ms"] = start_ms
            if end_ms is not None:
                chunk["end_ms"] = end_ms
            chunks.append(chunk)
        return chunks

    @staticmethod
    def _word_time_ms(word: Dict[str, Any], edge: str) -> Optional[int]:
        ts_key = f"{edge}_timestamp"
        ts = word.get(ts_key)
        if isinstance(ts, dict):
            relative = ts.get("relative")
            if relative is not None:
                try:
                    return int(float(relative) * 1000)
                except (TypeError, ValueError):
                    pass
        key = f"{edge}_timestamp" if edge in ("start", "end") else edge
        raw = word.get(key) or word.get(f"{edge}_time") or word.get(edge)
        if raw is None:
            return None
        try:
            value = float(raw)
        except (TypeError, ValueError):
            return None
        # Recall may return seconds (float) or milliseconds.
        return int(value * 1000) if value < 10_000 else int(value)

    def parse_webhook_event(self, payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        event = payload.get("event") or payload.get("type")
        if event in ("bot.done", "bot.call_ended"):
            data = payload.get("data") or {}
            bot = data.get("bot") or {}
            meta = bot.get("metadata") or {}
            return {
                "event": event,
                "bot_id": bot.get("id"),
                "session_id": meta.get("session_id"),
            }

        done = self.parse_bot_done(payload)
        if done:
            return {"event": "bot.done", **done}
        return None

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
        status = (
            (payload.get("status") or {}).get("code")
            if isinstance(payload.get("status"), dict)
            else payload.get("status")
        )
        if str(status).lower() not in ("done", "completed", "call_ended"):
            return None
        meta = payload.get("metadata") or {}
        return {
            "session_id": meta.get("session_id"),
            "bot_id": payload.get("bot_id") or payload.get("id"),
            "recording_url": payload.get("recording_url"),
        }
