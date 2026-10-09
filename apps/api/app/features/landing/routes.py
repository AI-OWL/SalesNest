"""Public landing endpoints (no auth).

Mounted at /api/landing (browser + prod ALB) and /api/public/landing (compat).
"""

from __future__ import annotations

from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field

from app.core.config import settings
from app.features.landing.ae_intro import AE_INTRO_SCRIPT, AE_INTRO_VOICE
from app.features.landing.features import get_feature
from app.features.landing.practice_analysis import analyze_practice_call
from app.features.landing.practice_catalog import public_catalog
from app.features.landing.practice_leads import (
    create_scenario_draft,
    mark_call_ended,
    mark_call_started,
    persona_for_call,
    resend_codes,
    start_verification,
    verify_codes,
)
from app.features.landing.testimonials import TESTIMONIALS
from app.features.landing.tts import landing_mp3
from app.features.landing.voice_practice import customer_reply
from app.services.email_service import send_integration_request_email

router = APIRouter()


class VoiceTurnRequest(BaseModel):
    persona_id: str
    user_text: str = ""
    history: list[dict[str, str]] = Field(default_factory=list)
    session_token: str = ""


class VoiceSpeakRequest(BaseModel):
    persona_id: str
    text: str
    session_token: str = ""


class PracticeScenariosRequest(BaseModel):
    domain_id: str = ""
    domain_name: str = ""


class PracticeGateRequest(BaseModel):
    email: EmailStr
    phone: str = Field(min_length=7, max_length=32)
    draft_id: str
    scenario_id: str


class PracticeVerifyRequest(BaseModel):
    lead_id: str
    email_code: str = Field(min_length=4, max_length=8)
    phone_code: str = ""
    firebase_id_token: str = ""


class PracticeResendRequest(BaseModel):
    lead_id: str


class PracticeAnalyzeRequest(BaseModel):
    persona_id: str
    history: list[dict[str, str]] = Field(default_factory=list)
    session_token: str = ""


def _practice_token(request: Request, explicit: str | None = None) -> str:
    return (
        request.headers.get("X-Practice-Session")
        or explicit
        or request.query_params.get("session")
        or ""
    ).strip()


def _history_with_opening(persona: dict, history: list[dict[str, str]]) -> list[dict[str, str]]:
    opening = persona["opening"]
    if history and history[0].get("role") == "assistant" and history[0].get("content") == opening:
        return history
    return [{"role": "assistant", "content": opening}, *history]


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
        openai_voice=item["voice"],
        instructions=item["delivery"],
    )


@router.get("/voice-practice/catalog")
async def landing_voice_catalog():
    """Industry names only. Scenarios are written after one is chosen."""
    return public_catalog()


@router.post("/voice-practice/scenarios")
async def landing_voice_scenarios(body: PracticeScenariosRequest):
    """Write two buyers for a listed industry or a name the visitor typed."""
    return await create_scenario_draft(domain_id=body.domain_id, domain_name=body.domain_name)


@router.post("/voice-practice/gate")
async def landing_voice_gate(body: PracticeGateRequest):
    """Capture the lead and email a code. Firebase texts the mobile code. The call stays locked."""
    return await start_verification(
        email=str(body.email),
        phone=body.phone,
        draft_id=body.draft_id,
        scenario_id=body.scenario_id,
    )


@router.post("/voice-practice/gate/verify")
async def landing_voice_gate_verify(body: PracticeVerifyRequest):
    return await verify_codes(
        lead_id=body.lead_id,
        email_code=body.email_code,
        firebase_id_token=body.firebase_id_token,
    )


@router.post("/voice-practice/gate/resend")
async def landing_voice_gate_resend(body: PracticeResendRequest):
    return await resend_codes(body.lead_id)


@router.post("/voice-practice/session/start")
async def landing_voice_session_start(request: Request):
    mark_call_started(_practice_token(request))
    return {"ok": True}


@router.post("/voice-practice/session/end")
async def landing_voice_session_end(request: Request):
    mark_call_ended(_practice_token(request))
    return {"ok": True}


@router.post("/voice-practice/analyze")
async def landing_voice_analyze(body: PracticeAnalyzeRequest, request: Request):
    """Light post-call read: the same scores Training Hub uses, without the full debrief."""
    persona = persona_for_call(_practice_token(request, body.session_token), body.persona_id)
    return await analyze_practice_call(
        buyer_name=persona["name"],
        opening=persona["opening"],
        history=body.history,
    )


@router.post("/voice-practice/turn")
async def landing_voice_turn(body: VoiceTurnRequest, request: Request):
    persona = persona_for_call(_practice_token(request, body.session_token), body.persona_id)
    reply = await customer_reply(
        persona, _history_with_opening(persona, body.history), body.user_text
    )
    return {"reply": reply, "persona_id": persona["id"], "name": persona["name"]}


@router.post("/voice-practice/reply")
async def landing_voice_reply(body: VoiceTurnRequest, request: Request):
    """Buyer text + spoken audio in one round trip so the line does not stall."""
    persona = persona_for_call(_practice_token(request, body.session_token), body.persona_id)
    reply = await customer_reply(
        persona, _history_with_opening(persona, body.history), body.user_text
    )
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
async def landing_voice_speak(body: VoiceSpeakRequest, request: Request):
    persona = persona_for_call(_practice_token(request, body.session_token), body.persona_id)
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
async def landing_voice_opening(persona_id: str, request: Request):
    persona = persona_for_call(_practice_token(request), persona_id)
    return await landing_mp3(
        persona["opening"],
        gender=persona["gender"],
        cache_ns=f"voice-open-{persona['id']}",
        skip_kokoro=True,
    )


class IntegrationRequestBody(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr


@router.post("/integration-request")
async def landing_integration_request(body: IntegrationRequestBody):
    """One public request for a CRM or app that is not listed yet."""
    to_addr = (settings.INTEGRATION_REQUEST_TO_EMAIL or "").strip()
    if not to_addr:
        raise HTTPException(status_code=500, detail="Integration request inbox is not configured")

    err = send_integration_request_email(
        to_email=to_addr,
        requester_email=str(body.email),
        requester_name="",
        crm_name=body.name.strip(),
        website=None,
        use_case="Requested from the landing page so it can be added to SalesNest.",
    )
    if err:
        raise HTTPException(
            status_code=502, detail="Could not deliver your request. Please try again."
        )
    return {"message": "Request received"}
