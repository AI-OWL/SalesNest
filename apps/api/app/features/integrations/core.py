"""Access context, audit, sealed secrets, and provider calls shared across this feature."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import timezone
from typing import Optional
from uuid import UUID

import httpx
from cryptography.fernet import InvalidToken

from app.core.config import settings
from app.core.database import get_db_session
from app.core.security import get_fernet
from app.features.admin_portal import service as portal
from app.features.admin_portal.service import AiUnavailable, Ctx, js, name_of, now_utc, one, q, run
from app.features.analytics_hub import data as hub
from app.features.auth.role_model import is_admin_role, is_platform_admin_role, normalize_role
from app.workspace.connectors.base import ConnectorAuthError, ConnectorError
from app.workspace.contracts import ConnectorCredentials as Creds

from .adapters import adapter

logger = logging.getLogger(__name__)

POOL = ThreadPoolExecutor(4, thread_name_prefix="integrations")
LIVE = "status <> 'disconnected'"
LEGACY_CRM = ("hubspot", "salesforce")
ROLES = ("rep", "manager", "admin", "owner")


def api_url() -> str:
    return settings.INTEGRATIONS_PUBLIC_API_URL.rstrip("/")


def app_url(path: str = "") -> str:
    return settings.FRONTEND_URL.rstrip("/") + path


def background(fn, *args) -> None:
    def go():
        try:
            fn(*args)
        except Exception:
            logger.exception("integration job %s failed", fn.__name__)

    POOL.submit(go)


# --- access ---


def is_staff(c: Ctx) -> bool:
    return is_admin_role(c.role)


def context(db, auth) -> Ctx:
    """portal.context, narrowed so anyone who isn't staff sees only their own data."""
    if is_platform_admin_role(auth.role):
        raise PermissionError("Integrations are only available to workspace members")
    one(db, "SELECT 1 AS x FROM integrations LIMIT 1")  # 503 before the migration
    c = portal.context(db, auth)
    c.role = normalize_role(auth.role)
    if not is_staff(c):
        c.visibility, c.allowed = "personal_only", frozenset({c.user_id})
        c.reps = {r: m for r, m in c.reps.items() if r == c.user_id}
        c.teams, c.members = {}, {}
    if c.user_id not in c.reps:  # the roster leaves out staff
        me = hub.load_roster(db, [c.org_id], only=c.user_id)
        c.reps[c.user_id] = (
            me[0]
            if me
            else hub.Member(
                c.user_id,
                c.org_id,
                name_of(getattr(auth.profile, "full_name", None), auth.email),
                c.role,
                now_utc(),
            )
        )
    return c


def role_scope(c: Ctx) -> str:
    if not is_staff(c):
        return "rep"
    return "manager" if not c.sees_all else c.role


def require_manager(c: Ctx) -> None:
    if not (is_staff(c) and c.sees_all):
        raise PermissionError(
            "Only admins with access to all workspace data can manage this integration"
        )


def member(db, org_id, user_id):
    """Auth for work done on a member's behalf, or None once they've left the org."""
    from app.features.admin_portal.scheduler import actor
    from app.features.auth.context import AuthContext
    from app.models.profiles import Profile

    p = db.get(Profile, user_id) if user_id else None
    if not p or is_platform_admin_role(p.role):
        return None
    if is_admin_role(p.role):
        return actor(db, org_id, user_id)
    if p.organization_id != org_id:
        return None
    return AuthContext(user_id, org_id, "salesrep", p.email or "", p, org_id)


def people(db, org_id) -> dict[str, UUID]:
    """Lowercased email -> member id."""
    return {
        r["e"]: r["id"]
        for r in q(
            db,
            "SELECT id, lower(email) AS e FROM profiles WHERE organization_id = :org "
            "AND email IS NOT NULL",
            org=org_id,
        )
    }


# --- audit ---

_SECRET = re.compile(
    r"secret|token|password|passwd|api[_-]?key|authorization|credential|cookie", re.I
)
_SECRET_VAL = re.compile(
    r"(sn_(mcp|oat|ort|whk)_[\w-]+|xox[a-z]-[\w-]+|sk-[\w-]{16,}|Bearer\s+\S+)"
)


def scrub(v, depth: int = 0):
    """Audit-safe copy of tool parameters."""
    if depth > 5:
        return "…"
    if isinstance(v, dict):
        return {
            str(k)[:60]: "[redacted]" if _SECRET.search(str(k)) else scrub(x, depth + 1)
            for k, x in list(v.items())[:40]
        }
    if isinstance(v, (list, tuple)):
        return [scrub(x, depth + 1) for x in v[:20]]
    if isinstance(v, str):
        return _SECRET_VAL.sub("[redacted]", v.replace("\x00", ""))[:300]
    return v


def log(
    db, org_id, user_id, actor: str, action: str, resource: str, summary: str, target=None, **meta
) -> None:
    if not user_id:  # some deployments require a profile on audit_logs
        return
    run(
        db,
        """INSERT INTO audit_logs (id, org_id, actor_profile_id, target_profile_id, actor,
                   action, resource, metadata, created_at)
               VALUES (gen_random_uuid(), :org, :u, :t, :actor, :a, :r, CAST(:m AS jsonb),
                   clock_timestamp())""",
        org=org_id,
        u=user_id,
        t=target,
        actor=actor or "system",
        a=action,
        r=resource[:200],
        m=js({"summary": summary[:300], **meta}),
    )


# --- secrets ---


def _fernet():
    f = get_fernet()
    if not f:
        raise AiUnavailable("Integrations need CREDENTIALS_ENCRYPTION_KEY set on the server.")
    return f


def seal(value) -> str:
    if isinstance(value, Creds):
        value = value.model_dump(mode="json")
    return _fernet().encrypt(json.dumps(value).encode()).decode()


def unseal(token: Optional[str], ttl: Optional[int] = None):
    if not token:
        return None
    try:
        return json.loads(_fernet().decrypt(token.encode(), ttl=ttl))
    except (InvalidToken, ValueError):
        return None


def sign(purpose: str, value: str) -> str:
    _fernet()
    key = hashlib.sha256(f"{purpose}:{settings.CREDENTIALS_ENCRYPTION_KEY}".encode()).digest()
    return hmac.new(key, value.encode(), hashlib.sha256).hexdigest()[:40]


def sha(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


# --- provider calls ---


def explain(name: str, e: BaseException) -> str:
    code = getattr(e, "status_code", None)
    if isinstance(e, ConnectorAuthError) or code == 401:
        return f"{name} rejected the connection. Reconnect it and try again."
    if code == 403:
        return f"{name} didn't grant access. Check the permissions on this connection."
    if code == 404:
        return f"{name} couldn't find that item."
    if code == 429:
        return f"{name} is limiting requests. Try again in a minute."
    if type(e) is ValueError or isinstance(e, AiUnavailable):
        return str(e)[:300]
    return f"{name} didn't respond as expected. Try again in a moment."


def call(a, coro, timeout: float = 40):
    try:
        return asyncio.run(asyncio.wait_for(coro, timeout))
    except (
        ConnectorError,
        httpx.HTTPError,
        asyncio.TimeoutError,
        KeyError,
        TypeError,
        ValueError,
    ) as e:
        logger.warning(
            "%s call failed: %s %s", a.provider, type(e).__name__, getattr(e, "status_code", "")
        )
        raise ValueError(explain(a.name, e)) from e


def row_for(db, org_id, provider: str, user_id=None) -> Optional[dict]:
    a = adapter(provider)
    who = user_id if a.auth_scope == "personal_oauth" else None
    return one(
        db,
        f"SELECT * FROM integrations WHERE org_id = :org AND provider = :p AND {LIVE} "
        "AND user_id IS NOT DISTINCT FROM CAST(:u AS uuid)",
        org=org_id,
        p=provider,
        u=str(who) if who else None,
    )


def _crm():
    from app.features.crm.data import CRMData

    return CRMData()


async def _load(row: dict):
    from app.workspace.connectors.crm._credentials import crm_to_connector

    # HubSpot and Salesforce tokens are shared with the older CRM sync, which stays the source
    # of truth so a rotated refresh token never splits in two.
    if row["provider"] in LEGACY_CRM:
        legacy = await _crm().get_credentials(row["org_id"], row["provider"])
        if legacy:
            c = crm_to_connector(legacy, provider=row["provider"])
            mine = unseal(row["encrypted_credentials"]) or {}
            c.extra = {**(mine.get("extra") or {}), **c.extra}
            return c, True
    raw = unseal(row["encrypted_credentials"])
    if not raw:
        raise ConnectorAuthError(row["provider"], "No credentials", 401)
    return Creds.model_validate(raw), False


async def creds_for(row: dict, force: bool = False) -> Creds:
    from app.workspace.connectors.crm._credentials import connector_to_crm

    c, legacy = await _load(row)
    if c.expires_at and c.expires_at.tzinfo:
        c.expires_at = c.expires_at.astimezone(timezone.utc).replace(tzinfo=None)
    if not c.refresh_token or not (
        force or c.is_expired(settings.WORKSPACE_TOKEN_REFRESH_BUFFER_SECONDS)
    ):
        return c
    fresh = await adapter(row["provider"]).refresh_token(c)
    if legacy:
        await _crm().update_credentials(row["org_id"], row["provider"], connector_to_crm(fresh))
    sealed = seal(fresh)
    with get_db_session() as db:
        run(
            db,
            "UPDATE integrations SET encrypted_credentials = :n WHERE id = :id "
            "AND encrypted_credentials = :o",
            n=sealed,
            id=row["id"],
            o=row["encrypted_credentials"],
        )
    row["encrypted_credentials"] = sealed
    return fresh


async def with_creds(row: dict, fn):
    """Run fn(creds), refreshing once if the provider rejects the token."""
    c = await creds_for(row)
    try:
        return await fn(c)
    except ConnectorAuthError:
        if not c.refresh_token:
            raise
        return await fn(await creds_for(row, force=True))


def arr(key: str) -> str:
    return f"ARRAY(SELECT jsonb_array_elements_text(CAST(:{key} AS jsonb)))"


def merge_config(db, iid, patch: dict) -> None:
    run(
        db,
        "UPDATE integrations SET config_json = config_json || CAST(:p AS jsonb), "
        "updated_at = now() WHERE id = :id",
        p=js(patch),
        id=iid,
    )
