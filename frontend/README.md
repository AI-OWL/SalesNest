# SalesNest Frontend — Quick Start

Next.js app. Runs at **http://localhost:3000**

---

## 1. Prerequisites

- Node.js **20.x**
- API running at http://localhost:8000 — see [`apps/api/README.md`](../apps/api/README.md)

---

## 2. Setup (one time)

```bash
cd frontend
npm install
cp .env.local.example .env.local    # add your keys (never commit .env.local)
```

See [`docs/SECRETS.md`](../docs/SECRETS.md).

Minimum `.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

Voice training uses **LiveKit** (token from API) — `NEXT_PUBLIC_WS_URL` is not used.

---

## 3. Run

```bash
npm run dev
```

Or from repo root (API + frontend together):

```bash
make dev
```

Open http://localhost:3000

---

## Common commands

```bash
npm run dev          # dev server
npm run build        # production build
npm run lint         # ESLint
npm run dev:clean    # clear .next cache, then dev
```

---

## Local auth (no Supabase)

For UI-only work:

```env
NEXT_PUBLIC_AUTH_MODE=local
NEXT_PUBLIC_API_URL=http://localhost:8000
```
