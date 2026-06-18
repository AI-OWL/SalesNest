"""Twilio voice — TwiML Stream to WebSocket gateway."""

from __future__ import annotations

from typing import Optional
from xml.sax.saxutils import escape

from app.config import settings


def build_stream_twiml(*, session_id: str, gateway_ws_base: str) -> str:
    """Return TwiML that forks PSTN audio to our ingest gateway."""
    ws_url = f"{gateway_ws_base.rstrip('/')}/ingest/twilio/{session_id}"
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Start>
    <Stream url="{escape(ws_url)}" track="both_tracks">
      <Parameter name="session_id" value="{escape(session_id)}" />
      <Parameter name="channel" value="pstn" />
    </Stream>
  </Start>
  <Say voice="alice">This call is being recorded for coaching purposes.</Say>
  <Pause length="3600"/>
</Response>"""


def parse_stream_transcript_event(form: dict) -> Optional[dict]:
    """Parse Twilio media stream JSON (when forwarded from gateway)."""
    event = form.get("event")
    if event != "transcription":
        return None
    text = form.get("transcript") or form.get("text")
    if not text:
        return None
    return {
        "speaker": form.get("track", "unknown"),
        "text": str(text).strip(),
        "start_ms": form.get("start"),
        "end_ms": form.get("end"),
        "source": "twilio",
        "is_final": form.get("is_final", True),
    }


def gateway_public_url() -> str:
    return (
        (getattr(settings, "CALL_INGEST_GATEWAY_URL", None) or "ws://localhost:8090")
        .replace("https://", "wss://")
        .replace("http://", "ws://")
    )
