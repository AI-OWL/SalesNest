# Voice (LiveKit)

All real-time training calls use **LiveKit** + `apps/voice-agent`.

## API routes (`livekit/`)

| Route | Who calls it |
|-------|----------------|
| `POST /api/voice/livekit/sessions/{id}/token` | Frontend (logged-in rep) |
| `GET /api/voice/livekit/internal/sessions/{id}/agent-config` | Voice worker only |
| `POST /api/voice/livekit/internal/sessions/{id}/complete` | Voice worker only |

## Shared domain code (not transport)

- `persona/` — prospect prompts, voice selection
- `emotion/`, `frustration/` — used when composing prompts
- `livekit/session_bridge.py` — builds agent config from `TrainingSession.metadata`

## Removed

- `compat_router.py`, `ws_adapter.py`
- `POST /api/training/voice/{id}` WebSocket

## Env (`apps/api/.env`)

```
LIVEKIT_URL=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
LIVEKIT_AGENT_NAME=salesnest-voice
VOICE_AGENT_INTERNAL_SECRET=
```

Must match `apps/voice-agent/.env`.
