import logging

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.features.hatch_courses.tts_generator import generate_tts_audio_from_text

logger = logging.getLogger(__name__)

router = APIRouter()


class TtsGenerateRequest(BaseModel):
    text: str


class TtsGenerateResponse(BaseModel):
    audio_url: str


@router.post("/generate", response_model=TtsGenerateResponse)
async def generate_tts(payload: TtsGenerateRequest):
    """Generate MP3 TTS audio from raw text and return public URL."""
    audio_url = await generate_tts_audio_from_text(payload.text)
    if not audio_url:
        raise HTTPException(status_code=500, detail="Failed to generate TTS audio")
    return TtsGenerateResponse(audio_url=audio_url)
