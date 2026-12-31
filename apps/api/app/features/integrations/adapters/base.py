"""Common adapter interface, normalized records, and webhook signature helpers.

Adapters only talk to providers. They return normalized records; `workflows.py` stores them.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Mapping, Optional
from urllib.parse import urlencode, urlparse

from app.core.config import settings
from app.features.admin_portal import connector_tools as ct
from app.workspace.connectors.base import ConnectorAuthError, ConnectorError
from app.workspace.contracts import ConnectorCredentials as Creds

MAX_SKEW = 300  # seconds
http, get = ct._http, ct._get


class WebhookRejected(Exception):
    pass


@dataclass
class Field_:
    key: str
    label: str
    secret: bool = False
    required: bool = True
    hint: str = ""


@dataclass
class Deal:
    external_id: str
    title: str
    stage: Optional[str] = None
    amount: Optional[float] = None
    close_date: Optional[str] = None
    status: str = "open"
    company: Optional[str] = None
    owner_email: Optional[str] = None
    emails: list[str] = field(default_factory=list)
    next_step: Optional[str] = None
    description: Optional[str] = None
    updated_at: Optional[datetime] = None


@dataclass
class Meeting:
    external_id: str
    title: str
    start: datetime
    end: datetime
    url: Optional[str] = None
    attendees: list[dict] = field(default_factory=list)  # {email, name}


@dataclass
class Call:
    external_id: str
    title: str
    started_at: datetime
    lines: list[dict]  # {speaker, text, start_ms, end_ms}
    rep_email: Optional[str] = None
    rep_speakers: list[str] = field(default_factory=list)
    emails: list[str] = field(default_factory=list)
    ended_at: Optional[datetime] = None
    url: Optional[str] = None
    deal_external_id: Optional[str] = None
    call_type: Optional[str] = None


@dataclass
class Doc:
    external_id: str
    title: str
    body: str = ""
    url: Optional[str] = None
    version: Optional[str] = None
    unchanged: bool = False
    gone: bool = False
    emails: list[str] = field(default_factory=list)  # people the provider shares it with
    domains: list[str] = field(default_factory=list)


@dataclass
class SyncResult:
    deals: list[Deal] = field(default_factory=list)
    meetings: list[Meeting] = field(default_factory=list)
    calls: list[Call] = field(default_factory=list)
    docs: list[Doc] = field(default_factory=list)
    cursor: Optional[str] = None
    full_window: bool = False  # `meetings` is everything upcoming, so absent ones were cancelled
    data: dict = field(default_factory=dict)  # small read-only state kept in config_json
    count: Optional[int] = None


@dataclass
class Event:
    id: str
    type: str
    payload: dict


@dataclass
class Outcome:
    result: SyncResult = field(default_factory=SyncResult)
    resync: bool = False
    revoked: bool = False
    recording: Optional[tuple[str, str]] = None  # (meeting url fragment, status)


# --- helpers ---


def now() -> datetime:
    return datetime.now(timezone.utc)


def when(v: Any) -> Optional[datetime]:
    """Parse ISO strings, epoch seconds, or epoch milliseconds."""
    if v in (None, ""):
        return None
    try:
        if isinstance(v, (int, float)) or re.fullmatch(r"\d{9,13}(\.\d+)?", str(v)):
            n = float(v)
            return datetime.fromtimestamp(n / 1000 if n > 1e11 else n, timezone.utc)
        s = re.sub(r"(\.\d{6})\d+", r"\1", str(v).strip()).replace("Z", "+00:00")
        d = datetime.fromisoformat(s)
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except (ValueError, OverflowError, OSError):
        return None


def num(v: Any) -> Optional[float]:
    try:
        return float(v) if v not in (None, "") else None
    except (TypeError, ValueError):
        return None


def email(v: Any) -> Optional[str]:
    s = str(v or "").strip().lower()
    return (
        s
        if re.fullmatch(r"[^@\s<>\"',{}\\]+@[^@\s<>\"',{}\\]+\.[^@\s<>\"',{}\\]+", s)
        and len(s) <= 255
        else None
    )


def emails(values) -> list[str]:
    return list(dict.fromkeys(e for e in map(email, values) if e))[:50]


def safe_url(v: Any) -> Optional[str]:
    s = str(v or "").strip()
    return (
        s if s.startswith("https://") and len(s) <= 2000 and not re.search(r"[\s<>\"]", s) else None
    )


_PLATFORMS = (
    ("google_meet", r"meet\.google\.com"),
    ("zoom", r"([a-z0-9-]+\.)*zoom(gov)?\.(us|com)"),
    ("ms_teams", r"teams\.(microsoft|live)\.com"),
)


def platform_of(url: Optional[str]) -> Optional[str]:
    host = (urlparse(url or "").hostname or "").lower()
    return next((p for p, pat in _PLATFORMS if re.fullmatch(pat, host)), None)


def find_meeting_url(*texts: Any) -> Optional[str]:
    for t in texts:
        for u in re.findall(r"https://[^\s<>\"'\)\]]+", str(t or "")):
            u = safe_url(u.replace("&amp;", "&").rstrip(".,;"))
            if u and platform_of(u):
                return u
    return None


def host_in(url: Any, *suffixes: str) -> str:
    """An https origin on an allowed provider domain. Guards tenant-supplied hosts."""
    p = urlparse(str(url or "").strip())
    host = (p.hostname or "").lower()
    if (
        p.scheme != "https"
        or p.port not in (None, 443)
        or not any(host == s or host.endswith("." + s) for s in suffixes)
    ):
        raise ValueError(f"Enter an https address ending in {suffixes[0]}")
    return f"https://{host}"


def line(speaker, text, start_ms=None, end_ms=None) -> dict:
    return {
        "speaker": str(speaker or "Unknown")[:120],
        "text": " ".join(str(text or "").replace("\x00", "").split()),
        "start_ms": int(start_ms) if start_ms is not None else None,
        "end_ms": int(end_ms) if end_ms is not None else None,
    }


def _ms(stamp: str) -> int:
    parts = [float(p) for p in stamp.replace(",", ".").split(":")]
    secs = sum(v * m for v, m in zip(reversed(parts), (1, 60, 3600)))
    return int(secs * 1000)


def parse_vtt(body: str) -> list[dict]:
    """WebVTT from Zoom ("Name: text") and Teams ("<v Name>text</v>")."""
    out = []
    for block in re.split(r"\n\s*\n", body.replace("\r\n", "\n")):
        m = re.search(r"([\d:.,]+)\s*-->\s*([\d:.,]+)[^\n]*\n(.+)", block, re.S)
        if not m:
            continue
        text = m.group(3).strip()
        v = re.match(r"<v\s+([^>]+)>(.*)", text, re.S) or re.match(
            r"([^:\n]{1,80}):\s*(.*)", text, re.S
        )
        who, said = (v.group(1), v.group(2)) if v else ("Unknown", text)
        said = ct._plain(said)
        if said:
            out.append(line(who.strip(), said, _ms(m.group(1)), _ms(m.group(2))))
    return out


# --- signatures ---


def mac(secret: str, msg: bytes) -> bytes:
    return hmac.new(secret.encode(), msg, hashlib.sha256).digest()


def same(a: Optional[str], b: str) -> bool:
    return bool(a) and hmac.compare_digest(a.encode(), b.encode())


def fresh(stamp: Any) -> str:
    """Reject timestamps more than five minutes away. Accepts seconds or milliseconds."""
    try:
        n = float(stamp)
    except (TypeError, ValueError):
        raise WebhookRejected("Missing or invalid timestamp") from None
    if not abs(time.time() - (n / 1000 if n > 1e11 else n)) <= MAX_SKEW:
        raise WebhookRejected("Stale timestamp")
    return str(stamp)


def require(ok: bool, why: str = "Invalid signature") -> None:
    if not ok:
        raise WebhookRejected(why)


def body_json(raw: bytes) -> Any:
    try:
        return json.loads(raw or b"{}")
    except ValueError:
        raise WebhookRejected("Body isn't JSON") from None


def digest(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def verify_generic(headers: Mapping[str, str], raw: bytes, secret: str) -> None:
    """X-SalesNest-Signature: sha256=hex(HMAC-SHA256(secret, f"{timestamp}.{raw body}"))."""
    ts = fresh(headers.get("x-salesnest-timestamp"))
    sig = headers.get("x-salesnest-signature", "")
    require(bool(secret) and same(sig, "sha256=" + mac(secret, ts.encode() + b"." + raw).hex()))


def b64url(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


# --- adapter ---


class BaseIntegrationAdapter(ABC):
    provider: str
    name: str
    category: str  # crm | recorder | calendar | messaging | knowledge | lms | api
    description: str
    auth_scope = "workspace"
    channel = "meeting"

    # OAuth
    client = ""  # settings prefix, e.g. "GOOGLE"
    authorize_url = ""
    token_url = ""
    scopes: tuple[str, ...] = ()
    pkce = False
    basic_auth = False
    auth_params: dict = {}
    connect_fields: tuple[Field_, ...] = ()  # asked before OAuth, e.g. a tenant URL

    # API key
    key_fields: tuple[Field_, ...] = ()
    key_help = ""

    # Webhooks: "app" (one app-level secret), "hook" (per-connection secret), or ""
    webhook = "hook"
    webhook_help = "Send signed events from your automation tool using the SalesNest signature."
    syncs = True
    options_label = ""

    # -- OAuth --

    def client_creds(self) -> tuple[str, str]:
        if not self.client:
            return "", ""
        return getattr(settings, f"{self.client}_CLIENT_ID"), getattr(
            settings, f"{self.client}_CLIENT_SECRET"
        )

    def oauth_ready(self) -> bool:
        return all(self.client_creds())

    def prepare(self, given: dict) -> dict:
        """Validate pre-OAuth inputs."""
        return {}

    def scope_for(self, extra: dict) -> str:
        return " ".join(self.scopes)

    def get_auth_url(self, state: str, redirect: str, challenge: str, extra: dict) -> str:
        if not self.oauth_ready():
            raise ValueError(f"Signing in with {self.name} isn't set up on this server")
        q = {
            "client_id": self.client_creds()[0],
            "redirect_uri": redirect,
            "response_type": "code",
            "state": state,
            **self.auth_params,
        }
        if scope := self.scope_for(extra):
            q["scope"] = scope
        if self.pkce:
            q.update(code_challenge=challenge, code_challenge_method="S256")
        return f"{self.authorize_url}?{urlencode(q)}"

    async def _token(self, data: dict, extra: dict) -> dict:
        cid, secret = self.client_creds()
        kw: dict = {"data": dict(data)}
        if self.basic_auth:
            kw["auth"] = (cid, secret)
        else:
            kw["data"].update(client_id=cid, client_secret=secret)
        try:
            out = (await http("POST", self.token_url, **kw)).json()
        except ConnectorError as e:
            if e.status_code in (400, 401, 403):
                raise ConnectorAuthError(self.provider, "Token request rejected", 401) from e
            raise
        if not out.get("access_token"):
            raise ConnectorAuthError(self.provider, "No access token returned", 401)
        return out

    def _creds(self, out: dict, extra: dict, old: Optional[Creds] = None) -> Creds:
        ttl = num(out.get("expires_in"))
        scope = out.get("scope") or ""
        return Creds(
            access_token=out["access_token"],
            refresh_token=out.get("refresh_token") or (old.refresh_token if old else None),
            expires_at=(now() + timedelta(seconds=ttl)).replace(tzinfo=None) if ttl else None,
            scopes=(
                re.split(r"[ ,]+", scope.strip())
                if isinstance(scope, str) and scope
                else list(scope or (old.scopes if old else []))
            ),
            extra=dict(extra),
        )

    async def identify(self, creds: Creds, out: dict) -> Creds:
        """Fill creds.extra['account_id'] and ['account'] after a grant."""
        return creds

    async def exchange_code(self, code: str, redirect: str, verifier: str, extra: dict) -> Creds:
        data = {"grant_type": "authorization_code", "code": code, "redirect_uri": redirect}
        if self.pkce:
            data["code_verifier"] = verifier
        out = await self._token(data, extra)
        return await self.identify(self._creds(out, extra), out)

    async def refresh_token(self, creds: Creds) -> Creds:
        if not creds.refresh_token:
            raise ConnectorAuthError(self.provider, "No refresh token", 401)
        out = await self._token(
            {"grant_type": "refresh_token", "refresh_token": creds.refresh_token}, creds.extra
        )
        return self._creds(out, creds.extra, creds)

    async def from_key(self, given: dict) -> Creds:
        """Validate pasted credentials against the provider."""
        raise ValueError(f"{self.name} connects by signing in")

    async def after_connect(self, creds: Creds, hook_url: str, hook_secret: str) -> Creds:
        """Register provider-side subscriptions. May store ids in creds.extra."""
        return creds

    # -- data --

    @abstractmethod
    async def sync_records(
        self, creds: Creds, config: dict, cursor: Optional[str]
    ) -> SyncResult: ...

    async def options(self, creds: Creds, query: str = "") -> list[dict]:
        return []

    # -- webhooks --

    def app_secret(self) -> str:
        return ""

    def handshake(
        self, headers: Mapping[str, str], query: Mapping[str, str], raw: bytes
    ) -> Optional[tuple]:
        """(body, media type) for provider URL validation, answered before anything is stored."""
        return None

    def account_of(self, headers: Mapping[str, str], raw: bytes) -> Optional[str]:
        return None

    def verify_webhook(
        self, headers: Mapping[str, str], raw: bytes, secret: str, url: str
    ) -> list[Event]:
        verify_generic(headers, raw, secret)
        body = body_json(raw)
        require(isinstance(body, dict), "Body must be an object")
        return [Event(str(body.get("id") or digest(raw)), str(body.get("type") or "event"), body)]

    async def handle_webhook(self, creds: Creds, config: dict, event: Event) -> Outcome:
        return Outcome(resync=True)

    async def disconnect(self, creds: Creds) -> None:
        """Revoke at the provider where supported. Local credentials are deleted regardless."""


class GoogleOAuth(BaseIntegrationAdapter):
    client = "GOOGLE"
    authorize_url = "https://accounts.google.com/o/oauth2/v2/auth"
    token_url = "https://oauth2.googleapis.com/token"
    pkce = True
    auth_scope = "personal_oauth"
    auth_params = {"access_type": "offline", "prompt": "consent"}

    async def identify(self, creds, out):
        me = await get("https://www.googleapis.com/oauth2/v2/userinfo", creds)
        creds.extra.update(account_id=str(me.get("id")), account=me.get("email"))
        return creds

    async def disconnect(self, creds):
        await http(
            "POST",
            "https://oauth2.googleapis.com/revoke",
            data={"token": creds.refresh_token or creds.access_token},
        )


GRAPH = "https://graph.microsoft.com/v1.0"


class MicrosoftOAuth(BaseIntegrationAdapter):
    client = "MICROSOFT"
    pkce = True
    auth_scope = "personal_oauth"
    auth_params = {"prompt": "select_account"}

    @property
    def authorize_url(self):
        return f"https://login.microsoftonline.com/{settings.MICROSOFT_TENANT_ID}/oauth2/v2.0/authorize"

    @property
    def token_url(self):
        return f"https://login.microsoftonline.com/{settings.MICROSOFT_TENANT_ID}/oauth2/v2.0/token"

    def scope_for(self, extra):
        return " ".join(("offline_access", "User.Read", *self.scopes))

    async def identify(self, creds, out):
        me = await get(f"{GRAPH}/me", creds)
        creds.extra.update(
            account_id=me.get("id"), account=me.get("mail") or me.get("userPrincipalName")
        )
        return creds

    async def refresh_token(self, creds):
        if not creds.refresh_token:
            raise ConnectorAuthError(self.provider, "No refresh token", 401)
        out = await self._token(
            {
                "grant_type": "refresh_token",
                "refresh_token": creds.refresh_token,
                "scope": self.scope_for(creds.extra),
            },
            creds.extra,
        )
        return self._creds(out, creds.extra, creds)
