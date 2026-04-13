import logging
from typing import Any, Dict, Optional
from uuid import uuid4

import httpx

from app.config import settings
from app.features.storage.data import StorageData

logger = logging.getLogger(__name__)


def _build_voicemail_script(payload: Dict[str, Any]) -> str:
    profile = payload.get("profile") if isinstance(payload, dict) else {}
    if not isinstance(profile, dict):
        profile = {}

    full_name = str(profile.get("name") or "Prospect").strip()
    first_name = full_name.split(" ")[0] if full_name else "Prospect"
    about = str(profile.get("about") or "").strip()
    post2 = str(profile.get("post2") or "").strip()

    return (
        f"Hey — so, {first_name}. Listen, {about}. "
        f"And — heads up: {post2}. Alright. Good luck. You've got this."
    )


async def generate_situation_brief_audio(
    payload: Dict[str, Any], block_id: str
) -> Optional[str]:
    """
    Generate TTS audio for a situation brief payload and return public URL.
    Never raises; returns None when generation fails.
    """
    try:
        if not settings.OPENAI_API_KEY:
            logger.warning("[TTS] OPENAI_API_KEY missing; skipping audio for block %s", block_id)
            return None

        script = _build_voicemail_script(payload)
        return await generate_tts_audio_from_text(script, block_id=block_id)
    except Exception as exc:
        logger.warning("[TTS] Failed for block %s: %s", block_id, exc)
        return None


async def generate_tts_audio_from_text(text: str, block_id: Optional[str] = None) -> Optional[str]:
    """Generate TTS audio from raw text, upload, and return public URL."""
    try:
        if not settings.OPENAI_API_KEY:
            logger.warning("[TTS] OPENAI_API_KEY missing; skipping text-to-speech")
            return None

        script = str(text or "").strip()
        if not script:
            logger.warning("[TTS] Empty text; skipping text-to-speech")
            return None

        target_block_id = block_id or str(uuid4())
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                "https://api.openai.com/v1/audio/speech",
                headers={
                    "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": "tts-1",
                    "voice": "shimmer",
                    "input": script,
                    "response_format": "mp3",
                },
            )
            response.raise_for_status()
            audio_bytes = response.content

        storage = StorageData()
        return storage.save_tts_audio(block_id=target_block_id, audio_data=audio_bytes)
    except Exception as exc:
        logger.warning("[TTS] Failed text-to-speech generation: %s", exc)
        return None
