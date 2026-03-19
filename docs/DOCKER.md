# Docker & production parity with local

## What the images include

| Piece | Backend image | Frontend image |
|-------|---------------|----------------|
| Voice agent (human-parity) | ✅ `requirements.txt` + **PyTorch CPU** + **Silero VAD cached** | ✅ `NEXT_PUBLIC_VOICE_ENGINE` (default **human_agent**) |
| Same as local `pip install -r requirements.txt` + `torch torchaudio` | ✅ | N/A |

Backend `Dockerfile` installs `torch`/`torchaudio` (CPU) and runs `scripts/docker_preload_vad.py` so Silero is **inside the image** (no GitHub download on first voice call).

## Build backend only

```bash
cd backend
docker build -t salesnest-backend .
```

## Build frontend (pass public URLs)

```bash
cd frontend
docker build -t salesnest-frontend \
  --build-arg NEXT_PUBLIC_API_URL=https://api.yourdomain.com \
  --build-arg NEXT_PUBLIC_WS_URL=wss://api.yourdomain.com \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ... \
  --build-arg NEXT_PUBLIC_VOICE_ENGINE=human_agent \
  .
```

## Docker Compose (full stack locally)

From repo root:

1. `cp backend/.env.example backend/.env` and fill all keys (including `DEEPGRAM_API_KEY`, `OPENAI_API_KEY`).
2. Export Supabase vars or use `--env-file` (see `docker-compose.yml` header).
3. `docker compose up --build`

Open http://localhost:3000 — voice uses **human_agent** → `ws://localhost:8000/api/voice/agent/ws/...` like local.

## AWS EC2 (current GitHub deploy)

The workflow deploys images built from these Dockerfiles. **Backend container must receive the same env as local** (not only `FRONTEND_URL`). On the EC2 host, run with a full env file, for example:

```bash
docker run -d --name backend --restart unless-stopped -p 8000:8000 \
  --env-file /opt/salesnest/backend.env \
  your-ecr-image:latest
```

Put `OPENAI_API_KEY`, `DEEPGRAM_API_KEY`, `SUPABASE_*`, `DIRECT_URL`, etc. in `backend.env` (same keys as `backend/.env`).

Optional GitHub variable **`NEXT_PUBLIC_VOICE_ENGINE`**: set to `openai_realtime` to use the legacy training WebSocket; unset or `human_agent` for the new stack.
