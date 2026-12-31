"""Integrations, webhooks, meetings, and the MCP server — mounted at the app root."""

from __future__ import annotations

import base64
import json
from typing import Optional
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.routing import APIRoute
from starlette.concurrency import run_in_threadpool
from starlette.routing import Match

from app.core.config import settings
from app.features.admin_portal.schemas import In
from app.features.auth import AuthContext, require_org
from app.features.integrations import core
from app.features.integrations import schemas as s
from app.features.integrations.adapters.base import WebhookRejected

from . import integrations, mcp_auth, mcp_server, meetings
from .routes import _call, _done
from .schemas import text

router = APIRouter()
member = Depends(require_org())
api = APIRouter(prefix="/api/integrations", tags=["Integrations"])
NO_STORE = {"Cache-Control": "no-store"}


class Connect(s.ConnectIn):
    return_to: str = ""


class Callback(In):
    code: text(4000)
    state: text(200)


async def _body(req: Request, limit: int) -> bytes:
    buf = bytearray()
    async for chunk in req.stream():
        buf += chunk
        if len(buf) > limit:
            raise HTTPException(413, "Request body too large")
    return bytes(buf)


# --- webhooks (signature-authenticated) ---


async def _hook(req: Request, provider: str, iid: Optional[UUID], status: int = 202):
    raw = await _body(req, 2_000_000)
    headers = {k.lower(): v for k, v in req.headers.items()}
    try:
        out = await run_in_threadpool(
            _call,
            integrations.receive,
            provider,
            iid,
            headers,
            dict(req.query_params),
            raw,
            req.url.query,
            req.url.path,
        )
    except WebhookRejected as e:
        raise HTTPException(401, str(e)) from None
    except (AttributeError, TypeError, KeyError):
        raise HTTPException(400, "Malformed webhook") from None
    if isinstance(out, tuple):
        return Response(out[0], media_type=out[1], headers={"X-Content-Type-Options": "nosniff"})
    return JSONResponse({"accepted": out}, status_code=status)


async def public_hook(provider: str, req: Request):
    """POST /api/webhooks/{provider}. Per-connection hooks name theirs with ?hook=<id>."""
    a = integrations.ADAPTERS[provider]
    iid = None
    if a.webhook != "app":
        try:
            iid = UUID(req.query_params.get("hook") or req.headers.get("x-salesnest-hook", ""))
        except ValueError:
            raise HTTPException(401, "Invalid signature") from None
    return await _hook(req, provider, iid, 200)


@router.post("/api/webhooks/{provider}", include_in_schema=False)
async def _public_hook(provider: str, req: Request):
    if provider not in integrations.ADAPTERS:
        raise HTTPException(404, "Webhook not found")
    return await public_hook(provider, req)


@api.post("/webhooks/{provider}")
async def app_hook(provider: str, req: Request):
    return await _hook(req, provider, None)


@api.post("/webhooks/{provider}/{iid}")
async def conn_hook(provider: str, iid: UUID, req: Request):
    return await _hook(req, provider, iid)


# --- meetings and MCP credentials (declared before /{provider}) ---


@api.get("")
def catalog(auth: AuthContext = member):
    return _call(integrations.catalog, auth)


@api.get("/meetings")
def upcoming(days: int = Query(7, ge=1, le=14), auth: AuthContext = member):
    return _call(meetings.upcoming, auth, days)


@api.post("/meetings/{mid}/brief")
def brief(mid: UUID, auth: AuthContext = member):
    return _call(meetings.write_brief, auth, mid)


@api.post("/slack/digest")
def digest(body: mcp_server.DigestIn, auth: AuthContext = member):
    return _call(meetings.send_digest, auth, body.days, body.note, body.kind, body.deal_id)


@api.get("/documents")
def documents(auth: AuthContext = member):
    return _call(integrations.documents, auth)


@api.get("/mcp/activity")
def mcp_activity(limit: int = Query(50, ge=1, le=200), auth: AuthContext = member):
    return _call(mcp_auth.activity, auth, limit)


@api.get("/mcp")
def mcp_overview(auth: AuthContext = member):
    return {
        **_call(mcp_auth.overview, auth),
        "tools": [
            {"name": n, "description": d, "write": w}
            for n, (d, _, w, _) in mcp_server.TOOLS.items()
        ],
    }


@api.post("/mcp/keys", status_code=201)
def create_key(body: s.KeyCreate, response: Response, auth: AuthContext = member):
    response.headers.update(NO_STORE)
    return _call(mcp_auth.create_key, auth, body)


@api.delete("/mcp/keys/{kid}")
def revoke_key(kid: UUID, auth: AuthContext = member):
    return _done(mcp_auth.revoke, auth, kid)


@api.get("/mcp/consent")
def describe(request: str = Query(max_length=8000), auth: AuthContext = member):
    _oauth_on()
    return _call(mcp_auth.describe, auth, request)


@api.post("/mcp/consent")
def consent(body: s.ConsentIn, auth: AuthContext = member):
    _oauth_on()
    return _call(mcp_auth.consent, auth, body)


# --- connections ---


@api.post("/{provider}/connect")
def connect(provider: str, body: Connect, response: Response, auth: AuthContext = member):
    response.headers.update(NO_STORE)
    return _call(integrations.connect, auth, provider, body, body.return_to)


@api.post("/{provider}/callback")
def callback(provider: str, body: Callback, auth: AuthContext = member):
    return _call(integrations.complete, auth, provider, body.code, body.state)


class _BearerOnly(APIRoute):
    def matches(self, scope):
        if not any(k == b"authorization" for k, _ in scope.get("headers", ())):
            return Match.NONE, {}
        return super().matches(scope)


def callback_get(
    provider: str,
    code: str = Query(min_length=1, max_length=4000),
    state: str = Query(min_length=1, max_length=200),
    auth: AuthContext = member,
):
    """Complete an OAuth grant for an API client that sends its bearer token."""
    return _call(integrations.complete, auth, provider, code, state)


api.add_api_route(
    "/{provider}/callback", callback_get, methods=["GET"], route_class_override=_BearerOnly
)


@api.get("/{provider}/callback", include_in_schema=False)
def callback_browser(
    provider: str,
    code: str = Query("", max_length=4000),
    state: str = Query("", max_length=200),
    error: str = Query("", max_length=200),
):
    """Browser redirects carry no bearer token, so the signed-in page finishes the grant."""
    live = _call(integrations.pending, provider, state)
    keep = (
        {"code": code, "state": state}
        if live and code and not error
        else {"error": error or "expired"}
    )
    return RedirectResponse(
        core.app_url(f"/integrations/callback/{provider}?{urlencode(keep)}"),
        302,
        headers={**NO_STORE, "Referrer-Policy": "no-referrer"},
    )


@api.patch("/{provider}/config")
@api.patch("/{provider}")
def configure(provider: str, body: s.ConfigUpdate, auth: AuthContext = member):
    return _call(integrations.configure, auth, provider, body)


@api.delete("/{provider}")
def disconnect(provider: str, auth: AuthContext = member):
    return _done(integrations.disconnect, auth, provider)


@api.post("/{provider}/sync")
def sync(provider: str, background: bool = False, auth: AuthContext = member):
    return _call(integrations.sync_now, auth, provider, background)


@api.post("/{provider}/webhook-secret")
def rotate(provider: str, response: Response, auth: AuthContext = member):
    response.headers.update(NO_STORE)
    return _call(integrations.rotate_secret, auth, provider)


@api.get("/{provider}/options")
def options(provider: str, q: str = Query("", max_length=200), auth: AuthContext = member):
    return _call(integrations.options, auth, provider, q)


@api.get("/{provider}/events")
def events(provider: str, auth: AuthContext = member):
    return _call(integrations.events, auth, provider)


@api.get("/{provider}/events/health")
def health(provider: str, auth: AuthContext = member):
    return _call(integrations.webhook_health, auth, provider)


@api.post("/{provider}/events/{event_id}/retry")
def retry(provider: str, event_id: UUID, auth: AuthContext = member):
    return _done(integrations.retry, auth, provider, event_id)


router.include_router(api)


# --- MCP ---


def _mcp_on():
    if not settings.MCP_SERVER_ENABLED:
        raise HTTPException(404, "Not found")


def _oauth_on():
    _mcp_on()
    if not settings.MCP_OAUTH_ENABLED:
        raise HTTPException(404, "Not found")


def _challenge(extra: str = "") -> dict:
    meta = f"{mcp_auth.issuer()}/.well-known/oauth-protected-resource/api/mcp"
    return {"WWW-Authenticate": f'Bearer realm="salesnest", resource_metadata="{meta}"{extra}'}


def _origin_ok(origin: Optional[str]) -> bool:
    """Browsers may only call MCP from our own origins (DNS rebinding guard)."""
    if not origin:
        return True
    own = {
        "{0.scheme}://{0.netloc}".format(urlsplit(u))
        for u in (settings.FRONTEND_URL, settings.INTEGRATIONS_PUBLIC_API_URL)
    }
    return origin.rstrip("/") in own


@router.post("/api/mcp", tags=["MCP"], dependencies=[Depends(_mcp_on)])
async def mcp(req: Request):
    if not _origin_ok(req.headers.get("origin")):
        raise HTTPException(403, "Origin not allowed")
    grant = await run_in_threadpool(
        _call, mcp_auth.authenticate, req.headers.get("authorization", "")
    )
    if not grant:
        return JSONResponse({"error": "invalid_token"}, 401, headers=_challenge())
    if mcp_server.limited(grant.id):
        return JSONResponse({"error": "rate_limited"}, 429, headers={"Retry-After": "60"})
    raw = await _body(req, 256_000)
    try:
        msg = json.loads(raw)
    except ValueError:
        return JSONResponse(mcp_server._err(None, -32700, "Parse error"), 400)
    if not isinstance(msg, dict):
        return JSONResponse(mcp_server._err(None, -32600, "Invalid request"), 400)
    if denied := await run_in_threadpool(mcp_server.blocked, grant, msg):
        return JSONResponse(
            denied,
            403,
            headers={**NO_STORE, **_challenge(', error="insufficient_scope", scope="read_write"')},
        )
    params = msg.get("params")
    if msg.get("method") == "initialize" and isinstance(params, dict):
        # Some clients and curl users omit these; the SDK requires them.
        msg["params"] = {
            "capabilities": {},
            "clientInfo": {"name": "unknown", "version": "0"},
            "protocolVersion": "2025-06-18",
            **params,
        }
        raw = json.dumps(msg).encode()
        req.scope["headers"] = [(k, v) for k, v in req.scope["headers"] if k != b"content-length"]
    return await mcp_server.serve(grant, req.scope, raw)


@router.api_route(
    "/api/mcp", methods=["GET", "DELETE"], include_in_schema=False, dependencies=[Depends(_mcp_on)]
)
def mcp_stream(req: Request):
    if not mcp_auth.authenticate(req.headers.get("authorization", "")):
        return JSONResponse({"error": "invalid_token"}, 401, headers=_challenge())
    return Response(status_code=405, headers={"Allow": "POST"})  # stateless: no server stream


oauth = APIRouter(tags=["MCP OAuth"], dependencies=[Depends(_oauth_on)])


@oauth.get("/.well-known/oauth-protected-resource")
@oauth.get("/.well-known/oauth-protected-resource/api/mcp")
@oauth.get("/api/mcp/.well-known/oauth-protected-resource")
def protected():
    return mcp_auth.resource_metadata()


@oauth.get("/.well-known/oauth-authorization-server")
@oauth.get("/.well-known/oauth-authorization-server/api/mcp")
@oauth.get("/api/mcp/.well-known/oauth-authorization-server")
def server():
    return mcp_auth.server_metadata()


async def _oauth(fn, *args, status: int = 200):
    try:
        out = await run_in_threadpool(fn, *args)
    except mcp_auth.OAuthError as e:
        return JSONResponse(
            {"error": e.error, "error_description": e.why}, e.status, headers=NO_STORE
        )
    if isinstance(out, str):
        return RedirectResponse(out, 302, headers=NO_STORE)
    return JSONResponse(out or {}, status, headers=NO_STORE)


async def _form(req: Request) -> tuple[dict, Optional[tuple]]:
    form = dict(parse_qsl((await _body(req, 16_000)).decode("utf-8", "replace")))
    scheme, _, val = req.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "basic":
        return form, None
    try:
        cid, _, secret = base64.b64decode(val).decode().partition(":")
    except ValueError:
        return form, ("", "")
    return form, (unquote(cid), unquote(secret))


@oauth.post("/api/mcp/oauth/register")
async def register(req: Request):
    try:
        meta = json.loads(await _body(req, 16_000))
    except ValueError:
        meta = None
    return await _oauth(mcp_auth.register, meta, status=201)


@oauth.get("/api/mcp/oauth/authorize")
async def authorize(req: Request):
    return await _oauth(mcp_auth.authorize, dict(req.query_params))


@oauth.post("/api/mcp/oauth/token")
async def token(req: Request):
    return await _oauth(mcp_auth.token, *await _form(req))


@oauth.post("/api/mcp/oauth/revoke")
async def revoke(req: Request):
    return await _oauth(mcp_auth.revoke_token, *await _form(req))


router.include_router(oauth)
