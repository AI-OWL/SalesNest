# PersonaPlex Voice Provider (NVIDIA moshi.server)

When `HYBRID_VOICE_ENABLED=true`, the backend uses **NVIDIA PersonaPlex** (moshi.server) for speech-to-speech instead of OpenAI Realtime.

- **Single path:** Frontend PCM16 → backend → Opus → PersonaPlex WebSocket → Opus → PCM16 → frontend.
- **Hybrid prompting:** Text persona (DISC + 16-type + emotion) + voice prompt (e.g. `NATF2.pt`). No Deepgram or sentiment pipeline.

## Protocol (moshi.server)

Matches [NVIDIA/personaplex](https://github.com/NVIDIA/personaplex) and the client in that repo:

- **Connection:** `GET /api/chat?voice_prompt=NATF2.pt&text_prompt=<persona>&seed=42424242` (WebSocket).
- **Client → Server:** Binary. First byte `0x01`, then **Opus** bytes (we encode PCM16 → Opus with `sphn`).
- **Server → Client:** Binary. `0x00` handshake; `0x01` + Opus (we decode to PCM16); `0x02` + UTF-8 text (transcript).

Sample rate is 24 kHz. The connector buffers PCM16 into 20 ms Opus frames before sending.

## Configuration

In `.env`:

```bash
HYBRID_VOICE_ENABLED=true
PERSONAPLEX_URL=ws://localhost:8998
```

Run the PersonaPlex server with `backend/scripts/run_personaplex_server.sh` (see `backend/docs/VOICE_SETUP.md`). Set `HF_TOKEN` if using HuggingFace model weights.

## Frontend

Audio remains **base64 PCM16 @ 24 kHz**; no frontend changes. The backend converts to/from Opus only at the PersonaPlex boundary.
