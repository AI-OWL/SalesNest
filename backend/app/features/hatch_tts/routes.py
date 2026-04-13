import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.features.auth import AuthContext, require_admin
from app.features.hatch_courses.tts_generator import generate_tts_audio_from_text
from app.features.storage.data import StorageData

logger = logging.getLogger(__name__)

router = APIRouter()


class TtsGenerateRequest(BaseModel):
    text: str


class TtsGenerateResponse(BaseModel):
    audio_url: str


@router.post("/generate", response_model=TtsGenerateResponse)
async def generate_tts(
    payload: TtsGenerateRequest,
    auth: AuthContext = Depends(require_admin()),
):
    """Generate MP3 TTS audio from raw text and return public URL (admin only — bills OpenAI)."""
    audio_url = await generate_tts_audio_from_text(payload.text)
    if not audio_url:
        raise HTTPException(status_code=500, detail="Failed to generate TTS audio")
    return TtsGenerateResponse(audio_url=audio_url)


@router.get("/situation-brief/{block_id}.mp3")
async def get_situation_brief_tts(block_id: str):
    """
    Stream locally stored situation-brief TTS (DB_MODE=local).
    Supabase mode stores a public URL on the block instead; this route is for dev/local files.
    """
    try:
        UUID(block_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")

    storage = StorageData()
    if not storage.is_local:
        raise HTTPException(
            status_code=404,
            detail="Local TTS file not available (use block audio_url from storage)",
        )

    path = storage.local_tts_mp3_path(block_id)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Audio not found")

    return FileResponse(
        path,
        media_type="audio/mpeg",
        filename=f"{block_id}.mp3",
    )
