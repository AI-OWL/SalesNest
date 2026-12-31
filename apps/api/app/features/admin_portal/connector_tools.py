"""Read-only tools Kota and the knowledge base can use in each connected app.

Every request goes to a fixed provider host. Ids from the browser are validated or quoted
before they reach a URL path.
"""

from __future__ import annotations

import asyncio
import base64
import html
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Awaitable, Callable, Optional
from urllib.parse import quote, urlencode, urlparse

import httpx

from app.core.config import settings
from app.workspace.connectors.base import ConnectorAuthError, ConnectorError
from app.workspace.connectors.crm.followupboss import FUB_BASE_URL, FollowUpBossConnector
from app.workspace.connectors.crm.salesforce import SF_API_VERSION
from app.workspace.connectors.env import ConnectorEnv
from app.workspace.connectors.google.calendar import CALENDAR_EVENTS_URL
from app.workspace.connectors.google.chat import CHAT_SPACES_URL
from app.workspace.connectors.google.drive import DRIVE_FILES_URL
from app.workspace.connectors.google.gmail import GMAIL_MESSAGES_URL
from app.workspace.connectors.microsoft.oauth import GRAPH_BASE
from app.workspace.connectors.registry import get_connector
from app.workspace.contracts import ConnectorCredentials as Creds

MAX_BODY = 100_000
MAX_DOWNLOAD = 10 * 1024 * 1024


@dataclass
class Item:
    id: str
    title: str
    body: str = ""
    at: Optional[str] = None
    url: Optional[str] = None


Find = Callable[[Creds, str, int], Awaitable[list[Item]]]
Read = Callable[[Creds, str], Awaitable[Item]]


@dataclass(frozen=True)
class Tool:
    id: str
    name: str
    description: str
    find: Find
    default: str = "allow"
    read: Optional[Read] = None  # set when single items can be imported
    browse: Optional[Find] = None  # what the import picker lists, when it differs from `find`
    needs: Optional[str] = None  # tool this one relies on to locate items


@dataclass(frozen=True)
class App:
    id: str
    name: str
    category: str
    description: str
    tools: tuple[Tool, ...]
    key_hint: Optional[str] = None  # set when a pasted token works
    items: str = "items"

    def tool(self, tool_id: str) -> Optional[Tool]:
        return next((t for t in self.tools if t.id == tool_id), None)


# --- helpers ---


async def _http(method: str, url: str, creds: Optional[Creds] = None, **kw) -> httpx.Response:
    headers = dict(kw.pop("headers", None) or {})
    if creds and "Authorization" not in headers:
        headers["Authorization"] = f"Bearer {creds.access_token}"
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            async with client.stream(method, url, headers=headers, **kw) as r:
                chunks, size = [], 0
                async for chunk in r.aiter_bytes():
                    size += len(chunk)
                    if size > MAX_DOWNLOAD:
                        raise ConnectorError("app", "That file is larger than 10 MB", 413)
                    chunks.append(chunk)
                resp = httpx.Response(r.status_code, content=b"".join(chunks), request=r.request)
    except httpx.HTTPError as e:
        raise ConnectorError("app", "The app didn't respond", 502) from e
    if resp.status_code == 401:
        raise ConnectorAuthError("app", "Access expired or was revoked", 401)
    if resp.status_code >= 400:
        raise ConnectorError("app", f"The app answered {resp.status_code}", resp.status_code)
    return resp


async def _get(url: str, creds: Creds, **kw) -> dict:
    return (await _http("GET", url, creds, **kw)).json()


def words(query: str) -> list[str]:
    """Alphanumeric terms only, so they are safe inside provider query languages."""
    return list(dict.fromkeys(re.findall(r"[^\W_]+", query or "")))[:5]


def _plain(markup: Optional[str]) -> str:
    text = re.sub(r"(?is)<(script|style).*?</\1>", " ", markup or "")
    text = re.sub(r"(?i)<br\s*/?>|</(p|div|li|tr|h\d)>", "\n", text)
    text = html.unescape(re.sub(r"<[^>]+>", " ", text))
    return re.sub(r"[ \t]+", " ", re.sub(r"\n\s*\n+", "\n\n", text)).strip()


def _facts(**kv) -> str:
    return "\n".join(
        f"{k.replace('_', ' ').capitalize()}: {v}" for k, v in kv.items() if v not in (None, "", [])
    )


def _name(*parts) -> str:
    return " ".join(p for p in parts if p) or "Unnamed"


def _day(v) -> Optional[str]:
    return str(v)[:10] if v else None


def _id(value: str, pattern: str = r"[A-Za-z0-9_\-=!.@:]{1,400}") -> str:
    if not re.fullmatch(pattern, value or ""):
        raise ValueError("That item isn't valid")
    return quote(value, safe=":@")


def _match(items: list[Item], query: str, limit: int) -> list[Item]:
    terms = [w.lower() for w in words(query)]
    if not terms:
        return items[:limit]
    scored = [
        (sum(t in f"{i.title} {i.body}".lower() for t in terms), n) for n, i in enumerate(items)
    ]
    return [items[n] for hits, n in sorted(scored, key=lambda x: (-x[0], x[1])) if hits][:limit]


async def _each(things, fn) -> list[tuple]:
    """(thing, result) for calls that succeeded; raises only when every call failed."""
    out = await asyncio.gather(*[fn(t) for t in things], return_exceptions=True)
    ok = [(t, r) for t, r in zip(things, out) if not isinstance(r, BaseException)]
    if out and not ok:
        raise out[0]
    return ok


async def _gather(coros) -> list:
    return [r for _, r in await _each(coros, lambda x: x)]


def _reader(find: Find, read: Read) -> Find:
    async def run(c: Creds, query: str, limit: int) -> list[Item]:
        hits = (await find(c, query, 3))[:2]
        return await _gather([read(c, h.id) for h in hits])

    return run


def _collection(title: str, find: Find) -> tuple[Find, Read]:
    """Import a tool's recent records as one document."""

    async def browse(c, query, limit):
        return _match([Item("all", title)], query, limit)

    async def read(c, item_id):
        if item_id != "all":
            raise ValueError("That item isn't valid")
        rows = await find(c, "", 50)
        return Item("all", title, "\n\n".join(f"{r.title}\n{r.body}".strip() for r in rows))

    return browse, read


def _records(id, name, description, find, default="allow", title=None) -> Tool:
    browse, read = _collection(title, find) if title else (None, None)
    return Tool(id, name, description, find, default, read, browse)


def _docs(noun: str, plural: str, find: Find, read: Read) -> tuple[Tool, Tool]:
    return (
        Tool("search", "Search", f"Find {plural}", find),
        Tool(
            "read",
            f"Read {noun}",
            f"Read {noun} content",
            _reader(find, read),
            "allow",
            read,
            find,
            needs="search",
        ),
    )


# --- Notion ---

NOTION = "https://api.notion.com/v1"
NOTION_VERSION = "2022-06-28"


async def _notion(method: str, path: str, c: Creds, **kw) -> dict:
    r = await _http(method, NOTION + path, c, headers={"Notion-Version": NOTION_VERSION}, **kw)
    return r.json()


def _rich(parts) -> str:
    return "".join(p.get("plain_text", "") for p in parts or [])


def _notion_item(p: dict) -> Item:
    props = (p.get("properties") or {}).values()
    title = next((_rich(v.get("title")) for v in props if v.get("type") == "title"), "")
    return Item(p["id"], title or "Untitled", at=p.get("last_edited_time"), url=p.get("url"))


async def _notion_find(c, query, limit):
    async def search(q):
        body = {
            "filter": {"property": "object", "value": "page"},
            "sort": {"direction": "descending", "timestamp": "last_edited_time"},
            "page_size": min(limit, 50),
        }
        if q:
            body["query"] = q
        return [
            _notion_item(p) for p in (await _notion("POST", "/search", c, json=body))["results"]
        ]

    terms = words(query)
    hits = await search(" ".join(terms))
    if hits or len(terms) < 2:
        return hits
    found = await _gather([search(t) for t in sorted(terms, key=len, reverse=True)[:3]])
    return list({i.id: i for group in found for i in group}.values())[:limit]


async def _notion_blocks(c, block: str, budget: list[int], depth=0) -> list[str]:
    out, cursor = [], None
    while budget[0] > 0:
        budget[0] -= 1
        params = {"page_size": 100, **({"start_cursor": cursor} if cursor else {})}
        data = await _notion("GET", f"/blocks/{block}/children", c, params=params)
        for b in data.get("results", []):
            kind, v = b.get("type"), b.get(b.get("type")) or {}
            if kind == "table_row":
                out.append(" | ".join(_rich(cell) for cell in v.get("cells", [])))
            elif kind == "child_page":
                out.append(f"(Subpage: {v.get('title', '')})")
                continue
            elif line := _rich(v.get("rich_text")):
                out.append(("- " if "list_item" in kind else "") + line)
            if b.get("has_children") and depth < 3 and kind != "child_database":
                out += await _notion_blocks(c, b["id"], budget, depth + 1)
        cursor = data.get("next_cursor")
        if not data.get("has_more"):
            break
    return out


async def _notion_read(c, item_id):
    pid = _id(item_id, r"[0-9a-fA-F-]{32,36}")
    page, lines = await asyncio.gather(
        _notion("GET", f"/pages/{pid}", c), _notion_blocks(c, pid, [12])
    )
    item = _notion_item(page)
    item.body = "\n".join(lines)
    return item


async def _notion_users(c, query, limit):
    data = await _notion("GET", "/users", c, params={"page_size": 100})
    rows = [
        Item(u["id"], u.get("name") or "Unnamed")
        for u in data["results"]
        if u.get("type") == "person"
    ]
    return _match(rows, query, limit)


def notion_oauth_url(state: str, redirect: str) -> str:
    q = {
        "client_id": settings.NOTION_CLIENT_ID,
        "response_type": "code",
        "owner": "user",
        "redirect_uri": redirect,
        "state": state,
    }
    return f"{NOTION}/oauth/authorize?{urlencode(q)}"


async def notion_exchange(code: str, redirect: str) -> Creds:
    r = await _http(
        "POST",
        f"{NOTION}/oauth/token",
        auth=(settings.NOTION_CLIENT_ID, settings.NOTION_CLIENT_SECRET),
        headers={"Notion-Version": NOTION_VERSION},
        json={"grant_type": "authorization_code", "code": code, "redirect_uri": redirect},
    )
    data = r.json()
    return Creds(access_token=data["access_token"], extra={"workspace": data.get("workspace_name")})


# --- Google Drive ---

_G = "application/vnd.google-apps."
_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
_DRIVE_EXPORT = {
    f"{_G}document": "text/plain",
    f"{_G}presentation": "text/plain",
    f"{_G}spreadsheet": "text/csv",
}
_DRIVE_FILES = {
    "application/pdf": ".pdf",
    _DOCX: ".docx",
    "text/plain": ".txt",
    "text/markdown": ".md",
    "text/csv": ".csv",
}
_DRIVE_FIELDS = "id,name,mimeType,modifiedTime,webViewLink,size"


def _drive_item(f: dict) -> Item:
    return Item(
        f["id"], f.get("name") or "Untitled", at=f.get("modifiedTime"), url=f.get("webViewLink")
    )


async def _drive_find(c, query, limit):
    kinds = " or ".join(f"mimeType = '{m}'" for m in [*_DRIVE_EXPORT, *_DRIVE_FILES])
    q = f"trashed = false and ({kinds})"
    params = {
        "pageSize": min(limit, 50),
        "fields": f"files({_DRIVE_FIELDS})",
        "supportsAllDrives": "true",
        "includeItemsFromAllDrives": "true",
    }
    terms = words(query)
    if terms:
        q += " and (" + " or ".join(f"fullText contains '{t}'" for t in terms) + ")"
    else:
        params["orderBy"] = "modifiedTime desc"
    data = await _get(DRIVE_FILES_URL, c, params={**params, "q": q})
    return [_drive_item(f) for f in data.get("files", [])]


async def _drive_read(c, item_id):
    from .knowledge import read_file

    url = f"{DRIVE_FILES_URL}/{_id(item_id, r'[A-Za-z0-9_-]{5,200}')}"
    f = await _get(url, c, params={"fields": _DRIVE_FIELDS, "supportsAllDrives": "true"})
    mime, item = f.get("mimeType"), _drive_item(f)
    if mime in _DRIVE_EXPORT:
        r = await _http("GET", f"{url}/export", c, params={"mimeType": _DRIVE_EXPORT[mime]})
        item.body = r.content.decode("utf-8-sig", errors="replace")
    elif mime in _DRIVE_FILES:
        if int(f.get("size") or 0) > MAX_DOWNLOAD:
            raise ValueError("That file is larger than 10 MB")
        r = await _http("GET", url, c, params={"alt": "media", "supportsAllDrives": "true"})
        doc = await asyncio.to_thread(read_file, "file" + _DRIVE_FILES[mime], r.content)
        item.body = doc.full_text
    else:
        raise ValueError("That file type can't be read")
    return item


# --- Gmail ---


def _gmail_text(part: dict, mime="text/plain") -> str:
    if part.get("mimeType") == mime and (part.get("body") or {}).get("data"):
        raw = part["body"]["data"]
        return base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)).decode("utf-8", "replace")
    return "\n".join(t for p in part.get("parts") or [] if (t := _gmail_text(p, mime)))


async def _gmail(c, query, limit, full=False):
    terms = words(query)
    q = "-in:spam -in:trash" + (" {" + " ".join(terms) + "}" if terms else " newer_than:30d")
    data = await _get(GMAIL_MESSAGES_URL, c, params={"q": q, "maxResults": min(limit, 8)})
    params = [
        ("format", "full" if full else "metadata"),
        ("metadataHeaders", "Subject"),
        ("metadataHeaders", "From"),
    ]
    msgs = await _gather(
        [
            _get(f"{GMAIL_MESSAGES_URL}/{_id(m['id'])}", c, params=params)
            for m in data.get("messages", [])
        ]
    )
    out = []
    for m in msgs:
        part = m.get("payload") or {}
        h = {x["name"].lower(): x["value"] for x in part.get("headers", [])}
        body = html.unescape(m.get("snippet") or "")
        if full:
            body = _gmail_text(part) or _plain(_gmail_text(part, "text/html")) or body
        sender = re.sub(r"<[^>]*>", "", h.get("from", "")).strip(' "')
        at = datetime.fromtimestamp(
            int(m.get("internalDate") or 0) / 1000, timezone.utc
        ).isoformat()
        out.append(
            Item(
                m["id"],
                h.get("subject") or "(No subject)",
                f"From: {sender}\nDate: {_day(at)}\n{body}",
                at,
            )
        )
    return out


# --- Google Calendar ---


def _event(e: dict) -> Item:
    start = e.get("start") or {}
    at = start.get("dateTime") or start.get("date")
    return Item(
        e["id"],
        e.get("summary") or "(No title)",
        _facts(
            when=(at or "")[:16].replace("T", " "),
            location=e.get("location"),
            details=_plain(e.get("description"))[:800],
        ),
        at,
        e.get("htmlLink"),
    )


async def _events(c, query, limit, back=0, ahead=14):
    now = datetime.now(timezone.utc)
    params = {
        "singleEvents": "true",
        "orderBy": "startTime",
        "maxResults": min(limit, 50),
        "timeMin": (now - timedelta(days=back)).isoformat(),
        "timeMax": (now + timedelta(days=ahead)).isoformat(),
    }
    terms = words(query)
    if terms:
        params["q"] = max(terms, key=len)
    return [_event(e) for e in (await _get(CALENDAR_EVENTS_URL, c, params=params)).get("items", [])]


# --- chat apps ---


def _chat(noun: str, plural: str, listing: Callable, messages: Callable) -> tuple[Tool, Tool]:
    """`listing(c)` -> containers; `messages(c, id)` -> [(at, text)] newest first."""

    async def browse(c, query, limit):
        return _match(await listing(c), query, limit)

    async def read(c, item_id):
        rooms = {r.id: r for r in await listing(c)}
        if item_id not in rooms:
            raise ValueError(f"That {noun} isn't available")
        room = rooms[item_id]
        rows = await messages(c, item_id)
        room.body = "\n".join(f"[{_day(at)}] {t}" for at, t in reversed(rows) if t)
        return room

    async def find(c, query, limit):
        rooms = await listing(c)
        named = _match(rooms, query, 5) if words(query) else []
        # ponytail: scans the 5 likeliest rooms; use provider search APIs for full recall.
        picked = (named or rooms)[:5]
        got = await _each(picked, lambda r: messages(c, r.id))
        items = [
            Item(f"{r.id}:{n}", r.title, f"{_day(at)}: {t}", at)
            for r, rows in got
            for n, (at, t) in enumerate(rows)
            if t
        ]
        items.sort(key=lambda i: i.at or "", reverse=True)
        return _match(items, query, limit) or (items[:limit] if named else [])

    return (
        Tool("list", f"List {plural}", f"See the names of {plural}", browse),
        Tool(
            "read",
            f"Read {noun} messages",
            f"Read recent messages in {plural}",
            find,
            "ask",
            read,
            browse,
        ),
    )


async def _slack(c, method, **params) -> dict:
    data = await _get(f"https://slack.com/api/{method}", c, params=params)
    if not data.get("ok"):
        if data.get("error") in ("invalid_auth", "token_revoked", "account_inactive", "not_authed"):
            raise ConnectorAuthError("slack", "Access expired or was revoked", 401)
        missing = data.get("error") == "missing_scope"
        raise ConnectorError("slack", str(data.get("error")), 403 if missing else 400)
    return data


async def _slack_rooms(c):
    data = await _slack(
        c,
        "conversations.list",
        limit=200,
        exclude_archived="true",
        types="public_channel,private_channel",
    )
    return [
        Item(r["id"], f"#{r.get('name')}") for r in data.get("channels", []) if r.get("is_member")
    ]


async def _slack_msgs(c, room):
    data = await _slack(c, "conversations.history", channel=room, limit=50)
    return [
        (datetime.fromtimestamp(float(m["ts"]), timezone.utc).isoformat(), m.get("text", ""))
        for m in data.get("messages", [])
        if not m.get("subtype")
    ]


async def _slack_users(c, query, limit):
    data = await _slack(c, "users.list", limit=200)
    rows = [
        Item(
            u["id"],
            u.get("real_name") or u.get("name") or "Unnamed",
            _facts(title=(u.get("profile") or {}).get("title")),
        )
        for u in data.get("members", [])
        if not (u.get("deleted") or u.get("is_bot") or u["id"] == "USLACKBOT")
    ]
    return _match(rows, query, limit)


async def _gchat_rooms(c):
    data = await _get(CHAT_SPACES_URL, c, params={"pageSize": 100, "filter": 'spaceType = "SPACE"'})
    return [Item(s["name"], s.get("displayName") or "Space") for s in data.get("spaces", [])]


async def _gchat_msgs(c, room):
    if not re.fullmatch(r"spaces/[A-Za-z0-9_-]+", room):
        raise ValueError("That space isn't valid")
    data = await _get(
        f"https://chat.googleapis.com/v1/{room}/messages",
        c,
        params={"pageSize": 50, "orderBy": "createTime desc"},
    )
    return [(m.get("createTime"), m.get("text", "")) for m in data.get("messages", [])]


async def _teams_rooms(c):
    teams = (await _get(f"{GRAPH_BASE}/me/joinedTeams", c)).get("value", [])[:5]
    got = await _each(teams, lambda t: _get(f"{GRAPH_BASE}/teams/{_id(t['id'])}/channels", c))
    return [
        Item(f"{t['id']}|{ch['id']}", f"{t.get('displayName')} / {ch.get('displayName')}")
        for t, g in got
        for ch in g.get("value", [])
    ]


def _teams_rows(data):
    return [
        (m.get("createdDateTime"), _plain((m.get("body") or {}).get("content")))
        for m in data.get("value", [])
        if m.get("messageType") == "message"
    ]


async def _teams_msgs(c, room):
    team, _, ch = room.partition("|")
    return _teams_rows(
        await _get(
            f"{GRAPH_BASE}/teams/{_id(team)}/channels/{_id(ch)}/messages", c, params={"$top": 40}
        )
    )


async def _teams_chats(c, query, limit):
    chats = (await _get(f"{GRAPH_BASE}/me/chats", c, params={"$top": 4})).get("value", [])
    got = await _each(
        chats, lambda x: _get(f"{GRAPH_BASE}/chats/{_id(x['id'])}/messages", c, params={"$top": 25})
    )
    items = [
        Item(f"{x['id']}:{n}", x.get("topic") or "Teams chat", f"{_day(at)}: {t}", at)
        for x, g in got
        for n, (at, t) in enumerate(_teams_rows(g))
        if t
    ]
    return _match(items, query, limit)


# --- Outlook ---


async def _outlook(c, query, limit, full=False):
    terms = words(query)
    params = {
        "$top": min(limit, 10),
        "$select": "id,subject,from,receivedDateTime,webLink,"
        + ("body" if full else "bodyPreview"),
    }
    if terms:
        params["$search"] = '"' + " OR ".join(terms) + '"'
    else:
        params["$orderby"] = "receivedDateTime desc"
    data = await _get(
        f"{GRAPH_BASE}/me/messages",
        c,
        params=params,
        headers={"Prefer": 'outlook.body-content-type="text"'},
    )
    out = []
    for m in data.get("value", []):
        sender = ((m.get("from") or {}).get("emailAddress") or {}).get("name")
        at = m.get("receivedDateTime")
        body = (m.get("body") or {}).get("content") if full else m.get("bodyPreview")
        out.append(
            Item(
                m["id"],
                m.get("subject") or "(No subject)",
                f"{_facts(sender=sender, date=_day(at))}\n{body or ''}",
                at,
            )
        )
    return out


# --- HubSpot ---

HUB = "https://api.hubapi.com/crm/v3/objects"


def _hub(kind, props, sort, shape) -> Find:
    async def find(c, query, limit):
        async def search(q):
            body = {
                "properties": props.split(","),
                "limit": min(limit, 50),
                "sorts": [{"propertyName": sort, "direction": "DESCENDING"}],
            }
            if q:
                body["query"] = q
            r = await _http("POST", f"{HUB}/{kind}/search", c, json=body)
            return [
                shape(x["id"], x.get("properties") or {}, x.get("updatedAt"))
                for x in r.json().get("results", [])
            ]

        terms = words(query)
        hits = await search(" ".join(terms))
        if hits or len(terms) < 2:
            return hits
        return await search(max(terms, key=len))

    return find


_hub_deals = _hub(
    "deals",
    "dealname,dealstage,amount,closedate,closed_lost_reason,description",
    "hs_lastmodifieddate",
    lambda i, p, at: Item(
        i,
        p.get("dealname") or "Deal",
        _facts(
            stage=p.get("dealstage"),
            amount=p.get("amount"),
            close_date=_day(p.get("closedate")),
            lost_reason=p.get("closed_lost_reason"),
            description=(p.get("description") or "")[:500],
        ),
        at,
    ),
)
_hub_contacts = _hub(
    "contacts",
    "firstname,lastname,company,jobtitle,lifecyclestage",
    "lastmodifieddate",
    lambda i, p, at: Item(
        i,
        _name(p.get("firstname"), p.get("lastname")),
        _facts(
            company=p.get("company"),
            title=p.get("jobtitle"),
            lifecycle_stage=p.get("lifecyclestage"),
        ),
        at,
    ),
)


# --- Salesforce ---


def _sf(obj, cols, match, shape) -> Find:
    async def find(c, query, limit):
        base = str(c.extra.get("instance_url") or "").rstrip("/")
        host = urlparse(base)
        if host.scheme != "https" or not (host.hostname or "").endswith(
            (".salesforce.com", ".force.com")
        ):
            raise ConnectorError("salesforce", "Unexpected Salesforce address", 400)
        terms = words(query)
        where = " OR ".join(f"{m} LIKE '%{t}%'" for m in match for t in terms)
        soql = (
            f"SELECT Id, LastModifiedDate, {cols} FROM {obj}"
            + (f" WHERE {where}" if where else "")
            + f" ORDER BY LastModifiedDate DESC LIMIT {min(int(limit), 50)}"
        )
        data = await _get(f"{base}/services/data/{SF_API_VERSION}/query", c, params={"q": soql})
        return [shape(r) for r in data.get("records", [])]

    return find


_sf_opps = _sf(
    "Opportunity",
    "Name, StageName, Amount, CloseDate, NextStep, Description",
    ["Name"],
    lambda r: Item(
        r["Id"],
        r.get("Name") or "Opportunity",
        _facts(
            stage=r.get("StageName"),
            amount=r.get("Amount"),
            close_date=r.get("CloseDate"),
            next_step=r.get("NextStep"),
            description=(r.get("Description") or "")[:500],
        ),
        r.get("LastModifiedDate"),
    ),
)
_sf_leads = _sf(
    "Lead",
    "Name, Company, Title, Status, LeadSource",
    ["Name", "Company"],
    lambda r: Item(
        r["Id"],
        r.get("Name") or "Lead",
        _facts(
            company=r.get("Company"),
            title=r.get("Title"),
            status=r.get("Status"),
            source=r.get("LeadSource"),
        ),
        r.get("LastModifiedDate"),
    ),
)
_sf_accounts = _sf(
    "Account",
    "Name, Industry, Type, Description",
    ["Name"],
    lambda r: Item(
        r["Id"],
        r.get("Name") or "Account",
        _facts(
            industry=r.get("Industry"),
            type=r.get("Type"),
            description=(r.get("Description") or "")[:500],
        ),
        r.get("LastModifiedDate"),
    ),
)


# --- Follow Up Boss ---


async def _fub(c, path, **params):
    return await _get(
        FUB_BASE_URL + path, c, params=params, headers=FollowUpBossConnector()._headers(c)
    )


async def _fub_people(c, query, limit):
    terms = words(query)
    params = {"limit": min(limit, 50), "sort": "-updated"}
    if terms:
        params["name"] = max(terms, key=len)
    return [
        Item(
            str(p["id"]),
            p.get("name") or _name(p.get("firstName"), p.get("lastName")),
            _facts(
                stage=p.get("stage"),
                source=p.get("source"),
                assigned_to=p.get("assignedTo"),
                tags=", ".join(p.get("tags") or []),
            ),
            p.get("updated"),
        )
        for p in (await _fub(c, "/people", **params)).get("people", [])
    ]


async def _fub_deals(c, query, limit):
    rows = [
        Item(
            str(d["id"]),
            d.get("name") or "Deal",
            _facts(
                pipeline=d.get("pipelineName"),
                stage=d.get("stageName"),
                price=d.get("price"),
                projected_close=_day(d.get("projectedCloseDate")),
                description=(d.get("description") or "")[:500],
            ),
            d.get("createdAt"),
        )
        for d in (await _fub(c, "/deals", limit=100)).get("deals", [])
    ]
    return _match(rows, query, limit)


# --- catalog ---

FILES, CRM, CHAT, MAIL, CAL = "Files and docs", "CRM", "Chat", "Email", "Calendar"

APPS: dict[str, App] = {
    a.id: a
    for a in (
        App(
            "notion",
            "Notion",
            FILES,
            "Wiki pages, playbooks, and sales notes from your Notion workspace.",
            (
                *_docs("page", "pages", _notion_find, _notion_read),
                Tool(
                    "users",
                    "List users",
                    "Names of people in the workspace",
                    _notion_users,
                    "block",
                ),
            ),
            "Create an internal integration at notion.so/profile/integrations, copy its secret, then "
            "share the pages you want with that integration.",
            "pages",
        ),
        App(
            "google_drive",
            "Google Drive",
            FILES,
            "Docs, slides, sheets, and PDFs such as playbooks and pricing.",
            _docs("file", "files", _drive_find, _drive_read),
            items="files",
        ),
        App(
            "hubspot",
            "HubSpot",
            CRM,
            "Deals, stages, loss reasons, and contacts from HubSpot.",
            (
                _records(
                    "deals",
                    "Search deals",
                    "Deal names, stages, amounts, and loss reasons",
                    _hub_deals,
                    title="Recent HubSpot deals",
                ),
                _records(
                    "contacts",
                    "Search contacts",
                    "Contact names, companies, and job titles",
                    _hub_contacts,
                    "ask",
                ),
            ),
            items="reports",
        ),
        App(
            "salesforce",
            "Salesforce",
            CRM,
            "Opportunities, accounts, and leads from Salesforce.",
            (
                _records(
                    "opportunities",
                    "Search opportunities",
                    "Stages, amounts, and next steps",
                    _sf_opps,
                    title="Recent Salesforce opportunities",
                ),
                _records(
                    "accounts",
                    "Search accounts",
                    "Account names, industries, and descriptions",
                    _sf_accounts,
                    title="Recent Salesforce accounts",
                ),
                _records(
                    "leads", "Search leads", "Lead names, companies, and status", _sf_leads, "ask"
                ),
            ),
            items="reports",
        ),
        App(
            "followupboss",
            "Follow Up Boss",
            CRM,
            "Deals and people from your Follow Up Boss CRM.",
            (
                _records(
                    "deals",
                    "Search deals",
                    "Deal stages, prices, and close dates",
                    _fub_deals,
                    title="Recent Follow Up Boss deals",
                ),
                _records(
                    "people",
                    "Search people",
                    "Names, stages, lead sources, and tags",
                    _fub_people,
                    "ask",
                ),
            ),
            "Find your API key in Follow Up Boss under Admin, then API.",
            "reports",
        ),
        App(
            "slack",
            "Slack",
            CHAT,
            "Recent discussion in the channels the SalesNest app has joined.",
            (
                *_chat("channel", "channels", _slack_rooms, _slack_msgs),
                Tool(
                    "users",
                    "List users",
                    "Names and titles of workspace members",
                    _slack_users,
                    "block",
                ),
            ),
            "Paste a Slack bot token (xoxb-) with channels:read, channels:history, groups:read, "
            "groups:history, and users:read, then invite the app to your channels.",
            "channels",
        ),
        App(
            "microsoft_teams",
            "Microsoft Teams",
            CHAT,
            "Messages from your Teams channels and chats.",
            (
                *_chat("channel", "channels", _teams_rooms, _teams_msgs),
                Tool(
                    "chats",
                    "Read chats",
                    "Read recent messages in private and group chats",
                    _teams_chats,
                    "block",
                ),
            ),
            items="channels",
        ),
        App(
            "google_chat",
            "Google Chat",
            CHAT,
            "Recent messages from your Google Chat spaces.",
            _chat("space", "spaces", _gchat_rooms, _gchat_msgs),
            items="spaces",
        ),
        App(
            "google_gmail",
            "Gmail",
            MAIL,
            "Customer email threads for context before and after calls.",
            (
                Tool(
                    "search", "Search email", "Subjects, senders, and short previews", _gmail, "ask"
                ),
                Tool(
                    "read",
                    "Read email",
                    "Full text of matching emails",
                    lambda c, q, n: _gmail(c, q, min(n, 3), True),
                    "ask",
                    needs="search",
                ),
            ),
        ),
        App(
            "outlook",
            "Outlook",
            MAIL,
            "Customer email from Outlook for context on your accounts.",
            (
                Tool(
                    "search",
                    "Search email",
                    "Subjects, senders, and short previews",
                    _outlook,
                    "ask",
                ),
                Tool(
                    "read",
                    "Read email",
                    "Full text of matching emails",
                    lambda c, q, n: _outlook(c, q, min(n, 3), True),
                    "ask",
                    needs="search",
                ),
            ),
        ),
        App(
            "google_calendar",
            "Google Calendar",
            CAL,
            "Upcoming and recent meetings with their details.",
            (
                Tool("upcoming", "List upcoming meetings", "Meetings in the next 14 days", _events),
                Tool(
                    "recent",
                    "List recent meetings",
                    "Meetings from the last 30 days",
                    lambda c, q, n: _events(c, q, n, back=30, ahead=0),
                ),
            ),
        ),
    )
}


def oauth_ready(app_id: str) -> bool:
    if app_id == "notion":
        return bool(settings.NOTION_CLIENT_ID and settings.NOTION_CLIENT_SECRET)
    return (
        app_id != "followupboss"
        and get_connector(app_id, env=ConnectorEnv.from_settings()).is_configured()
    )


def oauth_url(app_id: str, state: str, redirect: str, challenge: str) -> str:
    if app_id == "notion":
        return notion_oauth_url(state, redirect)
    return get_connector(app_id, env=ConnectorEnv.from_settings()).get_oauth_url(
        state, redirect, code_challenge=challenge
    )


async def exchange(app_id: str, code: str, redirect: str, verifier: str) -> Creds:
    if app_id == "notion":
        return await notion_exchange(code, redirect)
    conn = get_connector(app_id, env=ConnectorEnv.from_settings())
    return await conn.exchange_code(code, redirect, code_verifier=verifier)


async def refresh(app_id: str, c: Creds) -> Creds:
    return await get_connector(app_id, env=ConnectorEnv.from_settings()).refresh_credentials(c)


async def from_key(app_id: str, key: str) -> Creds:
    c = Creds(access_token=key, extra={"api_key": key} if app_id == "followupboss" else {})
    if app_id == "notion":
        await _notion("GET", "/users/me", c)
    elif app_id == "slack":
        await _slack(c, "auth.test")
    else:
        await _fub(c, "/identity")
    return c
