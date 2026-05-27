# Workplace Intelligence — Acceptance Criteria Audit

Senior dev review against Phase 1–3 criteria. Status as of this audit.

Legend: ✅ Met · ⚠️ Partial · ❌ Gap · 🔧 Fixed in this pass

---

## Phase 1 — Workplace ingestion

| Criterion | Status | Evidence |
|-----------|--------|----------|
| OAuth connect + disconnect (Slack/Gmail) | ✅ | `api/routes.py` — `/connect/{provider}/url`, `/oauth/callback`, `DELETE /connections/{provider}` |
| Admin allowlisted channels/labels only | ✅ | `sync_providers.py` — raises if empty allowlist; filters by config |
| `organization_id` on events | ✅ | `WorkplaceEvent.organization_id` + upsert |
| Idempotency `(connection_id, external_id)` | ✅ | DB `UNIQUE` + `upsert_event()` |
| `thread_id`, `channel_id`, `author_email` | ✅ | Normalized in connectors + stored |
| `occurred_at` | ✅ | From provider timestamps |
| Re-sync no duplicates | ✅ | Upsert on `connection_id` + `external_id` |
| Redaction + `body_redacted` persisted | ✅ | `redact_text()` in sync |
| No raw PII by default | 🔧 | `upsert_event` no longer stores `body_text` |
| Background job + retries + error detail | ⚠️→🔧 | SQS worker + `workplace_ingestion_jobs.retries_count`, `error_detail`; worker leaves message for SQS retry on failure |
| Slack permalink in metadata | 🔧 | `sync_slack_connection` calls `chat.getPermalink` |

---

## Phase 2 — Ingestion APIs + MCP readiness

| Criterion | Status | Evidence |
|-----------|--------|----------|
| List events by org + time (paginated) | ✅ | `GET /api/workplace/events`, internal mirror |
| Search events | 🔧 | `q` query param (ILIKE on `body_redacted`) |
| Thread by `thread_id` | ✅ | `GET .../events/thread/{thread_id}` |
| Org-scoped auth (users) | ✅ | `require_admin()` + `auth.org_id` on all admin routes |
| Internal service token | ✅ | `verify_workplace_service_token` |
| Context pack (bounded, redacted) | ✅ | `build_agent_context_pack`, limit 200–500 |
| Evidence pointers (permalink) | 🔧 | `metadata_json.permalink` + `source_url` in context pack |

MCP tools: ✅ 7 read tools in `mcp-server/mcp_server/tools/workplace.py`

---

## Phase 3 — Multi-agent + HITL

| Criterion | Status | Evidence |
|-----------|--------|----------|
| SQS worker `org_id` + window | ✅ | `worker.py` + `message_contract.py` |
| Triage | ✅ | `nodes/triage.py` |
| Pattern / theme mining | ✅ | `nodes/pattern_miner.py` |
| Mistake extraction | ✅ | `nodes/specialists.py` |
| Problem / urgency | ✅ | `nodes/specialists.py` |
| Training correlator | ⚠️→🔧 | `practice_linker` + Hatch low scores + **voice training session** snapshot in `org-context` |
| Proposal drafting | ✅ | `nodes/curriculum.py` |
| Quality gate | ✅ | `nodes/quality_check.py` |
| Checkpointing (Postgres) | ✅ | `AsyncPostgresSaver` in `graph.py` |
| HITL interrupt | ✅ | `admin_review_node` + `interrupt()` |
| Admin resume endpoint | ✅ | `PATCH .../intelligence-runs/{thread_id}/resume` → orchestrator `/resume` |
| Publish only after approval | ✅ | `maybe_publish_workplace_intelligence` — `status==completed`, decision not reject, has proposals |
| `workplace_signals` rows after approval | 🔧 | Migration + persist in publish |
| `workplace_curriculum_proposals` after approval | 🔧 | Migration + persist in publish |
| Evidence `event_ids` on signals/proposals | 🔧 | Schemas + prompts require IDs; persisted on rows |

---

## Dev verification checklist

```bash
# Phase 1
curl -H "Authorization: Bearer $ADMIN_JWT" $API/api/workplace/connections
curl -X POST .../connections/{id}/sync -d '{"mode":"incremental","days":7}'

# Phase 2
curl -H "Authorization: Bearer $ADMIN_JWT" "$API/api/workplace/events?limit=10"
curl -H "X-Service-Token: $TOKEN" "$API/api/internal/workplace/context-pack?organization_id=..."

# Phase 3
# Run intelligence worker + approve in Company DNA UI
curl -H "Authorization: Bearer $ADMIN_JWT" "$API/api/workplace/intelligence-runs?status=pending_review"
```

See [WORKPLACE_INTELLIGENCE_PIPELINE.md](WORKPLACE_INTELLIGENCE_PIPELINE.md).
