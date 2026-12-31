"""Build LiveKit agent config from existing SalesNest voice persona pipeline."""

from __future__ import annotations

import logging
from types import SimpleNamespace
from typing import Any, Dict
from uuid import UUID

from app.voice.config import voice_settings
from app.voice.persona.prompt_builder import build_system_prompt
from app.voice.training_call_case import normalize_training_case, training_case_system_prompt_suffix
from app.voice.training_call_direction import (
    call_direction_system_prompt_suffix,
    normalize_call_direction,
)

log = logging.getLogger(__name__)


async def build_agent_config_for_session(
    session_id: str,
    *,
    defer_greeting: bool = False,
) -> Dict[str, Any]:
    """
    Resolve persona + composed system prompt for the LiveKit worker.

    Uses the same prompt stack as the legacy WebSocket agent (without transport).
    Internal agent endpoint uses service auth — user JWT not required.
    """
    prep = await _prepare_from_session_row(session_id, defer_greeting=defer_greeting)
    if not prep.get("ok"):
        return prep

    meta = prep.get("session_metadata") or {}
    persona = prep["persona_voice"]
    voice_params = prep.get("voice_params") or {}
    call_direction = normalize_call_direction(meta.get("call_direction"))
    training_case = normalize_training_case(meta.get("training_case"))

    system_prompt = build_system_prompt(
        persona, voice_params, context=None, training_sales_counterpart=True
    )
    dir_suffix = call_direction_system_prompt_suffix(call_direction)
    if dir_suffix:
        system_prompt = f"{system_prompt}\n\n{dir_suffix}"
    case_suffix = training_case_system_prompt_suffix(training_case)
    if case_suffix:
        system_prompt = f"{system_prompt}\n\n{case_suffix}"

    _focus = meta.get("focus_area")
    if _focus:
        from app.voice.emotion.focus_playbooks import focus_playbook_suffix

        system_prompt = f"{system_prompt}{focus_playbook_suffix(str(_focus))}"

    _emo_scenario_id = meta.get("emotional_scenario_id")
    if _emo_scenario_id:
        from app.voice.emotion.sales_emotion_scenarios import (
            build_scenario_system_context,
            get_emotional_scenario,
        )

        esc = get_emotional_scenario(str(_emo_scenario_id))
        if esc:
            system_prompt = f"{system_prompt}\n\n{build_scenario_system_context(esc)}"

    from app.prompts.voice.compose import compose_training_system_prompt
    from app.voice.persona.physiological_speech import (
        DEEPGRAM_ENDPOINTING_MS,
        VAD_MIN_SILENCE_SECONDS,
        endpointing_budget,
        persona_binds_dave_identity,
        prosody_reminder,
        render_physiological_block,
        resolve_physiological_persona,
    )

    digest_cap = int(getattr(voice_settings, "TRAINING_HATCH_DIGEST_MAX_CHARS", 4000) or 4000)
    system_prompt = compose_training_system_prompt(system_prompt, meta, digest_max_chars=digest_cap)
    emotion_persona = resolve_physiological_persona(meta, voice_params)
    bind_dave = persona_binds_dave_identity(emotion_persona, meta)
    physiology = render_physiological_block(emotion_persona, bind_dave_identity=bind_dave)
    # Once at the top so a long backstory cannot bury speech rules (do not double-wrap —
    # duplicating the block over-weights sighs/fillers and makes every turn theatrical).
    system_prompt = f"{physiology}\n\n{system_prompt}"

    from app.voice.ambient_setting import ambient_prompt_block, resolve_ambient_setting
    from app.voice.call_setup import (
        build_call_setup_config,
        call_setup_prosody_hint,
        compile_call_setup_prompt,
        personality_voice_style,
    )

    cfg = build_call_setup_config(meta)
    setup_hash = cfg.setup_hash()
    ambient_setting = resolve_ambient_setting(meta)
    ambient_layers = cfg.resolved_ambient_layers()
    recent_voice_ids = _recent_voice_ids_for_session_owner(
        prep.get("user_id"),
        exclude_session_id=session_id,
    )

    system_prompt = (
        f"{system_prompt}\n\n"
        f"{ambient_prompt_block(ambient_setting)}\n\n"
        f"{compile_call_setup_prompt(cfg)}"
    )
    min_endpoint, max_endpoint = endpointing_budget(emotion_persona)

    opening = _resolve_livekit_opening_line(
        prep.get("opening_line_override"),
        meta,
        cfg.call_direction,
    )
    base_prosody = prosody_reminder(emotion_persona, bind_dave_identity=bind_dave)
    setup_prosody = call_setup_prosody_hint(meta)
    combined_prosody = f"{base_prosody} {setup_prosody}".strip()

    effective_voice_gender = (
        cfg.customer_gender
        if cfg.customer_gender in ("male", "female")
        else (voice_params.get("voice_gender") or "neutral")
    )
    setup_dict = cfg.model_dump()
    setup_dict["ambient_layers"] = ambient_layers

    return {
        "ok": True,
        "session_id": session_id,
        "system_prompt": system_prompt,
        "opening_line": opening,
        "defer_greeting": defer_greeting,
        "persona_display_name": prep.get("persona_display_name"),
        "scenario_title": meta.get("scenario_title") or meta.get("title"),
        "scenario_id": cfg.scenario_id or meta.get("scenario_id"),
        "ambient_setting": ambient_setting,
        "ambient_enabled": cfg.ambient_enabled,
        "ambient_layers": ambient_layers,
        "ambient_profile": {
            "situation": cfg.situation,
            "ambient_setting": ambient_setting,
            "enabled": cfg.ambient_enabled,
            "layers": ambient_layers,
            "mood": cfg.customer_mood,
            "difficulty": cfg.difficulty,
        },
        "ringtone_enabled": cfg.ringtone_enabled,
        "openai_voice": voice_params.get("openai_voice") or voice_settings.TTS_OPENAI_DEFAULT_VOICE,
        "voice_gender": effective_voice_gender,
        "customer_gender": cfg.customer_gender,
        "tts_provider": "elevenlabs" if meta.get("elevenlabs_voice_id") else "",
        "tts_model": "eleven_turbo_v2_5" if meta.get("elevenlabs_voice_id") else "",
        "tts_voice": str(meta.get("elevenlabs_voice_id") or ""),
        "tts_voice_settings": meta.get("elevenlabs_voice_settings") or {},
        "llm_model": voice_settings.LLM_MODEL or "gpt-4o-mini",
        "call_direction": cfg.call_direction,
        "training_case": training_case,
        "difficulty": cfg.difficulty,
        "customer_personality": cfg.customer_personality,
        "customer_mood": cfg.customer_mood,
        "situation": cfg.situation,
        "personality_voice_style": personality_voice_style(cfg.customer_personality),
        "call_scope": cfg.call_scope,
        "call_setup": setup_dict,
        "setup_hash": setup_hash,
        "voice_seed": f"{session_id}:{setup_hash}",
        "recent_voice_ids": recent_voice_ids,
        "silence_nudge_seconds": 8.0,
        "silence_hangup_seconds": 8.0,
        "emotion_persona": emotion_persona.value,
        "prosody_reminder": combined_prosody,
        "min_endpointing_delay": min_endpoint,
        "max_endpointing_delay": max_endpoint,
        "deepgram_endpointing_ms": DEEPGRAM_ENDPOINTING_MS,
        "vad_min_silence_seconds": VAD_MIN_SILENCE_SECONDS,
        "session_mode": str(meta.get("mode") or "").strip(),
    }


def _resolve_livekit_opening_line(
    opening_line_override: Any,
    meta: Dict[str, Any],
    call_direction: str,
) -> str:
    """
    Inbound only: short scripted first line (persona called the trainee).
    Outbound: never fall back to catalog / assessment opening_line — those lines
    often read as the sales side driving the call. Empty → worker does a brief
    callee pickup so the human sales rep can open.
    """
    opening = (
        (opening_line_override or "").strip() if isinstance(opening_line_override, str) else ""
    )
    if opening:
        return opening
    if call_direction != "inbound":
        return ""
    raw = meta.get("opening_line")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return ""


async def _prepare_from_session_row(
    session_id: str, *, defer_greeting: bool = False
) -> Dict[str, Any]:
    """Load persona bundle using service-level DB access (no user JWT)."""
    from app.database import get_db_session
    from app.features.training.voice_persona_bridge import resolve_voice_bundle_for_training_session
    from app.models.training_sessions import TrainingSession

    with get_db_session() as db:
        ts = db.query(TrainingSession).filter(TrainingSession.id == UUID(session_id)).first()
        if not ts:
            return {"ok": False, "error": "Training session not found"}
        # Copy scalars while the ORM session is open — expire_on_commit would detach `ts`.
        # Use session_metadata (ORM attr); never ts.metadata (SQLAlchemy MetaData registry).
        meta = (
            dict(ts.session_metadata)
            if isinstance(getattr(ts, "session_metadata", None), dict)
            else {}
        )
        session_row = SimpleNamespace(
            id=ts.id,
            user_id=ts.user_id,
            persona_id=ts.persona_id,
            lead_id=ts.lead_id,
            metadata=meta,
            session_metadata=meta,
        )

    res = await resolve_voice_bundle_for_training_session(
        session_row, defer_greeting=defer_greeting
    )
    if isinstance(res, dict):
        res["user_id"] = str(session_row.user_id) if session_row.user_id else None
    return res


def _recent_voice_ids_for_session_owner(
    user_id: Any,
    *,
    exclude_session_id: Optional[str] = None,
    limit: int = 8,
) -> list[str]:
    """Fetch recent selected_voice_id values for this user so we rotate voices across calls."""
    if not user_id:
        return []
    try:
        from app.database import get_db_session
        from app.models.training_sessions import TrainingSession

        uid = UUID(str(user_id))
        excl = UUID(str(exclude_session_id)) if exclude_session_id else None
        with get_db_session() as db:
            q = (
                db.query(TrainingSession.session_metadata)
                .filter(TrainingSession.user_id == uid)
                .order_by(TrainingSession.created_at.desc())
            )
            if excl is not None:
                q = q.filter(TrainingSession.id != excl)
            rows = q.limit(limit * 3).all()
        seen: list[str] = []
        for (raw_meta,) in rows:
            if not isinstance(raw_meta, dict):
                continue
            vid = str(raw_meta.get("selected_voice_id") or "").strip()
            if vid and vid not in seen:
                seen.append(vid)
                if len(seen) >= limit:
                    break
        return seen
    except Exception as exc:
        log.debug("recent_voice_ids_lookup_skip user_id=%s err=%s", user_id, exc)
        return []
