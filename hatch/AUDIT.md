# Hatch / SalesNest — Mandatory Audit (Step 0)

Date: 2026-04-01. Repository: SalesNest (Next.js App Router frontend + FastAPI backend).

## 1. `/deals/debrief` and `/fast-track` routes

| Path | Frontend definition | Page exists? |
|------|---------------------|--------------|
| `/fast-track` | **No** `app/fast-track` route. Links only from `frontend/src/app/training/page.tsx` and `TrainingHomeClient.tsx` (`href` + `router.push('/fast-track')`). | **404** — page missing. |
| `/deals/debrief` | Same — links from training pages only. | **404** — page missing. |

**Working alternative:** Call debrief exists at `frontend/src/app/sessions/[sessionId]/debrief/page.tsx` (uses `/api/training/sessions/{id}`, scoring, emotions, coach). No `deals/` segment.

**Backend report card:** `GET /api/training/sessions/{session_id}/report-card` (and `/report-card/status`) in `backend/app/features/training/routes.py` — not `/sessions/.../debrief` as in the prompt snippet.

## 2. Hatch admin router

**Prefix:** `/api/hatch/admin` (`backend/main.py`).

**`backend/app/features/hatch_admin/routes.py`:**  
`POST/GET /company-dna`, `POST /company-dna/upload-document`, `POST /company-dna/generate-insights`, `POST /analyze-company`, `POST /extract-document`, `POST|GET /config`, `GET /checklist`, `POST /generate-curriculum` (stub), `GET /dashboard`, `GET /dashboard/enhanced`, `GET /course-preview`, dev: `POST /dev/reset-full`, `/dev/reset-curriculum`, `/dev/self-enroll`.

**`backend/app/features/hatch_admin/monitoring_routes.py` (same prefix):**  
`GET /progress`, `GET /progress/{user_id}`.

**Frontend app routes under `/hatch/admin/*`:**  
`page`, `layout`, `company-dna`, `product-context`, `settings`, `team`, `invite`, `course` (+ `create`, `edit`, `modules/[moduleId]`), `preview/[moduleId]`, `curriculum`, `training-structure`, `completion-rules`.

## 3. Company DNA form

**Primary UI:** `frontend/src/app/hatch/admin/company-dna/page.tsx` (single file; substeps: `basics`, `about`, `target`, `sales`).

**Fields & behavior:** Zustand `useHatchAdminStore` — `fetchCompanyDna`, `saveCompanyDna`, `generateInsights`. Upload via `uploadCompanyDocument` → `POST /api/hatch/admin/company-dna/upload-document`.

**Validation:** Only hard gate is `company_name` required for save/next (`canProceedStep1`). Industry not enforced as required in UI (spec wants industry required).

**Backend model:** `backend/app/models/company_dna.py` — `company_name`, `industry`, `company_size`, `company_one_pager`, `company_description`, `company_website`, `prospect_roles` (JSONB), `icp_description`, `prospect_company_size_range`, `sales_methodology`, `ai_generated_objections`, `ai_insights`. **No** separate `organization_role` on this table.

**Related:** Product context lives in Hatch config (`/hatch/admin/product-context`) — `product_description`, objections, etc.

## 4. Module data model

**Not static files.** Persisted in PostgreSQL:

- `hatch_modules` — `HatchModule` (`backend/app/models/hatch_modules.py`): `course_id`, `title`, `description`, `order_index`, `block_flow` (JSONB), `status` (`draft`/`published`), milestone/quiz flags, etc.
- `hatch_module_content_blocks` — `HatchModuleContentBlock`: `block_type`, `order_index`, `title`, `content` (JSONB).

Course wizard + scaffolding (`approve-scaffolding`, `ai_scaffolding.py`) creates modules; `HatchCourseService.create_modules_from_scaffolding` replaces modules idempotently.

## 5. User `mukesh@aiowl` / owner / role

**Model:** `backend/app/models/profiles.py` — `role` column (`salesrep`, `manager`, `admin`, `owner`; `superadmin` normalized to `owner` in `AuthContext`). **No** `organization_role` column.

**Organization:** `backend/app/models/organizations.py` — **no** `owner_user_id`; ownership is via profile `role` + `organization_id`.

**Role change API:** `POST /api/admin/change-role` with `ChangeRoleRequest` (`backend/app/features/admin/routes.py`) — requires admin; updates `Profile.role`. No seed in repo for `mukesh@aiowl` (add one-time SQL migration script).

## 6. Modal / dialog pattern

**Primary pattern:** shadcn **`Dialog`** — `frontend/src/components/ui/dialog.tsx` (used heavily e.g. `settings/page.tsx`: `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogFooter`).

**Also:** `AlertDialog` may exist; confirm flows often use `Dialog` + state.

**No** `components/shared/Modal.tsx` today — can add a thin wrapper around `Dialog` for Hatch consistency without a new CSS framework.

## 7. Design tokens

**Tailwind + CSS variables (not `--color-background-secondary` as in the prompt).**  
`globals.css` uses utilities and Hatch-specific rules (e.g. `.hatch-blocks-flat`). Session debrief uses `var(--sn-bg-card)`, `var(--sn-border)`.

**Semantic Tailwind (shadcn):** `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary`, `text-primary`, `destructive`, `success` (project tokens in `tailwind.config`).

## 8. Admin role gating

**Backend:** `require_admin()` in `backend/app/features/auth/context.py` — allows `owner`, `admin` (and `superadmin` → treated as owner). `AuthContext.is_admin` property.

**Frontend:** `RoleProtectedRoute` with `requiredRoles={['owner', 'admin']}` on `hatch/admin/layout.tsx`. Sidebar: `showHatchSection = role === 'owner' || role === 'admin'`.

## 9. Voice WebSocket / LLM streaming

**WebSocket:** Documented in `main.py` — `/api/voice/agent/ws/{session_id}` via `voice_compat_router`.

**Streaming:** `backend/voice/core/llm_client.py` — OpenAI `chat.completions.create(..., stream=True)`; Gemini `stream=True`. **Already on.**

**Max tokens:** `voice_settings.LLM_MAX_TOKENS` in `backend/voice/config.py` (default **240**). Tunable via `_max_tokens_for_session` override.

**Main loop:** `backend/voice/core/main_loop.py` — sentence-level streaming to TTS (`stream_llm`, `detect_sentence_boundary`).

## 10. `TrainingSession` and Hatch / course models

**`TrainingSession`** (`training_sessions` table):  
`id`, `user_id`, `persona_id`, `lead_id`, `session_type` (default `voice` / `text`), `status`, `started_at`, `completed_at`, `duration_seconds`, `session_metadata` (JSONB), `frustration_summary_json`, timestamps.

**Report card:** `SessionReportCard` — linked `session_id`, scores, `metrics_json`, `headline`, `summary_paragraph`, etc.

**Hatch course:** `HatchCourse` — org-scoped, `status` draft/published/archived, `version`, `created_by`.  
**Hatch module / blocks:** as in §4. **No** separate `course_modules` table in this codebase (spec’s SQL was external; implementation should use `hatch_modules`).

## Summary gaps addressed in implementation plan

- Add `app/fast-track/page.tsx` + `GET /api/training/fast-track` (metadata / `session_type` filter).
- Add `app/deals/debrief/page.tsx` delegating to existing session debrief UX (`session_id` query).
- Normalize training hub links if needed (keep both paths working).
- Replace Hatch admin `confirm`/`alert` with `Dialog`-based confirmations; optional shared `Modal` wrapper.
- Company DNA UI: progress strip, subtabs, required/optional badges, upload/paste doc — using existing Tailwind tokens.
- Dynamic modules: LLM scaffolding → `HatchCourseService.create_modules_from_scaffolding` on org draft course (no new DB table).
- Team progress UI: `GET /api/hatch/admin/progress` already exists — add `app/hatch/admin/progress/page.tsx`.
- Voice: lower default `LLM_MAX_TOKENS` toward 150 for snappier turns.
- One-time SQL for `mukesh@aiowl` → `owner` under `backend/migrations/` (no Alembic in repo).

---

## Post-implementation notes (2026-04-01)

| Item | Where implemented |
|------|-------------------|
| Audit file | `hatch/AUDIT.md` (this file) |
| Fast track API | `GET /api/training/fast-track` in `backend/app/features/training/routes.py` |
| DNA → modules API | `POST /api/hatch/admin/course/generate-modules` in `backend/app/features/hatch_admin/routes.py` |
| DNA LLM merge w/ static flows | `backend/app/features/hatch_admin/dna_course_generator.py` |
| Owner SQL | `backend/migrations/set_mukesh_aiowl_owner.sql` |
| Voice max tokens | `LLM_MAX_TOKENS = 150` in `backend/voice/config.py` (streaming unchanged in `voice/core/llm_client.py`) |
| Confirm UI | `frontend/src/components/shared/ConfirmModal.tsx` (shadcn `Dialog`) |
| Progress API extras | `avg_score`, `last_active_at` + salesrep-only rows in `monitoring_service.py` |
