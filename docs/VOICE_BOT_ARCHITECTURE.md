# SalesNest Voice Bot — Architecture (seed doc + Claude prompt)

This file is a **concise, repo-accurate seed**. Paste the **§ Claude architect prompt** at the bottom into Claude to produce a full enterprise-style architecture document (PDF-ready), with expanded diagrams, failure modes, and ops.

---

## 1. Purpose

Real-time **sales practice** voice agent: the **user is the sales rep**; the **bot plays the prospect** (persona from research / DB). Audio in → VAD → STT → classification → LLM → sentence-streamed TTS → audio out. Training sessions persist transcripts to Postgres; optional SQLite sidecar for voice debug.

**Primary WebSocket (production app):** `GET /api/voice/agent/ws/{session_id}`  
**Standalone demo router (optional, not always mounted in `main.py`):** `voice/router.py` → `/voice/ws/{session_id}` (binary PCM + simpler protocol).

---

## 2. High-level component diagram

```mermaid
flowchart TB
  subgraph Client
    FE[Frontend: voiceSessionStore / call UI]
  end

  subgraph FastAPI
    CR[compat_router.py\n/api/voice/agent/ws]
    VP[voice_persona_bridge.py\nJWT + persona + DB]
    JA[JsonWebSocketAdapter\nPCM → base64 JSON]
    SE[ConversationSession\nstate machine]
    VAD[VADEngine\nSilero]
    ML[main_loop.py\nutterance + LLM turn]
    STT[DeepgramSTTClient\n+ Whisper fallback]
    CLS[utterance_classifier]
    LLM[llm_client\nGPT-4o + Gemini fallback]
    TTS[TTSEngine\nOpenAI / Coqui]
    SH[SilenceHandler\nidle close]
    CC[conversation_closer]
    SO[scenarios:\nopening, barge_in, edge_cases, ...]
  end

  subgraph External
    DG[Deepgram API]
    OAI[OpenAI: STT / TTS / Chat]
    GEM[Gemini API optional]
  end

  subgraph Data
    PG[(Postgres:\ntraining sessions,\ntranscripts)]
    SQLITE[(voice_sessions.db\noptional SQLite log)]
  end

  FE <-->|JSON: auth, audio b64, transcripts| CR
  CR --> VP
  VP --> PG
  CR --> JA --> SE
  SE --> VAD
  VAD --> ML
  ML --> STT
  STT --> DG
  STT -.-> OAI
  ML --> CLS --> SO
  ML --> LLM --> OAI
  LLM -.-> GEM
  ML --> TTS --> OAI
  TTS --> JA
  SE --> SH --> CC
  SE --> SQLITE
  VP -->|persist on disconnect| PG
```

---

## 3. Sequence: training call (happy path)

```mermaid
sequenceDiagram
  participant U as User browser
  participant W as WS /api/voice/agent/ws/{id}
  participant B as voice_persona_bridge
  participant DB as Postgres
  participant V as VAD + main_loop
  participant S as STT
  participant L as LLM
  participant T as TTS

  U->>W: connect
  U->>W: {type: auth, token: JWT}
  W->>B: prepare_human_agent_session(id, jwt)
  B->>DB: verify session + load persona
  B-->>W: persona_voice, ocean, defer_greeting
  W->>U: {type: ready, ...}
  Note over W: deliver_opening (if not deferred)
  loop Mic frames
    U->>W: {type: audio, data: base64 PCM 24k}
    W->>V: resample 24k→16k, feed VAD
  end
  V->>V: speech_end → handle_utterance
  V->>S: transcribe utterance
  S-->>V: transcript
  V->>U: {type: transcript, role: user, data}
  V->>L: stream completion
  loop sentences
    L-->>V: tokens → sentence boundary
    V->>T: stream_sentence
    T->>U: {type: audio, data: b64 PCM}
  end
  V->>U: {type: response_complete}
  Note over W: silence timer → optional close_conversation
  U-->>W: disconnect
  W->>B: persist_voice_transcript_to_db
  B->>DB: SessionTranscript rows
```

---

## 4. State machine (conversation)

States live in `voice/core/session.py` (`State` enum). Legal transitions are enforced via `LEGAL_TRANSITIONS` (guards barge-in, processing, etc.).

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> OPENING
  OPENING --> LISTENING
  LISTENING --> USER_SPEAKING : VAD start
  USER_SPEAKING --> LISTENING : VAD end / noise
  LISTENING --> PROCESSING : STT + route to LLM
  PROCESSING --> BOT_SPEAKING : TTS streaming
  BOT_SPEAKING --> LISTENING : turn done
  BOT_SPEAKING --> BARGE_IN : user speaks
  BARGE_IN --> LISTENING
  LISTENING --> CLOSING : farewell / idle timeout
  CLOSING --> ENDED
  ENDED --> [*]
```

---

## 5. Data flow (audio + text)

| Stage | Format | Notes |
|-------|--------|--------|
| Client → server | JSON `audio` / raw binary on standalone router | Training path: **24 kHz** PCM int16 (compat); resampled to **16 kHz** for VAD/STT |
| VAD | 30 ms frames @ 16 kHz | Silero VAD (`torch.hub` snakers4/silero-vad) |
| STT | int16 numpy buffer | Deepgram REST → fallback OpenAI **Whisper** |
| LLM | chat messages | System prompt from `prompt_builder`; history window from config |
| TTS | streaming PCM | OpenAI **tts** API (e.g. `gpt-4o-mini-tts`); optional Coqui XTTS |
| Server → client | `{type: "audio", data: "<base64>"}` | Matches `voice/core/audio_output.py` contract |

---

## 6. Key modules (file map)

| Area | Path | Role |
|------|------|------|
| Entry (training) | `voice/compat_router.py` | Auth, persona prep, VAD loop, opening, cleanup |
| Persona / JWT | `app/features/training/voice_persona_bridge.py` | Maps `PersonaEngine` / lead → voice dict + OCEAN; persists transcripts |
| Config | `voice/config.py` | Env: OpenAI, Deepgram, VAD, silence idle seconds, TTS model, LLM |
| Session | `voice/core/session.py` | State, barge-in grace, cancel tasks, locks |
| VAD | `voice/core/vad_engine.py` | Silero, speech start/end callbacks |
| Utterance pipeline | `voice/core/main_loop.py` | STT → classify → route → `run_llm_turn` |
| STT | `voice/core/stt_client.py` | Deepgram + Whisper fallback |
| LLM | `voice/core/llm_client.py` | Streaming, sentence boundaries, barge checks |
| TTS | `voice/core/tts_engine.py` | OpenAI / Coqui, chunk stream to `ws.send_bytes` |
| WS shim | `voice/ws_adapter.py` | `send_bytes` → JSON base64 for frontend |
| Messages | `voice/core/audio_output.py` | `transcript`, `response_complete`, `session_ended`, … |
| Classify | `voice/intelligence/utterance_classifier.py` | Routes: backchannel, filler, farewell, … |
| Silence | `voice/intelligence/silence_handler.py` | Single idle timer → `close_conversation` |
| Close | `voice/intelligence/conversation_closer.py` | Farewell TTS + end |
| Prompt | `voice/persona/prompt_builder.py` | System prompt from persona + `voice_params` |
| OCEAN → voice | `voice/persona/ocean_mapper.py`, `voice_selector.py` | Prosody / voice id hints |
| Memory | `voice/memory/conversation_history.py`, `session_store.py` | Turn window; in-memory registry + SQLite |
| Scenarios | `voice/scenarios/*.py` | Opening, barge-in, backchannel, edge cases |
| Standalone demo | `voice/router.py` | `/voice/ws/...` preset personas (may not be mounted) |

---

## 7. Libraries & services (runtime)

| Layer | Technology |
|-------|------------|
| API | FastAPI, Uvicorn, WebSockets |
| Config | Pydantic Settings (`voice/config.py`) |
| Arrays / resample | NumPy |
| HTTP (STT) | aiohttp (Deepgram client in code); httpx (OpenAI elsewhere) |
| VAD | PyTorch + Silero VAD via `torch.hub` |
| STT | Deepgram API; OpenAI Whisper API fallback |
| LLM | OpenAI Chat Completions streaming; optional Google Gemini fallback |
| TTS | OpenAI Audio Speech API; optional Coqui TTS (`TTS` package) if enabled |
| Auth | `python-jose` JWT decode vs Supabase secret (`voice_persona_bridge`) |
| DB | SQLAlchemy / Postgres for training + transcripts |
| Logging | structlog |

> **Note:** `backend/requirements.txt` in-repo may not list every optional stack piece (e.g. `torch`, `aiohttp`, `numpy`); production images or local dev often add them — Claude should reconcile imports under `backend/voice/` vs `requirements.txt` when writing the full doc.

---

## 8. Environment variables (voice-relevant)

See `voice/config.py` and `backend/.env.example`. Typical keys:

- `OPENAI_API_KEY` — LLM + TTS + Whisper fallback  
- `DEEPGRAM_API_KEY` — primary STT (401 → Whisper)  
- `GOOGLE_AI_KEY` — optional LLM fallback  
- `SILENCE_IDLE_CLOSE_SEC`, `TTS_CLOSING_TIMEOUT_SEC`, VAD/BARGE_IN tunables  

---

## 9. Frontend contract (summary)

Expected JSON messages (see `audio_output.py` header):

- `ready`, `audio` (base64 PCM), `transcript` (`role`, `data`), `response_complete`, `barge_in`, `session_ended`, `error`, `pong`

---

# § Claude architect prompt (copy everything below this line)

You are a **principal software architect** documenting an existing codebase. Your job is to produce a **single, polished architecture document** for the **SalesNest human-parity voice bot**, suitable for engineering onboarding and security review.

## Inputs you must assume

- Repository layout matches the **SalesNest** backend under `backend/voice/` and training integration under `backend/app/features/training/voice_persona_bridge.py`.
- Primary production entrypoint: **FastAPI** includes `voice.compat_router` at **`/api/voice/agent/ws/{session_id}`** (see `backend/main.py`).
- Optional standalone router: `backend/voice/router.py` at `/voice/ws/{session_id}` — may or may not be mounted; mention as “demo / alternate protocol”.
- The **training persona bridge** validates JWT, loads persona from DB (PersonaEngine / lead fallback), maps Big Five / DISC to OCEAN, builds `persona` dict + `voice_params`, and **persists transcripts** on disconnect.

## Required sections in your output

1. **Executive summary** — business purpose (sales practice, prospect role-play), non-goals.  
2. **C4-style views** — Context, Container, Component (voice subsystem only is fine).  
3. **Runtime architecture** — asyncio, single-threaded event loop, per-session tasks (LLM/TTS cancellable).  
4. **End-to-end call flow** — connection, auth, opening, VAD loop, one full user turn (STT→classify→LLM→TTS), barge-in, silence idle close, disconnect persistence. Use **Mermaid** sequence + state diagrams.  
5. **Data architecture** — Postgres entities touched (training session, transcript tables), in-memory session store, optional `voice_sessions.db` SQLite; what is **not** durable.  
6. **Protocol specification** — WebSocket message types for the **compat JSON** path (auth, audio base64, transcripts, session end).  
7. **ML / external APIs** — Deepgram, OpenAI (chat, TTS, whisper), optional Gemini; failure modes and fallbacks.  
8. **Observability** — structlog event names pattern (`turn.*`, `state.*`, `vad.*`, `stt.*`).  
9. **Security** — JWT validation, session ownership, secrets, abuse considerations (audio upload size/rate — note if not implemented).  
10. **Deployment** — Docker/uvicorn, env vars, model prewarm (`preload_vad_model`), GPU vs CPU for Silero.  
11. **Gaps / tech debt** — e.g. duplicate `scenarios/conversation_closer.py` vs `intelligence/conversation_closer.py`, requirements drift, 404 scoring when persona missing.  
12. **Appendix** — file path glossary, glossary of terms (OCEAN, barge-in, backchannel).

## Style rules

- Use clear headings, tables, and **Mermaid** for diagrams.  
- Do **not** invent features not plausible from a typical FastAPI + WebSocket + OpenAI voice stack; if uncertain, label as **assumption**.  
- When you cite behavior, phrase as “the design intent of the codebase” and recommend verifying against the latest files.  

## Seed facts (must reflect these)

- **VAD:** Silero via `torch.hub.load("snakers4/silero-vad", ...)`.  
- **STT:** `DeepgramSTTClient` REST; on failure, **Whisper** via OpenAI.  
- **LLM:** streaming; sentence boundary detection for incremental TTS; barge-in checks during generation.  
- **TTS:** OpenAI streaming to `ws.send_bytes`; `JsonWebSocketAdapter` encodes to base64 JSON for the frontend.  
- **Silence:** single idle timer (`SILENCE_IDLE_CLOSE_SEC`) triggers `close_conversation` with short idle farewell; TTS timeout cap on close.  
- **Classification** routes utterances (backchannel, filler, farewell, etc.) before full LLM turn.  

Produce the **full document** in Markdown, ~2500–6000 words unless the user asks shorter.

---

*End of Claude prompt.*
