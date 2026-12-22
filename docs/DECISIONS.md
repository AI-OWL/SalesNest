# Decisions — Adaptive Knowledge Testing & Spaced Review

Living log. Every intentional deviation from `docs/ADAPTIVE_REVIEW_SPEC.md` is recorded here with rationale. Prefer Small reversible choices; mark irreversible ones.

---

## D0 — Integration posture (Phase 0)

**Decision:** Implement as feature `adaptive_review` beside Hatch; reuse Hatch for course/module identity; do not fork a second course catalog.

**Why:** ENGINEERING.md says extend the existing home. Hatch already owns enrollments, grading authority, and FE rooms.

**Revisit if:** Hatch is replaced or we need a content system outside Hatch.

---

## D1 — Sync SQLAlchemy (not async)

**Decision:** Sync sessions via `get_db_session()`; no `AsyncSession` for this feature.

**Why:** Repo-wide convention; introducing async would split the pool and DI patterns.

---

## D2 — Manual SQL migrations (not Alembic)

**Decision:** `apps/api/migrations/adaptive_review.sql` + `scripts/apply_adaptive_review_migration.py` with `--dry-run` / `--apply`.

**Why:** House standard (work_board, practice_desk, course_engine).

---

## D3 — API prefix `/api/practice` (not `/v1/practice`)

**Decision:** Mount learner APIs at `/api/practice/*`, admin at `/api/practice/admin/*`, jobs at `/api/internal/adaptive-review/*`.

**Why:** Matches `main.py` mount style. Spec’s `/v1` would be a second versioning scheme.

---

## D4 — Course / lesson mapping

| Spec entity | SalesNest mapping |
|---|---|
| course | `hatch_courses.id` (UUID) |
| lesson | `hatch_modules.id` preferred; `lesson_key` on blocks as secondary label in item metadata |
| profiles / users | `auth.users` / `profiles.id` (same UUID as JWT `sub`) |

**Decision:** `knowledge_items.course_id` → `hatch_courses`; `knowledge_items.lesson_id` → `hatch_modules` (nullable for cross-module items).

**Seed strategy:** Seed migration creates **minimal** hatch course + module rows when missing (idempotent), then items/concepts, so local DBs without a full Hatch catalog still work.

---

## D5 — Feature folder & SRS purity

**Decision:**

- Feature: `apps/api/app/features/adaptive_review/`
- Pure math: `.../srs/scheduler.py`, `.../srs/config.py` (I/O-free, unit-tested)
- Models: `apps/api/app/models/adaptive_review_*.py` (central models package)

**Why:** Matches feature triad + ENGINEERING.md “algorithms.py for pure rules.”

---

## D6 — LLM packaging

**Decision:** `adaptive_review/llm/` wraps `hatch_ai.llm.openai_chat_json` rather than a parallel HTTP client. Add feature-local cache table + usage log as in the spec. Model from env: prefer `OPENAI_MODEL`, fall back to `DEFAULT_CHAT_MODEL` (`gpt-4o-mini`).

**Why:** One retry/safety path; avoid duplicate OpenAI wrappers.

---

## D7 — Background jobs

**Decision (Phase 7):** Start with in-process advisory-lock scheduler (`ADAPTIVE_REVIEW_SCHEDULER_ENABLED`), expose the same handlers on `/api/internal/adaptive-review/jobs/*` for Cloud Scheduler OIDC later. Do **not** add Celery/Cloud Tasks on day one unless fan-out volume forces it.

**Why:** Solo-dev operable; matches work_board/pulse. Spec’s Cloud Tasks is an enhancement behind the same HTTP surface.

---

## D8 — RLS scope

**Decision:** Enable RLS on user-owned adaptive tables (`user_item_state`, `review_sessions`, `attempts`, `user_concept_mastery`, `notification_queue`, preferences). Content tables (`concepts`, `knowledge_items`, `questions`) get authenticated read policies where RLS is applied; writers go through the API (service DB role). Mirror `teams.sql` / enterprise patterns.

**Note:** Much of Hatch relies on app-layer auth today; we still add RLS for new tables as defense-in-depth.

---

## D9 — Frontend routes & naming

| Spec route | Chosen route |
|---|---|
| `/practice` | `/practice` under `(shell)/(workspace)` |
| `/practice/session/[id]` | same |
| `/practice/summary/[id]` | same |
| Admin questions | `/hatch/admin/practice/questions` (admin chrome) |

**Why:** Avoid collision with `practice-desk`. Keep learner Practice Hub short and discoverable.

**UX enhancements beyond spec:**

1. Encouraging microcopy + no-shame backlog (“~3 days to catch up”) using design tokens (`--g` / `--a`, never red for backlog).
2. Warm-up modal on login only once per inactive return (local dismiss + server `login` event).
3. Session player: one question, focus trap, keyboard Enter/1–4, reduced-motion respect (`30-motion.mdc`).
4. Prerequisite banner non-blocking with “Skip for now” logged.
5. Soft XP toast reuse from gamification store when session completes.

---

## D10 — Question formats MVP vs full set

**Decision:** Implement **all** formats listed in the spec for renderers + deterministic graders where possible. LLM grading only for `short_text`, `scenario_open`, `explain_in_own_words`. If time-box forces cut: ship recognition + assisted + short_text first, then application/synthesis — but Phase 3 targets full deterministic set.

---

## D11 — Answer keys never to client

**Decision:** Public question DTO strips `payload.answer`, keys, rubrics. Server grades only. Integration tests assert absence of key fields in session payloads.

---

## D12 — Feature flags

Env (and optional platform_ops later):

- `ADAPTIVE_REVIEW_ENABLED` (default false until rollout)
- `AUTO_APPROVE_LLM_QUESTIONS` (default false)
- `LLM_GRADING_ENABLED` (default true when key present)
- `ADAPTIVE_REVIEW_NOTIFICATIONS_ENABLED`
- `ADAPTIVE_REVIEW_SCHEDULER_ENABLED`
- `WARMUP_INACTIVE_DAYS` (default 7)
- `TARGET_RECALL` (default 0.80)
- `MAX_SESSION_ITEMS` (default 15)
- `OPENAI_MODEL` (default gpt-4o-mini)

---

## D13 — Seed path

**Decision:** `apps/api/sql/seed_adaptive_review.sql` (not `supabase/seed_adaptive.sql`) to match repo layout. Spec name aliased in docs.

---

## D14 — Testing pragmatism

**Decision:**

- Unit + Hypothesis for SRS (required)
- API tests with pytest; prefer pure-function tests where possible; DB tests when asserting RLS/idempotency
- FE: Vitest for format components; Playwright E2E in Phase 8
- Scenario tests 1–7 as API-level tests with frozen time (Phase 3+)

Do **not** introduce a new test framework beyond pytest / Vitest / Playwright already in use.

---

## D15 — Product MVP slice (enhancement)

North-star metric: **7-day return-to-practice rate** and **item retention at day 7** among enrolled reps with the flag on.

**Ship order that still satisfies “all phases”:** Phases 0–3 unlock scenarios 1, 2, 5, 6, 7 with authored questions; Phase 4 enables free-text + generation; Phase 5 learner UX; 6 admin; 7 nudges; 8 harden.

**Kill / rollback:** flip `ADAPTIVE_REVIEW_ENABLED=false` — hub hidden, APIs 404/disabled, jobs no-op.

---

## D16 — Table prefix `ar_`

**Decision:** All new adaptive-review tables use the `ar_` prefix (e.g. `ar_knowledge_items`, `ar_questions`) to avoid collisions with generic names and match Hatch/`practice_desk_` naming.

---

## D17 — Half-life growth aggressiveness

**Observation (Phase 2 sim):** With default growth (1.3–3.0×) and ~65% daily attendance, median half-life hits the `24×365`h cap for many items by day 180.

**Decision:** Ship defaults as specified; monitor `median_half_life` / cap rate in production. If >40% of active items sit at the cap within 90 days, lower `growth_max` to 2.2 and/or `growth_base` to 1.4 via env without a schema change (`algo_version` bump when formula changes).

---

## D18 — E2E / Vitest packaging

**Decision:** Backend scenario tests 1–7 ship as pytest (`test_scenarios.py`). Frontend Vitest file exists for `McqSingle`; full Playwright E2E (warmup → session → summary) is the next hardening ticket once CI has a stable Playwright job for Hatch. Do not block flag rollout on Playwright.

---

## D19 — Six-step lessons as one `lesson_sequence` block

**Decision:** Each lesson in a mixed-format Hatch module is a single `lesson_sequence` block whose `content.steps` holds context → core_knowledge → why_it_matters → guided_practice → open_practice → check. Gated by `HATCH_LESSON_SEQUENCE_ENABLED` (default on); off restores the legacy concept/recall flow. Wizard, outline approval, background job and publish rules are unchanged.

**Why:** One row per lesson keeps ordering, regeneration and publish gating on the existing block machinery; six rows per lesson would multiply checkpoint/flow edge cases. Planning briefs (key points per lesson, from Company Information + course material) drive both teaching and practice so they cannot drift apart.

**Tracking:** Learner answers go to `hatch_lesson_step_attempts` (manual SQL migration). Grading is server-side; first attempt per question drives accuracy, key points under 60% are "weak".

**Known tradeoffs:** Answer keys ship to the client for instant feedback (server re-grades for the record). `lesson_sequence` stays out of `VALID_BLOCK_TYPES` so admins cannot hand-add it as a loose block. Lesson plans are only offered for the "all" (mixed) wizard format.

---

## Open questions (non-blocking)

1. Should mastery tests count toward Hatch graduation certificates? **Assume no** until product says yes (separate score report).
2. Org-shared vs user-private concept graphs? **Assume org-scoped concepts**, user-private mastery/state.
