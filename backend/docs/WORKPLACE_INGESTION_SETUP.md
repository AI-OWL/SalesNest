# Workplace ingestion setup

## 1. Database

Run in Supabase SQL editor (in order):

1. `migrations/workplace_ingestion_phase1.sql`
2. `migrations/workplace_ingestion_phase1_patch.sql`
3. `migrations/workplace_intelligence_phase2.sql` + `phase2_patch.sql`
4. `migrations/workplace_intelligence_phase3_signals.sql`
5. `migrations/workplace_company_dna_document_chunks_phase25.sql` (enables Company DNA document evidence chunks in Workplace RAG)
6. `migrations/workplace_intelligence_phase4_evidence_ledger.sql`
7. `migrations/workplace_ingestion_drop_body_text.sql`

## 2. Backend environment

```env
FRONTEND_URL=https://salesnest.org
CREDENTIALS_ENCRYPTION_KEY=<fernet-key>

# Google
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=https://api.salesnest.org/api/workplace/oauth/callback/gmail

# Microsoft
MICROSOFT_CLIENT_ID=
MICROSOFT_CLIENT_SECRET=
MICROSOFT_TENANT_ID=common
MICROSOFT_REDIRECT_URI=https://api.salesnest.org/api/workplace/oauth/callback/outlook

# Slack
SLACK_CLIENT_ID=
SLACK_CLIENT_SECRET=
SLACK_REDIRECT_URI=https://api.salesnest.org/api/workplace/oauth/callback/slack

# Production async sync
WORKPLACE_INGESTION_SQS_QUEUE_URL=https://sqs.REGION.amazonaws.com/ACCOUNT/workplace-ingestion
WORKPLACE_INGESTION_VISIBILITY_TIMEOUT_SECONDS=240

# MCP / internal reads
WORKPLACE_INTERNAL_SERVICE_TOKEN=<long-random-secret>
```

## 3. SQS worker (production)

```bash
cd backend
PYTHONPATH=. python -m app.features.workplace.workers.ingestion_worker
```

Run as a systemd service or ECS task alongside the API.

## 4. MCP server (agents / Cursor)

```env
SALESNEST_API_URL=https://api.salesnest.org
SALESNEST_WORKPLACE_SERVICE_TOKEN=<same as WORKPLACE_INTERNAL_SERVICE_TOKEN>
```

```bash
cd mcp-server
pip install -e .
salesnest-mcp
```

## 5. Phase 2 intelligence (AI Brain)

1. Run `migrations/workplace_intelligence_phase2.sql` and `workplace_intelligence_phase2_patch.sql`
2. Set `WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL` and `AI_ORCHESTRATOR_URL` (e.g. `http://ai-orchestrator:8080`)
3. Deploy `workplace-intelligence/` (not `apps/ai-orchestrator`):
   - `pip install -e workplace-intelligence`
   - SQS worker: `workplace-intelligence-worker`
   - HITL resume API: `workplace-intelligence-api`
4. After ingestion sync with new events, an intelligence run is enqueued automatically
5. Admin reviews drafts on **Hatch → Company DNA** (`WorkplaceInsightsReviewPanel`) or `PATCH /api/workplace/intelligence-runs/{thread_id}/resume`

## 6. Verify

1. Settings → Integrations → Workplace → Connect Gmail.
2. `GET /api/workplace/connections/{id}/discovery` → pick label IDs.
3. Save allowlist → Sync now.
4. Confirm `intelligence_job_enqueued` on the ingestion job response.
5. `GET /api/workplace/intelligence-runs?status=pending_review` after the worker runs.
6. Approve in Company DNA UI; check `company_dna.ai_insights.workplace_intelligence` and draft Hatch modules.
