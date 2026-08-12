# Local setup

Run SalesNest on your laptop: **Next.js on :3000** and **FastAPI on :8000**.

## Prerequisites

| Tool | Version |
|------|---------|
| Node.js | 20.x LTS |
| npm | 9+ |
| Python | 3.11+ (3.9 works if the existing `apps/api/venv` is already installed) |
| make | any recent |

You also need:

- `apps/api/.env` — copy from `apps/api/.env.example` and fill secrets
- `frontend/.env.local` — copy from `frontend/.env.local.example`

Never commit those files. See [`SECRETS.md`](SECRETS.md).

## First time

From the **repository root**:

```bash
make setup
cp apps/api/.env.example apps/api/.env
cp frontend/.env.local.example frontend/.env.local
```

Minimum frontend `.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_AUTH_MODE=supabase
```

Minimum API `.env` (plus your real keys):

```env
DEBUG=True
FRONTEND_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:8000
DB_MODE=supabase
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_JWT_SECRET=...
DIRECT_URL=postgresql://...
OPENAI_API_KEY=sk-...
```

Leave `COURSE_VIDEO_S3_BUCKET` and `COURSE_VIDEO_SQS_QUEUE_URL` **empty** locally so course videos stay on disk and jobs run in-process.

## Start the servers

From the repo root:

```bash
make dev
```

Or separately (two terminals):

```bash
# Terminal 1 — API
make dev-backend
# http://localhost:8000  ·  docs http://localhost:8000/docs

# Terminal 2 — frontend
make dev-frontend
# http://localhost:3000
```

Equivalent without make:

```bash
# API
cd apps/api
source venv/bin/activate
export PYTHONPATH="../ai-orchestrator:../training-hub:$(pwd)"
uvicorn main:app --reload --host 0.0.0.0 --port 8000

# Frontend
cd frontend
npm run dev
```

## What to open

| URL | What |
|-----|------|
| http://localhost:3000 | App + landing page |
| http://localhost:3000/#cta | Last section — voice orb + Book a demo |
| http://localhost:8000/health | API health |
| http://localhost:8000/docs | Swagger |
| http://localhost:8000/api/public/landing/ae-intro | AE intro MP3 (Kokoro, OpenAI fallback) |

## Landing page voice orb

The last section (`CtaBlock`) plays an account-executive intro through `/api/landing/ae-intro`.

1. Frontend proxies to `GET /api/public/landing/ae-intro` on the API.
2. The API prefers **Kokoro** (`COURSE_VIDEO_KOKORO_URL` in `apps/api/.env`).
3. If Kokoro is unreachable from your laptop (typical — it lives in AWS VPC), the API falls back to **OpenAI TTS** (`OPENAI_API_KEY`).

You do **not** need Kokoro running locally to hear the intro.

## Daily loop

```bash
git pull
make dev          # both servers
# or
make dev-frontend
make dev-backend
```

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Port 3000 or 8000 in use | `lsof -iTCP:3000 -sTCP:LISTEN` / `:8000`, then stop that process |
| Frontend cannot reach API | `NEXT_PUBLIC_API_URL=http://localhost:8000` in `frontend/.env.local`, API running |
| API import / training-hub errors | Start via `make dev-backend` so `PYTHONPATH` includes `apps/training-hub` |
| Orb play fails | API must be up; check `OPENAI_API_KEY` if Kokoro is not reachable |
| Auth / DB errors | Fill Supabase keys in both `.env` files; `DIRECT_URL` must be the pooler URL |
| Stale Next.js | `cd frontend && npm run dev:clean` |

## Related docs

- Root overview: [`README.md`](../README.md)
- Frontend: [`frontend/README.md`](../frontend/README.md)
- API: [`apps/api/README.md`](../apps/api/README.md)
- Secrets: [`SECRETS.md`](SECRETS.md)
