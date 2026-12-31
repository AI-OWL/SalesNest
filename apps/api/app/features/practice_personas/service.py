from __future__ import annotations

import json
import logging
import os
from typing import Any, Optional
from uuid import UUID, uuid4

from sqlalchemy import text
from sqlalchemy.orm.attributes import flag_modified

from app.core.database import get_db_session
from app.features.playground.schemas import PlaygroundConfirmedScenario
from app.models.training_sessions import TrainingSession
from app.voice import roleplay_guidelines as guidelines
from app.voice.training_call_type import CALL_TYPES, authored_call_type_rules

from . import catalog

logger = logging.getLogger(__name__)


def _public(row: dict[str, Any]) -> dict[str, Any]:
    return {
        k: row.get(k)
        for k in (
            "id",
            "source",
            "name",
            "job_title",
            "company",
            "gender",
            "disc_type",
            "tone",
            "concern",
            "call_type",
            "difficulty",
            "situation",
            "goal",
            "opening_line",
            "objections",
            "voice_id",
            "voice_label",
            "portrait_url",
            "custom",
            "bot_id",
        )
    }


def _bot_persona(row: dict[str, Any]) -> dict[str, Any]:
    cfg = row.get("persona_config") or {}
    if isinstance(cfg, str):
        cfg = json.loads(cfg)
    name = str(cfg.get("persona_name") or row.get("name") or "Buyer")
    title = str(cfg.get("job_title") or "")
    company = str(cfg.get("company") or "")
    call_type = row.get("call_type") if row.get("call_type") in CALL_TYPES else None
    gender = cfg.get("gender") if cfg.get("gender") in ("male", "female") else None
    objections = [str(x) for x in (cfg.get("objections") or []) if str(x).strip()][:8]
    situation = str(cfg.get("situation") or row.get("description") or "Practice conversation.")
    prompt_bits = [
        f"You are {name}"
        + (f", {title}" if title else "")
        + (f" at {company}" if company else "")
        + ".",
        f"Your manner: {cfg.get('tone')}." if cfg.get("tone") else "",
        (
            f"Call type: {CALL_TYPES[call_type][0]}. {authored_call_type_rules(call_type)}"
            if call_type
            else ""
        ),
        f"Situation: {situation}",
        f"The salesperson is trying to: {cfg.get('goal')}." if cfg.get("goal") else "",
        "Objections to raise naturally: " + " | ".join(objections) if objections else "",
        "Stay in character. The human is the sales rep.",
    ]
    voice = None
    chosen = str(cfg.get("voice_id") or "")
    if gender and catalog.voice_matches_gender(chosen, gender):
        voice = chosen
    elif gender:
        voice = catalog._voice(gender, abs(hash(str(row["id"]))) % 5)
    return {
        "id": f"bot:{row['id']}",
        "source": "custom",
        "name": name,
        "job_title": title,
        "company": company,
        "gender": gender,
        "disc_type": cfg.get("disc_type") or "C",
        "tone": str(cfg.get("tone") or ""),
        "concern": "",
        "call_type": call_type,
        "difficulty": row.get("difficulty") or "medium",
        "situation": situation,
        "goal": str(cfg.get("goal") or ""),
        "opening_line": str(cfg.get("opening_line") or ""),
        "objections": objections,
        "voice_id": voice,
        "voice_label": catalog.voice_label(voice),
        "portrait_url": catalog.portrait_url(name, gender),
        "system_prompt": "\n".join(x for x in prompt_bits if x),
        "custom": True,
        "bot_id": str(row["id"]),
    }


def _custom_rows(org_id: UUID, user_id: UUID) -> list[dict[str, Any]]:
    try:
        with get_db_session() as db:
            rows = db.execute(
                text(
                    """SELECT id, name, description, call_type, difficulty, persona_config, created_by
                       FROM ai_roleplay_bots
                       WHERE org_id = :org AND archived_at IS NULL
                         AND (privacy_mode = 'public' OR created_by = :user)
                       ORDER BY updated_at DESC LIMIT 200"""
                ),
                {"org": str(org_id), "user": str(user_id)},
            ).mappings()
            return [dict(r) for r in rows]
    except Exception:
        logger.exception("practice_personas.custom_list_failed")
        return []


def list_personas(
    org_id: Optional[UUID], user_id: UUID, call_type: Optional[str], q: Optional[str]
) -> dict[str, Any]:
    if call_type and call_type not in CALL_TYPES:
        raise ValueError("Unknown call type")
    rows = catalog.catalog(call_type)
    if org_id:
        for bot in _custom_rows(org_id, user_id):
            persona = _bot_persona(bot)
            if call_type and persona.get("call_type") not in (None, call_type):
                continue
            rows.append(persona)
    needle = (q or "").strip().lower()
    if needle:
        rows = [
            r
            for r in rows
            if needle
            in " ".join(
                str(r.get(k) or "")
                for k in ("name", "job_title", "company", "situation", "concern")
            ).lower()
        ]
    return {"personas": [_public(r) for r in rows], "counts": catalog.counts()}


def resolve(persona_id: str, org_id: Optional[UUID], user_id: UUID) -> dict[str, Any]:
    found = catalog.get_catalog_persona(persona_id)
    if found:
        return found
    if persona_id.startswith("bot:") and org_id:
        bot_id = persona_id.split(":", 1)[1]
        for bot in _custom_rows(org_id, user_id):
            if str(bot["id"]) == bot_id:
                return _bot_persona(bot)
    raise ValueError("Persona not found")


def confirmed_for(persona: dict[str, Any]) -> PlaygroundConfirmedScenario:
    return PlaygroundConfirmedScenario(
        title=f"{persona['name']} · {persona.get('job_title') or 'Buyer'}"[:200],
        description=persona.get("situation"),
        persona_name=persona["name"],
        persona_disc_type=(
            persona.get("disc_type") if persona.get("disc_type") in ("D", "I", "S", "C") else "C"
        ),
        difficulty=persona.get("difficulty") or "medium",
        opening_line=persona.get("opening_line") or None,
        situation_brief=persona.get("situation"),
        objection_patterns=list(persona.get("objections") or [])[:12],
        practice_prompt=persona["system_prompt"][:8000],
        system_prompt=persona["system_prompt"][:32000],
        background=persona.get("situation"),
        tone=persona.get("tone") or None,
        gender=persona.get("gender"),
        industry=persona.get("company") or None,
        source="persona",
    )


def stamp_session(session_id: str, persona: dict[str, Any]) -> None:
    with get_db_session() as db:
        row = db.query(TrainingSession).filter(TrainingSession.id == UUID(session_id)).first()
        if not row:
            raise ValueError("Session not found")
        meta = dict(row.session_metadata or {})
        meta.update(
            {
                "practice_persona_id": persona["id"],
                "persona_name": persona["name"],
                "persona_job_title": persona.get("job_title"),
                "persona_company": persona.get("company"),
                "persona_gender": persona.get("gender") or meta.get("persona_gender"),
                "call_type": persona.get("call_type") or meta.get("call_type"),
                "call_type_authored": True,
                "call_type_framed": True,
                "elevenlabs_voice_id": persona.get("voice_id"),
                "portrait_url": persona.get("portrait_url")
                or catalog.portrait_url(persona["name"], persona.get("gender")),
                "persona_tone": persona.get("tone") or "",
                "elevenlabs_voice_settings": catalog.voice_settings_for(
                    str(persona.get("tone") or "")
                ),
                "scenario_title": f"{persona['name']} · {CALL_TYPES.get(persona.get('call_type') or '', ('Practice',))[0]}",
            }
        )
        row.session_metadata = meta
        flag_modified(row, "session_metadata")


async def create_persona(auth, body) -> dict[str, Any]:
    if not auth.org_id:
        raise ValueError("Join a workspace before creating a persona")
    if body.call_type not in CALL_TYPES:
        raise ValueError("Unknown call type")
    voice_id = body.voice_id.strip()
    if voice_id and not catalog.voice_matches_gender(voice_id, body.gender):
        raise ValueError("Choose a voice that matches this persona")
    rules = guidelines.load(auth.org_id)
    fields = body.model_dump()
    await guidelines.enforce(rules, fields)
    persona_config = {
        "persona_name": body.name,
        "job_title": body.job_title,
        "company": body.company,
        "gender": body.gender,
        "disc_type": body.disc_type,
        "voice_id": voice_id,
        "tone": body.tone,
        "situation": body.situation,
        "goal": body.goal or CALL_TYPES[body.call_type][0],
        "opening_line": body.opening_line,
        "objections": [o.strip() for o in body.objections if o.strip()][:8],
        "stakeholders": [],
        "screen_context": "",
        "what_you_sell": "",
    }
    bot_id = uuid4()
    privacy = "public" if auth.is_admin else "private"
    with get_db_session() as db:
        db.execute(
            text(
                """INSERT INTO ai_roleplay_bots
                   (id, org_id, created_by, name, description, call_type, difficulty, privacy_mode,
                    language, persona_config, grounding_doc_ids)
                   VALUES (:id, :org, :user, :name, :description, :call_type, 'medium', :privacy,
                           'en', CAST(:cfg AS jsonb), '{}')"""
            ),
            {
                "id": str(bot_id),
                "org": str(auth.org_id),
                "user": str(auth.user_id),
                "name": f"{body.name} · {body.job_title}"[:120],
                "description": body.situation[:1000],
                "call_type": body.call_type,
                "privacy": privacy,
                "cfg": json.dumps(persona_config),
            },
        )
    return resolve(f"bot:{bot_id}", auth.org_id, auth.user_id)


def materialize(auth, persona_id: str) -> str:
    if not auth.is_admin:
        raise PermissionError("Only an admin can assign a persona")
    persona = resolve(persona_id, auth.org_id, auth.user_id)
    if persona.get("bot_id"):
        return str(persona["bot_id"])
    from app.features.admin_portal import schemas as s
    from app.features.admin_portal import service as admin

    created = admin.create_bot(
        auth,
        s.BotCreate(
            name=f"{persona['name']} · {CALL_TYPES[persona['call_type']][0]}"[:120],
            description=persona["situation"][:1000],
            call_type=persona["call_type"],
            difficulty="medium",
            privacy_mode="public",
            persona_config=s.PersonaConfig(
                persona_name=persona["name"][:80],
                job_title=persona["job_title"],
                company=persona["company"],
                disc_type=persona["disc_type"],
                tone=persona["tone"],
                situation=persona["situation"],
                goal=persona["goal"],
                opening_line=persona["opening_line"][:400],
                objections=persona["objections"],
            ),
        ),
    )
    return str(created.id)


async def list_calls(
    auth, persona_id: str, user_id: Optional[UUID], token: str
) -> list[dict[str, Any]]:
    target = user_id or auth.user_id
    if target != auth.user_id:
        from app.features.training.session_access import viewer_can_read_user_sessions_async

        if not await viewer_can_read_user_sessions_async(auth, target):
            raise PermissionError("Not authorized to view this teammate's practice")
    resolve(persona_id, auth.org_id, auth.user_id)
    from app.features.training.engine import TrainingEngine

    sessions = await TrainingEngine(token=token).list_sessions(str(target), limit=300)
    out = []
    for s in sessions:
        meta = s.metadata if isinstance(getattr(s, "metadata", None), dict) else {}
        if meta.get("practice_persona_id") != persona_id:
            continue
        started = s.started_at.isoformat() if s.started_at else None
        out.append(
            {
                "id": s.id,
                "started_at": started,
                "duration_seconds": s.duration_seconds,
                "score": s.overall_score if s.overall_score is not None else s.score,
                "status": s.status,
                "persona_name": meta.get("persona_name") or s.persona_name or "",
            }
        )
    return out


def voice_status() -> dict[str, Any]:
    configured = bool(
        (os.getenv("ELEVENLABS_API_KEY") or os.getenv("ELEVEN_API_KEY") or "").strip()
    )
    return {
        "provider": "elevenlabs",
        "configured": configured,
        "detail": (
            "Persona calls use ElevenLabs voices."
            if configured
            else "Add ELEVENLABS_API_KEY to use ElevenLabs voices. Calls keep the current voice until that key is set."
        ),
    }
