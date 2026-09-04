# Migration map — SalesNest monorepo → service repos

Last product sync: **develop `2500d40c`** (2026-08-21) — PRs #253 tutor + #254 manager analytics, history, admin training hub.

## File-level check (this pass)

Compared source trees (excluding `venv`, `.env` secrets, `node_modules`, wavs).

| Source | Destination | Result |
|---|---|---|
| `apps/api` | `salesnest-core-api` | **Resynced.** New Hatch admin analytics, playground assignments, tutor `practice_react`, guardrail/prompt updates. `app/exceptions/` kept. |
| `apps/training-hub` | `salesnest-core-api/training-hub` | Resynced |
| `apps/ai-orchestrator` | `salesnest-core-api/ai-orchestrator` and `salesnest-ai/orchestrator` | Resynced |
| `apps/ingestion-worker` | `salesnest-ai/ingestion-worker` | Resynced |
| `apps/mcp-data-services` | `salesnest-ai/mcp-data-services` | Resynced |
| `apps/voice-agent` | `salesnest-voice` | Worker tree resynced (`app/` HTTP stub + docs kept) |
| `apps/course-video-remotion` | `salesnest-media/remotion` | Unchanged vs prior copy |
| `frontend/src` | `salesnest-web/src` | **Resynced.** Analytics manager UI, history, admin training scenarios. Defaults retargeted to **:8080**. |
| `infrastructure/` | `salesnest-infra` | **Not copied** (README only) |

**Not copied on purpose:** real `.env` keys, virtualenvs, `node_modules`, pytest caches, large `.wav` blobs.

---

## Auth → APIs (still one FastAPI process)

`salesnest-core-api/main.py` is the same app as `apps/api/main.py`. Mounted:

- **Auth:** `/api/auth` (signup, signin, `/me`, profile, password, …)
- Users, personas, training, training-hub, scoring, intelligence, **CRM**, workspace, call-capture, gamification, analytics, heatmap, health, onboarding + RAG, **company-dna**, Hatch admin/AI/learn/courses/placement, invitations, **org provision (`/api/internal`)**, settings, support, landing, playground, client-compat, **LiveKit voice HTTP** (`/api` + voice router), **webhooks**

Pipelines that lived under `apps/api` (DNA, scoring, course-video **HTTP**, LangGraph imports) are **in core-api**, not deleted. That is why the product can still run like the monorepo (`make dev` → **:8000**).

`salesnest-ai` extra HTTP (`:8002`) is a **shell + LangChain preview** plus copied orchestrator/MCP/ingest. Gateway still sends `/api/hatch/ai` etc. to **core** until you change `AI_API_URLS`.

---

## WebSockets / realtime

| Path | Where it lives | Through Express gateway? |
|---|---|---|
| Practice call audio | **LiveKit** + `salesnest-voice` worker | **No** (WebRTC, not `/api`) |
| LiveKit **token** HTTP | `salesnest-core-api` `app/voice/livekit` | Yes, HTTP via gateway |
| OpenAI Realtime **client** WS | `salesnest-core-api/app/ai/openai_provider.py` (server → OpenAI) | N/A (outbound) |
| Legacy training WS `/api/voice/agent/ws` | Code comments only; **no FastAPI `@websocket` route** in `main.py` | N/A |
| Twilio stream notes | `app/call_capture/telephony/` in core-api | HTTP webhooks via gateway |

**Gap:** `salesnest-api-gateway` is HTTP reverse proxy. If you later add a browser **WebSocket** to FastAPI, you must enable WS upgrade on the gateway or terminate WS on GKE separately. Today’s training path is LiveKit, so this matches current product.

---

## Connections (CRM, Slack, workspace)

Still in **core-api**: `app/features/crm`, `app/features/webhooks`, `app/features/workspace`, OAuth routes. Copied 1:1 from `apps/api`. Not moved to a Node CRM service.

---

## What “clean split” is **not** done yet

DNA, Hatch AI, scoring **HTTP** were **not** moved out of core-api into `salesnest-ai` as the only copy. Doing that would break imports until a second cutover.

To run **as the monorepo did:**

1. `salesnest-core-api` → copy `.env` from old `apps/api/.env` → `make install && make dev` (:8000)
2. `salesnest-api-gateway` → `:8080` → `CORE_API_URLS=http://127.0.0.1:8000`
3. `salesnest-web` → `.env.local` API **8080** → `npm run dev`
4. `salesnest-voice` → LiveKit env → `make dev`

Terraform/AWS under `infrastructure/` is still only in the original SalesNest repo.

---

## Junior folder maps (every service)

Each clone has `FOLDER_MAP.md` and pin pointers under **`docs/PINPOINT.md`** (from `_docs_backup`). **core-api** keeps `app/features/` — do not nest the whole Hatch tree into `dto/` / `orm/` in one PR.

E2E architecture: `salesnest-core-api/docs/ARCHITECTURE.md`. Runbook: `salesnest-core-api/docs/E2E_LOCAL_SETUP.md`. Compose: `Salesnest-Enterprise/docker-compose.yml`.

