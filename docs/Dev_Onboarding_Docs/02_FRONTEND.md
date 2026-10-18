# Frontend guide — `frontend/` (Next.js 14)

The frontend shows data and collects input. Business rules, permissions, and AI calls belong in the API. If you find yourself computing something important in a component, check whether the API should return it.

Tech: **Next.js 14 (App Router), React 18, TypeScript, Tailwind, Radix/shadcn UI, TanStack React Query, Zustand, Supabase JS (auth), livekit-client (voice), framer-motion/gsap (animation)**.

---

## 1. Folder tour

```text
frontend/
├── next.config.js        Redirects for old URLs, image domains, NEXT_PUBLIC_* passthrough
├── Dockerfile            Production image (output: 'standalone')
├── .env.local            Your local env (never commit). Copy from .env.local.example
└── src/
    ├── app/              ROUTES ONLY. Folder path = URL path.
    │   ├── layout.tsx         Root layout: fonts, <Providers>, toploader
    │   ├── page.tsx           Landing page "/"
    │   ├── (shell)/           Logged-in area (route group — "(shell)" is NOT in the URL)
    │   │   ├── layout.tsx         Wraps every page in <ProtectedRoute> + <AppShell> (sidebar)
    │   │   └── (workspace)/       owner/, library/, hatch/, companydna/, team/, analytics/, …
    │   ├── auth/              Login, signup, callback, password change
    │   ├── onboarding/        First-run onboarding wizard
    │   ├── api/               Next.js server routes (mostly thin proxies to FastAPI)
    │   └── pricing/, help/, lp/, invite/, …   Public pages
    ├── features/         ★ Product areas: components + api.ts + model.ts per domain
    ├── components/       Shared UI: layout/ (AppShell, sidebar), ui/ (buttons, dialogs), auth/, …
    ├── lib/              Non-React helpers
    │   ├── api/authFetch.ts   ★ The ONE way to call the backend
    │   ├── auth/              Roles, auth mode, useAuthRole
    │   ├── supabase/          Supabase client (browser + server)
    │   ├── server/proxyToBackend.ts   Used by app/api/* proxy routes
    │   ├── reactQuery/        Cache timing defaults
    │   ├── wording/           Role-aware copy and KPI math shared across screens
    │   └── logging/           Structured browser logger
    ├── store/            Zustand stores (authStore.ts is the important one)
    ├── hooks/            Shared hooks (usePermissions, useSubscription, …)
    ├── providers/        Providers.tsx — React Query, theme, global hosts
    ├── types/            Shared TS types
    └── middleware.ts     Edge middleware (only redirects /company-dna → /companydna)
```

---

## 2. How a page is put together

```text
URL /hatch/admin/course
   │
   ▼
src/app/(shell)/(workspace)/hatch/admin/course/page.tsx     ← thin: compose a feature
   │       wrapped by src/app/(shell)/layout.tsx            ← ProtectedRoute + AppShell
   ▼
src/features/hatch-admin/components/...                    ← the actual screen
   │
   ├── useQuery({ queryKey, queryFn })                     ← React Query caches server data
   │        └── features/hatch-admin/api.ts → api.get('/api/hatch/admin/...')
   │                 └── lib/api/authFetch.ts              ← adds JWT, retries, errors
   └── Zustand store (only for UI/session state, not server data)
```

Rules of thumb (from [`../ENGINEERING.md`](../ENGINEERING.md)):

- **`page.tsx` stays short.** It reads route params, maybe checks role, and renders a feature component.
- **Server data lives in React Query**, not in Zustand. Don't copy a fetched list into a store.
- **Role comes from `useAuthRole()`** (`lib/auth/useAuthRole.ts`) — it returns `null` until auth + profile are loaded. Don't render role-specific navigation while it's `null`.
- **Text that changes by role** goes in `lib/wording/`.
- Import with aliases (`@/features/...`, `@/lib/...`), not long `../../..` paths.

---

## 3. Auth in the browser

```text
Login form ──► Supabase Auth (email/password, OAuth, phone via Firebase)
                    │ returns session { access_token (JWT), refresh_token }
                    ▼
store/authStore.ts
   initialize()       → reads Supabase session, subscribes to onAuthStateChange
   fetchProfile()     → GET /api/auth/me?fields=session on FastAPI → profile + role
   getToken() / forceRefreshToken()
                    ▼
components/auth/ProtectedRoute.tsx
   loading → spinner; unauthenticated → redirect to /auth/...;
   also forces password change, onboarding, Company Information review when needed
```

- **Local mode:** `NEXT_PUBLIC_AUTH_MODE=local` → fake user `dev@localhost`, bearer token `dev-token`. The API accepts `dev-token` only when `DEBUG=True`. Useful for UI work without Supabase.
- **Supabase mode** (normal): needs `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`. The JWT is signed by Supabase; the API verifies it with `SUPABASE_JWT_SECRET`. **Frontend and API must point at the same Supabase project**, or every call returns 401.
- The frontend **hides** things by role, but the API **enforces** them. Never rely on hiding.

---

## 4. Calling the backend — `authFetch`

Always use `api.get/post/put/patch/delete` or `authFetch` from `@/lib/api/authFetch`. It:

1. Gets a valid JWT (waits for auth to initialize; refreshes if expiring in < 60 s).
2. Adds `Authorization: Bearer ...`, and `X-SalesNest-Unit-Id` when an Owner has picked a location.
3. Sends to `NEXT_PUBLIC_API_URL + path` (a few paths go same-origin through Next proxies — see §5).
4. Times out after 45 s.
5. Retries GET/HEAD up to twice on 502/503/504 (load balancer hiccups during deploys).
6. On 401: refreshes the token and retries once; if still 401, signs the user out.
7. **Never throws.** Returns `{ data, error, status }`. `status: 0` means network error / timeout / CORS.

Feature API files usually unwrap that into a throw so React Query can show errors:

```ts
// frontend/src/features/pulse/api.ts
async function unwrap<T>(pending: Promise<AuthFetchResult<T>>): Promise<T> {
  const result = await pending
  if (result.error || result.data == null) throw new Error(result.error || 'The floor did not answer.')
  return result.data
}
export function industryPulse() {
  return unwrap(api.get<PulseList>('/api/pulse/industry'))
}
```

And a component uses it with React Query:

```tsx
const { data, isLoading, error } = useQuery({
  queryKey: ['pulse', 'industry'],
  queryFn: industryPulse,
  enabled: authReady,          // don't fire before auth is ready
  staleTime: queryStale.liveList,
})
```

Defaults (`lib/reactQuery/queryDefaults.ts`): `staleTime` 30 s, `retry: 1`, refetch on window focus, no refetch on mount if cached.

After a mutation, invalidate the related query so the screen refreshes:

```ts
const qc = useQueryClient()
await api.post('/api/...', body)
qc.invalidateQueries({ queryKey: ['pulse'] })
```

Streaming endpoints (research progress, etc.) use `authSSE(...)` in the same file.

---

## 5. `src/app/api/*` — Next.js server routes (proxies)

Some browser calls go to the **Next.js server** first, which forwards them to FastAPI using `lib/server/proxyToBackend.ts` (`proxyBackendAuthRequest`). Reasons: same-origin cookies, avoiding CORS on public pages, or the landing page voice demo.

```ts
// src/app/api/hatch/learn/blocks/[blockId]/complete/route.ts
export async function POST(req: NextRequest, ctx: Ctx) {
  const blockId = await getBlockId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/learn/blocks/${blockId}/complete`)
}
```

**Important cloud gotcha:** the GCP load balancer sends **every** `/api/*` URL to FastAPI. These Next proxy routes are therefore reached **only locally**. In the cloud the same path hits FastAPI directly. That's why the API mounts some routes at the same paths the proxies use (e.g. landing routes, library-course path rewrites). If you add a Next `app/api/...` route, make sure FastAPI also serves that path, or it will 404 in the cloud while working on your laptop.

The proxy returns `502 "Upstream request failed"` or `504 "Upstream request timed out"` when FastAPI is unreachable.

---

## 6. Environment variables

| Variable | Used for |
|---|---|
| `NEXT_PUBLIC_API_URL` | FastAPI base URL (`http://localhost:8000` locally) |
| `NEXT_PUBLIC_WS_URL` | WebSocket base (wss version of API URL) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase auth |
| `NEXT_PUBLIC_AUTH_MODE` | `supabase` (default) or `local` |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL` | Absolute links, OAuth redirects |
| `NEXT_PUBLIC_FIREBASE_*` | Phone OTP |
| `NEXT_PUBLIC_LOG_LEVEL`, `NEXT_PUBLIC_LOG_JSON` | Browser logger verbosity |
| `API_URL` (server-only) | Proxy target for `app/api/*` routes, if different from public URL |

**`NEXT_PUBLIC_*` values are baked in at build time.** In the cloud they come from Docker `--build-arg`s in `.github/workflows/pr-checks.yml` / `deploy-gcp.yml`, read from GitHub repository variables/secrets. Changing one means **rebuilding and redeploying** the frontend — restarting the VM does nothing. Locally, restart `npm run dev` after editing `.env.local`.

---

## 7. Voice calls in the browser

- `features/voice/useLiveKitVoiceCall.ts` + `features/voice/livekit/` handle the call.
- Flow: ask API for a LiveKit token (`POST /api/voice/livekit/sessions/{id}/token`) → connect to LiveKit Cloud with `livekit-client` → publish mic → the voice-agent worker joins the same room and speaks as the prospect.
- `store/voiceSessionStore.ts` keeps call UI state.
- Recording: the browser mixes mic + bot audio and uploads after hang-up (`features/voice/livekit/callRecorder.ts`).
- Full detail: [`../VOICE_AGENT_ARCHITECTURE.md`](../VOICE_AGENT_ARCHITECTURE.md) and [03_AI_RAG_VOICE.md](03_AI_RAG_VOICE.md).

---

## 8. Running, linting, building

```bash
cd frontend
npm install
npm run dev         # http://localhost:3000
npm run dev:clean   # wipes .next first — fixes most "weird stale" dev errors
npm run lint        # ESLint, zero warnings allowed (CI enforces)
npm run lint:fix
npm run build       # production build — catches type errors that dev mode ignores
npx tsx src/features/pulse/model.test.ts   # pure-function tests run with tsx
```

**Always run `npm run build` before pushing a big change.** `next dev` is lenient about TypeScript errors; CI's build is not.

---

## 9. Recipe: add a new screen that shows API data

1. **Route:** create `src/app/(shell)/(workspace)/my-thing/page.tsx` — it's automatically protected and gets the sidebar.
   ```tsx
   'use client'
   import { MyThingScreen } from '@/features/my-thing/components/MyThingScreen'
   export default function Page() { return <MyThingScreen /> }
   ```
2. **API client:** `src/features/my-thing/api.ts` with typed functions calling `api.get('/api/...')`.
3. **Screen:** `src/features/my-thing/components/MyThingScreen.tsx` with `useQuery`. Handle three states explicitly: loading, error, empty. Empty data is a real state ("not enough data yet"), not zero.
4. **Pure logic** (sorting, labels): `src/features/my-thing/model.ts` + `model.test.ts`.
5. **Navigation:** add the link in `src/components/layout/Sidebar.tsx` (prefetching lives in `src/lib/nav/prefetchMainNav.ts`), gated by `useAuthRole()`.
6. If the route should show the enterprise frame, add its prefix to `pathUsesEnterpriseFrame` in `src/app/(shell)/layout.tsx`.
7. `npm run lint && npm run build`.

---

## 10. Gotchas

- **"Works locally, 404 in cloud"** → you added a Next `app/api/*` route; the load balancer sends `/api/*` to FastAPI. See §5.
- **"Env change did nothing in cloud"** → `NEXT_PUBLIC_*` is build-time. Rebuild.
- **Role flicker / wrong menu for a second** → you used `store.role` directly; it defaults to `salesrep` before the profile loads. Use `useAuthRole()`.
- **Infinite skeleton** → API down or slow; `authFetch` gives up after 45 s. Check the Network tab.
- **ChunkLoadError in dev** → `npm run dev:clean`.
- **Old URLs** (`/practice-desk`, `/leads`, `/company-dna`) are redirected in `next.config.js` / `middleware.ts` — don't build new pages at those paths.
