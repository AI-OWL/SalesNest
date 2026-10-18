# AI guide — LLM calls, prompts, RAG, guardrails, LangGraph, MCP, and voice

Almost every product surface uses AI. This guide explains where the AI code lives, how a model call is built, how RAG retrieval works, how output is checked before users see it, and how the voice bot fits in.

The one-line philosophy (from [`../ENGINEERING.md`](../ENGINEERING.md)): **treat model output as untrusted input.** Ground it in data you actually loaded, check it, and return nothing rather than a plausible-sounding guess.

---

## 1. Map of the AI code

| What | Where | In simple words |
|---|---|---|
| Prompt templates | `apps/api/app/prompts/**` (`.j2` Jinja files) | The text we send to models. Treated as code. |
| Prompt loader / catalog | `apps/api/app/prompts/loader.py`, `registry.py` | `render_prompt("path.j2", {"var": value})` |
| Shared OpenAI client (voice + many features) | `apps/api/app/voice/core/openai_client.py` | One reused `AsyncOpenAI` with timeouts |
| Other OpenAI calls | Next to each feature (e.g. `features/feedback/services/report_card_generator.py`, `features/hatch_leaderboard/leaderboard_ai.py`) | Feature-specific calls |
| Model names | `apps/api/app/core/config.py` → `DEFAULT_CHAT_MODEL`, `ENRICHMENT_MODEL`, `FACT_CHECK_MODEL`, `EMBEDDING_MODEL` | Change models via env, not code |
| Output checks | `apps/api/app/llm_guardrails/` | Shape checks + LLM-as-judge |
| Safety + approval harness | `apps/api/app/ai_harness/`, `apps/api/app/enterprise/safety_proxy.py`, `redaction.py` | PII/credential redaction, approval gates, grounding |
| RAG (documents → vectors → answers) | `apps/api/app/features/onboarding_rag/` | pgvector in Supabase |
| RAG over call transcripts | `apps/api/app/features/training/transcript_rag.py` | Same pipeline, for scoring long calls |
| Hatch lesson generation | `apps/ai-orchestrator/hatch/` + `apps/api/app/prompts/hatch/` | Writes lessons, quizzes, assessments |
| LangGraph workflows | `apps/ai-orchestrator/graph.py`, `nodes/`, `edges.py`, `state.py` | Multi-step agent flows (workspace watch) |
| MCP tool servers | `apps/mcp-data-services/salesnest_mcp/servers/` | Exposes HubSpot/Salesforce/Gmail/Slack/Drive as LLM tools |
| Workspace connectors + ingestion | `apps/api/app/workspace/connectors/`, `workspace/ingestion/` | OAuth'd data sources, chunking, PII masking |
| Lead / company research | `apps/api/app/features/intelligence/` (+ `research/`, `search/`) | Web search (Serper/Zenserp/Brave) + Perplexity/Gemini/OpenAI |
| Call scoring | `apps/api/app/features/scoring/engine.py`, `features/feedback/` | Grades the call, writes report card |
| Voice persona + prompt | `apps/api/app/voice/`, `apps/api/app/prompts/voice/compose.py` | Who the AI prospect is |
| Voice worker | `apps/voice-agent/salesnest_agent/` | Live audio: speech-to-text → LLM → text-to-speech |
| Scenario catalog | `apps/training-hub/training_hub/` | Built-in practice scenarios |
| Classic ML (sentiment/emotion) | `apps/api/app/services/emotion/`, `config.py` → `SENTIMENT_MODEL`, `EMOTION_MODEL` | HuggingFace transformers, lazy-loaded |

Providers and their env keys: OpenAI (`OPENAI_API_KEY`), Gemini (`GEMINI_API_KEY`), Perplexity (`PERPLEXITY_API_KEY`), Deepgram STT (`DEEPGRAM_API_KEY`, voice worker), LiveKit (`LIVEKIT_*`), Kokoro TTS (optional, `KOKORO_URL`), search APIs (`SERPER_API_KEY`, `ZENSERP_API_KEY`, `BRAVE_API_KEY`).

---

## 2. Anatomy of one LLM call in this codebase

```text
  load real data (DB rows, Company Information, transcript)       ← grounding
        │
        ▼
  render_prompt("hatch/lessons/xyz.j2", {"company": ..., "rep": ...}) ← app/prompts
        │
        ▼
  (optional) safety proxy redacts PII / credentials                ← enterprise/safety_proxy.py
        │
        ▼
  OpenAI chat call (model from settings, JSON/structured output)   ← client next to feature
        │
        ▼
  parse into a Pydantic shape                                       ← llm_guardrails/shapes
        │
        ▼
  fast checks (word counts, required fields, quiz validity)         ← llm_guardrails/gate.py
        │
        ▼
  LLM-as-judge (gpt-4o grades the gpt-4o-mini draft: grounding,     ← llm_guardrails/fact_judge.py
  relevance, safety; ship only if min score ≥ FACT_CHECK_MIN_SCORE)
        │
        ▼
  ai_harness: confidence band, "why" fields, approval gate          ← ai_harness/
  (Medium/High-risk writes need a logged human approval)
        │
        ▼
  save to DB / return to user
```

Not every call uses every step. Low-risk summaries may stop after parsing; anything a customer will see as "fact" (lessons, quizzes, Company Information) goes through the judge and harness. **Don't add a side door that skips the checks.**

### Prompts

```python
from app.prompts.loader import render_prompt
system = render_prompt(
    "hatch/tutor/chat_system.j2",
    {"rep_name": rep.name, "module": module.title},   # variables the template expects
)
```

- Find a prompt: start from `app/prompts/README.md` (has a diagram of which code uses which template) or `rg "template_name.j2" apps`.
- The ai-orchestrator package loads the **same** prompt tree (`resolve_prompts_root_from_anywhere()`), so there is one place to tune prompts.
- Never put a long prompt as a Python string inside a route.

### Models and settings

- Change models through env (`DEFAULT_CHAT_MODEL=gpt-4o-mini`, `FACT_CHECK_MODEL=gpt-4o`, …).
- `FACT_CHECK_ENABLED=false` turns off the judge (useful locally to save cost/time; never in prod).
- `SAFETY_GUARD_ENABLED`, `SAFETY_GUARD_PROVIDER` control the inline safety proxy.
- Keep timeouts bounded (see `voice/core/openai_client.py`: connect 20 s, read 120 s). A wedged call must fail, not hang the worker thread.

---

## 3. RAG — how document autofill works (`features/onboarding_rag/`)

**Goal:** an admin uploads PDFs/decks/website text about their company; we pre-fill the onboarding / Company Information form with cited values.

```text
POST /api/onboarding/rag/ingest  (files + notes)  → returns job_id
   │  runs async (background)
   ▼
extraction.py   Docling (subprocess, rich formats + OCR)  or  pypdf/docx fallback
   ▼
pipeline.py     decide tier by corpus size:
                  small  (< ONBOARDING_RAG_TIER_SMALL_TOKENS ≈ 20k tokens): skip vectors, all text in context
                  medium/large: chunk + embed + retrieve
   ▼
chunking.py     page-aware windows (CHUNK_SIZE 1200 chars, OVERLAP 150) with section metadata
   ▼
embeddings.py   OpenAI text-embedding-3-small (1536 dims) in batches
   ▼
vector_store.py INSERT into onboarding_rag_chunks (embedding vector(1536)) in Supabase pgvector
                scoped by session_id and vector_namespace ("session:<id>" or "org:<uuid>")
   ▼
field_registry.py  each form field → a retrieval query + group + auto-apply threshold
   ▼
vector_store.py  cosine similarity search, TOP_K=4 chunks per field, dedup per group
   ▼
extractor_llm.py  one LLM call per field group → { value, confidence, sources[file, page] }
   ▼
store.py        save AutofillMap + gap_report
   ▼
GET /api/onboarding/rag/status/{job_id}, GET /api/onboarding/rag/autofill-map?session_id=...
   ▼
frontend/src/features/onboarding/rag/useOnboardingRagIngest.ts  polls, seeds suggestions,
auto-applies only above the field's confidence threshold
```

Key ideas:

- **Tenant isolation:** chunks carry `organization_id` + `vector_namespace`. Retrieval only reads namespaces from `app/enterprise/tenant.py::vector_namespaces_for(session_id, org_id)`. A corpus uploaded before the org existed is claimed later with `bind_vector_session_to_org`.
- **Grounded:** every value cites file + page. No citation → low confidence → not auto-applied.
- **Embedding model and dimension must match the DB column.** If you change `EMBEDDING_MODEL`, you must also migrate `vector(1536)` in `migrations/onboarding_rag.sql` and re-embed.
- **One RAG pipeline.** Transcript RAG (`training/transcript_rag.py`) reuses it. Don't build a second chunker or vector store.
- Setup/migrations/env details: `apps/api/app/features/onboarding_rag/README.md`.

---

## 4. LangGraph and Hatch generation (`apps/ai-orchestrator/`)

This folder is **imported by the API**, not deployed separately (see `apps/api/app/bootstrap_paths.py`; the API Dockerfile copies it to `/ai-orchestrator`).

```text
apps/ai-orchestrator/
  state.py          Shared state dict schema
  graph.py          compile_workspace_watch_graph(), compile_linear_graph()
  edges.py          route_if_problem — conditional routing
  nodes/            One async function per step (context_fetcher, critic_evaluator,
                    course_generator, ingest_* for the ingestion graph, auth_* for MCP prep)
  hatch/            Production lesson generators:
                    company_dna/, pitch/, icp_understanding/, role_impact/,
                    module_assessment/ (certification, scope_guard, voice_digest),
                    new_hire_program/, custom_course/, notifications/
  mcp_data_services/  MCP client factory + Drive/Slack adapters
```

**Workspace-watch graph** (Flow B, roadmap):

```text
load_memory (context_fetcher) → analyze (critic_evaluator) ─┬─ problem found → draft_alert (course_generator) → END
                                                            └─ fine → END
```

How to think about a LangGraph node: it's a function `state -> partial state update`. Add a node by writing `nodes/my_step.py`, registering it with `graph.add_node`, and wiring edges. If `langgraph` isn't installed the compile functions return `None` (tests still pass), so always handle `None`.

**Hatch generation** is plain Python modules (`hatch/*/lesson_generator.py`) that load Company Information, chunk it (`hatch/company_dna/context_chunks.py` keeps each call focused), render prompts from `app/prompts/hatch/lessons/`, call the model, then run guardrails (`deliver_module_quiz`, `deliver_assessment_quiz`, `deliver_course_script` in `llm_guardrails/gate.py`).

---

## 5. MCP (Model Context Protocol) tools

- `apps/mcp-data-services/salesnest_mcp/servers/` — one file per data source (hubspot, salesforce, google_gmail, google_drive, google_calendar, slack, microsoft_teams, outlook, followupboss).
- They run as **stdio** servers: `python -m salesnest_mcp --server google_drive` with an access token in env.
- They import connector code from `apps/api/app/workspace/` through `salesnest_mcp/api_bootstrap.py`, so auth and data access logic exist once.
- Tokens come from the encrypted token vault: `app/services/workspace_token_vault.py`, `mcp_token_resolver.py`, encrypted with `CREDENTIALS_ENCRYPTION_KEY` (`app/core/security.py`).

---

## 6. Voice — the AI prospect on practice calls

The complete, beginner-friendly explanation is in [`../VOICE_AGENT_ARCHITECTURE.md`](../VOICE_AGENT_ARCHITECTURE.md) (read sections 1–3 and 11). Short version:

```text
Browser ──POST /api/voice/livekit/sessions/{id}/token──► API (app/voice/livekit/routes.py)
   │                                                      creates room token, session record
   │ WebRTC (mic audio)
   ▼
LiveKit Cloud room ◄──── joins as the prospect ──── apps/voice-agent worker
                                                     │ GET /api/voice/livekit/internal/sessions/{id}/agent-config
                                                     │   (header: VOICE_AGENT_INTERNAL_SECRET)
                                                     │   → system_prompt, opening_line, voice
                                                     ▼
                                Deepgram STT → OpenAI LLM → TTS, with semantic turn detection
                                                     │ on hang-up: POST transcript / complete
                                                     ▼
                                API scores the call (features/scoring, features/feedback)
```

- **Prompt composition:** `app/prompts/voice/compose.py::compose_training_system_prompt()` layers persona + scenario + `training_role_lock.j2` (the AI must always be the customer, never the salesperson) + Hatch digest.
- **Persona logic** (`app/voice/persona/`) lives in the API only; the worker never invents a scenario.
- **Worker code:** `apps/voice-agent/salesnest_agent/main.py` (entry), `assistant.py` (agent), `pipeline.py` (STT/LLM/TTS), `config_loader.py` + `api_client.py` (talks to API), `role_isolation.py` (blocks role swaps).
- **Run locally:** `cd apps/voice-agent && make install && make dev` (needs `LIVEKIT_*`, `DEEPGRAM_API_KEY`, `OPENAI_API_KEY`, `VOICE_AGENT_INTERNAL_SECRET`, `SALESNEST_API_URL`). `make console` tests with your terminal mic, no browser.
- Settings that **must match** between API and worker: `LIVEKIT_URL/API_KEY/API_SECRET`, `VOICE_AGENT_INTERNAL_SECRET`, `LIVEKIT_AGENT_NAME`.

---

## 7. Recipes

### Change what the AI says in a lesson / tutor / voice call
1. Find the template: `rg -l "a phrase you saw" apps/api/app/prompts`.
2. Edit the `.j2`. Keep variables (`{{ rep_name }}`) intact.
3. Run the related tests: `pytest tests/prompts tests/llm_guardrails -q`.
4. Try it locally end to end. For voice: start a practice call and read the worker log's agent-config.

### Add a new AI-generated field
1. Load the grounding data in the service.
2. New template in `app/prompts/<area>/`.
3. Call the model with structured (JSON) output; parse into a Pydantic shape.
4. Pass through `llm_guardrails` (shape + judge) and, if it writes customer-visible content, `ai_harness` approval.
5. Log prompt id, model, and input ids (not the full text or secrets).
6. Test with a mocked model response (see `tests/llm_guardrails/` for patterns).

### Change which model is used
Env var first (`DEFAULT_CHAT_MODEL`, etc. in `config.py`). Only touch code if that feature hard-codes a model; then move it to a setting.

---

## 8. AI-specific debugging (quick list — full playbook in [05](05_DEBUGGING_PLAYBOOK.md))

| Symptom | Check |
|---|---|
| `401` / `invalid_api_key` from OpenAI | `OPENAI_API_KEY` in `apps/api/.env` (local) or Secret Manager `salesnest-dev-OPENAI_API_KEY` (cloud) |
| `429` rate limit / quota | OpenAI usage dashboard; retries; reduce batch sizes |
| Generation "succeeds" but nothing saved | Guardrail rejected it — search logs for `GuardrailFailure` / fact-judge scores below threshold |
| Very slow generation | Judge doubles calls (`FACT_CHECK_ENABLED`); Docling OCR on big PDFs (`DOCLING_TIMEOUT_SECONDS`) |
| RAG autofill empty | Job status endpoint; `onboarding_rag_chunks` rows for the session; embedding errors in logs; small-tier skipped vectors (that's normal) |
| RAG returns another company's data | Should be impossible — check `vector_namespace` / `organization_id` on the rows and the namespaces passed to search. Treat as a security bug. |
| `type "vector" does not exist` | pgvector extension / `onboarding_rag.sql` migration not applied |
| `import hatch` / `import training_hub` fails | Start the API with `make dev` (sets `PYTHONPATH`) or call `ensure_app_paths()` in scripts |
| Voice bot silent or never joins | See the table in [`../VOICE_AGENT_ARCHITECTURE.md` §11](../VOICE_AGENT_ARCHITECTURE.md#11-when-something-goes-wrong) |
