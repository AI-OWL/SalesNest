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
from app.features.sector.sector_registry import get_sector_context_injection
from app.features.training.engine import TrainingEngine
from app.models import SessionTranscript
from app.voice.persona.prospect_role import sanitize_prospect_role
from app.voice.training_call_direction import normalize_call_direction

log = structlog.get_logger(__name__)

SCENARIO_PRACTICE_TAG = "[scenario_practice:no_bundle]"

_MALE_OPENAI_VOICES = frozenset({"echo", "onyx", "fable"})
_FEMALE_OPENAI_VOICES = frozenset({"nova", "shimmer", "coral", "sage"})


def _normalize_persona_gender(raw: object) -> Optional[str]:
    """Return male | female | nonbinary | None."""
    g = str(raw or "").strip().lower().replace(" ", "").replace("_", "-")
    if g in ("male", "m", "man"):
        return "male"
    if g in ("female", "f", "woman"):
        return "female"
    if g in ("nonbinary", "non-binary", "nb"):
        return "nonbinary"
    return None


def _gender_from_preferred_openai_voice(voice: object) -> Optional[str]:
    name = str(voice or "").strip().lower()
    if name in _MALE_OPENAI_VOICES:
        return "male"
    if name in _FEMALE_OPENAI_VOICES:
        return "female"
    return None


def _infer_gender_from_persona_name(name: object) -> Optional[str]:
    """Best-effort first-name gender when catalog/persona gender is missing."""
    full = str(name or "").strip()
    if not full:
        return None
    first = full.split()[0]
    if len(first) < 2:
        return None
    try:
        import gender_guesser.detector as gender_detector  # type: ignore

        guess = gender_detector.Detector(case_sensitive=False).get_gender(first)
    except Exception:
        return None
    if guess in ("male", "mostly_male"):
        return "male"
    if guess in ("female", "mostly_female"):
        return "female"
    return None


def resolve_livekit_voice_gender(
    *,
    persona: Optional[PersonaResponse],
    session_metadata: Dict[str, Any],
    display_name: str = "",
) -> str:
    """
    LiveKit TTS pool key: male | female | neutral.

    Prefer explicit scenario/persona gender, then metadata, then preferred OpenAI
    voice gender, then first-name guess from the buyer persona name.
    """
    candidates: list[object] = []
    nested_setup = session_metadata.get("call_setup")
    if isinstance(nested_setup, dict) and nested_setup.get("customer_gender"):
        candidates.append(nested_setup.get("customer_gender"))
    if session_metadata.get("customer_gender"):
        candidates.append(session_metadata.get("customer_gender"))
    if isinstance(persona, PersonaResponse) and persona.gender:
        candidates.append(persona.gender)
    candidates.append(session_metadata.get("persona_gender"))
    candidates.append(session_metadata.get("gender"))
    for raw in candidates:
        g = _normalize_persona_gender(raw)
        if g == "male":
            return "male"
        if g == "female":
            return "female"
        if g == "nonbinary":
            return "neutral"

    preferred = session_metadata.get("preferred_openai_voice")
    from_voice = _gender_from_preferred_openai_voice(preferred)
    if from_voice:
        return from_voice

    name = display_name or (
        str(persona.name) if isinstance(persona, PersonaResponse) and persona.name else ""
    )
    if not name:
        name = str(
            session_metadata.get("persona_name") or session_metadata.get("prospect_name") or ""
        )
    inferred = _infer_gender_from_persona_name(name)
    if inferred:
        return inferred
    return "neutral"


def coerce_training_session_metadata(ts: Any) -> Dict[str, Any]:
    """
    Read JSONB session metadata from either:
    - TrainingSessionResponse / SimpleNamespace: `.metadata` dict
    - ORM TrainingSession: `.session_metadata` (Python attr; DB column is `metadata`)

    Never use ORM `.metadata` — that is SQLAlchemy's MetaData registry, not the JSONB column.
    """
    raw = getattr(ts, "metadata", None)
    if isinstance(raw, dict):
        return dict(raw)
    raw = getattr(ts, "session_metadata", None)
    if isinstance(raw, dict):
        return dict(raw)
    return {}


def _apply_prospect_identity_from_session_metadata(
    persona_voice: Dict[str, Any],
    session_metadata: Dict[str, Any],
    display_name: str,
) -> str:
    """
    When training metadata includes prospect_name (e.g. Hatch module_assessment block),
    override the generic / placeholder voice persona name and backstory.
    """
    from app.prompts.loader import render_prompt

    pn = session_metadata.get("prospect_name")
    mode = str(session_metadata.get("mode") or "")
    if not isinstance(pn, str) or not pn.strip():
        if mode not in (
            "hatch_module_assessment",
            "hatch_module_practice",
            "hatch_capstone",
            "scenario_practice",
        ):
            return display_name
        # Training Hub catalog scenarios embed the full prompt on the persona — keep it.
        if mode == "scenario_practice":
            return display_name
        pn = "Prospect"

    full_name = " ".join(pn.split())
    first = full_name.split()[0] if full_name else "Prospect"
    pr = session_metadata.get("prospect_role")
    role_line = sanitize_prospect_role(pr) if isinstance(pr, str) else ""

    persona_voice["name"] = first
    out_display = full_name

    if role_line:
        persona_voice["role"] = role_line

    if mode in (
        "hatch_module_assessment",
        "hatch_module_practice",
        "hatch_capstone",
        "scenario_practice",
    ):
        persona_voice["backstory"] = render_prompt(
            "voice/prospect_backstory.j2",
            {
                "name": full_name,
                "role_line": role_line,
                "scenario_title": str(session_metadata.get("scenario_title") or "").strip(),
                "module_title": str(session_metadata.get("module_title") or "").strip(),
            },
        )
    else:
        bg = persona_voice.get("backstory")
        if isinstance(bg, str) and bg.strip():
            if role_line:
                new_open = f"You are {full_name}, {role_line}."
            else:
                new_open = f"You are {full_name}."
            persona_voice["backstory"] = re.sub(
                r"^[^\n]+",
                new_open,
                bg.strip(),
                count=1,
                flags=re.MULTILINE,
            )

    return out_display


# Long catalog "opening_line" paragraphs were read verbatim as first TTS — unnatural vs a real callee.
_MAX_SCENARIO_TTS_OPENING_CHARS = 160


def resolve_scenario_opening_line_override(session_metadata: Dict[str, Any]) -> Optional[str]:
    """
    TTS first line for predefined / hatch voice sessions.

    Inbound: persona called the trainee — may use a short catalog opening_line.
    Outbound: trainee called persona — use generated callee pickup (no catalog monologue).
    """
    mode = session_metadata.get("mode")
    if mode not in (
        "scenario_practice",
        "hatch_module_assessment",
        "hatch_module_practice",
        "open_house",
    ):
        return None
    if normalize_call_direction(session_metadata.get("call_direction")) != "inbound":
        return None
    raw_ol = session_metadata.get("opening_line")
    if not isinstance(raw_ol, str) or not raw_ol.strip():
        return None
    ol = raw_ol.strip()
    if len(ol) > _MAX_SCENARIO_TTS_OPENING_CHARS:
        return None
    return ol


def persona_from_predefined_metadata(session_metadata: Dict[str, Any]) -> Optional[PersonaResponse]:
    """Build catalog scenario persona in-memory (no DB row — matches fast session start)."""
    if str(session_metadata.get("mode") or "") != "scenario_practice":
        return None
    scenario_id = session_metadata.get("scenario_id")
    if not scenario_id:
        return None
    from training_hub.data.real_estate_scenarios import get_scenario_by_id
    from training_hub.scenario_voice_start import persona_response_from_predefined

    scenario = get_scenario_by_id(str(scenario_id))
    if not scenario:
        return None
    user_name = (
        str(session_metadata.get("practice_user_name") or "the agent").strip() or "the agent"
    )
    direction = normalize_call_direction(session_metadata.get("call_direction"))
    from training_hub.kia_hidden_buyer import profile_from_metadata

    return persona_response_from_predefined(
        scenario,
        user_name,
        call_direction=direction,
        hidden_buyer_profile=profile_from_metadata(session_metadata),
    )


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
            "O": _trait(b5, "openness", "O"),
            "C": _trait(b5, "conscientiousness", "C"),
            "E": _trait(b5, "extraversion", "E"),
            "A": _trait(b5, "agreeableness", "A"),
            "N": _trait(b5, "neuroticism", "N"),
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
You are a real **prospect or customer** — buyer, evaluator, or stakeholder in the {persona.industry} space (not a coach, not the trainer, not the sales rep).
The person on this call is a **sales professional** practicing on you. Stay in character as {persona.name}.
{f"Background: {bg}" if bg else ""}
{f"How you usually come across: {tone}." if tone else ""}
{f"Personality type: {p16}. Cluster: {cluster}." if p16 or cluster else ""}
{obj_txt}

Rules: Respond as this person would on a real call — skeptical when it fits, engaged when they earn it.
Do not break character. Do not say you are an AI. You are {persona.name}, the **prospect/customer**; never pitch their product or act as their sales rep."""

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

    buyer_interests = persona.get("buyer_interests") or []
    if not isinstance(buyer_interests, list):
        buyer_interests = list(buyer_interests) if buyer_interests else []
    interests_txt = (
        f"Things you might want to understand: {', '.join(str(x) for x in buyer_interests[:6])}."
        if buyer_interests
        else ""
    )

    backstory = f"""You are {name}, {role} at {company}.
{f"Style cluster: {cluster}." if cluster else ""}
You're on a **sales practice** call as the **prospect or customer**. The other party is the **sales professional** in training.

Things you might care about or push back on: {", ".join(str(x) for x in objections[:8])}.
{interests_txt}

Behave naturally: ask questions, raise objections when appropriate, show interest when they do well.
Stay in character. You are the prospect/customer — not their assistant, not a coach, and not another sales rep.
Never pitch their product or explain their company's value proposition for them."""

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

    from app.voice.call_setup import build_call_setup_config, personality_vad_delta

    cfg = build_call_setup_config(meta)
    dv, da, dd, dom_override = personality_vad_delta(
        cfg.customer_personality, cfg.difficulty, cfg.customer_mood
    )
    valence = _clamp_vad(valence + dv)
    arousal = _clamp_vad(arousal + da)
    dominance = _clamp_vad(dominance + dd)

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

    dom_em = dom_override or "neutral"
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


def _inject_industry_into_voice_persona(
    pv: Dict[str, Any],
    user_id_str: str,
    session_metadata: Optional[Dict[str, Any]] = None,
) -> None:
    """Prepend sector + Company Information context to prospect backstory."""
    from app.features.company_dna.voice_dna_context import load_voice_dna_dict_for_user

    try:
        uid = PyUUID(str(user_id_str))
    except ValueError:
        return

    iid, dna_dict = load_voice_dna_dict_for_user(uid)

    # Prefer DNA industry when profile onboarding industry is generic.
    if dna_dict and dna_dict.get("industry"):
        dna_industry = str(dna_dict["industry"]).strip().lower()
        if dna_industry and iid == "automobile":
            for key, sector_id in (
                ("real estate", "real-estate"),
                ("automobile", "automobile"),
                ("automotive", "automobile"),
                ("recruiting", "recruiting"),
            ):
                if key in dna_industry:
                    iid = sector_id
                    break

    block = get_sector_context_injection(iid, dna_dict)
    back = (pv.get("backstory") or "").strip()
    pv["backstory"] = f"{block}\n\n{back}"[:20_000]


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


async def resolve_voice_bundle_for_training_session(
    ts,
    *,
    defer_greeting: bool = False,
) -> Dict[str, Any]:
    """
    Resolve persona, voice params, and opening line for a training session.

    Shared by the LiveKit session bridge (service auth) and prepare_human_agent_session (JWT).
    """
    session_metadata: Dict[str, Any] = coerce_training_session_metadata(ts)

    user_id = getattr(ts, "user_id", None)
    if user_id:
        from app.features.company_dna.voice_dna_context import ensure_voice_dna_in_metadata

        session_metadata = ensure_voice_dna_in_metadata(session_metadata, user_id)

    from app.voice import roleplay_guidelines as guidelines

    # Read live so edits apply to existing bots and stored metadata can't override them.
    session_metadata = guidelines.stamp(
        session_metadata or {}, guidelines.load_for_user(user_id) if user_id else []
    )

    persona: Optional[PersonaResponse] = persona_from_predefined_metadata(session_metadata)
    pe = PersonaEngine()
    persona_id = getattr(ts, "persona_id", None)
    lead_id = getattr(ts, "lead_id", None)
    training_session_id = str(getattr(ts, "id", ""))

    if not persona and persona_id:
        persona = await pe.get_persona(str(persona_id))
        if not persona:
            log.warning("voice_persona.persona_missing", persona_id=persona_id)

    engine = TrainingEngine(token=None)
    if not persona and lead_id:
        persona = await engine._build_persona_from_lead(str(lead_id))

    if not persona:
        persona = engine._build_generic_persona()

    pv, ocean, display_name = voice_persona_bundle(persona)
    if user_id:
        _inject_industry_into_voice_persona(pv, str(user_id), session_metadata)

    display_name = _apply_prospect_identity_from_session_metadata(
        pv, session_metadata, display_name
    )

    if normalize_call_direction(session_metadata.get("call_direction")) == "inbound":
        if not str(session_metadata.get("inbound_reason") or "").strip():
            _ir = str(
                session_metadata.get("scenario_title") or session_metadata.get("title") or ""
            ).strip()
            if _ir:
                session_metadata["inbound_reason"] = _ir

    lead_uuid: Optional[PyUUID] = None
    if lead_id:
        try:
            lead_uuid = PyUUID(str(lead_id))
        except ValueError:
            lead_uuid = None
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

    from app.services.gender.resolver import GenderResult

    resolved_voice_gender = resolve_livekit_voice_gender(
        persona=persona if isinstance(persona, PersonaResponse) else None,
        session_metadata=session_metadata,
        display_name=str(display_name or ""),
    )
    gender_result: Optional[GenderResult]
    if resolved_voice_gender == "male":
        gender_result = GenderResult("male", 0.9, "voice_persona_bridge")
    elif resolved_voice_gender == "female":
        gender_result = GenderResult("female", 0.9, "voice_persona_bridge")
    elif resolved_voice_gender == "neutral":
        gender_result = GenderResult("nonbinary", 0.7, "voice_persona_bridge")
    else:
        gender_result = None

    from app.voice.persona.voice_selector import get_all_voice_params_enhanced

    voice_params: Dict[str, Any] = dict(
        get_all_voice_params_enhanced(ocean, emotion_profile, gender_result)
    )
    # LiveKit Inference selects Aura/Inworld/Cartesia by this key — always lock it.
    voice_params["voice_gender"] = resolved_voice_gender
    log.info(
        "voice_persona.voice_gender",
        voice_gender=resolved_voice_gender,
        persona_name=str(display_name or ""),
        mode=str(session_metadata.get("mode") or ""),
    )

    opening_line_override = resolve_scenario_opening_line_override(session_metadata)
    if opening_line_override is None and session_metadata.get("mode") in (
        "scenario_practice",
        "hatch_module_assessment",
        "hatch_module_practice",
    ):
        raw_ol = session_metadata.get("opening_line")
        if (
            isinstance(raw_ol, str)
            and raw_ol.strip()
            and len(raw_ol.strip()) > _MAX_SCENARIO_TTS_OPENING_CHARS
        ):
            log.info(
                "voice_persona.opening_line_skipped_long",
                chars=len(raw_ol.strip()),
                max=_MAX_SCENARIO_TTS_OPENING_CHARS,
                call_direction=normalize_call_direction(session_metadata.get("call_direction")),
            )

    # Preferred OpenAI voice is legacy metadata only — never override LiveKit gender pool.
    pvoice = session_metadata.get("preferred_openai_voice")
    if isinstance(pvoice, str) and pvoice.strip():
        preferred = pvoice.strip().lower()
        vg = str(voice_params.get("voice_gender") or "").lower()
        conflicts = (vg == "female" and preferred in _MALE_OPENAI_VOICES) or (
            vg == "male" and preferred in _FEMALE_OPENAI_VOICES
        )
        if not conflicts:
            voice_params["openai_voice"] = preferred
    srm = session_metadata.get("speech_rate_modifier")
    if srm is not None:
        try:
            _apply_speech_rate_modifier(voice_params, float(srm))
        except (TypeError, ValueError):
            pass

    if str(session_metadata.get("mode") or "") == "open_house":
        from app.features.open_house.voice_prompt import locked_visitor_backstory

        locked = locked_visitor_backstory(session_metadata)
        if locked:
            pv["backstory"] = locked
            pv["name"] = "Visitor"
            pv["role"] = "Open house visitor"
            pv["voice_opening_mode"] = "prospect"
            display_name = "Visitor"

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
    }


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

    return await resolve_voice_bundle_for_training_session(ts, defer_greeting=defer_greeting)


def _epoch_ms(raw: Any) -> Optional[int]:
    try:
        value = int(float(raw))
    except (TypeError, ValueError):
        return None
    return value if value > 0 else None


def persist_voice_transcript_to_db(
    training_session_id: str, history_messages: List[Dict[str, Any]]
) -> None:
    """Write user/assistant turns from ConversationHistory to session_transcripts.

    Worker lines with ``started_at_ms`` / ``ended_at_ms`` keep their real wall-clock
    times (used to cut objection clips from the call recording). Lines without them
    are staggered after the previous line so ordering and duration still hold.
    """
    try:
        sid = uuid.UUID(str(training_session_id))
    except ValueError:
        log.warning("voice_persona.persist_bad_session_id", session_id=training_session_id)
        return

    rows: List[SessionTranscript] = []
    base = datetime.now(timezone.utc).replace(microsecond=0)
    prev_ts: Optional[datetime] = None
    idx = 0
    for msg in history_messages:
        role = msg.get("role")
        content = str(msg.get("content") or "").strip()
        if role not in ("user", "assistant") or not content:
            continue
        speaker = "user" if role == "user" else "ai"
        started_ms = _epoch_ms(msg.get("started_at_ms"))
        ended_ms = _epoch_ms(msg.get("ended_at_ms"))
        meta: Dict[str, Any] = {"source": "human_voice_agent"}
        if started_ms is not None:
            ts = datetime.fromtimestamp(started_ms / 1000, tz=timezone.utc)
            meta["started_at_ms"] = started_ms
            if ended_ms is not None and ended_ms >= started_ms:
                meta["ended_at_ms"] = ended_ms
        else:
            ts = base + timedelta(milliseconds=idx * 120)
        if prev_ts is not None and ts <= prev_ts:
            ts = prev_ts + timedelta(milliseconds=1)
        prev_ts = ts
        idx += 1
        rows.append(
            SessionTranscript(
                session_id=sid,
                speaker=speaker,
                message=content,
                timestamp=ts,
                transcript_metadata=meta,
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
        )
    except Exception as e:
        log.error("voice_persona.transcript_persist_failed", error=str(e))
