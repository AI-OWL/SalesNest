# Voice Bot — End-to-End Runbook

Steps to run the SalesNest app and test the **human-parity voice agent** with your existing frontend UI (Leads practice call, Training, Playground, etc.).

## How the voice agent ties to your personas (no static personas in production calls)

1. **Research pipeline** creates or updates a **Persona** in the database (`personas` table): `system_prompt`, `background`, `big5_traits`, `disc_type`, `objection_patterns`, etc.
2. User starts a **training session** (`POST /api/training/sessions`) with `persona_id` (and optionally `lead_id`).
3. Frontend connects to **`/api/voice/agent/ws/{training_session_id}`** with `NEXT_PUBLIC_VOICE_ENGINE=human_agent`.
4. Backend validates JWT, loads that training session, resolves the same persona as the legacy OpenAI Realtime path (DB persona → lead fallback → generic).
5. The bot speaks as **the prospect** (buyer), using your persona’s prompts and Big Five–driven voice prosody.
6. On disconnect, **user/assistant turns** are appended to **`session_transcripts`** for scoring and history.

Standalone static personas remain only on **`/voice/ws/...`** (optional demo), not on the training compat WebSocket.

---

## 1. Backend: Environment (.env)

The backend reads a single `.env` file in the `backend/` folder. The voice agent uses the same file.

**1.1 Create or edit `backend/.env`**

```bash
cd backend
cp .env.example .env   # if you don't have .env yet
# Then edit .env (see below)
```

**1.2 Required variables for the voice bot**

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENAI_API_KEY` | Yes | OpenAI API key (TTS + LLM). |
| `DEEPGRAM_API_KEY` | Yes | Deepgram API key (speech-to-text). Get one at [deepgram.com](https://deepgram.com). |
| `GOOGLE_AI_KEY` | No | Optional; used as LLM fallback if OpenAI is slow. Same as GEMINI for Gemini API. |

Add or confirm these in `backend/.env`:

```env
# Voice Agent
OPENAI_API_KEY=sk-proj-your-openai-key
DEEPGRAM_API_KEY=your-deepgram-key
GOOGLE_AI_KEY=                    # optional, for Gemini fallback
```

Your existing `OPENAI_API_KEY` and `GEMINI_API_KEY` (if you use it as `GOOGLE_AI_KEY`) from the main app are enough; just add **DEEPGRAM_API_KEY** for voice.

**1.3 Optional voice tuning (defaults are fine)**

You can copy any of these from `backend/.env.voice.template` into `.env` if you want to change behaviour:

- `TTS_PROVIDER=openai` — `openai` or `coqui`
- `TTS_OPENAI_MODEL=tts-1-hd`
- `LLM_MODEL=gpt-4o`
- `VAD_THRESHOLD=0.45`, `VAD_SILENCE_MS=400`, etc.

---

## 2. Backend: Install dependencies

**2.1 Python**

Use Python 3.11+ (recommended: 3.11 or 3.12).

**2.2 Install base + voice dependencies**

```bash
cd backend
pip install -r requirements.txt
```

**2.3 (Optional) VAD — Silero**

Voice Activity Detection (turn-taking, barge-in) uses Silero VAD, which needs PyTorch. If you skip this, the app still starts but VAD is disabled (you may get no speech detection).

- **macOS / Linux (CPU):**
  ```bash
  pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu
  ```
- **With CUDA:** see [pytorch.org](https://pytorch.org/get-started/locally/) for your OS/CUDA version.

**Production (deployed API)**  
The **`backend/Dockerfile`** already installs PyTorch CPU + pre-caches Silero VAD — **no extra step** when you deploy that image. Use **`--env-file`** on the host with the same variables as local `backend/.env`. See **[docs/DOCKER.md](docs/DOCKER.md)** and root **`docker-compose.yml`** for a full local parity stack.

**2.4 Verify**

```bash
cd backend
python -c "from voice.config import voice_settings; print('OPENAI:', bool(voice_settings.OPENAI_API_KEY)); print('DEEPGRAM:', bool(voice_settings.DEEPGRAM_API_KEY))"
```

You should see `OPENAI: True` and `DEEPGRAM: True` if keys are set.

---

## 3. Backend: Run the API

From the **backend** directory (use **`run_dev.sh`** if you have conda + venv so Silero VAD sees `torchaudio`):

```bash
cd backend
chmod +x run_dev.sh   # once
./run_dev.sh
# Or explicitly:
# ../venv/bin/python -m uvicorn main:app --reload --port 8000
```

You should see:

- `VAD model preloaded` (if torch is installed) or a warning that VAD was skipped
- `Voice agent router registered at /voice`
- `Voice agent compatibility router registered at /api/voice/agent/ws/{session_id}`

**Quick health check**

- Browser: [http://localhost:8000](http://localhost:8000) → `{"status":"healthy", ...}`
- [http://localhost:8000/docs](http://localhost:8000/docs) → Swagger UI

---

## 4. Frontend: Environment (.env.local)

**4.1 Edit `frontend/.env.local`**

Ensure these exist and point at your backend:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

**4.2 Use the human-parity voice engine**

To route all voice UIs to the new agent (Leads call, Training, Playground, Hatch, etc.):

```env
NEXT_PUBLIC_VOICE_ENGINE=human_agent
```

To use the **original** OpenAI Realtime voice engine instead:

```env
NEXT_PUBLIC_VOICE_ENGINE=openai_realtime
```

(or omit the variable; default is `openai_realtime`).

---

## 5. Frontend: Install and run

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at [http://localhost:3000](http://localhost:3000) (or the port shown in the terminal).

---

## 6. Test the voice bot

With backend on port 8000 and frontend on 3000, and `NEXT_PUBLIC_VOICE_ENGINE=human_agent`:

**Option A — Leads (practice call)**

1. Log in (if your app requires it).
2. Go to **Leads**.
3. Open a lead and click **Start Practice Call** (or equivalent).
4. When the call UI opens, allow microphone access.
5. You should hear the bot greet you (e.g. “Hi, this is Aria…”). Speak; the bot should reply with the new voice engine.

**Option B — Training**

1. Go to **Training** (or **AI Practice** / preparation flow).
2. Start a **voice** session.
3. When the call screen appears, allow mic and talk.

**Option C — Playground / Hatch**

1. Use **Playground** or **Hatch** flows that start a voice call.
2. Start the call and speak; the same engine is used when `NEXT_PUBLIC_VOICE_ENGINE=human_agent`.

**What to check**

- Browser console: no WebSocket errors; you may see “Voice session ready” and “Received audio chunk from AI”.
- Bot speaks after you stop talking (slight delay is normal).
- You can interrupt the bot (barge-in) by speaking while it’s talking.
- Mute / End call work in the existing UI.

---

## 7. Optional: Run voice tests (backend)

From `backend/`:

```bash
cd backend
python -m pytest tests/voice/ -v
```

All voice tests should pass (e.g. 115 passed). Requires no extra env beyond what the app needs.

---

## 8. Troubleshooting

| Issue | What to do |
|-------|------------|
| “WebSocket connection error” | Backend must be running on 8000; `NEXT_PUBLIC_WS_URL=ws://localhost:8000` in frontend `.env.local`. |
| No speech detected / bot never replies | Add `DEEPGRAM_API_KEY` to `backend/.env`. Install **both** `torch` and **`torchaudio`** (`pip install torchaudio`). |
| **`No module named 'torchaudio'`** or VAD uses conda paths | Conda + venv mix: `uvicorn` may run with **conda’s** Python. Use **`./run_dev.sh`** from `backend/` or: `../venv/bin/python -m uvicorn main:app --reload --port 8000`. |
| “OpenAI” or “Deepgram” errors in backend logs | Set `OPENAI_API_KEY` and `DEEPGRAM_API_KEY` in `backend/.env` and restart uvicorn. |
| Bot still uses old voice | Set `NEXT_PUBLIC_VOICE_ENGINE=human_agent` in `frontend/.env.local` and restart `npm run dev`. |
| CORS errors | Backend allows `http://localhost:3000`; ensure `FRONTEND_URL=http://localhost:3000` in `backend/.env` if you use it. |

---

## Summary checklist

- [ ] `backend/.env`: `OPENAI_API_KEY`, `DEEPGRAM_API_KEY` set
- [ ] `backend`: `pip install -r requirements.txt` (+ optional `torch`, `torchaudio`)
- [ ] `backend`: `./run_dev.sh` or `../venv/bin/python -m uvicorn main:app --reload --port 8000`
- [ ] `frontend/.env.local`: `NEXT_PUBLIC_WS_URL=ws://localhost:8000`, `NEXT_PUBLIC_VOICE_ENGINE=human_agent`
- [ ] `frontend`: `npm install && npm run dev`
- [ ] Open app in browser, go to Leads (or Training/Playground), start a voice call and test
