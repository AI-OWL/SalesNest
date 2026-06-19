"""Call capture API — rep-scoped OAuth and connection management."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException

from app.call_capture.connectors.base import CallCaptureConnectorError
from app.config import settings
from app.features.auth.context import AuthContext, get_auth_context, require_org

from .dto import (
    CallCaptureConnectionListResponse,
    CallCaptureProvidersResponse,
    CapturedCallListResponse,
    OAuthCallbackRequest,
    OAuthURLResponse,
    ProvisionConnectionRequest,
    UpcomingCalendarMeetingsResponse,
    UpdateConnectionSettingsRequest,
)
from .engine import CallCaptureEngine

logger = logging.getLogger(__name__)
router = APIRouter()

_engine: CallCaptureEngine | None = None


def get_engine() -> CallCaptureEngine:
    global _engine
    if _engine is None:
        _engine = CallCaptureEngine()
    return _engine


@router.get("/providers", response_model=CallCaptureProvidersResponse)
async def list_providers(auth: AuthContext = Depends(get_auth_context)):
    return get_engine().list_providers()


@router.get("/connections", response_model=CallCaptureConnectionListResponse)
async def list_connections(auth: AuthContext = Depends(require_org())):
    connections = await get_engine().list_connections(
        organization_id=auth.org_id,
        profile_id=auth.user_id,
    )
    return CallCaptureConnectionListResponse(connections=connections)


@router.get("/connections/{provider}/oauth/url", response_model=OAuthURLResponse)
async def get_oauth_url(provider: str, auth: AuthContext = Depends(require_org())):
    redirect_uri = f"{settings.FRONTEND_URL}/home/call-connect/callback/{provider}"
    try:
        return await get_engine().get_oauth_url(
            organization_id=auth.org_id,
            profile_id=auth.user_id,
            provider=provider,
            redirect_uri=redirect_uri,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/connections/{provider}/oauth/callback")
async def oauth_callback(
    provider: str,
    body: OAuthCallbackRequest,
    auth: AuthContext = Depends(require_org()),
):
    try:
        return await get_engine().handle_oauth_callback(
            provider=provider,
            code=body.code,
            state=body.state,
        )
    except CallCaptureConnectorError as e:
        logger.warning("call_capture oauth failed provider=%s: %s", provider, e)
        status = e.status_code if e.status_code and 400 <= e.status_code < 600 else 502
        raise HTTPException(status_code=status, detail=str(e)) from e
    except ValueError as e:
        logger.warning("call_capture oauth rejected provider=%s: %s", provider, e)
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        logger.exception("call_capture oauth unexpected error provider=%s", provider)
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/connections/{provider}/provision")
async def provision_connection(
    provider: str,
    body: ProvisionConnectionRequest,
    auth: AuthContext = Depends(require_org()),
):
    try:
        if provider == "twilio_voice":
            number = body.twilio_phone_number or body.phone_number
            if not number:
                number = (getattr(settings, "TWILIO_VOICE_NUMBER", None) or "").strip() or None
            if number:
                return await get_engine().activate_twilio_number(
                    organization_id=auth.org_id,
                    profile_id=auth.user_id,
                    twilio_phone_number=number,
                )
        return await get_engine().provision_connection(
            organization_id=auth.org_id,
            profile_id=auth.user_id,
            provider=provider,
            profile_email=auth.email,
            config=body.model_dump(exclude_none=True),
        )
    except CallCaptureConnectorError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        logger.exception("call_capture provision unexpected error provider=%s", provider)
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/connections/{provider}/disconnect")
async def disconnect(provider: str, auth: AuthContext = Depends(require_org())):
    ok = await get_engine().disconnect(
        organization_id=auth.org_id,
        profile_id=auth.user_id,
        provider=provider,
    )
    if not ok:
        raise HTTPException(status_code=404, detail="Connection not found")
    return {"ok": True}


@router.patch("/connections/{provider}/settings")
async def update_connection_settings(
    provider: str,
    body: UpdateConnectionSettingsRequest,
    auth: AuthContext = Depends(require_org()),
):
    try:
        return await get_engine().update_connection_settings(
            organization_id=auth.org_id,
            profile_id=auth.user_id,
            provider=provider,
            auto_join_google_meet=body.auto_join_google_meet,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/calendar/upcoming", response_model=UpcomingCalendarMeetingsResponse)
async def list_upcoming_calendar_meetings(
    days: int = 7,
    auth: AuthContext = Depends(require_org()),
):
    from app.call_capture.calendar.upcoming_events import list_upcoming_meetings

    result = await list_upcoming_meetings(
        organization_id=auth.org_id,
        profile_id=auth.user_id,
        days=days,
    )
    return UpcomingCalendarMeetingsResponse(**result)


@router.get("/calls", response_model=CapturedCallListResponse)
async def list_captured_calls(auth: AuthContext = Depends(require_org())):
    from .data import CallCaptureData

    calls = CallCaptureData().list_calls(
        organization_id=auth.org_id,
        profile_id=auth.user_id,
    )
    return CapturedCallListResponse(calls=calls)


from .ingest_routes import router as ingest_router
from .session_routes import router as session_router

router.include_router(ingest_router)
router.include_router(session_router)
