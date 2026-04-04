"""
Bridge between SalesNest training sessions / DB personas and the human-parity voice agent.

- Validates JWT + training session ownership
- Resolves persona the same way as OpenAI Realtime voice (PersonaEngine → lead fallback → generic)
- Maps to voice agent persona dict + OCEAN for TTS / prosody
- Persists conversation turns to session_transcripts on disconnect
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any, Dict, List, Optional, Union
from uuid import UUID as PyUUID

import structlog
from jose import JWTError, jwt

from app.config import settings
from app.database import get_db_session
from app.features.personas.dto import PersonaResponse
from app.features.personas.engine import PersonaEngine
from app.features.training.engine import TrainingEngine
from app.models import SessionTranscript
from app.utils.ocean_normalize import normalize_ocean_score
from voice.real_estate_constants import REAL_ESTATE_PLACEHOLDER_ADDRESS

log = structlog.get_logger(__name__)

SCENARIO_PRACTICE_TAG = "[scenario_practice:no_bundle]"
# Long catalog "opening_line" paragraphs were read verbatim as first TTS — unnatural vs a real callee.
_MAX_SCENARIO_TTS_OPENING_CHARS = 160
_SCENARIO_GROUNDING_MAX_CHARS = 8000

_RE_USER_STREET_ADDRESS = re.compile(
    r"\b\d{1,6}\s+[A-Za-z0-9.'\s\-]+(?:Street|St\.|Avenue|Ave|Road|Rd\.|Drive|Dr\.|Lane|Ln\.|Boulevard|Blvd)\b",
    re.IGNORECASE,
)
_RE_ARTIFACT_USER_LINE = re.compile(r"^(\s*ha\b[\s,.]*){3,}$", re.IGNORECASE)


def sanitize_user_transcript_line(content: str) -> str:
    """Replace obvious non-speech STT junk attributed to the user with [inaudible]."""
    c = (content or "").strip()
    if not c:
        return content or ""
    if _RE_ARTIFACT_USER_LINE.match(c):
        log.info("voice_persona.transcript_artifact_sanitized", snippet=c[:80])
        return "[inaudible]"
    return content


def build_scenario_grounding_suffix(session_metadata: Dict[str, Any]) -> str:
    """
    Per-turn LLM suffix so custom / rich scenario context is re-grounded every reply.
    """
    meta = session_metadata or {}
    parts: List[str] = []
    full = (
        meta.get("scenario_description")
        or meta.get("custom_prompt")
        or meta.get("scenario_text")
        or ""
    )
    if isinstance(full, str) and full.strip():
        body = full.strip()[:_SCENARIO_GROUNDING_MAX_CHARS]
        parts.append(
            "[Scenario grounding — apply on every reply]\n"
            "Stay within this context for the entire call. Do not pivot to generic sales-training scripts "
            "or switch into coaching the human.\n"
            f"{body}"
        )

    mode = str(meta.get("mode") or "")
    if mode == "playground" and meta.get("custom_scenario"):
        parts.append(
            "This is a user-defined custom scenario. The scenario description above overrides generic persona habits."
        )

    low = full.lower() if isinstance(full, str) else ""
    re_kw = (
        "property",
        "listing",
        "buyer",
        "seller",
        "home",
        "house",
        "mortgage",
        "real estate",
    )
    if any(k in low for k in re_kw):
        parts.append(
            "You are in a real estate conversation. Stay focused on the property and situation described. "
            "Do not pivot to unrelated generic sales topics."
        )
        if isinstance(full, str) and full.strip() and not _RE_USER_STREET_ADDRESS.search(full):
            parts.append(
                f'When you need a concrete property address in this role-play, use "{REAL_ESTATE_PLACEHOLDER_ADDRESS}" '
                "unless the scenario text already specifies a different address."
            )

    return "\n\n".join(parts) if parts else ""


def decode_jwt_sub(token: str) -> Optional[str]:
    """Return Supabase user id (sub) or None."""
    secret = settings.SUPABASE_JWT_SECRET
    if not secret or not token:
        return None
    try:
        payload = jwt.decode(token, secret, algorithms=["HS256"], audience="authenticated")
        return payload.get("sub")
    except JWTError as e:
        log.warning("voice_persona.jwt_invalid", error=str(e))
        return None


def _trait(b5: Dict[str, Any], *keys: str, default: float = 55.0) -> float:
    for k in keys:
        v = b5.get(k)
        if v is not None:
            try:
                return float(v)
            except (TypeError, ValueError):
                pass
    return default


def ocean_from_persona(persona: Union[PersonaResponse, Dict[str, Any]]) -> Dict[str, float]:
    """Big Five 0–100 for OCEANVoiceMapper; falls back to DISC or defaults."""
    b5: Optional[Dict[str, Any]] = None
    disc: Optional[str] = None

    if isinstance(persona, PersonaResponse):
        b5 = persona.big5_traits or None
        disc = (persona.disc_type or "").upper()[:1] or None
    elif isinstance(persona, dict):
        b5 = persona.get("big5_traits") if isinstance(persona.get("big5_traits"), dict) else None
        disc = str(persona.get("disc_type", "") or "").upper()[:1] or None

    if b5:
        return {
            "O": normalize_ocean_score(_trait(b5, "openness", "O")),
            "C": normalize_ocean_score(_trait(b5, "conscientiousness", "C")),
            "E": normalize_ocean_score(_trait(b5, "extraversion", "E")),
            "A": normalize_ocean_score(_trait(b5, "agreeableness", "A")),
            "N": normalize_ocean_score(_trait(b5, "neuroticism", "N")),
        }

    if disc == "D":
        return {"O": 50.0, "C": 60.0, "E": 75.0, "A": 35.0, "N": 40.0}
    if disc == "I":
        return {"O": 65.0, "C": 45.0, "E": 85.0, "A": 75.0, "N": 30.0}
    if disc == "S":
        return {"O": 45.0, "C": 55.0, "E": 35.0, "A": 80.0, "N": 45.0}
    if disc == "C":
        return {"O": 60.0, "C": 85.0, "E": 30.0, "A": 55.0, "N": 40.0}

    return {"O": 55.0, "C": 65.0, "E": 60.0, "A": 70.0, "N": 38.0}


def _persona_response_to_voice(persona: PersonaResponse) -> Dict[str, Any]:
    """Map DB persona (research pipeline) → voice agent persona dict (prospect role)."""
    sp = (persona.system_prompt or "").lstrip()
    if sp.startswith(SCENARIO_PRACTICE_TAG):
        body = sp[len(SCENARIO_PRACTICE_TAG) :].lstrip("\n").strip()
        first = (persona.name or "Prospect").split()[0] if persona.name else "Prospect"
        return {
            "name": first,
            "role": f"Customer (buyer/seller) — {persona.industry}",
            "backstory": body[:14_000],
            "voice_opening_mode": "prospect",
            "persona_id": str(persona.id),
        }

    objections = persona.objection_patterns or []
    obj_txt = (
        "Concerns you might credibly raise: " + "; ".join(objections[:10]) + "."
        if objections
        else ""
    )
    bg = (persona.background or "").strip()
    tone = (persona.tone or "").strip()
    cluster = (persona.persona_cluster or "").strip()
    p16 = (persona.personality_type_16 or "").strip()

    backstory = f"""{persona.system_prompt}

## Your situation
You are a real **customer** in the transaction — buyer, seller, or stakeholder in the {persona.industry} space (not a coach, not the trainer, not the agent).
The person on this call is a **real estate professional** practicing on you. Stay in character as {persona.name}.
{f"Background: {bg}" if bg else ""}
{f"How you usually come across: {tone}." if tone else ""}
{f"Personality type: {p16}. Cluster: {cluster}." if p16 or cluster else ""}
{obj_txt}

Rules: Respond as this person would on a real call — skeptical when it fits, engaged when they earn it.
Do not break character. Do not say you are an AI. You are {persona.name}, the **customer**; never pitch or act as their broker."""

    return {
        "name": persona.name,
        "role": f"Customer — {persona.industry}",
        "backstory": backstory[:14_000],
        "voice_opening_mode": "prospect",
        "persona_id": str(persona.id),
    }


def _dict_persona_to_voice(persona: Dict[str, Any]) -> Dict[str, Any]:
    """Lead-derived or generic fallback dict → voice agent persona."""
    name = str(persona.get("name") or "Prospect")
    company = str(persona.get("company") or "your company")
    role = str(persona.get("role") or "Professional")
    cluster = str(persona.get("persona_cluster") or "")
    objections = persona.get("objections") or []
    talking_points = persona.get("talking_points") or []
    if not isinstance(objections, list):
        objections = list(objections) if objections else []
    if not isinstance(talking_points, list):
        talking_points = list(talking_points) if talking_points else []

    backstory = f"""You are {name}, {role} at {company}.
{f"Style cluster: {cluster}." if cluster else ""}
You're on a **real estate practice** call as the **customer** (buyer/seller/client). The other party is the **real estate professional** in training.

Things you might care about or push back on: {", ".join(str(x) for x in objections[:8])}.
Topics that might interest you: {", ".join(str(x) for x in talking_points[:8])}.

Behave naturally: ask questions, raise objections when appropriate, show interest when they do well.
Stay in character. You are the customer, not their assistant and not another agent."""

    first = name.split()[0] if name else "Prospect"
    return {
        "name": first,
        "role": f"{role} at {company}",
        "backstory": backstory[:12_000],
        "voice_opening_mode": "prospect",
        "persona_id": str(persona.get("id") or "lead-fallback"),
    }


def _clamp_vad(x: float) -> float:
    return max(0.08, min(0.92, float(x)))


def _synthetic_emotion_from_persona_context(
    persona: PersonaResponse,
    session_metadata: Optional[Dict[str, Any]],
) -> Any:
    """
    Lead training uses EmotionProfileService when a lead exists. Playground / predefined
    scenarios have no lead — without this, voice enhancement is skipped and prosody stays
    generic. Derive valence/arousal/dominance from DISC, tone, difficulty, and optional VAD
    columns so the same human-parity voice stack applies.
    """
    meta = session_metadata or {}
    v, a, d = persona.vad_valence, persona.vad_arousal, persona.vad_dominance
    if v is not None and a is not None and d is not None:

        def norm(val: Optional[float]) -> float:
            if val is None:
                return 0.5
            xf = float(val)
            if xf > 1.0:
                return _clamp_vad(xf / 100.0)
            return _clamp_vad(xf)

        return SimpleNamespace(
            valence=norm(v),
            arousal=norm(a),
            dominance=norm(d),
            dominant_emotion=(persona.dominant_emotion or "neutral").lower(),
        )

    disc = (persona.disc_type or "D").upper()[:1]
    if disc == "D":
        valence, arousal, dominance = 0.48, 0.58, 0.76
    elif disc == "I":
        valence, arousal, dominance = 0.68, 0.70, 0.42
    elif disc == "S":
        valence, arousal, dominance = 0.58, 0.36, 0.34
    elif disc == "C":
        valence, arousal, dominance = 0.50, 0.42, 0.56
    else:
        valence, arousal, dominance = 0.52, 0.50, 0.50

    diff = str(meta.get("difficulty") or "").lower()
    if diff == "easy":
        arousal = max(0.12, arousal - 0.07)
        dominance = max(0.12, dominance - 0.06)
    elif diff == "hard":
        arousal = min(0.92, arousal + 0.10)
        dominance = min(0.92, dominance + 0.08)

    tone = (persona.tone or "").lower()
    if any(w in tone for w in ("impatient", "blunt", "direct", "results")):
        arousal = min(0.92, arousal + 0.09)
        dominance = min(0.92, dominance + 0.07)
    if any(w in tone for w in ("warm", "soft", "gentle", "nostalgic", "chatty")):
        valence = min(0.92, valence + 0.06)
        arousal = max(0.12, arousal - 0.07)
    if any(w in tone for w in ("precise", "skeptical", "analytical", "cautious", "detail")):
        arousal = max(0.12, arousal - 0.05)
        valence = max(0.12, valence - 0.04)

    dom_em = "neutral"
    if arousal > 0.82 and dominance > 0.78:
        dom_em = "anger"

    return SimpleNamespace(
        valence=_clamp_vad(valence),
        arousal=_clamp_vad(arousal),
        dominance=_clamp_vad(dominance),
        dominant_emotion=dom_em,
    )


def voice_persona_bundle(
    persona: Union[PersonaResponse, Dict[str, Any]],
) -> tuple[Dict[str, Any], Dict[str, float], str]:
    if isinstance(persona, PersonaResponse):
        v = _persona_response_to_voice(persona)
        ocean = ocean_from_persona(persona)
        display = persona.name
    else:
        v = _dict_persona_to_voice(persona)
        ocean = ocean_from_persona(persona)
        display = str(persona.get("name") or "Prospect")
    return v, ocean, display


def _apply_speech_rate_modifier(voice_params: Dict[str, Any], modifier: float) -> None:
    """Scale speech_rate 'NNN%' by modifier (scenario catalog speech_rate_modifier)."""
    sr = voice_params.get("speech_rate") or "100%"
    m = re.match(r"^(\d+)%$", str(sr).strip())
    if not m:
        return
    try:
        pct = int(round(int(m.group(1)) * float(modifier)))
        pct = max(78, min(130, pct))
        voice_params["speech_rate"] = f"{pct}%"
    except (TypeError, ValueError):
        return


async def prepare_human_agent_session(
    training_session_id: str,
    token: str,
    *,
    defer_greeting: bool = False,
) -> Dict[str, Any]:
    """
    Validate token + training session; resolve persona like the legacy voice pipeline.

    When defer_greeting is True, the voice agent waits for a client {type:"pickup"} message
    before processing audio or playing the opening (leads / ringing UX).

    When False (default), the session goes live immediately after auth — used by /training/[id]
    which connects directly without a pickup step.

    Returns:
        ok, error, persona_voice, ocean, persona_display_name, defer_greeting
    """
    sub = decode_jwt_sub(token)
    if not sub:
        return {"ok": False, "error": "Invalid or expired token"}

    engine = TrainingEngine(token=token)
    ts = await engine.get_session(training_session_id)
    if not ts:
        return {"ok": False, "error": "Training session not found"}

    if str(ts.user_id).lower() != str(sub).lower():
        log.warning(
            "voice_persona.session_denied",
            session_id=training_session_id,
            expected=sub,
            got=str(ts.user_id),
        )
        return {"ok": False, "error": "You do not have access to this session"}

    persona = None
    pe = PersonaEngine()
    if ts.persona_id:
        persona = await pe.get_persona(ts.persona_id)
        if not persona:
            log.warning("voice_persona.persona_missing", persona_id=ts.persona_id)

    if not persona and ts.lead_id:
        persona = await engine._build_persona_from_lead(ts.lead_id)

    if not persona:
        persona = engine._build_generic_persona()

    pv, ocean, display_name = voice_persona_bundle(persona)

    session_metadata: Dict[str, Any] = {}
    if getattr(ts, "metadata", None) and isinstance(ts.metadata, dict):
        session_metadata = dict(ts.metadata)

    grounding_suffix = build_scenario_grounding_suffix(session_metadata)
    if grounding_suffix:
        bg0 = (pv.get("backstory") or "").strip()
        merged = f"{grounding_suffix}\n\n{bg0}" if bg0 else grounding_suffix
        pv["backstory"] = merged[:14_000]
        log.info(
            "voice_persona.scenario_grounding_applied",
            session_id=training_session_id,
            grounding_chars=len(grounding_suffix),
        )

    lead_uuid: Optional[PyUUID] = None
    if ts.lead_id:
        lead_uuid = PyUUID(str(ts.lead_id))
    elif isinstance(persona, PersonaResponse) and persona.source_lead_id:
        try:
            lead_uuid = PyUUID(str(persona.source_lead_id))
        except ValueError:
            lead_uuid = None

    emotion_profile = None
    if lead_uuid:
        from app.services.emotion.service import EmotionProfileService

        emotion_profile = await EmotionProfileService.get_for_lead(lead_uuid)

    if emotion_profile is None and isinstance(persona, PersonaResponse):
        emotion_profile = _synthetic_emotion_from_persona_context(persona, session_metadata)

    gender_result = None
    if isinstance(persona, PersonaResponse) and persona.gender:
        from app.services.gender.resolver import GenderResult

        g = (persona.gender or "").lower().replace(" ", "")
        if g == "male":
            gender_result = GenderResult("male", 0.85, "persona_row")
        elif g == "female":
            gender_result = GenderResult("female", 0.85, "persona_row")
        elif g in ("non-binary", "nonbinary"):
            gender_result = GenderResult("nonbinary", 0.8, "persona_row")

    from voice.persona.voice_selector import get_all_voice_params_enhanced

    voice_params: Dict[str, Any] = dict(
        get_all_voice_params_enhanced(ocean, emotion_profile, gender_result)
    )

    opening_line_override: Optional[str] = None
    if session_metadata.get("mode") == "scenario_practice":
        raw_ol = session_metadata.get("opening_line")
        if isinstance(raw_ol, str) and raw_ol.strip():
            ol = raw_ol.strip()
            if len(ol) <= _MAX_SCENARIO_TTS_OPENING_CHARS:
                opening_line_override = ol
            else:
                log.info(
                    "voice_persona.opening_line_skipped_long",
                    chars=len(ol),
                    max=_MAX_SCENARIO_TTS_OPENING_CHARS,
                )
        pvoice = session_metadata.get("preferred_openai_voice")
        if isinstance(pvoice, str) and pvoice.strip():
            voice_params["openai_voice"] = pvoice.strip().lower()
        srm = session_metadata.get("speech_rate_modifier")
        if srm is not None:
            try:
                _apply_speech_rate_modifier(voice_params, float(srm))
            except (TypeError, ValueError):
                pass

    return {
        "ok": True,
        "persona_voice": pv,
        "ocean": ocean,
        "voice_params": voice_params,
        "persona_display_name": display_name,
        "defer_greeting": defer_greeting,
        "training_session_id": training_session_id,
        "opening_line_override": opening_line_override,
        "session_metadata": session_metadata,
        "scenario_grounding_suffix": grounding_suffix,
    }


def persist_voice_transcript_to_db(
    training_session_id: str, history_messages: List[Dict[str, str]]
) -> None:
    """Write user/assistant turns from ConversationHistory to session_transcripts."""
    try:
        sid = uuid.UUID(str(training_session_id))
    except ValueError:
        log.warning("voice_persona.persist_bad_session_id", session_id=training_session_id)
        return

    rows: List[SessionTranscript] = []
    base = datetime.now(timezone.utc)
    # Stagger timestamps so duration and UI ordering reflect turn order (batch persist used one instant before).
    idx = 0
    for msg in history_messages:
        role = msg.get("role")
        raw = (msg.get("content") or "").strip()
        if role == "user":
            content = sanitize_user_transcript_line(raw).strip()
        else:
            content = raw
        if role not in ("user", "assistant") or not content:
            continue
        speaker = "user" if role == "user" else "ai"
        ts = base.replace(microsecond=0) + timedelta(milliseconds=idx * 120)
        idx += 1
        rows.append(
            SessionTranscript(
                session_id=sid,
                speaker=speaker,
                message=content,
                timestamp=ts,
                transcript_metadata={"source": "human_voice_agent"},
            )
        )

    if not rows:
        return

    try:
        with get_db_session() as db:
            for row in rows:
                db.add(row)
            db.commit()
        log.info(
            "voice_persona.transcript_persisted",
            session_id=training_session_id,
            rows=len(rows),
            user_turns=sum(1 for r in rows if r.speaker == "user"),
        )
    except Exception as e:
        log.error("voice_persona.transcript_persist_failed", error=str(e))
