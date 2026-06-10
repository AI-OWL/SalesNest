# SalesNest API — Quick Start

FastAPI backend. Runs at **http://localhost:8000** · API docs at **http://localhost:8000/docs**

---

## 1. Prerequisites

- Python **3.11+**
- [uv](https://docs.astral.sh/uv/) (optional, recommended) or `pip`

---

## 2. Setup (one time)

```bash
cd apps/api
cp .env.example .env          # add your Supabase + OpenAI keys (never commit .env)
make install                  # uv or venv + pip
```

See [`docs/SECRETS.md`](../../docs/SECRETS.md) for how to manage keys locally and in GitHub Actions.

---

## 3. Run

```bash
make dev
```

Or from repo root (API + frontend together):

```bash
make dev
```

---

## Test the API

Import **`apps/api/postman/SalesNest.postman_collection.json`** into Postman (see `apps/api/postman/README.md`).

| What | URL |
|------|-----|
| Health | http://localhost:8000/health |
| Swagger UI | http://localhost:8000/docs |

---

## Common commands

```bash
make dev      # start server (reload)
make test     # pytest
make lint     # black + isort
```

---

## Need help?

- Env vars: see `.env.example`
- Postman import: see `postman/README.md`
- Full repo setup: [`../../README.md`](../../README.md)
