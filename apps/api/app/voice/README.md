# Voice (LiveKit)

All real-time training calls use **LiveKit** + `apps/voice-agent`.

## API routes (`livekit/`)

| Route | Who calls it |
|-------|----------------|
| `POST /api/voice/livekit/sessions/{id}/token` | Frontend (logged-in rep) |
| `GET /api/voice/livekit/internal/sessions/{id}/agent-config` | Voice worker only |
| `POST /api/voice/livekit/internal/sessions/{id}/emotion-turn` | Voice worker only (buyer emotion UP/DOWN/HOLD) |
| `POST /api/voice/livekit/internal/sessions/{id}/complete` | Voice worker only |

## Buyer emotional state

Progression: `guarded → neutral → open → engaged` (assessment ceiling: `open`).

- Seeded at session start into `TrainingSession.metadata` (`emotional_state`, `disc_type`, …)
- Updated each rep turn via `emotion-turn` (small-model assessor, ≤~1.2s, heuristic fallback)
- Injected into the system prompt via `prompts/voice/emotional_state_instructions.j2`
- Moment events + turn log scored as optional `emotional_handling` dimension post-call

## Shared domain code (not transport)

- `persona/` — prospect prompts, voice selection
- `emotion/` — buyer emotional state + legacy persona emotion helpers
- `frustration/` — legacy frustration engine (not on LiveKit path)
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
