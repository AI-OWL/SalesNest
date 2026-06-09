# Voice — audio processing for roleplay training

Real-time WebSocket voice agent: STT → LLM → TTS with persona, emotion, and scenario layers.

| Area | Description |
|------|-------------|
| `core/` | Session loop, STT/TTS/LLM clients, VAD |
| `persona/` | DISC/OCEAN mapping, SSML, voice selection |
| `scenarios/` | Opening, backchannel, edge cases, error recovery |
| `emotion/` | User emotion detection and persona reactions |
| `intelligence/` | Utterance classification, silence, re-engagement |
| `ws_adapter.py` | FastAPI WebSocket entry for training calls |

Future extensions (diagram): dedicated roleplay training endpoints under `apps/training-hub/`.
