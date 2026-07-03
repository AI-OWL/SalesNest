# Onboarding RAG Autofill

Schema-guided, field-level retrieval + structured extraction that pre-fills the team
onboarding wizard from uploaded documents (Docling), scraped sites, and pasted notes.

## Pipeline

```
upload -> extract (Docling | pypdf/docx) -> chunk (page-aware) -> embed (pgvector)
       -> per-field-group retrieval -> batched LLM extraction
       -> AutofillMap { value, confidence, autofill_policy, sources }
```

- **Latency-first:** ingestion runs async; the wizard only reads the cached `AutofillMap`.
- **Tiered:** small corpora skip ANN (all chunks in-context); medium/large use pgvector retrieval.
- **Grounded:** every field cites the source filename + page; confidence gates auto-apply.

## Files

| File | Role |
|------|------|
| `field_registry.py` | Onboarding field keys -> retrieval query, group, kind, auto-apply threshold |
| `extraction.py` | Docling (subprocess) + pypdf/docx fallback -> normalized pages/markdown |
| `chunking.py` | Page-aware windowing with section metadata |
| `embeddings.py` | OpenAI embeddings (batched) + pgvector literal formatting |
| `vector_store.py` | pgvector insert + cosine similarity search (per session) |
| `extractor_llm.py` | Batched, schema-guided group extraction (value + confidence + citations) |
| `pipeline.py` | Orchestration: extract -> tier -> chunk/embed -> retrieve -> extract -> map -> gap check |
| `gap_check.py` | Per-upload-section completeness vs required autofill fields |
| `store.py` | Jobs / documents / AutofillMap + gap_report persistence (raw SQL) |
| `routes.py` | `/api/onboarding/rag/*` endpoints |

## API

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/onboarding/rag/ingest` | Upload files (+ notes/website_text), returns `job_id` |
| GET | `/api/onboarding/rag/status/{job_id}` | Job progress + documents |
| GET | `/api/onboarding/rag/autofill-map?session_id=` | The deliverable (partial or complete) + gap_report when ready |
| GET | `/api/onboarding/rag/gap-report?session_id=` | Section completeness only (404 until extraction finishes) |
| POST | `/api/onboarding/rag/refresh-field` | Re-extract a single field |
| DELETE | `/api/onboarding/rag/session/{session_id}` | Purge a session's chunks |

## Setup

### 1. Apply the migration

Requires the `vector` extension (built into Supabase). Run against your DB:

```bash
psql "$DIRECT_URL" -f apps/api/migrations/onboarding_rag.sql
psql "$DIRECT_URL" -f apps/api/migrations/onboarding_rag_gap_report.sql
# or paste the files into the Supabase SQL editor
```

### Gap check (completeness)

After ingest completes, each of the 7 upload tabs is evaluated by **document presence**:
a section passes when at least one ingested document has that tab's `section_id` in metadata.
Results are stored in `onboarding_rag_autofill_maps.gap_report` and copied to
`profile.onboarding_data.gap_report` on `complete-team` when `rag_session_id` is provided.

See `gap_check.py` for section IDs and display labels.

### 2. Environment variables (`apps/api/.env`)

```env
ONBOARDING_RAG_ENABLED=true
EMBEDDING_MODEL=text-embedding-3-small      # must match vector(1536) in the migration
EMBEDDING_DIMENSIONS=1536

# Extraction backend: auto | docling | basic
ONBOARDING_RAG_EXTRACTION_BACKEND=auto
# Point at your local Docling project to use it (else 'auto' falls back to pypdf/docx)
DOCLING_PROJECT_DIR=C:\Users\lohet\Desktop\document analysis\sales-nest-document-upload
DOCLING_RUN_COMMAND=uv run python -m document_analysis

# Limits / tuning (optional; sensible defaults in app/core/config.py)
ONBOARDING_RAG_MAX_UPLOAD_MB=100
ONBOARDING_RAG_TIER_SMALL_TOKENS=20000
ONBOARDING_RAG_TIER_MEDIUM_TOKENS=60000
ONBOARDING_RAG_TOP_K=4
```

### 3. Docling backend (optional but recommended)

The Docling project (`sales-nest-document-upload`) is invoked in its own environment via
its local-file mode, so its heavy deps stay out of the API process. One-time:

```bash
cd "C:\Users\lohet\Desktop\document analysis\sales-nest-document-upload"
uv sync --extra dev   # first run downloads layout models
```

Without `DOCLING_PROJECT_DIR`, the pipeline uses the built-in pypdf/docx reader (PDF/DOCX
only). With it, PPTX/XLSX/HTML/images and scanned-PDF OCR are supported.

## Frontend

- `frontend/src/features/onboarding/rag/onboardingRagApi.ts` — typed client
- `frontend/src/features/onboarding/rag/onboardingRagSession.ts` — session id
- `frontend/src/features/onboarding/rag/useOnboardingRagIngest.ts` — ingest + poll + seed cache

The hook seeds `onboardingSuggestionCache` (RAG layer), which the existing
`useAutoApplyOnboardingSuggestions` consumes to silently fill empty wizard fields.
Ingestion is triggered in `TeamOnboardingFlow` alongside source analysis.
