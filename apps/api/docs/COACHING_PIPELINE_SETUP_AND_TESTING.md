# Coaching pipeline — setup & testing guide

Step-by-step guide to configure environment variables, run database migrations, connect workspace tools, and test the full coaching intelligence flow (ingest → detect → alert → generate course).

---

## Table of contents

1. [Prerequisites](#1-prerequisites)
2. [Environment setup (API)](#2-environment-setup-api)
3. [Environment setup (Frontend)](#3-environment-setup-frontend)
4. [Database migrations](#4-database-migrations)
5. [OAuth app registration](#5-oauth-app-registration)
6. [Start local services](#6-start-local-services)
7. [Connect workspace integrations](#7-connect-workspace-integrations)
8. [Test the coaching pipeline](#8-test-the-coaching-pipeline)
9. [API reference (manual testing)](#9-api-reference-manual-testing)
10. [Verification queries](#10-verification-queries)
11. [Troubleshooting](#11-troubleshooting)

---

## 1. Prerequisites

| Requirement | Notes |
|-------------|-------|
| Node.js 18+ | Frontend (`frontend/`) |
| Python 3.11+ | API (`apps/api/`) |
| `psql` CLI | For running SQL migrations |
| Supabase project | Auth + Postgres (or local Postgres with `DB_MODE=local`) |
| Admin user | Role `admin` in SalesNest (coaching UI is admin-only) |

---

## 2. Environment setup (API)

### Step 1 — Copy the example file

```bash
cd apps/api
cp .env.example .env
```

### Step 2 — Fill required variables

Open `apps/api/.env` and set these **before** testing coaching:

#### Core (required)

| Variable | Where to get it | Used for |
|----------|-----------------|----------|
| `DIRECT_URL` | Supabase → Settings → Database → Connection string (pooler) | DB migrations, all persistence |
| `SUPABASE_URL` | Supabase → Settings → API | Auth |
| `SUPABASE_ANON_KEY` | Supabase → Settings → API | JWT validation |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API | Server-side auth ops |
| `SUPABASE_JWT_SECRET` | Supabase → Settings → API → JWT Secret | Token verification |
| `FRONTEND_URL` | Your app URL, e.g. `http://localhost:3000` | OAuth redirect URIs |
| `DEBUG` | `True` for local dev | Enables `dev-token` auth |
| `CREDENTIALS_ENCRYPTION_KEY` | Generate with command below | Encrypts OAuth tokens in DB |

Generate encryption key:

```bash
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

#### Coaching / LLM (required for course generation; optional for detection)

| Variable | Where to get it | Used for |
|----------|-----------------|----------|
| `OPENAI_API_KEY` | [platform.openai.com](https://platform.openai.com/api-keys) | LLM pattern detection + Hatch course content generation |

> **Note:** Without `OPENAI_API_KEY`, rule-based pattern detection still works. Course generation **requires** OpenAI.

#### Workspace OAuth — pick at least one chat provider

| Variable | Provider console | Used for |
|----------|------------------|----------|
| `SLACK_CLIENT_ID` | [api.slack.com/apps](https://api.slack.com/apps) | Slack message ingest |
| `SLACK_CLIENT_SECRET` | Slack app → Basic Information | Slack OAuth |
| `GOOGLE_CLIENT_ID` | [console.cloud.google.com](https://console.cloud.google.com) | Gmail, Calendar, Chat, Drive |
| `GOOGLE_CLIENT_SECRET` | Google Cloud → APIs & Services → Credentials | Google OAuth |
| `MICROSOFT_CLIENT_ID` | [portal.azure.com](https://portal.azure.com) → App registrations | Outlook, Teams |
| `MICROSOFT_CLIENT_SECRET` | Azure app → Certificates & secrets | Microsoft OAuth |
| `MICROSOFT_TENANT_ID` | `common` (multi-tenant) or your tenant ID | Microsoft OAuth |

#### CRM (optional — enriches coaching context)

| Variable | Used for |
|----------|----------|
| `HUBSPOT_CLIENT_ID` / `HUBSPOT_CLIENT_SECRET` | Deal/objection context in enricher |
| `SALESFORCE_CLIENT_ID` / `SALESFORCE_CLIENT_SECRET` | Same |

### Step 3 — Verify API loads config

```bash
cd apps/api
PYTHONPATH=. python -c "from app.config import settings; print('DB:', bool(settings.DIRECT_URL), 'OpenAI:', bool(settings.OPENAI_API_KEY), 'Slack:', bool(settings.SLACK_CLIENT_ID))"
```

---

## 3. Environment setup (Frontend)

### Step 1 — Copy the example file

```bash
cd frontend
cp .env.local.example .env.local
```

### Step 2 — Fill required variables

| Variable | Value (local) | Used for |
|----------|---------------|----------|
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | All API calls (coaching alerts, sync, OAuth) |
| `NEXT_PUBLIC_SUPABASE_URL` | Same as API `SUPABASE_URL` | Login |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same as API `SUPABASE_ANON_KEY` | Login |

### Step 3 — Restart frontend after changes

```bash
cd frontend && npm run dev
```

---

## 4. Database migrations

Run once (safe to re-run — uses `IF NOT EXISTS`):

```bash
cd /path/to/SalesNest

# Load DIRECT_URL from apps/api/.env
set -a && source apps/api/.env && set +a

psql "$DIRECT_URL" -f apps/api/migrations/workspace_integrations.sql
psql "$DIRECT_URL" -f apps/api/migrations/workspace_oauth_states.sql
psql "$DIRECT_URL" -f apps/api/migrations/workspace_coaching_alerts.sql
```

### Verify tables exist

```bash
psql "$DIRECT_URL" -c "\dt workspace_*"
```

Expected tables:

- `workspace_connections`
- `workspace_sync_runs`
- `workspace_ingest_events`
- `workspace_oauth_states`
- `workspace_coaching_alerts`
- `workspace_identity_links`
- `agent_memory_entries`

---

## 5. OAuth app registration

Redirect URI pattern (same for all providers):

```
{FRONTEND_URL}/settings/integrations/callback/{provider}
```

Local examples:

| Provider key | Redirect URI |
|--------------|--------------|
| `slack` | `http://localhost:3000/settings/integrations/callback/slack` |
| `google_chat` | `http://localhost:3000/settings/integrations/callback/google_chat` |
| `microsoft_teams` | `http://localhost:3000/settings/integrations/callback/microsoft_teams` |
| `hubspot` | `http://localhost:3000/settings/integrations/callback/hubspot` |

### Slack app scopes

Add these **Bot Token Scopes**:

- `channels:history`
- `channels:read`
- `groups:history`
- `groups:read`
- `users:read`

Install the app to your workspace before syncing.

### Google Chat API

1. Enable **Google Chat API** in Google Cloud Console
2. OAuth scopes used by SalesNest:
   - `chat.spaces.readonly`
   - `chat.messages.readonly`
   - `userinfo.email`

### Microsoft Teams app

Azure app registration → API permissions (Microsoft Graph):

- `Team.ReadBasic.All`
- `Channel.ReadBasic.All`
- `ChannelMessage.Read.All`
- `Chat.Read`
- `Chat.ReadBasic`
- `User.Read`

Grant admin consent if required by your tenant.

---

## 6. Start local services

**Terminal 1 — API:**

```bash
cd apps/api
uvicorn app.main:app --reload --port 8000
```

**Terminal 2 — Frontend:**

```bash
cd frontend
npm run dev
```

**Login options:**

- Supabase user with `admin` role, or
- Local dev: `DEBUG=True` + `Authorization: Bearer dev-token`

---

## 7. Connect workspace integrations

1. Open **`http://localhost:3000/settings/integrations`**
2. Under **Workspace tools**, connect **Slack** (recommended for first test)
3. Complete OAuth — you should land back on integrations with status **Connected**
4. Optionally connect **Google Chat** or **Microsoft Teams** for cross-channel clustering

Confirm connection via API:

```bash
curl http://localhost:8000/api/workspace/connections \
  -H "Authorization: Bearer dev-token"
```

---

## 8. Test the coaching pipeline

### Level 1 — Smoke test (no integrations)

```bash
cd apps/api && PYTHONPATH=. python -c "
import asyncio
from app.workspace.coaching.detector import detect_signals_from_payloads
from app.workspace.coaching.clusterer import cluster_signals
from app.workspace.coaching.scorer import score_cluster

async def main():
    payloads = [{
        'provider': 'slack',
        'external_id': 'test-1',
        'summary': 'lost the deal on pricing pushback — client said too expensive',
        'content': {'snippet': 'we dropped price too fast after the demo'},
        'event_type': 'slack.message',
    }]
    signals = await detect_signals_from_payloads(payloads, provider='slack', use_llm=False)
    clusters = [score_cluster(c) for c in cluster_signals(signals)]
    print('signals:', len(signals))
    for c in clusters:
        print(f'  {c.pattern_key} needs_attention={c.needs_attention}')

asyncio.run(main())
"
```

### Level 2 — End-to-end (Slack)

**Step 1 — Post test messages in Slack**

Use phrases that match `apps/api/app/workspace/coaching/patterns.py`:

| Message | Expected tags |
|---------|---------------|
| `Lost the deal — client said too expensive after pricing pushback` | `deal_loss`, `pricing_pushback` |
| `Couldn't handle the objection on the demo` | `objection_failure`, `demo_mistake` |
| `We dropped price too fast, need help with value reframing` | `pricing_pushback` |

Post **2+ messages** in the same channel for stronger clustering.

**Step 2 — Trigger sync**

UI: Integrations → Slack → **Sync now**

Or API:

```bash
curl -X POST http://localhost:8000/api/workspace/connections/slack/sync \
  -H "Authorization: Bearer dev-token"
```

Expect: `{ "ingested": N }` where `N > 0`.

**Step 3 — Check admin UI**

| Location | What to see |
|----------|-------------|
| `/workspace` | **Needs attention** panel with evidence snippets |
| `/notifications` (System tab) | `coaching_alert` notification |

**Step 4 — HITL + course generation**

1. Click **Review** or **Generate course** on an alert
2. Progress bar appears while the library job runs
3. **Open course** link appears → `/library/courses/{id}`

### Level 3 — Alert scoring rules

A cluster becomes `needs_attention` when **any** of:

- `signal_count >= 2`
- `severity` is `high` or `critical` (e.g. “lost the deal”)
- 1 signal + 2+ mapped rep profiles
- composite score `>= 4.0`

---

## 9. API reference (manual testing)

Replace `{ALERT_ID}` and `{JOB_ID}` with values from responses.

```bash
export TOKEN="dev-token"   # or your Supabase JWT
export API="http://localhost:8000"
```

| Action | Command |
|--------|---------|
| List connections | `curl "$API/api/workspace/connections" -H "Authorization: Bearer $TOKEN"` |
| Manual sync | `curl -X POST "$API/api/workspace/connections/slack/sync" -H "Authorization: Bearer $TOKEN"` |
| List alerts | `curl "$API/api/workspace/coaching-alerts?status=pending" -H "Authorization: Bearer $TOKEN"` |
| Approve alert | `curl -X POST "$API/api/workspace/coaching-alerts/{ALERT_ID}/approve" -H "Authorization: Bearer $TOKEN"` |
| Dismiss alert | `curl -X POST "$API/api/workspace/coaching-alerts/{ALERT_ID}/dismiss" -H "Authorization: Bearer $TOKEN"` |
| Generate course | `curl -X POST "$API/api/workspace/coaching-alerts/{ALERT_ID}/generate-course" -H "Authorization: Bearer $TOKEN"` |
| Poll job | `curl "$API/api/company-dna/generate-library-course/jobs/{JOB_ID}" -H "Authorization: Bearer $TOKEN"` |
| Notifications | `curl "$API/api/notifications" -H "Authorization: Bearer $TOKEN"` |

---

## 10. Verification queries

```sql
-- Recent ingested messages
SELECT provider, snippet, created_at
FROM workspace_ingest_events
ORDER BY created_at DESC
LIMIT 10;

-- Coaching alerts
SELECT id, status, pattern_key, title, signal_count, severity, created_at
FROM workspace_coaching_alerts
ORDER BY created_at DESC
LIMIT 10;

-- Identity mapping (Slack user → SalesNest profile)
SELECT provider, external_user_id, email, profile_id
FROM workspace_identity_links
ORDER BY last_seen_at DESC NULLS LAST
LIMIT 10;

-- Org coaching memory
SELECT memory_key, updated_at
FROM agent_memory_entries
WHERE memory_key LIKE 'coaching_context_%';

-- Library course job for an alert
SELECT a.title, a.generation_job_id, j.status, j.progress_pct, j.step_label
FROM workspace_coaching_alerts a
LEFT JOIN hatch_library_course_generation_jobs j ON j.id = a.generation_job_id
ORDER BY a.created_at DESC
LIMIT 5;
```

---

## 11. Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| OAuth redirect fails | `FRONTEND_URL` mismatch | Match exact redirect URI in provider console |
| `ingested: 0` | Sync cursor already past messages | Post **new** messages, sync again |
| No coaching alerts | Patterns didn’t match or score too low | Use test phrases; post 2+ messages |
| `orchestrator_unavailable` | LangGraph path not loaded | Start API via `uvicorn app.main:app` (loads `bootstrap_paths`) |
| Coaching panel empty | User not admin | Log in as `admin` role |
| Course generation fails | Missing `OPENAI_API_KEY` | Set key in `apps/api/.env`, restart API |
| Teams no messages | Old OAuth consent | Disconnect Teams, reconnect with new Graph scopes |
| Token decrypt error | Wrong `CREDENTIALS_ENCRYPTION_KEY` | Use same key that encrypted tokens; or disconnect + reconnect integrations |

---

## Quick checklist

```
[ ] apps/api/.env copied and filled (DIRECT_URL, SUPABASE_*, CREDENTIALS_ENCRYPTION_KEY)
[ ] OPENAI_API_KEY set (for course generation)
[ ] At least SLACK_CLIENT_ID + SLACK_CLIENT_SECRET set
[ ] frontend/.env.local copied (NEXT_PUBLIC_API_URL, SUPABASE_*)
[ ] Migrations applied (workspace_integrations, oauth_states, coaching_alerts)
[ ] Slack OAuth app created with correct redirect URI + scopes
[ ] Slack connected at /settings/integrations
[ ] Test messages posted in Slack
[ ] Sync returns ingested > 0
[ ] Alert visible at /workspace and /notifications
[ ] Generate course → job completes → course opens in library
```

---

## Related docs

- [WORKSPACE_INTEGRATIONS.md](./WORKSPACE_INTEGRATIONS.md) — architecture overview
- [apps/api/.env.example](../.env.example) — full API env template
- [frontend/.env.local.example](../../frontend/.env.local.example) — frontend env template
