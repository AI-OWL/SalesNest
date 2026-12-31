"""Call recorders and dialers. Each returns normalized transcripts."""

from __future__ import annotations

import base64
import json
import re
from datetime import timedelta
from urllib.parse import quote

import httpx

from app.core.config import settings
from app.features.admin_portal import connector_tools as ct
from app.workspace.connectors.base import ConnectorError

from .base import (
    GRAPH,
    BaseIntegrationAdapter,
    Call,
    Creds,
    Event,
    Field_,
    GoogleOAuth,
    MicrosoftOAuth,
    Outcome,
    SyncResult,
    WebhookRejected,
    b64url,
    body_json,
    email,
    emails,
    find_meeting_url,
    fresh,
    get,
    host_in,
    http,
    line,
    mac,
    now,
    num,
    parse_vtt,
    require,
    safe_url,
    same,
    when,
)

BATCH = 10  # calls scored per sync; the cursor carries the rest to the next run
_RELAY = (
    "Relay this provider's webhook through an automation tool that adds the SalesNest "
    "signature, with the call id in `call_id`. Calls also sync on a schedule."
)


def _since(cursor):
    return when(cursor) or now() - timedelta(days=2)


def _z(d) -> str:
    return d.strftime("%Y-%m-%dT%H:%M:%SZ")


def _batch(calls: list[Call], seen: list, cursor, more: bool) -> SyncResult:
    """Advance the cursor only past what was examined."""
    stamps = [s for s in seen if s]
    nxt = max(stamps).isoformat() if more and stamps else (now() - timedelta(hours=6)).isoformat()
    return SyncResult(calls=calls, cursor=nxt)


class _Recorder:
    category = "recorder"
    webhook_help = _RELAY

    async def fetch(self, creds: Creds, call_id: str) -> Call | None:
        raise NotImplementedError

    async def handle_webhook(self, creds, config, event):
        cid = event.payload.get("call_id")
        if not cid:
            return Outcome(resync=True)
        call = await self.fetch(creds, str(cid))
        return Outcome(SyncResult(calls=[call] if call else []))


# --- Zoom ---


class Zoom(_Recorder, BaseIntegrationAdapter):
    provider, name = "zoom", "Zoom"
    description = "Score transcripts of your Zoom cloud recordings and get follow-up drills."
    auth_scope = "personal_oauth"
    client = "ZOOM"
    authorize_url = "https://zoom.us/oauth/authorize"
    token_url = "https://zoom.us/oauth/token"
    basic_auth = True
    api = "https://api.zoom.us/v2"
    webhook = "app"
    webhook_help = "Set this as the event notification endpoint in your Zoom app."

    def app_secret(self):
        return settings.ZOOM_WEBHOOK_SECRET_TOKEN

    async def identify(self, creds, out):
        me = await get(f"{self.api}/users/me", creds)
        creds.extra.update(account_id=me.get("id"), account=me.get("email"))
        return creds

    async def _download(self, creds, url) -> str:
        host_in(url, "zoom.us", "zoom.com")
        r = await http("GET", url, creds)
        if r.is_redirect:  # signed CDN link; never forward the token
            async with httpx.AsyncClient(timeout=20) as c:
                loc = (
                    await c.get(url, headers={"Authorization": f"Bearer {creds.access_token}"})
                ).headers.get("location")
            host_in(loc, "zoom.us", "zoom.com")
            r = await http("GET", loc)
        return r.text

    async def _call(self, creds, m) -> Call | None:
        f = next(
            (f for f in m.get("recording_files", []) if f.get("file_type") == "TRANSCRIPT"), None
        )
        start = when(m.get("start_time"))
        if not f or not start:
            return None
        lines = parse_vtt(await self._download(creds, f.get("download_url")))
        people = []
        try:
            people = (
                await get(
                    f"{self.api}/past_meetings/{self._uuid(m['uuid'])}/participants",
                    creds,
                    params={"page_size": 100},
                )
            ).get("participants", [])
        except ConnectorError:
            pass  # optional scope
        mine = email(creds.extra.get("account"))
        return Call(
            m["uuid"],
            m.get("topic") or "Zoom meeting",
            start,
            lines,
            mine,
            [
                p["name"]
                for p in people
                if mine and email(p.get("user_email")) == mine and p.get("name")
            ],
            emails(p.get("user_email") for p in people),
            start + timedelta(minutes=num(m.get("duration")) or 0),
            f"https://zoom.us/j/{m['id']}" if m.get("id") else None,
        )

    @staticmethod
    def _uuid(u):
        u = str(u)
        if not re.fullmatch(r"[A-Za-z0-9+/=_-]{5,100}", u):
            raise ValueError("That meeting isn't valid")
        return (
            quote(quote(u, safe=""), safe="")
            if u.startswith("/") or "//" in u
            else quote(u, safe="")
        )

    async def fetch(self, creds, call_id):
        return await self._call(
            creds, await get(f"{self.api}/meetings/{self._uuid(call_id)}/recordings", creds)
        )

    async def sync_records(self, creds, config, cursor):
        since = _since(cursor)
        rows = (
            await get(
                f"{self.api}/users/me/recordings",
                creds,
                params={
                    "from": since.date().isoformat(),
                    "to": (now() + timedelta(days=1)).date().isoformat(),
                    "page_size": 100,
                },
            )
        ).get("meetings", [])
        rows = sorted(
            (r for r in rows if (when(r.get("start_time")) or since) >= since),
            key=lambda r: when(r["start_time"]) or since,
        )
        calls = [c for r in rows[:BATCH] if (c := await self._call(creds, r))]
        return _batch(
            calls, [when(r.get("start_time")) for r in rows[:BATCH]], cursor, len(rows) > BATCH
        )

    def _check(self, headers, raw, secret):
        ts = fresh(headers.get("x-zm-request-timestamp"))
        require(
            bool(secret)
            and same(
                headers.get("x-zm-signature"), "v0=" + mac(secret, f"v0:{ts}:".encode() + raw).hex()
            )
        )
        body = body_json(raw)
        require(isinstance(body, dict), "Unexpected body")
        return body

    def handshake(self, headers, query, raw):
        body = body_json(raw)
        if not isinstance(body, dict) or body.get("event") != "endpoint.url_validation":
            return None
        secret = self.app_secret()
        token = str(
            (self._check(headers, raw, secret).get("payload") or {}).get("plainToken") or ""
        )
        require(bool(re.fullmatch(r"[A-Za-z0-9_-]{1,200}", token)), "Unexpected token")
        return (
            json.dumps({"plainToken": token, "encryptedToken": mac(secret, token.encode()).hex()}),
            "application/json",
        )

    def account_of(self, headers, raw):
        body = body_json(raw)
        p = (body.get("payload") or {}) if isinstance(body, dict) else {}
        return str((p.get("object") or {}).get("host_id") or p.get("user_id") or "")

    def verify_webhook(self, headers, raw, secret, url):
        body = self._check(headers, raw, secret)
        kind, p = str(body.get("event")), body.get("payload") or {}
        o = p.get("object") or {}
        # Drop download_token and links; transcripts are fetched with our own credentials.
        return [
            Event(
                f"{kind}:{o.get('uuid') or p.get('user_id')}:{body.get('event_ts')}",
                kind,
                {"call_id": o.get("uuid"), "meeting_id": str(o.get("id") or "")},
            )
        ]

    async def handle_webhook(self, creds, config, event):
        if event.type == "app_deauthorized":
            return Outcome(revoked=True)
        if event.type == "recording.started" and event.payload.get("meeting_id"):
            return Outcome(recording=(f"/j/{event.payload['meeting_id']}", "recording"))
        if event.type in ("recording.transcript_completed", "recording.completed"):
            return await super().handle_webhook(creds, config, event)
        return Outcome()

    async def disconnect(self, creds):
        await http(
            "POST",
            "https://zoom.us/oauth/revoke",
            auth=self.client_creds(),
            params={"token": creds.access_token},
        )


# --- Google Meet ---


class GoogleMeet(_Recorder, GoogleOAuth):
    provider, name = "google_meet", "Google Meet"
    description = "Score transcripts from Google Meet conferences you attended."
    scopes = (
        "https://www.googleapis.com/auth/meetings.space.readonly",
        "https://www.googleapis.com/auth/userinfo.email",
    )
    api = "https://meet.googleapis.com/v2"
    webhook_help = "Forward Meet transcript events through a relay that adds the SalesNest signature. Calls also sync on a schedule."

    async def _all(self, creds, path, key, pages=10):
        out, token = [], None
        for _ in range(pages):
            d = await get(
                f"{self.api}/{path}",
                creds,
                params={"pageSize": 100, **({"pageToken": token} if token else {})},
            )
            out += d.get(key, [])
            if not (token := d.get("nextPageToken")):
                break
        return out

    async def _call(self, creds, rec) -> Call | None:
        rid = rec["name"]
        start = when(rec.get("startTime"))
        ts = [
            t
            for t in await self._all(creds, f"{rid}/transcripts", "transcripts", 1)
            if t.get("state") == "FILE_GENERATED"
        ]
        if not ts or not start:
            return None
        names, mine = {}, []
        for p in await self._all(creds, f"{rid}/participants", "participants", 2):
            who = p.get("signedinUser") or p.get("anonymousUser") or p.get("phoneUser") or {}
            names[p["name"]] = who.get("displayName") or "Unknown"
            if who.get("user") == f"users/{creds.extra.get('account_id')}":
                mine.append(names[p["name"]])
        off = lambda v: (when(v) - start).total_seconds() * 1000 if when(v) else None  # noqa: E731
        lines = [
            line(
                names.get(e.get("participant")),
                e.get("text"),
                off(e.get("startTime")),
                off(e.get("endTime")),
            )
            for t in ts[:3]
            for e in await self._all(creds, f"{t['name']}/entries", "transcriptEntries", 20)
        ]
        space = await get(f"{self.api}/{rec['space']}", creds) if rec.get("space") else {}
        return Call(
            rid,
            f"Google Meet {space.get('meetingCode', '')}".strip(),
            start,
            lines,
            email(creds.extra.get("account")),
            mine,
            [],
            when(rec.get("endTime")),
            safe_url(space.get("meetingUri")),
        )

    async def fetch(self, creds, call_id):
        if not re.fullmatch(r"conferenceRecords/[A-Za-z0-9_-]+", call_id):
            raise ValueError("That conference isn't valid")
        return await self._call(creds, await get(f"{self.api}/{call_id}", creds))

    async def sync_records(self, creds, config, cursor):
        since = _since(cursor)
        rows = (
            await get(
                f"{self.api}/conferenceRecords",
                creds,
                params={"filter": f'start_time>="{_z(since)}"', "pageSize": 50},
            )
        ).get("conferenceRecords", [])
        rows = sorted((r for r in rows if r.get("endTime")), key=lambda r: r.get("startTime", ""))
        calls = [c for r in rows[:BATCH] if (c := await self._call(creds, r))]
        return _batch(
            calls, [when(r.get("startTime")) for r in rows[:BATCH]], cursor, len(rows) > BATCH
        )


# --- Microsoft Teams ---


class Teams(_Recorder, MicrosoftOAuth):
    provider, name = "ms_teams", "Microsoft Teams"
    description = "Score transcripts of Teams meetings you organized."
    scopes = ("Calendars.Read", "OnlineMeetings.Read", "OnlineMeetingTranscript.Read.All")
    webhook_help = "Forward Teams transcript notifications through a relay that adds the SalesNest signature. Calls also sync on a schedule."

    async def _call(self, creds, e) -> Call | None:
        join = safe_url((e.get("onlineMeeting") or {}).get("joinUrl"))
        if not join or "'" in join:
            return None
        found = (
            await get(
                f"{GRAPH}/me/onlineMeetings", creds, params={"$filter": f"JoinWebUrl eq '{join}'"}
            )
        ).get("value", [])
        if not found:
            return None
        mid = ct._id(found[0]["id"])
        start, end = when(e["start"]["dateTime"]), when(e["end"]["dateTime"])
        ts = [
            t
            for t in (await get(f"{GRAPH}/me/onlineMeetings/{mid}/transcripts", creds)).get(
                "value", []
            )
            if start - timedelta(hours=1)
            <= (when(t.get("createdDateTime")) or start)
            <= end + timedelta(hours=2)
        ]
        if not ts:
            return None
        tid = ct._id(ts[-1]["id"])
        r = await http(
            "GET",
            f"{GRAPH}/me/onlineMeetings/{mid}/transcripts/{tid}/content",
            creds,
            params={"$format": "text/vtt"},
        )
        return Call(
            ts[-1]["id"],
            e.get("subject") or "Teams meeting",
            start,
            parse_vtt(r.text),
            email(creds.extra.get("account")),
            [],
            emails((a.get("emailAddress") or {}).get("address") for a in e.get("attendees") or []),
            end,
            join,
        )

    async def fetch(self, creds, call_id):
        return await self._call(
            creds,
            await get(
                f"{GRAPH}/me/events/{ct._id(call_id)}",
                creds,
                headers={"Prefer": 'outlook.timezone="UTC"'},
            ),
        )

    async def sync_records(self, creds, config, cursor):
        rows = (
            await get(
                f"{GRAPH}/me/calendarView",
                creds,
                headers={"Prefer": 'outlook.timezone="UTC"'},
                params={
                    "startDateTime": _since(cursor).isoformat(),
                    "endDateTime": now().isoformat(),
                    "$top": 100,
                    "$orderby": "start/dateTime",
                    "$select": "id,subject,start,end,attendees,onlineMeeting,isOrganizer",
                },
            )
        ).get("value", [])
        rows = [r for r in rows if r.get("onlineMeeting") and r.get("isOrganizer")]
        calls = [c for r in rows[:BATCH] if (c := await self._call(creds, r))]
        return _batch(
            calls, [when(r["start"]["dateTime"]) for r in rows[:BATCH]], cursor, len(rows) > BATCH
        )


# --- Gong ---


class Gong(_Recorder, BaseIntegrationAdapter):
    provider, name = "gong", "Gong"
    description = "Import Gong call transcripts for scoring, drills, and CRM updates."
    client = "GONG"
    authorize_url = "https://app.gong.io/oauth2/authorize"
    token_url = "https://app.gong.io/oauth2/generate-customer-token"
    scopes = ("api:calls:read:basic", "api:calls:read:extensive", "api:calls:read:transcript")
    basic_auth = True
    key_fields = (
        Field_("api_key", "Access key"),
        Field_("api_secret", "Access key secret", True),
        Field_("base_url", "API base URL", required=False, hint="https://api.gong.io"),
    )
    key_help = "In Gong, open Company settings, then API, to create an access key."

    def _creds(self, out, extra, old=None):
        c = super()._creds(out, extra, old)
        c.extra["base_url"] = host_in(
            out.get("api_base_url_for_customer") or extra.get("base_url") or "https://api.gong.io",
            "gong.io",
        )
        return c

    async def from_key(self, given):
        token = base64.b64encode(f"{given['api_key']}:{given['api_secret']}".encode()).decode()
        c = Creds(
            access_token=token,
            token_type="Basic",
            extra={"base_url": host_in(given.get("base_url") or "https://api.gong.io", "gong.io")},
        )
        await self._post(c, "/v2/calls/extensive", {"filter": {"fromDateTime": _z(now())}})
        return c

    async def _post(self, creds, path, body):
        try:
            return (
                await http(
                    "POST",
                    host_in(creds.extra.get("base_url"), "gong.io") + path,
                    headers={"Authorization": f"{creds.token_type} {creds.access_token}"},
                    json=body,
                )
            ).json()
        except ConnectorError as e:
            if e.status_code == 404:  # Gong answers 404 for an empty result
                return {}
            raise

    async def _calls(self, creds, flt):
        rows = (
            await self._post(
                creds,
                "/v2/calls/extensive",
                {
                    "filter": flt,
                    "contentSelector": {"context": "Extended", "exposedFields": {"parties": True}},
                },
            )
        ).get("calls", [])
        rows = sorted(rows, key=lambda r: (r.get("metaData") or {}).get("started", ""))
        more, rows = len(rows) > BATCH, rows[:BATCH]
        if not rows:
            return [], [], False
        got = await self._post(
            creds,
            "/v2/calls/transcript",
            {"filter": {"callIds": [r["metaData"]["id"] for r in rows]}},
        )
        texts = {t["callId"]: t.get("transcript", []) for t in got.get("callTranscripts", [])}
        calls = []
        for r in rows:
            m, parties = r["metaData"], r.get("parties") or []
            start = when(m.get("started"))
            if not start or m["id"] not in texts:
                continue
            names = {p.get("speakerId"): p.get("name") or p.get("emailAddress") for p in parties}
            host = next(
                (
                    p
                    for p in parties
                    if p.get("userId") and p.get("userId") == m.get("primaryUserId")
                ),
                next((p for p in parties if p.get("affiliation") == "Internal"), {}),
            )
            deal = next(
                (
                    o.get("objectId")
                    for x in r.get("context") or []
                    for o in x.get("objects") or []
                    if o.get("objectType") == "Opportunity"
                ),
                None,
            )
            calls.append(
                Call(
                    str(m["id"]),
                    m.get("title") or "Gong call",
                    start,
                    [
                        line(
                            names.get(t.get("speakerId")),
                            " ".join(s.get("text", "") for s in t.get("sentences", [])),
                            t["sentences"][0].get("start"),
                            t["sentences"][-1].get("end"),
                        )
                        for t in texts[m["id"]]
                        if t.get("sentences")
                    ],
                    email(host.get("emailAddress")),
                    [host.get("name") or host.get("emailAddress") or ""],
                    emails(
                        p.get("emailAddress") for p in parties if p.get("affiliation") != "Internal"
                    ),
                    start + timedelta(seconds=num(m.get("duration")) or 0),
                    find_meeting_url(m.get("meetingUrl")),
                    str(deal) if deal else None,
                )
            )
        return calls, [when(r["metaData"].get("started")) for r in rows], more

    async def fetch(self, creds, call_id):
        calls, _, _ = await self._calls(creds, {"callIds": [ct._id(call_id, "[0-9]{1,30}")]})
        return calls[0] if calls else None

    async def sync_records(self, creds, config, cursor):
        calls, seen, more = await self._calls(creds, {"fromDateTime": _z(_since(cursor))})
        return _batch(calls, seen, cursor, more)


# --- Chorus ---


class Chorus(_Recorder, BaseIntegrationAdapter):
    provider, name = "chorus", "Chorus"
    description = "Import Chorus by ZoomInfo conversations for scoring and coaching."
    api = "https://chorus.ai"
    key_fields = (Field_("api_key", "API token", True),)
    key_help = "Generate an API token in your Chorus personal settings."

    async def _get(self, creds, path, **params):
        return await get(
            self.api + path, creds, params=params, headers={"Authorization": creds.access_token}
        )

    async def from_key(self, given):
        c = Creds(access_token=given["api_key"])
        await self._get(c, "/v3/engagements", min_date=_z(now()))
        return c

    async def fetch(self, creds, call_id):
        a = (
            (
                await self._get(
                    creds, f"/api/v1/conversations/{ct._id(call_id, '[A-Za-z0-9_-]{1,100}')}"
                )
            ).get("data")
            or {}
        ).get("attributes") or {}
        rec, owner = a.get("recording") or {}, a.get("owner") or {}
        start = when(rec.get("start_time") or rec.get("schedule_start_time"))
        if not start:
            return None
        lines = [
            line(
                u.get("speaker_name"),
                u.get("snippet"),
                (num(u.get("snippet_time")) or 0) * 1000,
                ((num(u.get("snippet_time")) or 0) + (num(u.get("snippet_length")) or 0)) * 1000,
            )
            for u in rec.get("utterances") or []
        ]
        deal = a.get("deal") or {}
        return Call(
            call_id,
            a.get("name") or "Chorus call",
            start,
            lines,
            email(owner.get("email")),
            [
                u
                for u in {
                    x.get("speaker_name")
                    for x in rec.get("utterances") or []
                    if x.get("speaker_name") and x.get("participant") == owner.get("person_id")
                }
            ]
            or [owner.get("name") or ""],
            emails(p.get("email") for p in a.get("participants") or [] if p.get("type") != "rep"),
            start + timedelta(seconds=num(rec.get("duration")) or 0),
            None,
            str(deal["id"]) if deal.get("id") else None,
        )

    async def sync_records(self, creds, config, cursor):
        rows = (await self._get(creds, "/v3/engagements", min_date=_z(_since(cursor)))).get(
            "engagements", []
        )
        rows = sorted(
            (
                r
                for r in rows
                if r.get("engagement_id") and r.get("processing_state", "done") == "done"
            ),
            key=lambda r: num(r.get("date_time")) or 0,
        )
        calls = [c for r in rows[:BATCH] if (c := await self.fetch(creds, str(r["engagement_id"])))]
        return _batch(
            calls, [when(r.get("date_time")) for r in rows[:BATCH]], cursor, len(rows) > BATCH
        )


# --- Aircall ---


class Aircall(_Recorder, BaseIntegrationAdapter):
    provider, name, channel = "aircall", "Aircall", "phone"
    description = "Score transcribed Aircall calls and assign drills for weak spots."
    client = "AIRCALL"
    authorize_url = "https://dashboard.aircall.io/oauth/authorize"
    token_url = "https://api.aircall.io/v1/oauth/token"
    scopes = ("public_api",)
    api = "https://api.aircall.io/v1"
    key_fields = (Field_("api_key", "API ID"), Field_("api_secret", "API token", True))
    key_help = (
        "Create an API key in Aircall under Integrations & API. Call transcription must be enabled."
    )
    webhook = "push"
    webhook_help = "SalesNest registers this webhook in Aircall automatically when the API has a public https address."

    async def _req(self, creds, method, path, **kw):
        r = await http(
            method,
            self.api + path,
            headers={"Authorization": f"{creds.token_type} {creds.access_token}"},
            **kw,
        )
        return r.json() if r.content else {}

    async def identify(self, creds, out):
        co = (await self._req(creds, "GET", "/company")).get("company") or {}
        creds.extra["account"] = co.get("name")
        return creds

    async def from_key(self, given):
        token = base64.b64encode(f"{given['api_key']}:{given['api_secret']}".encode()).decode()
        return await self.identify(Creds(access_token=token, token_type="Basic"), {})

    async def after_connect(self, creds, hook_url, hook_secret):
        if hook_url.startswith("https://"):
            w = (
                await self._req(
                    creds,
                    "POST",
                    "/webhooks",
                    json={
                        "custom_name": "SalesNest",
                        "url": hook_url,
                        "events": ["transcription.created"],
                    },
                )
            )["webhook"]
            creds.extra.update(
                hook_id=str(w.get("webhook_id") or w.get("id")), hook_token=w["token"]
            )
        return creds

    async def _call(self, creds, c) -> Call | None:
        try:
            t = (await self._req(creds, "GET", f"/calls/{int(c['id'])}/transcription")).get(
                "transcription"
            ) or {}
        except ConnectorError as e:
            if e.status_code == 404:
                return None
            raise
        user, contact = c.get("user") or {}, c.get("contact") or {}
        rep = user.get("name") or "Rep"
        other = (
            " ".join(x for x in (contact.get("first_name"), contact.get("last_name")) if x)
            or "Customer"
        )
        return Call(
            str(c["id"]),
            f"Call with {other}",
            when(c.get("started_at")) or now(),
            [
                line(
                    rep if u.get("participant_type") == "internal" else other,
                    u.get("text"),
                    (num(u.get("start_time")) or 0) * 1000,
                    (num(u.get("end_time")) or 0) * 1000,
                )
                for u in (t.get("content") or {}).get("utterances", [])
            ],
            email(user.get("email")),
            [rep],
            emails(x.get("value") for x in contact.get("emails") or []),
            when(c.get("ended_at")),
        )

    async def fetch(self, creds, call_id):
        return await self._call(
            creds,
            (await self._req(creds, "GET", f"/calls/{ct._id(call_id, '[0-9]{1,20}')}"))["call"],
        )

    async def sync_records(self, creds, config, cursor):
        rows = (
            await self._req(
                creds,
                "GET",
                "/calls",
                params={"from": int(_since(cursor).timestamp()), "order": "asc", "per_page": 50},
            )
        ).get("calls", [])
        rows = [r for r in rows if r.get("recording") and r.get("user")]
        calls = [c for r in rows[:BATCH] if (c := await self._call(creds, r))]
        return _batch(
            calls, [when(r.get("started_at")) for r in rows[:BATCH]], cursor, len(rows) > BATCH
        )

    def verify_webhook(self, headers, raw, secret, url):
        # Aircall authenticates with the per-webhook token it issued at registration.
        body = body_json(raw)
        require(
            isinstance(body, dict) and bool(secret) and same(str(body.get("token") or ""), secret)
        )
        fresh(body.get("timestamp"))
        d = body.get("data") or {}
        cid = str(d.get("call_id") or d.get("id") or "")
        return [Event(f"{body.get('event')}:{cid}", str(body.get("event")), {"call_id": cid})]

    async def disconnect(self, creds):
        if h := creds.extra.get("hook_id"):
            await self._req(creds, "DELETE", f"/webhooks/{ct._id(h)}")


# --- Dialpad ---


class Dialpad(_Recorder, BaseIntegrationAdapter):
    provider, name, channel = "dialpad", "Dialpad", "phone"
    description = "Score Dialpad Ai transcripts and coach reps on real calls."
    client = "DIALPAD"
    authorize_url = "https://dialpad.com/oauth2/authorize"
    token_url = "https://dialpad.com/oauth2/token"
    scopes = ("offline_access",)
    api = "https://dialpad.com/api/v2"
    key_fields = (Field_("api_key", "API key", True),)
    key_help = "Create an API key in Dialpad under Admin Settings, then Authentication."
    webhook = "push"
    webhook_help = "SalesNest registers a signed webhook in Dialpad automatically when the API has a public https address."

    async def identify(self, creds, out):
        co = await get(f"{self.api}/company", creds)
        creds.extra.update(account_id=str(co.get("id")), account=co.get("name"))
        return creds

    async def from_key(self, given):
        return await self.identify(Creds(access_token=given["api_key"]), {})

    async def after_connect(self, creds, hook_url, hook_secret):
        if hook_url.startswith("https://"):
            w = (
                await http(
                    "POST",
                    f"{self.api}/webhooks",
                    creds,
                    json={"hook_url": hook_url, "secret": hook_secret},
                )
            ).json()
            creds.extra.update(hook_id=str(w["id"]), hook_token=hook_secret)
            await http(
                "POST",
                f"{self.api}/subscriptions/call",
                creds,
                json={"endpoint_id": w["id"], "call_states": ["call_transcription"]},
            )
        return creds

    async def _call(self, creds, c) -> Call | None:
        cid = ct._id(str(c.get("call_id")), "[0-9]{1,30}")
        try:
            rows = (await get(f"{self.api}/transcripts/{cid}", creds)).get("lines", [])
        except ConnectorError as e:
            if e.status_code == 404:
                return None
            raise
        start = when(c.get("date_started")) or now()
        t, k = c.get("target") or {}, c.get("contact") or {}
        rows = [r for r in rows if r.get("type") == "transcript"]
        mine = list(
            {
                r.get("name") or "Rep"
                for r in rows
                if r.get("user_id") and str(r["user_id"]) == str(t.get("id"))
            }
        )
        return Call(
            cid,
            f"Call with {k.get('name') or 'customer'}",
            start,
            [
                line(
                    r.get("name"),
                    r.get("content"),
                    max(0, ((when(r.get("time")) or start) - start).total_seconds() * 1000),
                )
                for r in rows
            ],
            email(t.get("email")),
            mine or [t.get("name") or ""],
            emails([k.get("email")]),
            when(c.get("date_ended")),
        )

    async def fetch(self, creds, call_id):
        return await self._call(
            creds, await get(f"{self.api}/call/{ct._id(call_id, '[0-9]{1,30}')}", creds)
        )

    async def sync_records(self, creds, config, cursor):
        since = _since(cursor)
        # Dialpad lists newest first, so walk forward one window at a time.
        until = min(now(), since + timedelta(hours=12))
        rows = (
            await get(
                f"{self.api}/call",
                creds,
                params={
                    "started_after": int(since.timestamp() * 1000),
                    "started_before": int(until.timestamp() * 1000),
                    "limit": 50,
                },
            )
        ).get("items", [])
        rows = sorted(
            (r for r in rows if (num(r.get("duration")) or 0) > 30000),
            key=lambda r: num(r.get("date_started")) or 0,
        )
        calls = [c for r in rows[:BATCH] if (c := await self._call(creds, r))]
        nxt = (
            when(rows[BATCH - 1].get("date_started"))
            if len(rows) > BATCH
            else min(until, now() - timedelta(hours=2))
        )
        return SyncResult(calls=calls, cursor=max(nxt, since).isoformat())

    def verify_webhook(self, headers, raw, secret, url):
        try:
            head, body, sig = raw.decode().strip().split(".")
            ok = json.loads(b64url(head)).get("alg") == "HS256" and same(
                sig,
                base64.urlsafe_b64encode(mac(secret, f"{head}.{body}".encode()))
                .rstrip(b"=")
                .decode(),
            )
            data = json.loads(b64url(body)) if ok else {}
        except (ValueError, AttributeError):
            raise WebhookRejected("Invalid signature") from None
        require(bool(secret) and ok)
        fresh(data.get("event_timestamp"))
        cid = str(data.get("call_id"))
        return [Event(f"{data.get('state')}:{cid}", str(data.get("state")), {"call_id": cid})]

    async def disconnect(self, creds):
        if h := creds.extra.get("hook_id"):
            await http("DELETE", f"{self.api}/webhooks/{ct._id(h)}", creds)


# --- Custom ---


def parse_transcript(v) -> list[dict]:
    if isinstance(v, str):
        if "-->" in v:
            return parse_vtt(v)
        return [
            line(m.group(1), m.group(2))
            for x in v.splitlines()
            if (m := re.match(r"\s*([^:]{1,80}):\s*(.+)", x))
        ]
    if not isinstance(v, list):
        return []
    return [
        line(x.get("speaker"), x.get("text"), num(x.get("start_ms")), num(x.get("end_ms")))
        for x in v[:5000]
        if isinstance(x, dict) and x.get("text")
    ]


class CustomWebhook(BaseIntegrationAdapter):
    provider, name, category = "webhook_custom", "Custom webhook", "api"
    description = "Send call transcripts from any recorder or dialer for scoring and coaching."
    syncs = False
    webhook_help = (
        "POST a JSON body with `id`, `type` set to `call.completed`, and a `call` object "
        "containing rep_email, title, started_at, and transcript."
    )

    async def from_key(self, given):
        return Creds(access_token="webhook", extra={"account": "Signed webhook"})

    async def sync_records(self, creds, config, cursor):
        return SyncResult()

    async def handle_webhook(self, creds, config, event):
        if event.type == "ping":
            return Outcome()
        c = event.payload.get("call")
        if event.type != "call.completed" or not isinstance(c, dict):
            raise ValueError("Expected type call.completed with a call object")
        start = when(c.get("started_at")) or now()
        people = c.get("attendee_emails")
        return Outcome(
            SyncResult(
                calls=[
                    Call(
                        str(c.get("id") or event.id)[:200],
                        str(c.get("title") or "Call")[:255],
                        start,
                        parse_transcript(c.get("transcript")),
                        email(c.get("rep_email")),
                        [str(c.get("rep_speaker") or "rep")],
                        emails(people if isinstance(people, list) else []),
                        when(c.get("ended_at")),
                        safe_url(c.get("meeting_url")),
                        str(c["deal_id"])[:200] if c.get("deal_id") else None,
                        str(c["call_type"])[:60].lower() if c.get("call_type") else None,
                    )
                ]
            )
        )
