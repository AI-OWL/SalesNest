# `migrations/`

Hand-written **SQL migrations** for Postgres (Supabase). Apply in filename order for new environments.

## Workplace-related files

| File | Purpose |
|------|---------|
| `workplace_ingestion_phase1.sql` | Connections, events, ingestion jobs |
| `workplace_ingestion_phase1_patch.sql` | OAuth state table, unique constraints |
| `workplace_intelligence_phase2.sql` | Intelligence runs table |
| `workplace_intelligence_phase2_patch.sql` | `pending_review`, `discarded` enum values |
| `workplace_intelligence_phase3_signals.sql` | `workplace_signals`, `workplace_curriculum_proposals` — **requires phase2 + patch** (FK → `workplace_intelligence_runs`) |
| `workplace_intelligence_phase4_evidence_ledger.sql` | Claim-level evidence ledger (`claim`, citations, verification status, confidence) |
| `workplace_company_dna_document_chunks_phase25.sql` | Company DNA document chunk storage for Phase 2.5 RAG evidence |
| `workplace_ingestion_drop_body_text.sql` | Drop `body_text` column (redacted-only storage) |

Mirror for LangGraph worker: `workplace-intelligence/migrations/`.

## Other domains

See filenames prefixed by feature (`company_dna`, `hatch_`, etc.) or ask in team runbooks before applying production.

## Practice

1. Test on staging first.
2. Keep backward-compatible patches in separate `*_patch.sql` files when possible.
3. Update `app/models/` to match new columns/enums.
