# Call Capture — Video Meetings Setup (Google Meet, Zoom, Webex)

This guide explains **how video call capture works end to end**: what you connect, which accounts and API keys you need, and what happens from meeting start through coaching insights. It is written for operators and sales reps — not as a code reference.

For mobile / landline with your same business number, see [CALL_CAPTURE_TWILIO_SAME_NUMBER.md](./CALL_CAPTURE_TWILIO_SAME_NUMBER.md).

---

## What you get

When a rep has video capture enabled:

1. An **AI Insights Agent** (meeting bot) can join Google Meet, Zoom, or Webex calls on their behalf.
2. The call is **transcribed in near real time** during the meeting.
3. When the call ends, SalesNest runs **post-call analysis** (transcript cleanup, coaching feedback, tactical corrections).
4. The rep reviews insights privately, then **releases** them to their manager at `/home/call-insights`.

The customer always sees your normal meeting link. The bot appears as a named participant (default: **AI Insights Agent**).

---

## High-level flow

```text
┌──────────────────────────────────────────────────────────────────────────┐
│  SETUP (once per org + per rep)                                          │
│  Admin configures OAuth apps + Recall.ai                                 │
│  Rep connects Google Meet / Zoom / Webex in Call Connect                 │
└──────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌──────────────────────────────────────────────────────────────────────────┐
│  BEFORE / DURING A MEETING                                               │
│                                                                          │
│  Option A (today): Rep or system provides meeting URL → bot is scheduled │
│  Option B (Phase 2): Calendar watches events → auto-schedules bot        │
└──────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌──────────────────────────────────────────────────────────────────────────┐
│  LIVE CALL                                                               │
│  Recall.ai bot joins → streams transcript → ingest gateway → session DB  │
└──────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌──────────────────────────────────────────────────────────────────────────┐
│  CALL ENDS                                                               │
│  Gateway signals completion → post-call worker → PENDING_REP_REVIEW      │
│  Rep notified → reviews at /home/call-insights → releases to admin       │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## Roles

| Role | Responsibility |
|------|----------------|
| **Org admin / IT** | Create OAuth apps (Google, Zoom, Webex), Recall.ai account, set environment secrets, deploy API + ingest gateway |
| **Sales rep** | Connect each medium in **Call Connect** (`/home/call-connect`), ensure bot can join their meetings |
| **Manager** | Sees insights only after rep **releases** them |

---

## Shared infrastructure (all video providers)

These are required once per SalesNest deployment — not per rep.

### 1. Recall.ai (meeting bot + transcription)

Recall.ai is the service that **joins the meeting as a bot** and sends live transcript data to SalesNest.

| Item | What to do |
|------|------------|
| Account | Sign up at [recall.ai](https://www.recall.ai/) |
| API key | Create an API key in the Recall dashboard |
| Bot name | Optional display name (default: `AI Insights Agent`) |
| Webhook | Point Recall “bot done” webhooks to your public API: `{API_URL}/api/call-capture/webhooks/recall` |

**Environment variables (server):**

- `RECALL_API_KEY` — required for bots to schedule
- `RECALL_BOT_NAME` — optional; name shown in the meeting participant list
- `CALL_INGEST_GATEWAY_URL` — public WebSocket URL of the ingest gateway (e.g. `wss://ingest.yourdomain.com`)
- `CALL_INGEST_GATEWAY_SECRET` — shared secret between gateway and API
- `OPENAI_API_KEY` — used for post-call coaching analysis
- `FRONTEND_URL` — used for OAuth redirects back to Call Connect

### 2. Ingest gateway

A small WebSocket service receives transcript chunks from Recall (and Twilio for phone). It forwards them to the API and signals when a session ends.

- Must be reachable on the public internet at `CALL_INGEST_GATEWAY_URL`
- Recall sends realtime transcription to: `{GATEWAY}/bridge/recall/{sessionKey}`

### 3. Public API URL

OAuth callbacks and webhooks must hit your deployed API (not localhost in production).

---

## Google Meet

### How calendar and Meet links work

**Today (Phase 1):**

1. The rep connects **Google Meet** via OAuth in Call Connect.
2. OAuth grants **read-only Google Calendar** access so SalesNest can eventually read upcoming events.
3. Meet links are detected from calendar events using:
   - `hangoutLink` on the event, or
   - `conferenceData` (Google Meet conference ID / URI).
4. **Automatic “1 minute before meeting” scheduling is Phase 2** (Nylas or Cronofy calendar webhooks). Today, a meeting URL is supplied when scheduling the bot (manual trigger or internal API).

**Phase 2 (planned):**

- Calendar sync watches the rep’s primary calendar.
- When an event has a Meet link and starts soon, SalesNest auto-creates a session and tells Recall to join ~1 minute before start.

### Google Cloud setup (admin)

| Step | Action |
|------|--------|
| 1 | [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services → **Enable** Google Calendar API |
| 2 | Create **OAuth 2.0 Client** (Web application) |
| 3 | Authorized redirect URI | `{FRONTEND_URL}/home/call-connect/callback/google_meet` |
| 4 | Copy **Client ID** and **Client Secret** into server env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |

**OAuth scopes requested (read-only calendar):**

- `calendar.readonly`
- `calendar.events.readonly`
- `userinfo.email`

### Rep setup

1. Go to **Call Connect** → **Google Meet** → **Connect**.
2. Sign in with the Google account whose calendar has the Meet meetings.
3. Status should show **Connected**.

### Per-meeting flow (Google Meet)

```text
Meeting URL (Meet link)
        ↓
SalesNest creates LIVE session + schedules Recall bot
        ↓
Recall bot joins Google Meet as "AI Insights Agent"
        ↓
Live transcript → ingest gateway → stored on session
        ↓
Meeting ends → post-call analysis → rep review → release to admin
```

**Pros:** Works with standard Google Workspace Meet links; no change for customers.  
**Cons:** Calendar auto-scheduling not live yet; bot must be scheduled per meeting (or via upcoming calendar integration).

---

## Zoom

### How Zoom fits in

Zoom does **not** use Google Calendar for link detection in SalesNest. The rep connects their Zoom account via OAuth. The **meeting join URL** (e.g. `https://zoom.us/j/...`) is what Recall uses to join.

OAuth allows SalesNest to confirm the rep’s Zoom identity and (with read scopes) access meeting metadata for future calendar-style automation.

### Zoom Marketplace setup (admin)

| Step | Action |
|------|--------|
| 1 | [Zoom Marketplace](https://marketplace.zoom.us/develop/create) → Create **OAuth** app (not Server-to-Server unless you standardize on that later) |
| 2 | Redirect URL | `{FRONTEND_URL}/home/call-connect/callback/zoom` |
| 3 | Scopes | `user:read`, `meeting:read`, `recording:read` (as required by your app type) |
| 4 | Copy **Client ID** and **Client Secret** → `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET` |

### Rep setup

1. **Call Connect** → **Zoom** → **Connect**.
2. Authorize with the Zoom account used for sales calls.
3. Status: **Connected**.

### Per-meeting flow (Zoom)

```text
Zoom meeting URL
        ↓
Schedule Recall bot (provider: zoom)
        ↓
Bot joins waiting room or meeting (host may need to admit bot)
        ↓
Transcript stream → gateway → post-call analysis → rep review
```

**Tips:**

- If the host uses a waiting room, admit **AI Insights Agent** like any guest.
- For recurring links, use the same join URL Recall expects for that instance.

---

## Webex

### How Webex fits in

Same pattern as Zoom: rep OAuth to Webex, meeting **join URL** passed to Recall, bot joins as a participant.

### Webex developer setup (admin)

| Step | Action |
|------|--------|
| 1 | [Webex Developer Portal](https://developer.webex.com/my-apps) → Create integration |
| 2 | Redirect URI | `{FRONTEND_URL}/home/call-connect/callback/webex` |
| 3 | Scopes | `spark:all`, `meeting:schedules_read`, `meeting:recordings_read` (adjust to least privilege if Webex allows splitting) |
| 4 | Copy **Client ID** and **Client Secret** → `WEBEX_CLIENT_ID`, `WEBEX_CLIENT_SECRET` |

### Rep setup

1. **Call Connect** → **Webex** → **Connect**.
2. Authorize with Cisco Webex account.
3. Status: **Connected**.

### Per-meeting flow (Webex)

```text
Webex meeting URL
        ↓
Schedule Recall bot (provider: webex)
        ↓
Bot joins Webex meeting
        ↓
Transcript → gateway → analysis → /home/call-insights
```

---

## The AI Insights Agent (what reps should know)

| Topic | Detail |
|-------|--------|
| **Name** | Configurable via `RECALL_BOT_NAME`; default **AI Insights Agent** |
| **When it joins** | When Recall is scheduled for that meeting URL (manual/API today; calendar automation Phase 2) |
| **What it does** | Listens and transcribes; does not speak on the call |
| **Privacy** | Session is owned by the rep until they release insights to admin |
| **Disclosure** | Some orgs add a verbal or written notice that calls may be recorded for coaching; configure per your compliance policy |

---

## End-to-end checklist

### Admin (one time)

- [ ] Deploy API with public HTTPS URL
- [ ] Deploy ingest gateway with public `wss://` URL
- [ ] Set `RECALL_API_KEY`, gateway URL/secret, `OPENAI_API_KEY`, `FRONTEND_URL`
- [ ] Create Google OAuth app (Calendar API enabled)
- [ ] Create Zoom OAuth app
- [ ] Create Webex integration
- [ ] Register Recall webhook → `{API_URL}/api/call-capture/webhooks/recall`

### Rep (per medium)

- [ ] Connect Google Meet / Zoom / Webex in Call Connect
- [ ] Confirm **Connected** status
- [ ] For each important call: ensure bot is scheduled for the meeting URL (until calendar automation ships)
- [ ] After call: open **Call insights**, review, release to manager

---

## Troubleshooting

| Symptom | Likely cause |
|---------|----------------|
| Bot never joins | `RECALL_API_KEY` missing or invalid; meeting URL wrong |
| Bot stuck in waiting room | Host must admit the bot (Zoom/Webex) |
| No transcript | Gateway URL not public; firewall blocking WebSocket |
| No post-call insights | `OPENAI_API_KEY` missing; session never reached “completed” |
| OAuth fails | Redirect URI mismatch — must exactly match `{FRONTEND_URL}/home/call-connect/callback/{provider}` |
| Calendar not auto-scheduling | Expected in Phase 1 — use manual/API schedule until Nylas/Cronofy is enabled |

---

## Related docs

- [CALL_CAPTURE_ARCHITECTURE.md](./CALL_CAPTURE_ARCHITECTURE.md) — technical architecture (for engineering)
- [CALL_CAPTURE_TWILIO_SAME_NUMBER.md](./CALL_CAPTURE_TWILIO_SAME_NUMBER.md) — mobile / same-number capture via Twilio
