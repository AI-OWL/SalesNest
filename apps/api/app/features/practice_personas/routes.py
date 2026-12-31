from __future__ import annotations

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from starlette.concurrency import run_in_threadpool

from app.features.auth import AuthContext, require_org
from app.features.auth.routes import get_token
from app.features.playground.schemas import PlaygroundStartResponse
from app.features.playground.service import PlaygroundService

from . import schemas as s
from . import service

router = APIRouter()


@router.get("", response_model=s.PersonaListOut)
def list_personas(
    call_type: Optional[str] = Query(None),
    q: Optional[str] = Query(None, max_length=80),
    auth: AuthContext = Depends(require_org()),
):
    try:
        return service.list_personas(auth.org_id, auth.user_id, call_type, q)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/voice", response_model=s.VoiceStatusOut)
def voice_status(auth: AuthContext = Depends(require_org())):
    return service.voice_status()


@router.get("/voices")
def list_voices(auth: AuthContext = Depends(require_org())):
    from .catalog import VOICES

    return {"voices": list(VOICES)}


@router.post("", response_model=s.PersonaOut, status_code=201)
async def create_persona(body: s.PersonaCreate, auth: AuthContext = Depends(require_org())):
    try:
        return service._public(await service.create_persona(auth, body))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/{persona_id:path}/calls", response_model=list[s.PersonaCallOut])
async def persona_calls(
    persona_id: str,
    user_id: Optional[UUID] = Query(None),
    auth: AuthContext = Depends(require_org()),
    token: str = Depends(get_token),
):
    try:
        return await service.list_calls(auth, persona_id, user_id, token)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e


@router.post("/{persona_id:path}/assign-bot", response_model=s.MaterializeOut)
async def assign_bot(persona_id: str, auth: AuthContext = Depends(require_org())):
    try:
        return {"bot_id": await run_in_threadpool(service.materialize, auth, persona_id)}
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/{persona_id:path}/sessions", response_model=PlaygroundStartResponse)
async def start_persona(
    persona_id: str, auth: AuthContext = Depends(require_org()), token: str = Depends(get_token)
):
    try:
        persona = service.resolve(persona_id, auth.org_id, auth.user_id)
        started = await PlaygroundService().start_session(
            user_id=auth.user_id,
            org_id=auth.org_id,
            confirmed_scenario=service.confirmed_for(persona),
            call_direction="outbound",
            customer_gender=persona.get("gender"),
            auth_token=token,
            call_type=persona.get("call_type"),
        )
        service.stamp_session(started.session_id, persona)
        return started
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(
            status_code=500, detail="Failed to start practice session. Try again in a moment."
        ) from e


@router.get("/{persona_id:path}", response_model=s.PersonaOut)
def get_persona(persona_id: str, auth: AuthContext = Depends(require_org())):
    try:
        return service._public(service.resolve(persona_id, auth.org_id, auth.user_id))
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
