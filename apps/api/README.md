# API (FastAPI)

The SalesNest **backend API** — authentication, Hatch, training sessions, CRM, voice WebSockets, and admin features.

| | |
|---|---|
| **Stack** | Python 3.11+, FastAPI, SQLAlchemy, Supabase Postgres |
| **Entry** | `main.py` |
| **Local URL** | http://localhost:8000 |
| **OpenAPI** | http://localhost:8000/docs |

The old `backend/` folder is only a redirect — all code lives here.

---

## Prerequisites

- Python **3.11+**
- `pip` and `venv`
- Supabase project (or compatible Postgres URL)
- API keys: OpenAI (required for voice/AI), others per feature — see `.env.example`

---

## First-time setup

```bash
cd apps/api

python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate

pip install -r requirements.txt

cp .env.example .env
# Edit .env — DATABASE_URL/DIRECT_URL, SUPABASE_*, OPENAI_API_KEY, etc.
```

From repo root you can also run:

```bash
npm run install:backend
```

---

## Run locally

### Standard

```bash
source venv/bin/activate
uvicorn main:app --reload --port 8000
```

### Using Make (same command, shorter)

```bash
make run-dev
```

`make` reads the `Makefile` in this folder — it activates `venv` and starts uvicorn. You must already have `venv` and dependencies installed.

### From repo root

```bash
npm run dev:backend
```

---

## Connect to the frontend

The Next.js app expects:

```env
# frontend/.env.local
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

CORS allows `http://localhost:3000` and `3001` by default (see `main.py`).

**Full stack from root:**

```bash
npm run dev
```

---

## Project layout

```text
apps/api/
  main.py              # FastAPI app, router registration
  app/
    features/          # auth, training, hatch, crm, company_dna, …
    models/            # SQLAlchemy models
    services/          # Shared services
  voice/               # Voice agent pipeline
  training_hub/        # Training hub routes
  tests/               # pytest
  migrations/          # SQL migrations (apply to Supabase manually)
  scripts/             # One-off utilities
  Dockerfile           # Production image (CI/CD)
  requirements.txt
  .env.example
```

---

## Database migrations

SQL files are in `migrations/`. Apply with `psql` or the Supabase SQL editor. There is no automatic migrate-on-start — coordinate with your team before running new scripts on shared environments.

---

## Tests and formatting

```bash
source venv/bin/activate

pytest
# or exclude slow/manual tests:
pytest --ignore=tests/test_enrichment.py

black --check .
isort --check-only .
```

From repo root:

```bash
npm run test:api
```

---

## Docker (matches CI)

```bash
docker build -t salesnest-api:local .
docker run -p 8000:8000 --env-file .env salesnest-api:local
```

---

## Health check

```bash
curl http://localhost:8000/health
```

If the database is misconfigured, health may report degraded — check `DIRECT_URL` in `.env`.

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `No module named 'app'` | Run from `apps/api` with venv active; cwd must be this folder |
| DB connection errors | Use Supabase **pooler** URL; see comments in `.env.example` |
| Import errors after pull | `pip install -r requirements.txt` again |
| Port 8000 in use | `lsof -i :8000` and stop other process |

More: root [`README.md`](../../README.md).
