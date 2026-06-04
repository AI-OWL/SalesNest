# backend/ (legacy folder name)

The API was moved to **[`apps/api/`](../apps/api/README.md)**.

## Quick start

```bash
cd apps/api
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload --port 8000
```

Or from repo root: `npm run dev:backend`

If you still have `backend/.env`, copy it to `apps/api/.env`.

Full documentation: [`apps/api/README.md`](../apps/api/README.md) and root [`README.md`](../README.md).
