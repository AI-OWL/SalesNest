# SalesNest Repo Audit

Date: 2026-03-17  
Scope: backend + frontend + schema + persona/research + gamification

## 1) API endpoint map

- Backend currently has ~115+ HTTP routes across auth, personas, training, scoring, intelligence, CRM, gamification, heatmap, onboarding, hatch, invitations, admin, audit.
- Realtime routes:
  - WebSocket: `/voice/ws/{session_id}`, `/api/voice/agent/ws/{session_id}`, `/api/training/voice/{session_id}`
  - SSE: `/api/intelligence/leads/{lead_id}/research`, `/api/crm/connections/{provider}/sync`, `/api/hatch/courses/{course_id}/edit-with-ai/stream`
- Response times and payload sizes are not systematically instrumented in code yet (no centralized request timing/payload middleware found).
- Probable high-latency endpoints:
  - `/api/intelligence/leads/{lead_id}/research`
  - `/api/personas/research`
  - `/api/personas/from-lead/{lead_id}`
  - `/api/personality/leads/{lead_id}/personality/enrich`
  - `/api/heatmap/recompute`
  - several `/api/hatch/*` AI generation endpoints

## 2) Page/component data-fetch map

- Frontend currently fetches through:
  - native `fetch`
  - custom wrappers `authFetch` / `api`
  - SSE wrappers
  - WS store for voice
- React Query/TanStack Query is not currently used.
- Data-fetch pages/components include:
  - `home`, `history`, `sessions`, `leads`, `leaderboard`, `heatmap`, `ai-practice`, `training/*`, hatch modules, invitations, CRM.
- Missing or weak loading/error patterns observed:
  - `history/[sessionId]` and `history` pages: error mostly logged, not surfaced well.
  - `home`: partial silent failure behavior.
  - `leaderboard`: falls back to mock data on error instead of explicit error state.
  - leads refresh/update flows: some errors only logged.

## 3) Database schema map and large-row candidates

Core tables/models identified:
- `profiles`, `organizations`, `leads`, `personas`, `training_sessions`, `session_transcripts`, `session_scores`
- gamification: `user_gamification`, `xp_events`, `achievements`, `user_achievements`
- personality/research: `personality_profiles`, `research_cache`, `scouting_reports`
- hatch suite: `hatch_courses`, `hatch_modules`, `hatch_enrollments`, `hatch_module_progress`, `hatch_quiz_attempts`, `hatch_call_attempts`, etc.
- CRM/admin/invitations/audit tables and analytics schema tables.

Likely high-volume candidates for pagination:
- `training_sessions`
- `leads`
- `xp_events`
- `audit_logs`
- hatch progress and learning-event style tables

## 4) Gamification tables

- `user_gamification` (aggregates: XP, level, streak)
- `xp_events` (immutable ledger + idempotency keys)
- `achievements`, `user_achievements`
- Leaderboard is currently SQL-driven from gamification aggregates, not Redis sorted-set based.

## 5) Persona/research pipeline map

Three active paths:
- Perplexity-based persona research (`/api/personas/research`)
- Lead research orchestrator via Gemini and tools (`/api/intelligence/leads/{lead_id}/research`)
- Persona generation from lead (`/api/personas/from-lead/{lead_id}`)

Personality enrichment:
- Big-5 + 16 personalities in `personality_profiles`
- Worker-based enrichment exists, but runs via in-process async task model, not Celery/queue.

## 6) N+1 query patterns (high confidence)

- `app/features/heatmap/data.py`:
  - nested rep x skill loops query `SkillScore` repeatedly
  - cell detail fetch loops with per-session lookups for scores/analysis/feedback
- `app/features/hatch_admin/monitoring_service.py`:
  - enrollment loop with per-row profile/modules/progress queries
- `app/features/hatch_admin/service.py`:
  - per-enrollment count queries
- `app/features/invitations/routes.py`:
  - per-invitation inviter profile query

## 7) Missing/weak indexes

Several FK/filter/sort columns are unindexed or inconsistently indexed:
- `profiles(organization_id)`, `(organization_id, role)`, `created_at`
- `leads(user_id)`, `leads(organization_id)`, `(user_id, enrichment_status)`, `(user_id, source, source_id)`
- `training_sessions(user_id|persona_id|lead_id)` + compound sort index
- `session_transcripts(session_id)`
- `crm_connections(organization_id, provider)`
- `playground_scenarios(organization_id)`
- `subscriptions(user_id)`
- `ai_analyses(session_id, skill_id)`, `manager_feedbacks(session_id, skill_id)`

## 8) Missing loading states

Loading/error/empty patterns are inconsistent across pages:
- Not all fetching views have complete 3-state UX.
- Some routes/pages log errors without retry affordance.
- No unified query/fetch abstraction currently enforcing required UI states.

## 9) Third-party API calls (synchronous in request paths)

Current external call usage includes:
- OpenAI
- Gemini
- Perplexity
- Deepgram
- Supabase
- CRM providers (HubSpot/Salesforce/FollowUpBoss)

Many are invoked directly from request handlers/services without a queue boundary, causing latency variability and reduced resilience under load.

## Initial conclusions

- Codebase has strong feature coverage but needs infra hardening for enterprise scale:
  - queued background workloads (Celery + Redis)
  - unified caching
  - standardized pagination
  - strict loading/error/empty frontend standards
  - N+1 query elimination
  - index hardening
  - observability for latency/payload metrics.
