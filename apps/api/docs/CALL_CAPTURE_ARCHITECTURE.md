# Call Capture — End-to-End Architecture

Fireflies-style call intelligence: **connect → bot joins → live transcript → post-call analysis → rep review → admin release**.

**Setup guides (flow & keys, non-technical):**

- [Video meetings — Google Meet, Zoom, Webex](./CALL_CAPTURE_VIDEO_MEETINGS_SETUP.md)
- [Twilio same number — Option 1 (host/port on Twilio)](./CALL_CAPTURE_TWILIO_SAME_NUMBER.md)

---

## System diagram

```text
┌─────────────────────────────────────────────────────────────────────────┐
│  PHASE 1 — Rep onboarding (OAuth 2.1)                                    │
│  /home/call-connect → google_meet | zoom | webex | twilio_voice        │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────┐
│  PHASE 2 — Omnichannel capture (no custom WebRTC)                        │
│                                                                          │
│  Video (Meet/Zoom/Webex)     PSTN (mobile)         WhatsApp (Phase 4)   │
│       ↓                           ↓                      ↓               │
│  Calendar webhook          Twilio TwiML <Stream>    Desktop SDK         │
│       ↓                           ↓                      ↓               │
│  Recall.ai bot join        Audio fork WS            On-device stream     │
│       ↓                           ↓                      ↓               │
│  └──────────────┬─────────────────┴──────────────────────┘               │
│                 ↓                                                        │
│     apps/call-ingest-gateway (Node.js WebSocket)                         │
│                 ↓                                                        │
│     POST /api/call-capture/ingest/sessions/{id}/chunks                   │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↓
                         WS disconnect → call.completed
                                    ↓
┌─────────────────────────────────────────────────────────────────────────┐
│  MODULE 2 — Post-call analysis (Python async worker)                     │
│  1. LLM transcript correction                                            │
│  2. Sales coaching analysis + tactical corrections                       │
│  3. state → PENDING_REP_REVIEW                                           │
│  4. Push notification to rep                                           │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────┐
│  Rep UI — /home/call-insights/{id}                                       │
│  Review corrections → add manager notes → Release to admin             │
│  state → RELEASED_TO_ADMIN (admin can now view)                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Folder structure

```text
apps/
├── api/app/call_capture/           # Domain (microservice-ready)
│   ├── connectors/                 # OAuth per medium
│   ├── bot/recall_adapter.py       # Recall.ai API
│   ├── telephony/twilio_handler.py # TwiML Stream
│   ├── sessions/                   # State machine + repository
│   └── analysis/                   # Post-call worker
├── api/app/features/call_capture/  # HTTP API
│   ├── routes.py                   # OAuth connections
│   ├── session_routes.py           # Rep review + release
│   ├── ingest_routes.py            # Gateway + webhooks
│   └── deps.py                     # Admin blocked during rep review
└── call-ingest-gateway/            # Node.js unified WebSocket
```

---

## State machine (`unified_sessions`)

| State | Who can view | Transition |
|-------|--------------|------------|
| `LIVE` | Rep (owner) | WS disconnect → `PROCESSING` |
| `PROCESSING` | Rep | Worker done → `PENDING_REP_REVIEW` |
| `PENDING_REP_REVIEW` | **Rep only** (admin blocked) | Rep releases → `RELEASED_TO_ADMIN` |
| `RELEASED_TO_ADMIN` | Rep + Admin | Terminal |

---

## Third-party APIs (don't build WebRTC yourself)

| Medium | Service | Our adapter |
|--------|---------|-------------|
| Google Meet / Zoom / Webex | **Recall.ai** | `bot/recall_adapter.py` |
| Calendar sync | **Nylas** / Cronofy (Phase 2) | `bot/calendar_scheduler.py` (planned) |
| PSTN mobile/landline | **Twilio** Media Streams | `telephony/twilio_handler.py` |
| Live STT | **Deepgram** (via Recall or direct) | Gateway Phase 2 |
| WhatsApp voice | Twilio WhatsApp + Desktop SDK | Phase 4 |

---

## Setup

### 1. Database

```bash
psql "$DIRECT_URL" -f apps/api/migrations/call_capture_phase1.sql
psql "$DIRECT_URL" -f apps/api/migrations/unified_sessions.sql
```

### 2. API env (`apps/api/.env`)

```bash
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
ZOOM_CLIENT_ID=...
ZOOM_CLIENT_SECRET=...
WEBEX_CLIENT_ID=...
WEBEX_CLIENT_SECRET=...
RECALL_API_KEY=...
TWILIO_ACCOUNT_SID=...
TWILIO_AUTH_TOKEN=...
CALL_INGEST_GATEWAY_URL=ws://localhost:8090
CALL_INGEST_GATEWAY_SECRET=dev-ingest-secret
OPENAI_API_KEY=...   # post-call analysis
```

### 3. Start gateway

```bash
cd apps/call-ingest-gateway && npm install && npm run dev
```

### 4. Start API + frontend

```bash
cd apps/api && uvicorn app.main:app --reload --port 8000
cd frontend && npm run dev
```

---

## API reference

| Endpoint | Purpose |
|----------|---------|
| `POST /api/call-capture/ingest/sessions` | Create LIVE session |
| `POST /api/call-capture/ingest/sessions/{id}/chunks` | Gateway append transcript |
| `POST /api/call-capture/webhooks/gateway/session-completed` | Triggers post-call worker |
| `POST /api/call-capture/ingest/sessions/{id}/schedule-bot` | Schedule Recall bot |
| `GET /api/call-capture/sessions/pending-review` | Rep pending list |
| `GET /api/call-capture/sessions/{id}` | Session detail (access guarded) |
| `POST /api/call-capture/sessions/{id}/release` | Rep → admin release |

---

## Rep UI routes

| Route | Purpose |
|-------|---------|
| `/home/call-connect` | Connect Meet/Zoom/Webex/phone |
| `/home/call-insights` | Pending review list |
| `/home/call-insights/{id}` | Private review workspace |

---

## Scalability notes

- **WebSocket gateway**: Horizontally scalable; each connection is stateless except in-memory buffer (chunks persisted to API immediately).
- **Post-call worker**: Async `BackgroundTasks` today; swap to Celery/BullMQ/Lambda without changing contracts.
- **DB**: `unified_sessions` indexed by `(sales_rep_id, state)` — O(log n) list queries.
- **Latency**: Chunks written incrementally; analysis runs only after disconnect (no hot-path LLM).

---

## Phase 2+ backlog

- [ ] Nylas/Cronofy calendar webhook → auto-schedule Recall 1 min before meeting
- [ ] Deepgram direct streaming in gateway for Twilio binary audio
- [ ] WhatsApp on-device SDK bridge
- [ ] Admin dashboard panel for `RELEASED_TO_ADMIN` sessions
- [ ] Celery queue for post-call worker at scale
