# Frontend (Next.js)

The SalesNest **web application** — what reps and admins use in the browser.

| | |
|---|---|
| **Stack** | Next.js 14 (App Router), TypeScript, Tailwind CSS, Supabase Auth |
| **Default URL** | http://localhost:3000 |
| **Talks to** | API at `NEXT_PUBLIC_API_URL` (default http://localhost:8000) |

---

## Prerequisites

- Node.js **20.x**
- npm **9+**
- API running locally — see [`apps/api/README.md`](../apps/api/README.md)

Install dependencies (from this folder):

```bash
npm install
```

Or from repo root: `npm run install:all` (installs root + frontend).

---

## Environment variables

Copy the example file and edit:

```bash
cp .env.local.example .env.local
```

### Recommended (Supabase auth)

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Local auth only (no Supabase)

Useful for UI work without full backend auth:

```env
NEXT_PUBLIC_AUTH_MODE=local
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

---

## Run locally

From this folder:

```bash
npm run dev
```

Or from repo root:

```bash
npm run dev:frontend
```

Open http://localhost:3000.

### Clean dev (clear Next cache)

```bash
npm run dev:clean
```

---

## Shared types (`@salesnest/ts-types`)

Types shared with the API contract live in the monorepo package:

```text
packages/ts-types/   →  npm name: @salesnest/ts-types
```

**Import in new code:**

```typescript
import type { AdminAlertWire } from '@salesnest/ts-types'
```

**Re-export** (optional): `src/types/shared.ts` re-exports the package for convenience.

If you see `Module not found: @salesnest/ts-types`, run `npm install` inside `frontend/` (refreshes the `file:../packages/ts-types` link).

---

## Project structure

```text
frontend/
  src/
    app/           # Routes (App Router)
    features/      # Feature modules (training, hatch, crm, …)
    components/    # Shared UI
    lib/           # API client, Supabase, utilities
    store/         # Zustand state
    types/         # App-specific types + shared re-exports
  public/
  .env.local       # Your secrets (not committed)
```

---

## Production build

```bash
npm run build
npm run start
```

CI uses the same `npm run build` with placeholder `NEXT_PUBLIC_*` env vars.

---

## Lint

```bash
npm run lint
```

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| API calls fail / CORS | Ensure API is up; `NEXT_PUBLIC_API_URL` must match API port |
| Chunk load timeout in dev | Try `npm run dev:clean` |
| Types package missing | `cd .. && npm install` |
| WebSocket errors | Set `NEXT_PUBLIC_WS_URL=ws://localhost:8000` |

More: root [`README.md`](../README.md).
