# Repo audit — Adaptive Knowledge Testing & Spaced Review

**Date:** 2026-12-01  
**Scope:** Phase 0 integration map for `docs/ADAPTIVE_REVIEW_SPEC.md`  
**Roles:** system-architect, product-engineer, backend-engineer

---

## Verdict

SalesNest already has a Hatch LMS (courses → modules → content blocks → quizzes) with server-side grading, enrollments, gamification XP, and LLM helpers. There is **no spaced-repetition / item-level memory model** yet. `course_engine_phase1.sql` added hooks (`objective_key`, attempt items, `carry_over_days`) that are mostly unused in application code.

**Integration strategy:** add a new feature module `apps/api/app/features/adaptive_review/` that owns SRS state, session building, and practice APIs. Reuse Hatch content tables for courses/modules/lessons; do **not** invent a second LMS. Adapt the master spec’s paths and stack choices to existing SalesNest conventions (see `docs/DECISIONS.md`).

---

## Stack reality (vs master spec)

| Spec assumption | Repo reality | Integration choice |
|---|---|---|
| Async SQLAlchemy / asyncpg | **Sync** SQLAlchemy + `get_db_session()` | Match sync |
| Alembic | Manual `migrations/*.sql` + `scripts/apply_*.py` | Match manual |
| `/v1/practice/...` | `/api/<feature>/...` mounts in `main.py` | `/api/practice/...` |
| Supabase RLS + service role only | App auth + selective RLS; API uses DB URL | RLS on new user-owned tables; auth via `require_org()` |
| Celery / Cloud Tasks required day-1 | In-process thread + Postgres advisory lock | Same job pattern; GCP Scheduler wraps `/internal/...` in Phase 7 |
| Standalone `courses` / `lessons` | `hatch_courses`, `hatch_modules`, blocks with `lesson_key` | Map course→`hatch_courses`, lesson→module or `lesson_key` |
| New LLM stack under `app/llm/` | `app/features/hatch_ai/llm.py` + `llm_guardrails` | Thin adaptive_review LLM package that wraps `openai_chat_json` |
| GCP-only infra | `infrastructure/gcpdev` current; AWS legacy | Prefer GCP modules; no new AWS |

---

## Existing surfaces to reuse

### Courses / learning

| Concern | Location |
|---|---|
| Models | `apps/api/app/models/hatch_*.py` |
| Admin / generation | `apps/api/app/features/hatch_courses/` |
| Learner runtime / grading | `apps/api/app/features/hatch_learning/` (`scoring.py`, `quiz_explain.py`) |
| Migrations | `hatch_learning_flow.sql`, `course_engine_phase1.sql` |
| FE learner | `frontend/src/features/hatch-learning/`, `hatch-course-rooms/` |
| FE routes | `/hatch/learn`, `/hatch/learn/modules/[moduleId]`, admin under `/hatch/admin` |

### Auth

- `AuthContext` + `Depends(require_org())` / `require_admin()` / `require_salesnest_admin()` in `app/features/auth/context.py`
- JWT: Supabase HS256 via `SUPABASE_JWT_SECRET` (`get_current_user`)
- New practice APIs: **always** `require_org()`; never trust client `user_id`

### LLM

- `openai_chat_json` / sync twin in `hatch_ai/llm.py` — retries, structured JSON via Pydantic/`llm_guardrails`
- Defaults: `DEFAULT_CHAT_MODEL=gpt-4o-mini`, `OPENAI_API_KEY`
- Safety proxy already screens prompts/outputs on structured paths
- **Gap:** no response cache / cost ledger — adaptive_review will add those (scoped to this feature)

### Jobs / notifications / XP

- Schedulers: `work_board/scheduler.py`, `pulse/scheduler.py` (advisory lock)
- Inbox: `client_compat/notification_feed.py` + `app_notifications`
- XP: `gamification/engine.py` — award via new idempotent `event_key`s for review sessions

### Frontend kit

- Tokens: `frontend/src/styles/tokens.css` (`--s*`, `--t*`, `--blue`, `--g`, `--a`, `--r`)
- UI: `frontend/src/components/ui/` (shadcn-style)
- Charts: Recharts already used
- State: Zustand widely used; TanStack Query used on some hatch pages — Practice Hub uses Query for server state, Zustand for in-session only
- **Name collision:** `practice-desk` is a different product (folders/sessions). Practice Hub lives at `/practice` (shell), API `/api/practice`

### CI / verify

- `.github/workflows/pr-checks.yml`
- `make -C apps/api test` / `lint`; `cd frontend && npx tsc --noEmit`; `./scripts/verify.sh`

---

## Gaps the feature must fill

1. Item-level memory (`user_item_state`) and half-life scheduler  
2. Concept graph + prerequisites across courses  
3. Durable question bank separate from ephemeral block JSON (approved formats + keys server-side only)  
4. Session kinds (warmup, due, mistakes, mastery, cross-course, interleaved)  
5. Practice Hub + session player UX  
6. Admin approve/reject for LLM-generated items/questions  
7. Due-item notification cron  
8. Feature flags for gradual rollout  

---

## Proposed module layout

```text
apps/api/app/features/adaptive_review/
  routes.py              # /api/practice + /api/admin/... + /internal/jobs/...
  schemas.py
  service.py
  repository.py
  errors.py              # optional
  srs/
    config.py            # pure constants / env
    scheduler.py         # pure update math
    session_builder.py
    format_selector.py
    graders/             # deterministic format graders
  llm/                   # wraps hatch_ai; cache + cost + prompts
  scheduler.py           # advisory-lock background jobs

apps/api/app/models/     # adaptive_review_*.py SQLAlchemy models
apps/api/migrations/adaptive_review.sql
apps/api/scripts/apply_adaptive_review_migration.py
apps/api/scripts/srs_simulate.py
apps/api/sql/seed_adaptive_review.sql

frontend/src/features/adaptive-review/
frontend/src/app/(shell)/(workspace)/practice/...
frontend/src/components/practice/...
```

---

## Security notes (Phase 0)

- Answer keys never leave the API response for learner endpoints  
- RLS on user-scoped tables; content tables readable by authenticated users where RLS is used; writes via API service path  
- Admin routes: `require_admin()` or platform admin  
- Internal jobs: shared secret / OIDC header (match existing internal patterns if any; otherwise `X-Internal-Job-Token`)  

---

## How Phase 1 will attach

1. New tables only (no rewrite of `hatch_*` content)  
2. FK knowledge items → `hatch_courses.id` / `hatch_modules.id` (nullable lesson/module)  
3. Seed two synthetic courses’ *items* that can exist without duplicating full Hatch course rows when Hatch seed is absent (FK optional or seed minimal hatch rows)  
4. SQL helpers `due_items` / `weak_items` as functions  

See `docs/DECISIONS.md` for irreversible choices and intentional deviations from the master prompt.
