# Voice Bot Setup: OpenAI vs PersonaPlex

## Two modes

| Mode | When | What runs |
|------|------|-----------|
| **OpenAI Realtime (default)** | `HYBRID_VOICE_ENABLED` is `false` or unset | Voice = OpenAI Realtime API only. |
| **PersonaPlex** | `HYBRID_VOICE_ENABLED=true` | Voice = NVIDIA PersonaPlex (moshi.server). Single S2S path; no Deepgram/sentiment. |

---

## Option A: Use only OpenAI

Leave in `.env`:

```bash
HYBRID_VOICE_ENABLED=false
```

(or omit it). Set `OPENAI_API_KEY`. Start backend + frontend; voice training uses OpenAI Realtime.

---

## Option B: Use PersonaPlex (NVIDIA)

1. **Install Python 3.12 and Opus** (recommended so PersonaPlex installs without build errors):

   ```bash
   brew install python@3.12 opus   # macOS
   # Linux: sudo apt install libopus-dev; use python3.11 or 3.12
   ```

2. **Clone and run PersonaPlex server** (from repo root; the `./` is required):

   ```bash
   git clone https://github.com/NVIDIA/personaplex.git personaplex
   export HF_TOKEN=your_huggingface_token   # Accept license at nvidia/personaplex-7b-v1
   ./backend/scripts/run_personaplex_server.sh
   ```

   From `backend/scripts/` you can run: `./run_personaplex_server.sh`

   The script creates a venv at `.venv-personaplex` using Python 3.12 or 3.11 if available and installs moshi there. Server listens at `http://localhost:8998`. See **backend/docs/PERSONAPLEX_INSTALL.md** for full install and troubleshooting. For HTTPS (e.g. `wss://` from a remote frontend):

   ```bash
   SSL_DIR=$(mktemp -d)
   PERSONAPLEX_SSL_DIR=$SSL_DIR ./backend/scripts/run_personaplex_server.sh
   ```

2. **Backend `.env`:**

   ```bash
   HYBRID_VOICE_ENABLED=true
   PERSONAPLEX_URL=ws://localhost:8998
   ```

   Use `wss://host:8998` if you started the server with `--ssl`.

3. Restart the backend. Voice training will send PCM16 to PersonaPlex (encoded to Opus over the wire) and forward returned audio as PCM16 to the frontend. Persona is set via **text_prompt** (DISC + 16-type + emotion); voice is set by **voice_prompt** (e.g. `NATF2.pt`).

---

## Next steps (PersonaPlex server already running)

1. **Turn the link on** in `backend/.env`:
   ```bash
   HYBRID_VOICE_ENABLED=true
   PERSONAPLEX_URL=ws://localhost:8998
   ```
2. **Restart the SalesNest backend** (e.g. `uvicorn` or your usual run command).
3. **Use the app:** Open the frontend, go to voice training, and start a session. The backend will connect to the PersonaPlex server at `ws://localhost:8998`, send your mic audio there, and stream the AI voice back. No frontend changes needed.

To switch back to OpenAI Realtime, set `HYBRID_VOICE_ENABLED=false` and restart the backend.

---

## Quick check

- **OpenAI-only:** `HYBRID_VOICE_ENABLED=false`, `OPENAI_API_KEY` set → voice uses OpenAI Realtime.
- **PersonaPlex:** `HYBRID_VOICE_ENABLED=true`, PersonaPlex server running at `PERSONAPLEX_URL` → voice uses PersonaPlex S2S (hybrid text persona + optional voice prompt).
