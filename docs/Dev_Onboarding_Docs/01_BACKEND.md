# Backend guide — `apps/api` (FastAPI)

The API is where **all business logic** lives: auth checks, database reads/writes, LLM calls, integrations, scoring, and background jobs. The frontend should only display what the API returns.

Tech: **Python 3.11, FastAPI, SQLAlchemy (sync), Pydantic v2, structlog, uvicorn**.

---

## 1. Folder tour (what each folder is for, in simple words)

```text
apps/api/
├── main.py                 The front door. Builds the FastAPI app, adds middleware,
│                           and mounts every feature router with its URL prefix.
├── Makefile                make install | make dev | make test | make lint
├── requirements.txt        Python dependencies
├── Dockerfile              Production image (also copies training-hub + ai-orchestrator)
├── migrations/  sql/       Raw SQL migration files. Applied by hand (psql / Supabase SQL editor)
├── tests/                  pytest; tests/features/<domain>/ mirrors app/features/<domain>/
└── app/
    ├── core/               Shared foundation
    │   ├── config.py           Every env var as a typed setting (Settings class)
    │   ├── database.py         DB engine, SessionLocal, get_db(), get_db_session()
    │   ├── db_config_check.py  Detects placeholder DB URLs and logs a hint
    │   ├── logging_config.py   structlog + stdlib logging setup
    │   ├── security.py         Fernet encrypt/decrypt for stored OAuth tokens
    │   └── http_helpers.py     Error body format + correlation id helpers
    ├── config.py, database.py  Thin re-exports of core/ (both import styles exist)
    ├── bootstrap_paths.py  Puts apps/training-hub and apps/ai-orchestrator on sys.path
    ├── middleware/         request_tracing.py (correlation id + timing), path rewrites
    ├── enterprise/         tenant.py (org isolation for DB + vectors), redaction, safety proxy
    ├── models/             SQLAlchemy table classes (one file per table group)
    ├── features/           ★ Product areas. 50+ folders. This is where you work most.
    ├── services/           Shared helpers used by many features (email, notifications, tokens)
    ├── prompts/            Jinja prompt templates + loader + registry
    ├── ai/                 Older shared AI helpers (OpenAI provider, transcript analyzer…)
    ├── ai_harness/         Approval gates, grounding, confidence for AI writes
    ├── llm_guardrails/     Shape checks + LLM-as-judge for AI output before it ships
    ├── voice/              Voice persona, emotion, prompts, LiveKit token routes
    ├── workspace/          Slack/Gmail/Drive connectors + ingestion contracts
    ├── call_capture/       Live meeting / phone call capture helpers
    ├── lib/, utils/        Small helpers
```

### Feature folders you will see most often

| Folder | URL prefix (from `main.py`) | What it does |
|---|---|---|
| `auth/` | `/api/auth` | Sign in/up via Supabase, `GET /me`, roles, permissions, dev login |
| `user/` | `/api/user` | Profile, location, industry |
| `training/` | `/api/training` | Practice-call sessions, transcripts, recordings |
| `scoring/`, `feedback/` | `/api/scoring` | Grading calls, report cards |
| `playground/`, `personas/` | `/api/playground`, `/api/personas` | Scenarios + AI prospect personas |
| `hatch_*` | `/api/hatch/...` | Courses, lessons, quizzes, placement, leaderboard, admin |
| `company_dna/`, `onboarding_rag/` | `/api/company-dna`, `/api/company-information`, `/api/onboarding/rag` | Company Information + RAG autofill |
| `owner_portfolio/` | `/api/owner` | Multi-location owner dashboards (the **reference** feature for good structure) |
| `analytics/`, `heatmap/`, `admin_dashboard/` | `/api/analytics`, … | Manager/admin analytics |
| `pulse/` | `/api/pulse` | Industry/store news cards + scheduler |
| `crm/`, `workspace/` | `/api/crm`, `/api/workspace` | HubSpot/Salesforce, Google/Slack/Microsoft OAuth |
| `billing/` | `/api/billing`, `/api/v1` | Stripe |
| `platform_ops/` | `/api/v1` | Internal ops console + `/api/v1/health` |
| `health/` | `/api/health` | Health endpoints |
| voice (`app/voice/livekit/routes.py`) | `/api/voice/livekit/...` | Mint LiveKit token; agent-config for the worker |

Tip: open http://localhost:8000/docs — Swagger groups every endpoint by these tags.

---

## 2. The pattern every feature follows

```text
app/features/<domain>/
  routes.py      HTTP only: auth dependency, parse body, call service, map errors → HTTP codes
  schemas.py     Pydantic request/response models (sometimes dto.py)
  service.py     The use case: orchestrates repository, other services, LLM calls
  repository.py  SQL queries (when large enough to separate)
  algorithms.py  Pure functions (sorting, scoring, thresholds) — easy to unit test
  errors.py      Feature-specific exception with status_code + detail
```

### A real example — Practice Desk

```python
# apps/api/app/features/practice_desk/routes.py (simplified)
router = APIRouter()

async def _run(fn):
    # Service methods use a sync SQLAlchemy Session; run them in a thread
    # so the async event loop (and /health) are not blocked.
    try:
        return await run_in_threadpool(fn)
    except PracticeDeskError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

@router.post("/practice-sessions", response_model=schemas.SessionOut, status_code=201)
async def create_practice_session(
    body: schemas.SessionInputBody,                 # 1. validated input
    background: BackgroundTasks,
    auth: AuthContext = Depends(get_auth_context),  # 2. who is calling + their org
    db: Session = Depends(get_db),                  # 3. DB session for this request
):
    service = PracticeDeskService(db)
    out = await _run(lambda: service.create_session(auth, body))  # 4. business logic
    ...
```

Mounted in `main.py`:

```python
app.include_router(practice_desk_routes.router, prefix="/api/practice-desk", tags=["Practice Desk"])
```

So the full URL is `POST /api/practice-desk/practice-sessions`.

### Three rules that will save you bugs

1. **Never run blocking DB / file / CPU work directly in an `async def` route.** The DB driver (psycopg2) is synchronous. Wrap it with `run_in_threadpool(...)` (see `_run` above) or declare the route as plain `def` (FastAPI then runs it in a thread). Blocking the event loop freezes *every* request on that VM, including `/health`, which makes the load balancer kill the VM. Recent commit "fixed event loop" was exactly this.
2. **Always filter by the caller's organization in the query** (`auth.org_id`). Never trust an id in the request body without checking it belongs to that org.
3. **Routes stay thin.** If you are writing a loop, a sort, or an LLM call inside `routes.py`, move it to `service.py` / `algorithms.py`.

---

## 3. Authentication and roles (how "who is calling" works)

```text
Browser ── Authorization: Bearer <Supabase JWT> ──► FastAPI
                                                     │
   get_current_user()  (app/features/auth/routes.py) │  decode JWT locally with
                                                     │  SUPABASE_JWT_SECRET (HS256,
                                                     │  audience "authenticated").
                                                     │  DEBUG mode also accepts "dev-token".
                                                     ▼
   get_auth_context()  (app/features/auth/context.py)   loads Profile row → role, org_id
                                                     │  Owner + X-SalesNest-Unit-Id header
                                                     │  → switches org_id to that location
                                                     │  set_current_org_id(org_id) for RLS
                                                     ▼
                     AuthContext(user_id, org_id, role, email, profile, home_org_id)
```

Use these ready-made dependencies in routes:

| Dependency | Lets through |
|---|---|
| `Depends(get_auth_context)` | Any logged-in user |
| `Depends(require_org())` | Users that belong to an organization |
| `Depends(require_admin())` | Admins of an organization |
| `Depends(require_owner())` | Group Owners (multi-location) |
| `Depends(require_salesnest_admin())` | Internal SalesNest staff (ops console) |
| `Depends(require_minimum_role_ctx(UserRole.X))` | Role ≥ X in the hierarchy (`auth/rbac.py`) |
| `Depends(require_permission_ctx("perm.name"))` | A specific permission from the DB matrix |

Roles: Rep, Manager, Admin, Owner, platform admin. Role helpers live in `auth/role_model.py` and `auth/rbac.py`.

Internal machine-to-machine calls (voice worker → API) use a shared secret header (`VOICE_AGENT_INTERNAL_SECRET`) instead of a user JWT. Internal org provisioning uses `PROVISION_SERVICE_KEY`.

---

## 4. Configuration (env vars)

- Every setting is a field on `Settings` in `apps/api/app/core/config.py`. Pydantic reads it from the process environment or `apps/api/.env`.
- Import with `from app.config import settings` and use `settings.OPENAI_API_KEY`.
- **Adding a new setting:** add the field (with a safe default) to `Settings`, add it to `apps/api/.env.example` with a fake value, and for production follow [04_DATABASE_AND_GCP.md §14](04_DATABASE_AND_GCP.md#14-adding-a-new-secret-step-by-step) (secrets) or add it to Terraform `app_env_vars` (non-secret settings).
- `extra = "ignore"` means a typo'd env var name is silently ignored. If a setting "isn't working", check the exact spelling and case.

---

## 5. Database access from code (short version)

Full detail in [04_DATABASE_AND_GCP.md](04_DATABASE_AND_GCP.md). In code you only need two things:

```python
# Inside a route — FastAPI opens and closes the session for you
from app.database import get_db
def my_route(db: Session = Depends(get_db)): ...

# Outside a request (background job, script, scheduler)
from app.database import get_db_session
with get_db_session() as db:      # commits on success, rolls back on exception
    db.query(Profile).filter(...).all()
```

- Table classes: `app/models/*.py`, all inherit `Base` and are imported in `app/models/__init__.py`.
- Both ORM (`db.query(Model)`) and raw SQL (`db.execute(text("..."), {...})`) are used. Raw SQL is common for pgvector and big analytics queries.
- **No Alembic and no `create_all`.** A new table/column needs a SQL file in `apps/api/migrations/` that someone applies to Supabase. Your SQLAlchemy model alone does **not** create anything.

---

## 6. Background work

| Mechanism | Where | Use for |
|---|---|---|
| FastAPI `BackgroundTasks` | In a route, `background.add_task(fn, ...)` | Work after the response (ingestion, notifications). Runs in the same process — lost if the VM restarts. |
| In-process scheduler threads | `features/pulse/scheduler.py` (started in `main.py` `@app.on_event("startup")`) | Periodic jobs. Uses a Postgres advisory lock so only one VM runs each cycle. |
| `features/feedback/background.py` | Post-call grading | Records failures so they can be retried |
| Optional SQS | `DNA_MODULE_GENERATION_SQS_QUEUE_URL` | Legacy AWS async module generation; leave empty locally |

Background code must open its own session with `get_db_session()` — the request's `db` is closed once the response is sent.

---

## 7. Errors and logging

- Raise `HTTPException(status_code=..., detail="human message")` for expected failures. Feature `errors.py` classes are translated to `HTTPException` in the route.
- Unhandled exceptions are caught by `general_exception_handler` in `main.py`: it logs the full traceback **with the correlation id** and returns status 500 with body `{"detail": "...", "correlation_id": "...", "error": {"code": "INTERNAL_ERROR"}}` (built by `app/core/http_helpers.py::json_error_body`).
- Validation failures (bad body) return **422** with the list of field errors.
- Every response carries `X-Correlation-ID` and `X-Response-Time`. Every request logs one `http.request` line with status and duration. Search logs by correlation id to see everything that happened in one request.
- Use the standard logger: `logger = logging.getLogger(__name__)`, then `logger.info("thing happened org=%s", org_id)`. Never log secrets, tokens, or full transcripts.
- Env: `LOG_LEVEL=DEBUG` for more detail, `LOG_JSON=true` for JSON lines (used in the cloud).

---

## 8. Running, testing, formatting

```bash
# From repo root
make dev-backend               # uvicorn --reload on :8000

# Or from apps/api
make install                   # uv or venv+pip
make dev
make test                      # pytest (uses fake env from tests/conftest.py — no real DB)
pytest tests/features/pulse -q # one folder
pytest -k "readiness" -q       # by name
make lint                      # black + isort (CI fails if not formatted)
```

From repo root before pushing: `make prepush` (auto-fix + verify).

CI (`.github/workflows/pr-checks.yml`) runs `black --check`, `isort --check-only`, `pytest`, an import smoke test (`python -c "from main import app"`), and a Docker build. If any fail, the deploy does not happen.

---

## 9. Recipe: adding a new endpoint end to end

Say an admin wants `GET /api/pulse/summary` returning how many Pulse cards their org has per category. `app/features/pulse/` already has every layer, so it's a good model.

1. **Find the home.** The data is Pulse data → `app/features/pulse/`. Don't create a new top-level feature folder.
2. **Schema** in `pulse/schemas.py`:
   ```python
   class PulseCategoryCount(BaseModel):
       category: str
       count: int
   ```
3. **Pure rule** (if any) in `pulse/algorithms.py`, with a test in `tests/features/pulse/`.
4. **Query** in `pulse/repository.py`, filtered by the org id, aggregated in SQL (`GROUP BY category`), bounded.
5. **Service method** in `pulse/service.py` that calls the repository and returns schema objects.
6. **Route** in `pulse/routes.py`:
   ```python
   @router.get("/summary", response_model=list[PulseCategoryCount])
   def pulse_summary(auth: AuthContext = Depends(require_admin()), db: Session = Depends(get_db)):
       return PulseService(db).summary(auth.org_id)
   ```
   Plain `def` → FastAPI runs it in a thread, which is safe for sync DB work.
7. **Mounting:** `pulse` is already mounted at `/api/pulse` in `main.py`, so nothing to do. A brand-new feature folder needs an `app.include_router(...)` line next to its neighbors.
8. **Try it** at http://localhost:8000/docs → "Authorize" with a bearer token (copy one from the browser's Network tab, `Authorization` header) → "Try it out".
9. **Frontend:** add `pulseSummary()` to `frontend/src/features/pulse/api.ts` (see [02_FRONTEND.md](02_FRONTEND.md)).
10. `make prepush`, open a PR.

Not every folder has routes: `features/team/` only holds a helper (`org_rep_roster.py`), and the Team screens call other features' endpoints. Always confirm the prefix in `main.py` before assuming a folder is an HTTP surface.

---

## 10. Gotchas specific to this codebase

- **Two import paths for the same thing:** `app.config` / `app.core.config`, `app.database` / `app.core.database`. Both work; match the file you're editing.
- **`PYTHONPATH` matters.** `import hatch` or `import training_hub` fails if you start uvicorn some other way than `make dev` / `main.py` (which calls `ensure_app_paths()` first). Scripts must call `ensure_app_paths()` too.
- **Supabase httpx patch.** `main.py` patches httpx before importing supabase (`app/utils/httpx_compat.py`). Don't reorder those imports.
- **Single worker, sync DB.** One blocking call stalls the whole process. See §2 rule 1.
- **DB connection cap.** Supabase's pooler allows few connections. Keep `DB_POOL_SIZE` + `DB_MAX_OVERFLOW` small (default 5 + 5). More VMs × bigger pools = "too many connections" errors.
- **CORS is wide open** (`allow_origins=["*"]`). Not your bug if CORS errors appear — usually it means the request crashed before headers were written, or it hit the wrong service. See the debugging playbook.
- **Landing routes are mounted twice** (`/api/landing` and `/api/public/landing`) on purpose.
