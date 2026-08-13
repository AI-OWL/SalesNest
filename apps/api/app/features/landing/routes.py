"""Public landing endpoints (no auth).

Mounted at /api/landing (browser + prod ALB) and /api/public/landing (compat).
"""

from __future__ import annotations

from urllib.parse import quote

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.features.landing.ae_intro import AE_INTRO_SCRIPT, AE_INTRO_VOICE
from app.features.landing.features import get_feature
from app.features.landing.testimonials import TESTIMONIALS
from app.features.landing.tts import landing_mp3
from app.features.landing.voice_practice import customer_reply, get_persona

router = APIRouter()


class VoiceTurnRequest(BaseModel):
    persona_id: str
    user_text: str = ""
    history: list[dict[str, str]] = Field(default_factory=list)


class VoiceSpeakRequest(BaseModel):
    persona_id: str
    text: str


@router.get("/ae-intro")
async def landing_ae_intro():
    """Cached AE intro narration for the landing orb."""
    gender = "female" if AE_INTRO_VOICE.startswith("af_") else "male"
    return await landing_mp3(AE_INTRO_SCRIPT, gender=gender, cache_ns="ae-intro")


@router.get("/feature-voice/{feature_id}")
async def landing_feature_voice(feature_id: str):
    """AE walkthrough for one landing capability."""
    item = get_feature(feature_id)
    if not item:
        raise HTTPException(status_code=404, detail="Unknown feature")
    return await landing_mp3(
        item["script"],
        gender=item["gender"],
        cache_ns=f"feature-{item['id']}",
        skip_kokoro=True,
    )


@router.get("/testimonial-voice/{testimonial_id}")
async def landing_testimonial_voice(testimonial_id: str):
    """Speak a landing testimonial in a matching male or female voice."""
    item = TESTIMONIALS.get((testimonial_id or "").strip().lower())
    if not item:
        raise HTTPException(status_code=404, detail="Unknown testimonial")
    return await landing_mp3(
        item["script"],
        gender=item["gender"],
        cache_ns=f"testimonial-{item['id']}",
        skip_kokoro=True,
    )


@router.post("/voice-practice/turn")
async def landing_voice_turn(body: VoiceTurnRequest):
    persona = get_persona(body.persona_id)
    if not persona:
        raise HTTPException(status_code=404, detail="Unknown persona")
    reply = await customer_reply(persona, body.history, body.user_text)
    return {"reply": reply, "persona_id": persona["id"], "name": persona["name"]}


@router.post("/voice-practice/reply")
async def landing_voice_reply(body: VoiceTurnRequest):
    """Buyer text + spoken audio in one round trip so the line does not stall."""
    persona = get_persona(body.persona_id)
    if not persona:
        raise HTTPException(status_code=404, detail="Unknown persona")
    reply = await customer_reply(persona, body.history, body.user_text)
    response = await landing_mp3(
        reply,
        gender=persona["gender"],
        cache_ns=f"voice-{persona['id']}",
        skip_kokoro=True,
    )
    response.headers["X-Buyer-Reply"] = quote(reply, safe="")
    response.headers["Access-Control-Expose-Headers"] = "X-Buyer-Reply"
    return response


@router.post("/voice-practice/speak")
async def landing_voice_speak(body: VoiceSpeakRequest):
    persona = get_persona(body.persona_id)
    if not persona:
        raise HTTPException(status_code=404, detail="Unknown persona")
    text = (body.text or "").strip()[:500]
    if not text:
        raise HTTPException(status_code=400, detail="text is required")
    return await landing_mp3(
        text,
        gender=persona["gender"],
        cache_ns=f"voice-{persona['id']}",
        skip_kokoro=True,
    )


@router.get("/voice-practice/opening/{persona_id}")
async def landing_voice_opening(persona_id: str):
    persona = get_persona(persona_id)
    if not persona:
        raise HTTPException(status_code=404, detail="Unknown persona")
    return await landing_mp3(
        persona["opening"],
        gender=persona["gender"],
        cache_ns=f"voice-open-{persona['id']}",
        skip_kokoro=True,
    )
