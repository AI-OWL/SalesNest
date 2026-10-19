# Debugging playbook — from "something is wrong" to "fixed", step by step

Written for your first months. Each section is a checklist you can follow without already knowing the answer.

Contents:

1. [The mindset: 6 steps for any bug](#1-the-mindset-6-steps-for-any-bug)
2. [Your toolkit](#2-your-toolkit)
3. [Follow the request: find which layer is broken](#3-follow-the-request-find-which-layer-is-broken)
4. [What each HTTP status code is telling you](#4-what-each-http-status-code-is-telling-you)
5. [Local problems: recipes](#5-local-problems-recipes)
6. [Stepping through Python code with a debugger](#6-stepping-through-python-code-with-a-debugger)
7. [Frontend debugging](#7-frontend-debugging)
8. [Database problems](#8-database-problems)
9. [AI / LLM problems](#9-ai--llm-problems)
10. [Slow pages and timeouts](#10-slow-pages-and-timeouts)
11. [CI failed / deploy failed](#11-ci-failed--deploy-failed)
12. [Production is down: incident runbook](#12-production-is-down-incident-runbook)
13. [How to ask for help](#13-how-to-ask-for-help)

---

## 1. The mindset: 6 steps for any bug

1. **Reproduce it.** Write down the exact steps, user role, page URL, and what you expected vs. what happened. If you can't reproduce it, collect evidence (screenshot, time, user email, correlation id) before touching code.
2. **Read the actual error.** The whole message, top to bottom. In Python tracebacks the **last line** is the error and the **lowest frame in our code** (`app/...`) is usually where to look.
3. **Find the layer.** Browser? Frontend code? Network/load balancer? API route? Service? Database? LLM provider? Section 3 shows how to answer this in two minutes.
4. **Form one guess and test it.** "I think the org id is missing." Add a log line or a breakpoint that proves or disproves exactly that. Change **one** thing at a time.
5. **Fix the cause, not the symptom.** A `try/except: pass` that hides the error is not a fix.
6. **Prove it and protect it.** Reproduce the original steps again. If the bug was in a rule (sorting, permission, parsing), add a test so it can't come back.

Keep a scratch note while debugging: what you tried and what you saw. It saves you from repeating yourself, and it's what you'll paste when you ask for help.

---

## 2. Your toolkit

| Tool | Use it for |
|---|---|
| **Browser DevTools → Network tab** | See every API call: URL, status, request headers (is `Authorization` there?), response body (the `detail` message), timing. Right-click → "Copy as cURL" to replay it. |
| **Browser DevTools → Console** | Frontend errors and our structured logs (`api.authFetch`, `voice.session`, …). |
| **API terminal** (`make dev-backend`) | Every request logs one `http.request` line with status + `duration_ms`. Tracebacks appear here. |
| **Swagger** http://localhost:8000/docs | Call any endpoint directly, bypassing the frontend. Click "Authorize" and paste a token. |
| **curl** | Same as Swagger, scriptable. |
| **Response headers** | `X-Correlation-ID` (find this request in logs) and `X-Response-Time` (how long the API took). |
| **psql / Supabase SQL editor** | Check what's actually in the database. |
| **Python debugger** | `breakpoint()` or Cursor/VS Code debugger (section 6). |
| **pytest** | `pytest path/to/test.py -x -vv --pdb` stops at the first failure and drops you into the debugger. |
| **GCP Console / gcloud** | Cloud logs, VM health, secrets (see [04 Part E](04_DATABASE_AND_GCP.md#part-e--handy-commands-need-gcloud--access)). |
| **GitHub Actions** | CI and deploy logs. |

**Getting a token for curl / Swagger:** log in on http://localhost:3000 → DevTools → Network → click any `/api/...` request → Request Headers → copy the value after `Authorization: Bearer `.

```bash
TOKEN='eyJ...'
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/auth/me | python -m json.tool
curl -i http://localhost:8000/health        # -i shows headers and status
```

---

## 3. Follow the request: find which layer is broken

Ask these questions in order. Stop at the first "no".

```text
① Does the browser send the request?
     DevTools → Network. No request at all → frontend bug (component didn't call it,
     query disabled with `enabled: false`, auth not ready, JS error in Console).

② Does it go to the right URL?
     Check host + path. Wrong host → NEXT_PUBLIC_API_URL. Wrong path → typo or the
     route prefix in apps/api/main.py differs from what the frontend calls.

③ Does it carry the token?
     Request headers → Authorization: Bearer ... Missing → user not logged in / store not
     initialized / skipAuth used by mistake.

④ What status came back?   (section 4)
     status 0 / "(failed)" / CORS error → the API is down, unreachable, or crashed before
     responding. Check the API terminal first.

⑤ Does the API log the request?
     Look for http.request with the same path. Not there → the request never reached
     this API process (wrong port, wrong service, load balancer, proxy).

⑥ Is there a traceback in the API log?
     Yes → read the last line and the lowest app/ frame. That's your bug.

⑦ Is the data in the DB what you expect?
     Run the same query in psql with the same org_id. Empty → data problem, not code.

⑧ Did an outside service fail? (OpenAI, Supabase Auth, LiveKit, HubSpot, GCS)
     Look for httpx / openai / timeout errors in logs. Check the provider's status page.

⑨ Response is 200 but the screen is wrong?
     Compare the JSON in Network → Response with what's on screen. JSON correct → frontend
     rendering/mapping bug. JSON wrong → API logic bug.
```

---

## 4. What each HTTP status code is telling you

| Status | Meaning here | First thing to check |
|---|---|---|
| **0 / (failed) / CORS error** | No usable response reached the browser | Is the API running? Did it crash (traceback)? Wrong URL/port? In cloud: is a deploy rolling? A CORS error in this app almost always means "the request failed", not "CORS is misconfigured" (CORS allows `*`). |
| **400** | Our code rejected the input, e.g. `"User has no organization"` | Read `detail`. Often the user's profile is missing `organization_id`. |
| **401** | Not logged in or token invalid/expired | Token present? Frontend and API pointing to the **same Supabase project**? `SUPABASE_JWT_SECRET` set correctly in the API? Local mode: `dev-token` only works with `DEBUG=True`. API log shows `[Auth] JWT decode failed: ...` with the reason. |
| **403** | Logged in but not allowed | User's role in `profiles.role`. Which `require_*()` the route uses (`app/features/auth/context.py`). |
| **404** | Route or record not found | Path matches the prefix in `main.py` + the route decorator? Trailing slash? Record exists **in this org**? In cloud: a Next `app/api/*` route that FastAPI doesn't serve (see [02 §5](02_FRONTEND.md#5-srcappapi--nextjs-server-routes-proxies)). |
| **405** | Wrong HTTP method | GET vs POST mismatch between frontend and route. |
| **409** | Conflict (duplicate, wrong state) | Read `detail`. |
| **413** | Upload too big | Limits in route (e.g. `_MAX_UPLOAD_BYTES`) or `ONBOARDING_RAG_MAX_UPLOAD_MB`. |
| **422** | Request body/params don't match the Pydantic schema | Response `detail` lists every bad field with `loc` (where) and `msg` (why). Compare with `schemas.py`. |
| **500** | Unhandled exception in the API | API log has a traceback tagged with the correlation id. Response body has `correlation_id`. |
| **502 / 503 / 504** | Load balancer or Next proxy couldn't get an answer from the API | Locally: API down or slow. Cloud: VMs unhealthy, deploy rolling, or request took longer than the LB timeout. |

---

## 5. Local problems: recipes

### 5.1 The API won't start

| You see | Do this |
|---|---|
| `ModuleNotFoundError: No module named 'X'` | Activate the venv / run via `make dev-backend`. Then `make -C apps/api install`. |
| `ModuleNotFoundError: hatch` or `training_hub` | Start from `apps/api` with `make dev` (sets `PYTHONPATH`). Scripts must call `ensure_app_paths()`. |
| `pydantic ... ValidationError` for Settings / `SUPABASE_JWT_SECRET must be set` | `apps/api/.env` missing or incomplete. With `DEBUG=False` and `DB_MODE=supabase` the JWT secret is required. |
| `[Database] ... looks like a template` | `DIRECT_URL` still has placeholder text. Get the real pooler URL. |
| `Address already in use` / port 8000 | `lsof -iTCP:8000 -sTCP:LISTEN` → `kill <PID>`. |
| Crash right after an import you added | Circular import. Move the import inside the function (this codebase does that a lot — see `get_auth_context`). |

Quick smoke test without the server:

```bash
cd apps/api && source venv/bin/activate   # or: uv run ...
python -c "from main import app; print('imports OK')"
python -c "from app.database import engine; from sqlalchemy import text; print(engine.connect().execute(text('select 1')).scalar())"
```

### 5.2 The frontend won't start or shows a blank page

| You see | Do this |
|---|---|
| `Supabase auth requires NEXT_PUBLIC_SUPABASE_URL...` | Fill `frontend/.env.local` or set `NEXT_PUBLIC_AUTH_MODE=local`. |
| `ChunkLoadError`, weird stale errors, styles missing | `npm run dev:clean`. |
| `Module not found: Can't resolve '@/...'` | Wrong path/alias; file renamed. |
| Builds in dev but `npm run build` fails | TypeScript error — read the file/line in the build output. |
| Blank page | Console tab — a runtime error in a component. React error overlay shows the component stack. |

### 5.3 Login works but every API call fails with 401

1. Network tab: is `Authorization: Bearer ...` present? If not, auth store isn't initialized → Console for `api.authFetch` logs like `request_blocked_no_token`.
2. Paste the token into https://jwt.io (it's a dev token; never paste prod tokens into websites). Check `iss` — it contains the Supabase project URL. Compare with `SUPABASE_URL` in `apps/api/.env`. Different project → that's the bug.
3. API log `[Auth] JWT decode failed: Signature verification failed` → wrong `SUPABASE_JWT_SECRET`. `Signature has expired` → clock skew or stale token; log out and back in.

### 5.4 Endpoint returns 500

1. Look at the API terminal. Find the traceback (search for the correlation id from the response body).
2. Read the last line (the exception) and walk **up** to the first frame inside `app/`.
3. Common causes in this codebase:
   - `AttributeError: 'NoneType' object has no attribute ...` → a DB lookup returned nothing (missing profile/org/record). Handle the empty case with a 404/400.
   - `sqlalchemy.exc.ProgrammingError: column ... does not exist` → migration not applied (section 8).
   - `psycopg2.OperationalError` → DB connection problem (section 8).
   - `openai.*Error` → LLM problem (section 9).
   - `DetachedInstanceError` → using an ORM object after its session closed (common in background tasks). Load what you need inside the `with get_db_session()` block, or pass ids instead of objects.
4. Reproduce with curl/Swagger, fix, re-run.

### 5.5 "My change isn't showing up"

- API: is `--reload` running? Did you edit a file **outside** `apps/api` (e.g. `apps/ai-orchestrator`)? Reload may not watch it — restart the server.
- Frontend: hard refresh (Cmd+Shift+R). React Query may be serving cached data — wait 30 s or refocus the tab, or invalidate the query.
- Env var change: restart the process. Frontend `NEXT_PUBLIC_*` needs a dev-server restart (and a rebuild in cloud).
- Cloud: did the deploy job actually finish? Check GitHub Actions. Are you looking at the right environment URL?

### 5.6 Everything hangs, including `/health`

The event loop is blocked: some `async def` route is doing a synchronous DB call, `requests.get`, `time.sleep`, file I/O, or heavy CPU. While it runs, **no other request can be served**.

- Find the last `http.request` lines before the freeze and the route that was in progress.
- Fix: make the route a plain `def`, or wrap the sync work with `await run_in_threadpool(fn)`, or use async clients (`httpx.AsyncClient`, `AsyncOpenAI`).
- In the cloud this is worse: health checks fail → the LB marks the VM unhealthy → MIG recreates it → users see 502s.

---

## 6. Stepping through Python code with a debugger

### Option A — `breakpoint()` (zero setup)

Put `breakpoint()` on the line you care about, trigger the request, and the API terminal turns into a `(Pdb)` prompt.

| pdb command | Does |
|---|---|
| `p var` / `pp var` | Print / pretty-print a variable |
| `n` | Next line |
| `s` | Step into a function |
| `c` | Continue |
| `l` | Show code around the current line |
| `w` | Show the call stack |
| `q` | Quit (kills the request) |

Remove `breakpoint()` before committing (CI won't catch it; reviewers will).

### Option B — Cursor / VS Code debugger (click to set breakpoints)

Create `.vscode/launch.json` (it's your local file; don't commit unless the team wants it):

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "API (uvicorn)",
      "type": "debugpy",
      "request": "launch",
      "module": "uvicorn",
      "args": ["main:app", "--port", "8000"],
      "cwd": "${workspaceFolder}/apps/api",
      "python": "${workspaceFolder}/apps/api/venv/bin/python",
      "env": { "PYTHONPATH": "${workspaceFolder}/apps/ai-orchestrator:${workspaceFolder}/apps/training-hub:${workspaceFolder}/apps/api" },
      "justMyCode": true
    },
    {
      "name": "pytest current file",
      "type": "debugpy",
      "request": "launch",
      "module": "pytest",
      "args": ["${file}", "-x", "-vv"],
      "cwd": "${workspaceFolder}/apps/api",
      "python": "${workspaceFolder}/apps/api/venv/bin/python"
    }
  ]
}
```

Stop `make dev-backend` first (port 8000). If you use `uv`, point `python` at `apps/api/.venv/bin/python`.

### Option C — Logging

```python
import logging
logger = logging.getLogger(__name__)
logger.info("pulse.summary org=%s rows=%d", org_id, len(rows))
```

Run with `LOG_LEVEL=DEBUG` for more detail. Keep useful log lines; remove noisy ones before committing. Never log tokens, passwords, API keys, or full transcripts.

---

## 7. Frontend debugging

1. **Console tab:** red errors first. Our logger prints namespaced lines (`api.authFetch`, etc.). Set `NEXT_PUBLIC_LOG_LEVEL=debug` in `.env.local` for more.
2. **Network tab:** filter by `api`. Click the request → Headers / Payload / Response / Timing.
3. **React DevTools** (browser extension): inspect component props and state; "Highlight updates" to spot re-render loops.
4. **Auth store state:** in Console, the Zustand store isn't global by default — add a temporary `console.log(useAuthStore.getState())` in a component, or check `initialized`, `session`, `profile`, `role`.
5. **React Query issues:**
   - Query never runs → its `enabled` condition is false (often waiting for auth or a user id).
   - Old data after a save → you didn't `invalidateQueries` with the matching key.
   - Fires too often → unstable `queryKey` (a new object each render) or missing `staleTime`.
6. **`debugger;`** statement in TS code pauses in DevTools Sources tab (same as a breakpoint).
7. **Hydration errors** ("Text content does not match server-rendered HTML") → you're reading `window`, `localStorage`, `Date.now()`, or random values during render. Move it into `useEffect`, or render that part client-only.

---

## 8. Database problems

| Error text | Meaning | Fix |
|---|---|---|
| `could not translate host name` / `Network is unreachable` | Using the direct `db.<ref>.supabase.co` host on an IPv4-only network | Use the **pooler** URL in `DIRECT_URL` |
| `password authentication failed` | Wrong password, or special characters not URL-encoded | Re-copy from Supabase; URL-encode `@ # / :` |
| `remaining connection slots are reserved` / `too many connections` / `MaxClientsInSessionMode` | Pool exhausted across all processes | Lower `DB_POOL_SIZE`/`DB_MAX_OVERFLOW`; use transaction pooler (6543); close stray psql sessions; look for leaked sessions (code that calls `SessionLocal()` without closing) |
| `QueuePool limit of size 5 overflow 5 reached, connection timed out` | This process has all 10 connections checked out | Long-running requests holding sessions, or sessions not closed. Check for a slow query or an LLM call made while holding a DB session open. |
| `SSL SYSCALL error: EOF detected` / `server closed the connection unexpectedly` | Pooler dropped an idle connection | Usually recovered by `pool_pre_ping`. If frequent, check Supabase status. |
| `column "x" does not exist` / `relation "y" does not exist` | Migration not applied to **this** database | Apply the SQL file from `apps/api/migrations/` |
| `type "vector" does not exist` | pgvector extension not enabled | `CREATE EXTENSION IF NOT EXISTS vector;` then the RAG migration |
| `duplicate key value violates unique constraint` | Inserting something that exists | Use upsert (`ON CONFLICT`) or check first |
| `InFailedSqlTransaction: current transaction is aborted` | An earlier statement in the same session failed and nobody rolled back | Find the **first** error in the log; add `db.rollback()` in that error path |
| Query returns nothing but data "is there" | Filtering by a different org; RLS; wrong database | Run the query in psql with the exact `org_id`; confirm which DB your `.env` points to |

Checking connection usage in Supabase (SQL editor):

```sql
select usename, application_name, state, count(*)
from pg_stat_activity
group by 1,2,3
order by 4 desc;
```

Finding a slow query:

```sql
explain analyze <your query>;   -- look for "Seq Scan" on big tables → missing index
```

---

## 9. AI / LLM problems

| Symptom | Check |
|---|---|
| `AuthenticationError` / 401 from OpenAI | Key in `apps/api/.env` (local) or Secret Manager (cloud, then roll VMs) |
| `RateLimitError` / 429 | Usage limits on the provider dashboard; too many parallel calls; add backoff |
| `APITimeoutError` | Provider slow; prompt too long; check timeouts in the client |
| Output "succeeds" but nothing appears | A guardrail rejected it. Search logs for `GuardrailFailure`, fact-judge scores. Try locally with `FACT_CHECK_ENABLED=false` **only** to confirm that's the cause. |
| Output is wrong / hallucinated | Print the **rendered prompt** and the **inputs** you loaded. 90% of the time the grounding data was empty or wrong, not the model. |
| `jinja2.exceptions.TemplateNotFound` | Path relative to `apps/api/app/prompts/`; typo |
| `UndefinedError` in a template | A variable the template uses wasn't passed in the dict |
| JSON parse errors on model output | Use structured/JSON response format; validate with the Pydantic shape; retry once |
| RAG autofill empty | `GET /api/onboarding/rag/status/{job_id}`; rows in `onboarding_rag_chunks` for the session; embedding errors; Docling timeout |
| Voice bot problems | [`../VOICE_AGENT_ARCHITECTURE.md` §11](../VOICE_AGENT_ARCHITECTURE.md#11-when-something-goes-wrong) — worker logs + LiveKit dashboard |

Provider status pages: status.openai.com, status.supabase.com, status.livekit.io, status.deepgram.com.

---

## 10. Slow pages and timeouts

1. **Measure where the time goes.** Network tab → the slow request → Timing. Compare with its `X-Response-Time` header.
   - Big gap between browser time and `X-Response-Time` → network / LB / cold VM.
   - `X-Response-Time` itself large → API work. Continue.
2. **API log** `http.request ... duration_ms=` confirms it. Add temporary timing logs around suspected sections:
   ```python
   import time; t = time.perf_counter()
   ...
   logger.info("timing step=load_rows ms=%.1f", (time.perf_counter() - t) * 1000)
   ```
3. **Usual causes** (in order of how often they happen here):
   - **N+1 queries** — a query inside a loop. Fetch all ids at once (`WHERE id = ANY(:ids)`).
   - **Unbounded query** — no `LIMIT`/date window on a growing table.
   - **LLM call in the request path** — move to a background job or cache by explicit inputs.
   - **Event loop blocked** (section 5.6) — everything gets slow at once.
   - **Pool exhaustion** — requests wait for a free DB connection (`QueuePool limit` errors).
   - **Missing index** — `EXPLAIN ANALYZE` shows a sequential scan.
4. **Frontend slowness without a slow request** → React re-render loops, big lists without virtualization, heavy computations in render without `useMemo`. Use React DevTools Profiler.

Timeouts that exist on purpose: `authFetch` 45 s, Next proxy 30 s, OpenAI client read 120 s, LB backend timeout (Terraform `backend_service_timeouts`). A request that legitimately takes longer should become a background job with a status endpoint (like RAG ingest).

---

## 11. CI failed / deploy failed

Open the PR → "Checks" → click the red job → read the **first** error, not the last.

| Job | Usual cause | Fix locally |
|---|---|---|
| Frontend Lint | ESLint warning (zero allowed) | `cd frontend && npm run lint:fix` |
| Frontend Build | TypeScript error, missing import | `cd frontend && npm run build` |
| Backend Lint | Not formatted | `make -C apps/api lint` (black + isort) or `make fix` |
| Backend Test | Failing test, or a test hit a real network/DB | `make -C apps/api test`; tests must mock external calls |
| Backend Test → "Verify app imports" | Import-time error (circular import, missing env default) | `python -c "from main import app"` |
| Docker Backend/Frontend/Voice | New system dependency, file not copied, disk | Read the failing Dockerfile step; build locally with the same command from `pr-checks.yml` |
| Terraform Validate | Syntax / missing variable | `terraform init -backend=false && terraform validate` in that folder |

`make prepush` from repo root runs the auto-fixers plus the same checks. Run it before every push.

**Deploy job failed** (on `main`):

- Auth step fails → OIDC/repo variables (`GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_DEPLOY_SERVICE_ACCOUNT`). Escalate.
- Push fails → Artifact Registry permissions or quota. Escalate.
- Rolling replace times out / smoke test fails → new VMs aren't becoming healthy. Go to section 12, step 4 — read the new VM's startup log and container logs. Most often: a missing secret (`fail_on_missing_secret` stops the boot), the app crashing on startup with a new required env var, or a migration not applied.

---

## 12. Production is down: incident runbook

Stay calm and go in order. Write timestamps of what you see and do in the team channel as you go.

### Step 1 — Confirm and scope (2 minutes)

```bash
curl -s -o /dev/null -w "%{http_code} %{time_total}s\n" https://<domain>/                 # frontend
curl -s -o /dev/null -w "%{http_code} %{time_total}s\n" https://<domain>/api/v1/health    # API
```

- Both fail → load balancer, DNS, certificate, or everything is down.
- Only API fails → backend MIG / DB / secrets.
- Both fine but a feature is broken → it's a bug, not an outage. Go to section 3.
- Voice only → voice-agent MIG or LiveKit.

### Step 2 — Did something just change?

- GitHub → Actions: was there a deploy to `main` in the last hour? A secrets sync? A Terraform apply?
- If yes and the timing matches, **roll back first, investigate second**: re-run "Deploy (GCP)" on the last good commit, or revert the commit on `main`.

### Step 3 — Look at the VM group health

GCP Console → Compute Engine → Instance groups → `salesnest-dev-backend` (or frontend / voice-agent), or:

```bash
gcloud compute instance-groups managed list-instances salesnest-dev-backend --region us-east4
```

- VMs constantly being recreated → app crashes on boot or fails health checks.
- VMs `RUNNING` but LB says unhealthy → app is up but `/health` is slow or blocked (event loop), or firewall/port.
- No VMs / quota errors → zone capacity; set `zones` in Terraform to skip exhausted zones.

### Step 4 — Read the logs on a VM

```bash
gcloud compute ssh <instance-name> --zone <zone>
sudo cat /var/log/salesnest-startup.log | tail -50   # did secrets load? did docker pull work?
sudo docker ps -a                                    # is the container running or restarting?
sudo docker logs --tail 300 salesnest-dev-backend    # the app's own errors
curl -s localhost:8000/health                        # does the app answer from inside the VM?
free -m; df -h                                       # out of memory? out of disk?
```

What the startup log tells you:

| Log line | Meaning |
|---|---|
| `secret env X: unavailable after 3 attempts` | Secret missing/empty in Secret Manager → run "GCP load secrets", then roll |
| `docker pull failed after 5 attempts` | Image tag missing or registry auth problem |
| `value is multi-line` | A secret contains newlines → fix the value |
| Container keeps restarting | App crashes at import/startup → `docker logs` shows the traceback |

Also check Cloud Console → Logging → Logs Explorer, and search by correlation id when a user gives you one.

### Step 5 — Check dependencies

- **Supabase** dashboard: database health, connection count, Auth status; status.supabase.com. Connection exhaustion looks like every request failing with pool/timeout errors.
- **OpenAI / LiveKit / Deepgram** status pages if only AI or voice features fail.
- **Secrets** recently rotated? VMs only read them at boot → roll the MIG.

### Step 6 — Mitigate

Pick the cheapest action that restores service:

- Roll back to the last good image.
- Roll the MIG to restart all VMs (clears stuck processes, re-reads secrets).
- Temporarily scale up (more replicas / bigger machine type) if it's load.
- Disable the broken feature via its setting (e.g. `PULSE_SCHEDULER_ENABLED=false`) if one feature is taking the whole API down.

### Step 7 — After it's fixed

Write a short note: what users saw, start/end time, root cause, what fixed it, and one change that prevents it next time (a test, a health check, an alert, a doc line). Add the lesson to this playbook.

---

## 13. How to ask for help

You'll get a useful answer in one reply if your message has:

```text
What I'm trying to do:   <feature / ticket>
What happens:            <exact error text or screenshot>
Where:                   local / dev cloud; URL; user role; time (with timezone)
Correlation id:          <from response body or X-Correlation-ID header>
What I already checked:  <list from your scratch notes>
My current guess:        <one sentence>
```

Ask after ~30–45 minutes of being stuck with no new evidence. Asking early with this template is a skill, not a weakness.
