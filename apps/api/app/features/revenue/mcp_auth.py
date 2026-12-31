"""MCP credentials: scoped API keys and an OAuth 2.1 authorization server (PKCE, DCR)."""

from __future__ import annotations

import base64
import hashlib
import re
import secrets
from dataclasses import dataclass, replace
from datetime import timedelta
from typing import Optional
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from uuid import UUID

from app.core.config import settings
from app.core.database import get_db_session
from app.features.admin_portal.service import js, now_utc, one, q, run
from app.features.integrations import core
from app.features.integrations import schemas as s
from app.features.integrations.adapters.base import same

SCOPES = ("read_only", "read_write")
MAX_KEYS = 10
CODE_TTL = timedelta(minutes=5)


class OAuthError(Exception):
    def __init__(self, error: str, why: str, status: int = 400):
        super().__init__(why)
        self.error, self.why, self.status = error, why, status


@dataclass
class Grant:
    auth: object
    scope: str
    actor: str
    id: UUID
    table: str


def issuer() -> str:
    return core.api_url()


def resource() -> str:
    return f"{core.api_url()}/api/mcp"


def _token(kind: str) -> str:
    return f"sn_{kind}_{secrets.token_urlsafe(32)}"


# --- API keys ---

_KEY = "id, name, key_prefix, scopes, role_scope, last_used_at, created_at"


def overview(auth) -> dict:
    with get_db_session() as db:
        c = core.context(db, auth)
        p = dict(org=c.org_id, u=c.user_id)
        live = "org_id = :org AND user_id = :u AND revoked_at IS NULL ORDER BY created_at DESC"
        return {
            "enabled": settings.MCP_SERVER_ENABLED,
            "oauth_enabled": settings.MCP_OAUTH_ENABLED,
            "url": resource(),
            "role_scope": core.role_scope(c),
            "keys": q(db, f"SELECT {_KEY} FROM mcp_api_keys WHERE {live}", **p),
            "clients": q(
                db,
                f"""SELECT id, name, scopes, role_scope, last_used_at, created_at
                FROM mcp_oauth_clients WHERE refresh_expires_at > now() AND {live}""",
                **p,
            ),
        }


def activity(auth, limit: int = 50) -> list[dict]:
    """Recent tool calls: everyone's for full admins, otherwise the caller's own."""
    with get_db_session() as db:
        c = core.context(db, auth)
        mine = "" if core.is_staff(c) and c.sees_all else "AND actor_profile_id = :u"
        return q(
            db,
            f"""SELECT id, actor, substr(resource, 5) AS tool, metadata ->> 'outcome' AS outcome,
                metadata ->> 'scope' AS scope, metadata -> 'params' AS params, created_at
            FROM audit_logs WHERE org_id = :org AND action = 'mcp.tool_call' {mine}
            ORDER BY created_at DESC LIMIT :n""",
            org=c.org_id,
            u=c.user_id,
            n=limit,
        )


def create_key(auth, body: s.KeyCreate) -> dict:
    key = _token("mcp")
    with get_db_session() as db:
        c = core.context(db, auth)
        n = one(
            db,
            "SELECT count(*) AS n FROM mcp_api_keys WHERE org_id = :org AND user_id = :u "
            "AND revoked_at IS NULL",
            org=c.org_id,
            u=c.user_id,
        )["n"]
        if n >= MAX_KEYS:
            raise ValueError(f"You can have up to {MAX_KEYS} keys. Revoke one first.")
        row = one(
            db,
            f"""INSERT INTO mcp_api_keys (org_id, user_id, name, key_prefix, key_hash,
                scopes, role_scope) VALUES (:org, :u, :n, :pre, :h, :s, :r) RETURNING {_KEY}""",
            org=c.org_id,
            u=c.user_id,
            n=body.name,
            pre=key[:12],
            h=core.sha(key),
            s=body.scopes,
            r=core.role_scope(c),
        )
        core.log(
            db,
            c.org_id,
            c.user_id,
            auth.email,
            "mcp.key_created",
            f"mcp_key:{row['id']}",
            f"Created MCP key “{body.name}” ({body.scopes})",
        )
    return {**row, "key": key}


def revoke(auth, kid: UUID) -> None:
    with get_db_session() as db:
        c = core.context(db, auth)
        for t in ("mcp_api_keys", "mcp_oauth_clients"):
            row = one(
                db,
                f"UPDATE {t} SET revoked_at = now() WHERE id = :id AND org_id = :org "
                "AND user_id = :u AND revoked_at IS NULL RETURNING name",
                id=kid,
                org=c.org_id,
                u=c.user_id,
            )
            if row:
                core.log(
                    db,
                    c.org_id,
                    c.user_id,
                    auth.email,
                    "mcp.revoked",
                    f"mcp_key:{kid}",
                    f"Revoked MCP access for “{row['name']}”",
                )
                return
    raise LookupError("Key not found")


def authenticate(header: str) -> Optional[Grant]:
    scheme, _, token = (header or "").partition(" ")
    token = token.strip()
    if scheme.lower() != "bearer" or not 20 <= len(token) <= 200:
        return None
    if token.startswith("sn_mcp_"):
        table, extra = "mcp_api_keys", ""
    elif token.startswith("sn_oat_") and settings.MCP_OAUTH_ENABLED:
        table, extra = "mcp_oauth_clients", "AND expires_at > now()"
    else:
        return None
    with get_db_session() as db:
        g = one(
            db,
            f"UPDATE {table} SET last_used_at = now() WHERE key_hash = :h "
            f"AND revoked_at IS NULL {extra} RETURNING id, org_id, user_id, name, scopes, "
            "role_scope",
            h=core.sha(token),
        )
        auth = g and core.member(db, g["org_id"], g["user_id"])
        if not auth:
            return None
        # A grant never exceeds the role held when it was issued, nor the holder's role now.
        now = core.role_scope(core.context(db, auth))
        if core.ROLES.index(now) > core.ROLES.index(g["role_scope"]):
            auth = replace(auth, role="admin" if g["role_scope"] == "admin" else "salesrep")
        return Grant(auth, g["scopes"], f"MCP:{g['name']} ({auth.email})", g["id"], table)


# --- OAuth ---


def resource_metadata() -> dict:
    return {
        "resource": resource(),
        "authorization_servers": [issuer()],
        "scopes_supported": list(SCOPES),
        "bearer_methods_supported": ["header"],
        "resource_name": "SalesNest MCP",
    }


def server_metadata() -> dict:
    base = f"{issuer()}/api/mcp/oauth"
    return {
        "issuer": issuer(),
        "authorization_endpoint": f"{base}/authorize",
        "token_endpoint": f"{base}/token",
        "registration_endpoint": f"{base}/register",
        "revocation_endpoint": f"{base}/revoke",
        "scopes_supported": list(SCOPES),
        "response_types_supported": ["code"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "code_challenge_methods_supported": ["S256"],
        "token_endpoint_auth_methods_supported": [
            "none",
            "client_secret_post",
            "client_secret_basic",
        ],
    }


def valid_redirect(uri) -> bool:
    if not isinstance(uri, str) or len(uri) > 1000 or re.search(r"[\s\\<>\"#]", uri):
        return False
    try:
        u = urlsplit(uri)
        host = u.hostname
        u.port  # noqa: B018  raises on a malformed port
    except ValueError:
        return False
    if not host or u.username or u.password:
        return False
    return u.scheme == "https" or (u.scheme == "http" and host in ("localhost", "127.0.0.1", "::1"))


def register(meta) -> dict:
    if not isinstance(meta, dict):
        raise OAuthError("invalid_client_metadata", "Expected a JSON object")
    uris = meta.get("redirect_uris")
    if not isinstance(uris, list) or not 1 <= len(uris) <= 10 or not all(map(valid_redirect, uris)):
        raise OAuthError("invalid_redirect_uri", "Redirect URIs must be https or loopback http")
    method = meta.get("token_endpoint_auth_method") or "none"
    if method not in ("none", "client_secret_post", "client_secret_basic"):
        raise OAuthError("invalid_client_metadata", "Unsupported token_endpoint_auth_method")
    name = " ".join(str(meta.get("client_name") or "MCP client").replace("\x00", "").split())[:120]
    name = name or "MCP client"
    cid = "snc_" + secrets.token_urlsafe(18)
    secret = None if method == "none" else secrets.token_urlsafe(32)
    stored = {
        "redirect_uris": uris,
        "client_name": name,
        "token_endpoint_auth_method": method,
        "grant_types": ["authorization_code", "refresh_token"],
        "response_types": ["code"],
    }
    with get_db_session() as db:
        run(
            db,
            """DELETE FROM mcp_oauth_clients r WHERE r.user_id IS NULL
                   AND r.created_at < now() - interval '1 day' AND NOT EXISTS (
                   SELECT 1 FROM mcp_oauth_clients g WHERE g.client_id = r.client_id
                     AND g.user_id IS NOT NULL)""",
        )
        recent = one(
            db,
            "SELECT count(*) AS n FROM mcp_oauth_clients WHERE user_id IS NULL "
            "AND created_at > now() - interval '1 minute'",
        )["n"]
        if recent >= 30:
            raise OAuthError("temporarily_unavailable", "Too many registrations", 429)
        run(
            db,
            """INSERT INTO mcp_oauth_clients (client_id, name, client_metadata,
                   encrypted_client_secret) VALUES (:c, :n, CAST(:m AS jsonb), :s)""",
            c=cid,
            n=name,
            m=js(stored),
            s=core.seal(secret) if secret else None,
        )
    out = {**stored, "client_id": cid, "client_id_issued_at": int(now_utc().timestamp())}
    return {**out, "client_secret": secret, "client_secret_expires_at": 0} if secret else out


def _client(db, cid) -> dict:
    row = one(
        db,
        "SELECT * FROM mcp_oauth_clients WHERE client_id = :c AND user_id IS NULL",
        c=str(cid or "")[:64],
    )
    if not row:
        raise OAuthError("invalid_client", "Unknown client", 401)
    return row


def _with(uri: str, **params) -> str:
    u = urlsplit(uri)
    query = parse_qsl(u.query) + [(k, v) for k, v in params.items() if v]
    return urlunsplit(u._replace(query=urlencode(query)))


def authorize(p: dict) -> str:
    """Validate an authorization request and hand it to the signed-in consent page."""
    with get_db_session() as db:
        cl = _client(db, p.get("client_id"))
    uris = cl["client_metadata"]["redirect_uris"]
    uri = p.get("redirect_uri") or (uris[0] if len(uris) == 1 else "")
    if uri not in uris:
        raise OAuthError("invalid_request", "redirect_uri isn't registered for this client")
    state = (p.get("state") or "")[:1000]
    fail = lambda e: _with(uri, error=e, state=state)  # noqa: E731
    if p.get("response_type") != "code":
        return fail("unsupported_response_type")
    ch = p.get("code_challenge") or ""
    if p.get("code_challenge_method") != "S256" or not re.fullmatch(r"[A-Za-z0-9_-]{43}", ch):
        return fail("invalid_request")
    if p.get("resource") and p["resource"].rstrip("/") not in (resource(), issuer()):
        return fail("invalid_target")
    asked = set((p.get("scope") or "").split()) & set(SCOPES)
    req = core.seal(
        {
            "k": "mcp",
            "c": cl["client_id"],
            "u": uri,
            "s": state,
            "ch": ch,
            "scope": "read_write" if "read_write" in asked or not asked else "read_only",
        }
    )
    return core.app_url("/mcp/authorize?" + urlencode({"request": req}))


def _request(token: str) -> dict:
    r = core.unseal(token, ttl=600)
    if not isinstance(r, dict) or r.get("k") != "mcp":
        raise ValueError("This authorization request expired. Start again from your MCP client.")
    return r


def describe(auth, token: str) -> dict:
    r = _request(token)
    with get_db_session() as db:
        c = core.context(db, auth)
        try:
            cl = _client(db, r["c"])
        except OAuthError:
            raise LookupError("Unknown MCP client") from None
        return {
            "client": cl["name"],
            "redirect_host": urlsplit(r["u"]).netloc,
            "requested_scope": r["scope"],
            "role_scope": core.role_scope(c),
            "workspace": c.org_name,
        }


def consent(auth, body: s.ConsentIn) -> dict:
    r = _request(body.request)
    if not body.approve:
        return {"redirect": _with(r["u"], error="access_denied", state=r["s"])}
    scope = "read_write" if body.scopes == r["scope"] == "read_write" else "read_only"
    code = secrets.token_urlsafe(32)
    with get_db_session() as db:
        c = core.context(db, auth)
        try:
            cl = _client(db, r["c"])
        except OAuthError:
            raise LookupError("Unknown MCP client") from None
        gid = one(
            db,
            """INSERT INTO mcp_oauth_clients (client_id, org_id, user_id, name,
                client_metadata, code_hash, grant_json, expires_at, scopes, role_scope)
            VALUES (:c, :org, :u, :n, CAST(:m AS jsonb), :h, CAST(:g AS jsonb), :x, :s, :r)
            RETURNING id""",
            c=cl["client_id"],
            org=c.org_id,
            u=c.user_id,
            n=cl["name"],
            m=js(cl["client_metadata"]),
            h=core.sha(code),
            g=js({"challenge": r["ch"], "redirect_uri": r["u"]}),
            x=now_utc() + CODE_TTL,
            s=scope,
            r=core.role_scope(c),
        )["id"]
        core.log(
            db,
            c.org_id,
            c.user_id,
            auth.email,
            "mcp.oauth_granted",
            f"mcp_key:{gid}",
            f"Authorized MCP client “{cl['name']}” ({scope})",
        )
    return {"redirect": _with(r["u"], code=code, state=r["s"])}


def _authed_client(db, form: dict, basic: Optional[tuple]) -> dict:
    cid, secret = basic or (form.get("client_id"), form.get("client_secret"))
    cl = _client(db, cid)
    if cl["encrypted_client_secret"]:
        want = core.unseal(cl["encrypted_client_secret"])
        if not want or not same(secret, want):
            raise OAuthError("invalid_client", "Client authentication failed", 401)
    return cl


def challenge_of(verifier: str) -> str:
    return (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    )


def token(form: dict, basic: Optional[tuple] = None) -> dict:
    kind = form.get("grant_type")
    with get_db_session() as db:
        cl = _authed_client(db, form, basic)
        find = (
            "SELECT * FROM mcp_oauth_clients WHERE {} = :h AND client_id = :c "
            "AND revoked_at IS NULL AND {} > now() FOR UPDATE"
        )
        if kind == "authorization_code":
            g = one(
                db,
                find.format("code_hash", "expires_at"),
                h=core.sha(form.get("code", "")),
                c=cl["client_id"],
            )
            v = form.get("code_verifier", "")
            if (
                not g
                or not re.fullmatch(r"[A-Za-z0-9._~-]{43,128}", v)
                or not same(challenge_of(v), g["grant_json"]["challenge"])
                or form.get("redirect_uri", g["grant_json"]["redirect_uri"])
                != g["grant_json"]["redirect_uri"]
            ):
                raise OAuthError("invalid_grant", "Invalid or expired authorization code")
        elif kind == "refresh_token":
            g = one(
                db,
                find.format("refresh_hash", "refresh_expires_at"),
                h=core.sha(form.get("refresh_token", "")),
                c=cl["client_id"],
            )
            if not g:
                raise OAuthError("invalid_grant", "Invalid or expired refresh token")
        else:
            raise OAuthError("unsupported_grant_type", "Unsupported grant_type")
        if not core.member(db, g["org_id"], g["user_id"]):
            raise OAuthError("invalid_grant", "This user no longer has access")
        access, refresh, ttl = _token("oat"), _token("ort"), settings.MCP_ACCESS_TOKEN_TTL_SECONDS
        run(
            db,
            """UPDATE mcp_oauth_clients SET code_hash = NULL, key_hash = :a, refresh_hash = :r,
                   expires_at = :x, refresh_expires_at = :rx WHERE id = :id""",
            a=core.sha(access),
            r=core.sha(refresh),
            x=now_utc() + timedelta(seconds=ttl),
            rx=now_utc() + timedelta(days=settings.MCP_REFRESH_TOKEN_TTL_DAYS),
            id=g["id"],
        )
    return {
        "access_token": access,
        "token_type": "Bearer",
        "expires_in": ttl,
        "refresh_token": refresh,
        "scope": g["scopes"],
    }


def revoke_token(form: dict, basic: Optional[tuple] = None) -> None:
    with get_db_session() as db:
        cl = _authed_client(db, form, basic)
        run(
            db,
            "UPDATE mcp_oauth_clients SET revoked_at = now() WHERE client_id = :c "
            "AND (key_hash = :h OR refresh_hash = :h) AND revoked_at IS NULL",
            c=cl["client_id"],
            h=core.sha(form.get("token", "")),
        )
