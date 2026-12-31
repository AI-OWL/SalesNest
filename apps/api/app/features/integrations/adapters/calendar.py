"""Google Calendar and Outlook Calendar. Push notifications only trigger a resync."""

from __future__ import annotations

import json
from datetime import timedelta
from uuid import uuid4

from app.features.admin_portal import connector_tools as ct

from .base import (
    GRAPH,
    Event,
    GoogleOAuth,
    Meeting,
    MicrosoftOAuth,
    SyncResult,
    body_json,
    digest,
    email,
    find_meeting_url,
    get,
    http,
    now,
    require,
    safe_url,
    same,
    when,
)

AHEAD = timedelta(days=14)
_HELP = "SalesNest subscribes to calendar changes automatically when this API has a public https address."


def _people(pairs) -> list[dict]:
    seen = {}
    for addr, name in pairs:
        if e := email(addr):
            seen.setdefault(e, {"email": e, "name": (name or "")[:120] or None})
    return list(seen.values())[:50]


class _Calendar:
    category = "calendar"
    options_label = "Calendars"
    webhook = "push"
    webhook_help = _HELP


class GoogleCalendar(_Calendar, GoogleOAuth):
    provider, name = "google_calendar", "Google Calendar"
    description = "Sync upcoming meetings, match them to deals, and get a brief before each call."
    scopes = (
        "https://www.googleapis.com/auth/calendar.readonly",
        "https://www.googleapis.com/auth/userinfo.email",
    )
    api = "https://www.googleapis.com/calendar/v3"

    async def options(self, creds, query=""):
        rows = (
            await get(f"{self.api}/users/me/calendarList", creds, params={"maxResults": 100})
        ).get("items", [])
        return [
            {
                "id": "primary" if r.get("primary") else r["id"],
                "label": r.get("summaryOverride") or r.get("summary") or r["id"],
            }
            for r in rows
        ]

    async def sync_records(self, creds, config, cursor):
        start, out, complete = now(), {}, True
        for cal in (config.get("calendars") or ["primary"])[:10]:
            data = await get(
                f"{self.api}/calendars/{ct._id(cal)}/events",
                creds,
                params={
                    "singleEvents": "true",
                    "orderBy": "startTime",
                    "maxResults": 250,
                    "timeMin": start.isoformat(),
                    "timeMax": (start + AHEAD).isoformat(),
                },
            )
            complete = complete and not data.get("nextPageToken")
            for e in data.get("items", []):
                a, b = when((e.get("start") or {}).get("dateTime")), when(
                    (e.get("end") or {}).get("dateTime")
                )
                people = e.get("attendees") or []
                if (
                    not a
                    or not b
                    or e.get("status") == "cancelled"
                    or any(p.get("self") and p.get("responseStatus") == "declined" for p in people)
                ):
                    continue
                links = [
                    x.get("uri") for x in (e.get("conferenceData") or {}).get("entryPoints", [])
                ]
                out[e["id"]] = Meeting(
                    e["id"],
                    e.get("summary") or "(No title)",
                    a,
                    b,
                    find_meeting_url(
                        e.get("hangoutLink"), *links, e.get("location"), e.get("description")
                    ),
                    _people(
                        (p.get("email"), p.get("displayName"))
                        for p in people
                        if not p.get("resource")
                    ),
                )
        return SyncResult(
            meetings=list(out.values()), cursor=start.isoformat(), full_window=complete
        )

    async def after_connect(self, creds, hook_url, hook_secret):
        if hook_url.startswith("https://"):
            w = (
                await http(
                    "POST",
                    f"{self.api}/calendars/primary/events/watch",
                    creds,
                    json={
                        "id": uuid4().hex,
                        "type": "web_hook",
                        "address": hook_url,
                        "token": hook_secret,
                    },
                )
            ).json()
            creds.extra["watch"] = {"id": w["id"], "resourceId": w["resourceId"]}
        return creds

    def verify_webhook(self, headers, raw, secret, url):
        # Google push notifications carry no body or signature; the channel token authenticates them.
        require(bool(secret) and same(headers.get("x-goog-channel-token"), secret))
        if headers.get("x-goog-resource-state") == "sync":
            return []
        return [
            Event(
                f"{headers.get('x-goog-channel-id')}:{headers.get('x-goog-message-number')}",
                "calendar.changed",
                {},
            )
        ]

    async def disconnect(self, creds):
        if w := creds.extra.get("watch"):
            try:
                await http("POST", f"{self.api}/channels/stop", creds, json=w)
            except Exception:
                pass
        await super().disconnect(creds)


class OutlookCalendar(_Calendar, MicrosoftOAuth):
    provider, name = "outlook_calendar", "Outlook Calendar"
    description = (
        "Sync upcoming Outlook meetings, match them to deals, and get a brief before each call."
    )
    scopes = ("Calendars.Read",)

    async def options(self, creds, query=""):
        rows = (await get(f"{GRAPH}/me/calendars", creds, params={"$top": 100})).get("value", [])
        return [
            {"id": "primary" if r.get("isDefaultCalendar") else r["id"], "label": r.get("name")}
            for r in rows
        ]

    async def sync_records(self, creds, config, cursor):
        start, out, complete = now(), {}, True
        for cal in (config.get("calendars") or ["primary"])[:10]:
            path = (
                "/me/calendarView"
                if cal == "primary"
                else f"/me/calendars/{ct._id(cal)}/calendarView"
            )
            data = await get(
                GRAPH + path,
                creds,
                headers={"Prefer": 'outlook.timezone="UTC"'},
                params={
                    "startDateTime": start.isoformat(),
                    "endDateTime": (start + AHEAD).isoformat(),
                    "$top": 250,
                    "$orderby": "start/dateTime",
                    "$select": "id,subject,start,end,attendees,onlineMeeting,location,bodyPreview,"
                    "isCancelled,isAllDay,responseStatus",
                },
            )
            complete = complete and not data.get("@odata.nextLink")
            for e in data.get("value", []):
                a, b = when((e.get("start") or {}).get("dateTime")), when(
                    (e.get("end") or {}).get("dateTime")
                )
                if (
                    not a
                    or not b
                    or e.get("isCancelled")
                    or e.get("isAllDay")
                    or (e.get("responseStatus") or {}).get("response") == "declined"
                ):
                    continue
                join = safe_url((e.get("onlineMeeting") or {}).get("joinUrl"))
                people = [p.get("emailAddress") or {} for p in e.get("attendees") or []]
                out[e["id"]] = Meeting(
                    e["id"],
                    e.get("subject") or "(No title)",
                    a,
                    b,
                    join
                    or find_meeting_url(
                        (e.get("location") or {}).get("displayName"), e.get("bodyPreview")
                    ),
                    _people((p.get("address"), p.get("name")) for p in people),
                )
        return SyncResult(
            meetings=list(out.values()), cursor=start.isoformat(), full_window=complete
        )

    async def after_connect(self, creds, hook_url, hook_secret):
        if hook_url.startswith("https://"):
            w = (
                await http(
                    "POST",
                    f"{GRAPH}/subscriptions",
                    creds,
                    json={
                        "changeType": "created,updated,deleted",
                        "notificationUrl": hook_url,
                        "resource": "me/events",
                        "clientState": hook_secret,
                        "expirationDateTime": (now() + timedelta(days=6)).isoformat(),
                    },
                )
            ).json()
            creds.extra["watch"] = w["id"]
        return creds

    def handshake(self, headers, query, raw):
        token = query.get("validationToken")
        return (token[:1024], "text/plain") if token else None

    def verify_webhook(self, headers, raw, secret, url):
        body = body_json(raw)
        rows = body.get("value") if isinstance(body, dict) else None
        require(
            bool(secret)
            and isinstance(rows, list)
            and bool(rows)
            and all(
                isinstance(r, dict) and same(str(r.get("clientState") or ""), secret) for r in rows
            )
        )
        clean = [
            {k: r.get(k) for k in ("subscriptionId", "changeType", "resource")} for r in rows[:50]
        ]
        # Notifications repeat verbatim, so bucket by minute.
        return [
            Event(
                digest(json.dumps(clean).encode())[:40] + now().strftime(":%Y%m%d%H%M"),
                "calendar.changed",
                {"value": clean},
            )
        ]

    async def disconnect(self, creds):
        if w := creds.extra.get("watch"):
            await http("DELETE", f"{GRAPH}/subscriptions/{ct._id(w)}", creds)
