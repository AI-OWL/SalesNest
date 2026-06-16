# Call Ingest Gateway

Unified WebSocket server for **Recall.ai**, **Twilio Media Streams**, and desktop SDK audio.

## Flow

```
Recall / Twilio / SDK  →  WS /ingest/{sessionKey}  →  buffer chunks
                              ↓
                    POST /api/call-capture/ingest/.../chunks
                              ↓
                    on disconnect → call.completed
                              ↓
                    PostCallWorker (Python API)
```

## Run locally

```bash
cd apps/call-ingest-gateway
npm install
cp .env.example .env
npm run dev
```

## Environment

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `8090` | Gateway listen port |
| `SALESNEST_API_URL` | `http://localhost:8000` | Python API |
| `CALL_INGEST_GATEWAY_SECRET` | — | Must match API `CALL_INGEST_GATEWAY_SECRET` |

Set in `apps/api/.env`:

```bash
CALL_INGEST_GATEWAY_URL=ws://localhost:8090
CALL_INGEST_GATEWAY_SECRET=your-shared-secret
RECALL_API_KEY=...
```

## Deploy

Run on **AWS ECS** or **GCP Compute Engine** with:

- Health check: `GET /health`
- Sticky sessions not required (stateless per connection)
- Scale horizontally — each WS connection is independent

## Endpoints

| Path | Protocol | Purpose |
|------|----------|---------|
| `/health` | HTTP | Liveness |
| `/ingest/{sessionKey}` | WebSocket | Unified transcript ingest |
| `/bridge/recall/{sessionKey}` | HTTP POST | Recall realtime webhook bridge |
