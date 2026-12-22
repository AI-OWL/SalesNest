# SalesNest Adaptive Knowledge Testing & Spaced Review Engine

> Integration for **this** repo: see [`REPO_AUDIT.md`](./REPO_AUDIT.md) and [`DECISIONS.md`](./DECISIONS.md). Prefer SalesNest conventions (sync SQLAlchemy, manual migrations, `/api/practice`, Hatch course IDs) over inventing a parallel stack.

**Status:** Phase 0 complete → implement Phase 1–8 in order.

---

## 0. ROLE

Senior Full-Stack + UX implementation for a production-grade **adaptive knowledge testing and spaced-repetition engine**. Complete, typed, tested code. No TODOs/stubs in delivered files. Ambiguities → choose reasonably, log in `docs/DECISIONS.md`, continue.

## 1. PRODUCT GOAL

Duolingo-style retention for SalesNest courses — test and re-teach what each learner knows, at the right time, in many formats:

1. Returning after long absence → warm-up + capped review  
2. Course completed → spaced check-ins + optional Mastery Test  
3. Starting a different course → prerequisite refresh + interleaving  
4. Cross-course combined testing  
5. Wrong answers → explain, retry (different format), schedule, escalate to lesson  
6. Mid-course surprise review  
7. Daily Practice Hub (Due / Mistakes / Weak / Mastery)

## 2. TECH STACK (repo-adapted)

| Layer | Choice |
|---|---|
| Frontend | Next.js App Router, TS strict, Tailwind, shadcn/ui, TanStack Query, Zustand (session only), Zod |
| Backend | FastAPI, Pydantic v2, **sync** SQLAlchemy, feature triad |
| DB/Auth | Postgres/Supabase, JWT via existing `require_org()` |
| Migrations | `apps/api/migrations/*.sql` + `scripts/apply_*.py` (**not** Alembic) |
| LLM | `gpt-4o-mini` via existing `hatch_ai.llm` + Structured Outputs; `OPENAI_MODEL` |
| Jobs | Advisory-lock in-process + `/api/internal/...` for Cloud Scheduler |
| Notifications | Pluggable; prefer existing inbox/`app_notifications` |

**First action (done):** scan repo → `REPO_AUDIT.md` → proceed.

## 3. CORE DESIGN: ITEM-LEVEL MEMORY

Track memory per **knowledge item**, never per course.

- **Item** → lesson/module + concepts  
- **Concept** → graph with prerequisite edges (cross-course)  
- **UserItemState** → half_life, last/next due, counts, streak, lapses, avg_ms, status  

### Recall

`p_recall(now) = 2 ** ( -(now - last_reviewed_at).hours / half_life_hours )`

### Update rules

Pure module `app/features/adaptive_review/srs/scheduler.py` + `config.py`. Algorithm versioned (`algo_version`). Simulation script → `docs/SRS_SIMULATION.md`.

(Full growth/decay formulas, TARGET_RECALL=0.80, mastered rules, caps — as in original master prompt §3.2.)

## 4. DATABASE

New tables (names may use `ar_` prefix if needed for clarity; default as spec):  
`concepts`, `concept_prerequisites`, `knowledge_items`, `item_concepts`, `questions`, `user_item_state`, `review_sessions`, `attempts`, `user_concept_mastery`, `notification_queue`, `llm_usage_log`, `llm_cache` — plus notification prefs if missing.

Reuse `hatch_courses` / `hatch_modules` / enrollments. Indexes + `due_items` / `weak_items` functions. Seed: `apps/api/sql/seed_adaptive_review.sql`. RLS on user-owned tables.

## 5. LLM LAYER

Under `adaptive_review/llm/`: client wrapper, versioned prompts, schemas, cache, cost. Structured Outputs; degrade to authored questions + deterministic grading. Jobs: extract, generate+critic, free-text grade, remediation, cross-course scenario, optional weekly insight.

## 6. SESSION BUILDER

Pools: due / weak / new / cross / prereq_gap. Session kinds + composition per master §6.2. Formats + format selector §6.3. Wrong-answer loop §6.4. Concept mastery §6.5. Cap `MAX_SESSION_ITEMS`.

## 7. BACKEND API

Learner (auth required, `user_id` from token):

```
GET  /api/practice/hub
POST /api/practice/sessions
POST /api/practice/sessions/{id}/answers
POST /api/practice/sessions/{id}/complete
POST /api/practice/questions/{id}/explain
GET  /api/practice/mistakes
GET  /api/practice/progress/concepts
GET  /api/practice/progress/courses/{id}/retention
GET  /api/practice/courses/{id}/prerequisite-check
POST /api/practice/courses/{id}/mastery-test
POST /api/practice/events/login
```

Admin (role-gated) under `/api/practice/admin/...`.  
Internal jobs under `/api/internal/adaptive-review/jobs/...`.

Server-side grading only; idempotent answers; no answer keys to client.

## 8. FRONTEND

- `/practice` — Practice Hub  
- `/practice/session/[id]` — player (all formats)  
- `/practice/summary/[id]`  
- Course prerequisite banner + Mastery Test CTA  
- Login warm-up modal  
- Dashboard widgets (fading soon, mastery, streak, retention)  
- Admin review queues  

Tone: encouraging, no shame, ~3–5 min sessions. Design tokens only.

## 9–13. JOBS, SECURITY, TESTS, OBSERVABILITY, ENV

As master prompt. Env vars documented in `.env.example`. Feature flags per `DECISIONS.md` D12.

## 14. EXECUTION PLAN

| Phase | Deliverable |
|---|---|
| 0 | `REPO_AUDIT.md`, `DECISIONS.md`, this spec |
| 1 | Migrations, RLS, seed, views/functions |
| 2 | SRS core + simulate + unit/property tests |
| 3 | Session builder, graders, practice API |
| 4 | LLM layer + admin extract/generate + mocks |
| 5 | Learner FE |
| 6 | Admin FE |
| 7 | Jobs + notifications |
| 8 | Hardening, CI, infra, E2E, `ROLLOUT.md` |

## 15. DEFINITION OF DONE

All 7 scenarios E2E locally; no key leakage; LLM-off fallback; CI green; README/runbook; `docs/ROLLOUT.md`.

## 16. WORKING RULES

Inspect before edit; reuse patterns; type everything; pure SRS; config over hardcoding; test each phase; log deviations in DECISIONS.
