# SalesNest Voice Agent (LiveKit)

**The AI customer on every practice call.**  
Reps speak in the browser; this worker speaks back as the prospect.

## Who does what?

```
┌─────────────┐     WebRTC      ┌──────────────┐     worker job    ┌──────────────────┐
│  Frontend   │ ──────────────► │ LiveKit Cloud │ ◄─────────────── │ apps/voice-agent │
│  (rep mic)  │                 └──────────────┘                   │  (AI customer)   │
└──────┬──────┘                          ▲                         └────────┬─────────┘
       │                                 │                                  │
       │  POST .../voice/livekit/.../token                                  │
       └────────────────────────────────► apps/api ◄─────────────────────────┘
                                            │
                         builds persona + scenario prompt per session
```

| Piece | Folder | Role |
|-------|--------|------|
| **Voice worker** | `apps/voice-agent/` | LiveKit agent — STT → LLM → TTS as the **customer** |
| **Token + prompts** | `apps/api/app/voice/livekit/` | Mint room token, build system prompt from scenario |
| **Persona logic** | `apps/api/app/voice/persona/` | Prospect voice, OCEAN, prompts (shared, not duplicated) |
| **Frontend transport** | `frontend/src/features/voice/` | `livekit-client` WebRTC, `voiceSessionStore` |

## Folder layout (voice-agent)

```
apps/voice-agent/
  agent.py                 # CLI: python agent.py console | dev
  Makefile                 # make install | console | dev
  salesnest_agent/
    main.py                # LiveKit entrypoint — start here
    assistant.py           # SalesNestProspectAgent (always the customer)
    config_loader.py       # Load session config from API
    pipeline.py            # STT / LLM / TTS session builder
    room_utils.py          # room name ↔ session id
    api_client.py          # HTTP to apps/api internal routes
    local_config.py        # Fallback persona for `console` mode
```

## Turn detection

The worker uses **LiveKit semantic turn detection** (`TurnDetector`) with Silero VAD so the AI prospect waits for the rep to finish a thought before responding — not just silence-based cutoff.

Requires `livekit-agents>=1.6.1`. After `make install`, model files are fetched via `python -m livekit.agents download-files` (also run automatically by `scripts/install.sh`). With LiveKit Cloud credentials, the full `v1` model is used; otherwise `v1-mini` runs locally.

## How scenarios reach the agent

1. **Training Hub / Playground** — session `metadata` includes scenario title, persona, call direction, training case.
2. **Hatch module assessment** — API builds `hatch_curriculum_digest` + certification objectives in metadata.
3. **Hatch inline / milestone calls** — `HatchCallIntegration` creates a `TrainingSession` with enriched persona.
4. **Placement calls** — placement scenario config stored on the session.

The worker never guesses the scenario — it calls:

`GET /api/voice/livekit/internal/sessions/{id}/agent-config`

That response includes `system_prompt` (with **prospect role lock**), `opening_line`, and TTS voice.

## Setup

```bash
cd apps/voice-agent
make install
cp .env.example .env
# OPENAI_API_KEY, DEEPGRAM_API_KEY, LIVEKIT_*, VOICE_AGENT_INTERNAL_SECRET
```

Same `LIVEKIT_*` and `VOICE_AGENT_INTERNAL_SECRET` must be in `apps/api/.env`.

## Run

```bash
# Terminal mic test (no browser)
make console

# Production worker (required for app calls)
make dev
```

Also start `apps/api` and `frontend`. Every voice call in the app needs **API + voice worker + LiveKit Cloud**.

## Test an app call

1. `cd apps/api && make dev`
2. `cd apps/voice-agent && make dev`
3. `cd frontend && npm run dev`
4. Log in → **Training** → start a scenario call
5. Worker logs: `session_start session_id=... scenario=...`

## Legacy voice (removed)

- WebSocket `/api/voice/agent/ws/*` — deleted
- WebSocket `/api/training/voice/*` — deleted
- Browser `sendAudio` / PCM WebSocket — removed; mic is WebRTC only

Persona and scoring code under `apps/api/app/voice/` is **kept** and used by the LiveKit bridge.
