"""Slack, Google Drive, Notion, and Workday Learning."""

from __future__ import annotations

import json
import logging
import re
from urllib.parse import urlparse

from app.core.config import settings
from app.features.admin_portal import connector_tools as ct
from app.workspace.connectors.base import ConnectorAuthError, ConnectorError

from .base import (
    BaseIntegrationAdapter,
    Creds,
    Doc,
    Event,
    Field_,
    GoogleOAuth,
    Outcome,
    SyncResult,
    body_json,
    digest,
    emails,
    fresh,
    get,
    host_in,
    http,
    mac,
    now,
    require,
    safe_url,
    same,
    when,
)

logger = logging.getLogger(__name__)


def esc(t) -> str:
    """Slack mrkdwn escaping, so call content can't inject mentions or links."""
    return str(t or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


class Slack(BaseIntegrationAdapter):
    provider, name, category = "slack", "Slack", "messaging"
    description = "Deliver pre-call briefs to reps and coaching digests to a channel."
    client = "SLACK"
    authorize_url = "https://slack.com/oauth/v2/authorize"
    token_url = "https://slack.com/api/oauth.v2.access"
    scopes = (
        "chat:write",
        "chat:write.public",
        "channels:read",
        "groups:read",
        "users:read",
        "users:read.email",
    )
    key_fields = (Field_("api_key", "Bot token", True, hint="xoxb-"),)
    key_help = (
        "Paste a bot token with chat:write, chat:write.public, channels:read, groups:read, "
        "users:read, and users:read.email."
    )
    options_label = "Channel"
    webhook = "app"
    webhook_help = "Set this as the Events API request URL in your Slack app."

    def scope_for(self, extra):
        return ",".join(self.scopes)

    def app_secret(self):
        return settings.SLACK_SIGNING_SECRET

    async def identify(self, creds, out):
        me = await ct._slack(creds, "auth.test")
        creds.extra.update(account_id=me.get("team_id"), account=me.get("team"))
        return creds

    async def from_key(self, given):
        return await self.identify(Creds(access_token=given["api_key"]), {})

    async def options(self, creds, query=""):
        out, cursor = [], ""
        for _ in range(5):
            d = await ct._slack(
                creds,
                "conversations.list",
                limit=200,
                exclude_archived="true",
                types="public_channel,private_channel",
                cursor=cursor,
            )
            out += [{"id": r["id"], "label": f"#{r.get('name')}"} for r in d.get("channels", [])]
            if not (cursor := (d.get("response_metadata") or {}).get("next_cursor")):
                break
        return sorted(out, key=lambda o: o["label"])

    async def sync_records(self, creds, config, cursor):
        chans = await self.options(creds)
        return SyncResult(cursor=now().isoformat(), count=len(chans))

    async def user_for(self, creds, address: str):
        try:
            return (await ct._slack(creds, "users.lookupByEmail", email=address))["user"]["id"]
        except ConnectorAuthError:
            raise
        except ConnectorError:
            return None

    async def post(self, creds, channel: str, text: str, blocks: list[dict]) -> str:
        r = (
            await http(
                "POST",
                "https://slack.com/api/chat.postMessage",
                creds,
                json={
                    "channel": channel,
                    "text": text[:3000],
                    "blocks": blocks[:50],
                    "unfurl_links": False,
                    "unfurl_media": False,
                },
            )
        ).json()
        if not r.get("ok"):
            err = str(r.get("error"))
            if err in ("invalid_auth", "token_revoked", "account_inactive"):
                raise ConnectorAuthError("slack", err, 401)
            raise ValueError(f"Slack couldn't deliver the message ({err})")
        return r.get("ts", "")

    def _check(self, headers, raw, secret):
        ts = fresh(headers.get("x-slack-request-timestamp"))
        require(
            bool(secret)
            and same(
                headers.get("x-slack-signature"),
                "v0=" + mac(secret, f"v0:{ts}:".encode() + raw).hex(),
            )
        )
        body = body_json(raw)
        require(isinstance(body, dict), "Unexpected body")
        return body

    def handshake(self, headers, query, raw):
        body = body_json(raw)
        if isinstance(body, dict) and body.get("type") == "url_verification":
            body = self._check(headers, raw, self.app_secret())
            return json.dumps({"challenge": body.get("challenge")}), "application/json"
        return None

    def account_of(self, headers, raw):
        body = body_json(raw)
        return str(body.get("team_id") or "") if isinstance(body, dict) else ""

    def verify_webhook(self, headers, raw, secret, url):
        body = self._check(headers, raw, secret)
        kind = str((body.get("event") or {}).get("type") or body.get("type"))
        return [
            Event(str(body.get("event_id") or digest(raw)), kind, {"team_id": body.get("team_id")})
        ]

    async def handle_webhook(self, creds, config, event):
        return Outcome(revoked=event.type in ("app_uninstalled", "tokens_revoked"))

    async def disconnect(self, creds):
        if creds.extra.get("oauth"):
            await ct._slack(creds, "auth.revoke")

    async def exchange_code(self, code, redirect, verifier, extra):
        return await super().exchange_code(code, redirect, verifier, {**extra, "oauth": True})


# --- documents ---


class _Docs:
    category = "knowledge"
    auth_scope = "personal_oauth"
    options_label = "Documents"

    async def options(self, creds, query=""):
        return [
            {"id": i.id, "label": i.title, "url": safe_url(i.url)}
            for i in await self.find(creds, query, 30)
        ]

    async def sync_records(self, creds, config, cursor):
        known, docs = config.get("versions") or {}, []
        for pick in (config.get("documents") or [])[:25]:
            did = pick["id"]
            try:
                version, people, domains = await self.meta(creds, did)
                if version and known.get(did) == version:
                    docs.append(
                        Doc(
                            did,
                            pick.get("title", ""),
                            version=version,
                            unchanged=True,
                            emails=people,
                            domains=domains,
                        )
                    )
                    continue
                item = await self.read(creds, did)
                docs.append(
                    Doc(
                        did,
                        item.title,
                        item.body[: ct.MAX_BODY],
                        safe_url(item.url),
                        version,
                        emails=people,
                        domains=domains,
                    )
                )
            except ConnectorAuthError:
                raise
            except ConnectorError as e:
                if e.status_code not in (403, 404):
                    raise
                docs.append(Doc(did, pick.get("title", ""), gone=True))  # access was lost
            except ValueError:
                docs.append(Doc(did, pick.get("title", ""), gone=True))
        return SyncResult(docs=docs, cursor=now().isoformat())


class GoogleDrive(_Docs, GoogleOAuth):
    provider, name = "google_drive", "Google Drive"
    description = (
        "Ground Kota and your bots in selected playbooks, respecting who can open each file."
    )
    scopes = (
        "https://www.googleapis.com/auth/drive.readonly",
        "https://www.googleapis.com/auth/userinfo.email",
    )
    find, read = staticmethod(ct._drive_find), staticmethod(ct._drive_read)
    webhook_help = "Forward Drive change events through a relay that adds the SalesNest signature. Documents also sync on a schedule."

    async def meta(self, creds, did):
        url = f"{ct.DRIVE_FILES_URL}/{ct._id(did, r'[A-Za-z0-9_-]{5,200}')}"
        f = await get(
            url, creds, params={"fields": "modifiedTime,trashed", "supportsAllDrives": "true"}
        )
        if f.get("trashed"):
            raise ConnectorError(self.provider, "Trashed", 404)
        try:
            perms = (
                await get(
                    f"{url}/permissions",
                    creds,
                    params={
                        "supportsAllDrives": "true",
                        "pageSize": 100,
                        "fields": "permissions(type,emailAddress,domain,deleted)",
                    },
                )
            ).get("permissions", [])
        except ConnectorAuthError:
            raise
        except ConnectorError:
            perms = []  # viewers can't list sharing; the file stays private to this user
        perms = [p for p in perms if not p.get("deleted")]
        return (
            f.get("modifiedTime"),
            emails(p.get("emailAddress") for p in perms if p.get("type") == "user"),
            [
                str(p["domain"]).lower()
                for p in perms
                if p.get("type") == "domain" and p.get("domain")
            ],
        )


class Notion(_Docs, BaseIntegrationAdapter):
    provider, name = "notion", "Notion"
    description = "Ground Kota and your bots in selected Notion pages."
    client = "NOTION"
    find, read = staticmethod(ct._notion_find), staticmethod(ct._notion_read)
    key_fields = (Field_("api_key", "Integration secret", True),)
    key_help = (
        "Create an internal integration at notion.so/profile/integrations, copy its secret, "
        "then share the pages you want with that integration."
    )
    webhook = "app"
    webhook_help = "Set this as the webhook URL in your Notion integration settings."

    def app_secret(self):
        return settings.NOTION_WEBHOOK_VERIFICATION_TOKEN

    def get_auth_url(self, state, redirect, challenge, extra):
        if not self.oauth_ready():
            raise ValueError("Signing in with Notion isn't set up on this server")
        return ct.notion_oauth_url(state, redirect)

    async def _notion_token(self, body, old=None):
        try:
            out = (
                await http(
                    "POST",
                    f"{ct.NOTION}/oauth/token",
                    auth=self.client_creds(),
                    headers={"Notion-Version": ct.NOTION_VERSION},
                    json=body,
                )
            ).json()
        except ConnectorError as e:
            if e.status_code in (400, 401, 403):
                raise ConnectorAuthError(self.provider, "Token request rejected", 401) from e
            raise
        extra = (
            dict(old.extra)
            if old
            else {
                "account_id": out.get("workspace_id"),
                "account": out.get("workspace_name"),
                "oauth": True,
            }
        )
        return self._creds(out, extra, old)

    async def exchange_code(self, code, redirect, verifier, extra):
        return await self._notion_token(
            {"grant_type": "authorization_code", "code": code, "redirect_uri": redirect}
        )

    async def refresh_token(self, creds):
        if not creds.refresh_token:
            raise ConnectorAuthError(self.provider, "No refresh token", 401)
        return await self._notion_token(
            {"grant_type": "refresh_token", "refresh_token": creds.refresh_token}, creds
        )

    async def from_key(self, given):
        c = Creds(access_token=given["api_key"])
        me = await ct._notion("GET", "/users/me", c)
        c.extra["account"] = (me.get("bot") or {}).get("workspace_name") or me.get("name")
        return c

    async def meta(self, creds, did):
        # Notion exposes no per-page permissions, so pages stay private unless shared here.
        p = await ct._notion("GET", f"/pages/{ct._id(did, r'[0-9a-fA-F-]{32,36}')}", creds)
        if p.get("archived") or p.get("in_trash"):
            raise ConnectorError(self.provider, "Archived", 404)
        return p.get("last_edited_time"), [], []

    def handshake(self, headers, query, raw):
        body = body_json(raw)
        if isinstance(body, dict) and set(body) == {"verification_token"} and not self.app_secret():
            # One-time setup value Notion sends; the operator copies it into the environment.
            logger.warning(
                "Set NOTION_WEBHOOK_VERIFICATION_TOKEN=%s", str(body["verification_token"])[:200]
            )
            return '{"ok": true}', "application/json"
        return None

    def account_of(self, headers, raw):
        body = body_json(raw)
        return str(body.get("workspace_id") or "") if isinstance(body, dict) else ""

    def verify_webhook(self, headers, raw, secret, url):
        require(
            bool(secret)
            and same(headers.get("x-notion-signature"), "sha256=" + mac(secret, raw).hex())
        )
        body = body_json(raw)
        require(isinstance(body, dict), "Unexpected body")
        at = when(body.get("timestamp"))
        fresh(at.timestamp() if at else None)
        return [
            Event(
                str(body.get("id") or digest(raw)),
                str(body.get("type")),
                {"entity": body.get("entity")},
            )
        ]

    async def disconnect(self, creds):
        if creds.extra.get("oauth"):
            await http(
                "POST",
                f"{ct.NOTION}/oauth/revoke",
                auth=self.client_creds(),
                headers={"Notion-Version": ct.NOTION_VERSION},
                json={"token": creds.access_token},
            )


# --- Workday ---


class Workday(BaseIntegrationAdapter):
    provider, name, category = "workday_learning", "Workday Learning", "lms"
    description = "Bring learning enrollments from a Workday custom report into SalesNest."
    key_fields = (
        Field_(
            "report_url",
            "Custom report URL (RaaS)",
            hint="https://wd2-impl-services1.workday.com/ccx/service/customreport2/tenant/owner/report",
        ),
        Field_("username", "Integration system user"),
        Field_("password", "Password", True),
    )
    key_help = (
        "Create a Workday custom report of learning enrollments enabled as a web service, "
        "with columns for learner email, course, and status, and share it with an "
        "integration system user."
    )
    webhook_help = (
        "Have Workday Extend or your middleware post a signed event here to refresh the report."
    )

    async def _report(self, creds) -> list[dict]:
        d = (
            await http(
                "GET",
                creds.extra["report_url"],
                params={"format": "json"},
                auth=(creds.extra["username"], creds.access_token),
            )
        ).json()
        return [r for r in d.get("Report_Entry", []) if isinstance(r, dict)]

    async def from_key(self, given):
        url = given["report_url"]
        origin, path = host_in(url, "workday.com", "myworkday.com"), urlparse(url).path
        if not re.fullmatch(r"/ccx/service/customreport2/[\w.%@-]+/[\w.%@-]+/[\w.%@-]+", path):
            raise ValueError(
                "Enter the report's web service URL, which contains /ccx/service/customreport2/"
            )
        c = Creds(
            access_token=given["password"],
            extra={
                "report_url": origin + path,
                "username": given["username"],
                "account": path.split("/")[4],
            },
        )
        await self._report(c)
        return c

    async def sync_records(self, creds, config, cursor):
        rows = await self._report(creds)

        def pick(r, *keys):
            return next(
                (
                    str(v)[:200]
                    for k, v in r.items()
                    if any(x in k.lower() for x in keys) and isinstance(v, (str, int, float))
                ),
                "",
            )

        out = [
            {
                "email": pick(r, "email").lower(),
                "course": pick(r, "course", "content", "title", "learning"),
                "status": pick(r, "status", "completion"),
            }
            for r in rows
        ]
        out = [r for r in out if r["email"] and r["course"]]
        return SyncResult(
            cursor=now().isoformat(), count=len(out), data={"enrollments": out[:1000]}
        )
