# apps/ai-orchestrator/

**AI workflow engine** — multi-step reasoning with memory (LangGraph).

## In simple words

Takes **already ingested** workspace events and:

1. **Classifies** behavior (e.g. weak email follow-up)  
2. **Creates** `workspace_patterns` and `admin_alerts` for managers  
3. Later: suggests Hatch modules (hand off to API/Hatch features)  

State is saved to `agent_checkpoints` so runs can **resume** after crashes.

## What belongs here

- LangGraph graphs and nodes (`flow_b_ingest` → `classify` → `alert`)  
- Prompt/context helpers for **LLM** steps  
- Company DNA **prompt chunking** (today in `apps/api/app/ai_orchestrator/hatch/company_dna/context_chunks.py`) may move here over time  

## What does *not* belong here

- OAuth or webhooks  
- Bulk Slack API polling (→ `ingestion-worker`)  
- SQLAlchemy models (stay in API layer or shared `packages` if extracted)  

## Planned layout

```text
apps/ai-orchestrator/
  src/salesnest_orchestrator/
    flow_b/
      graph.py
      nodes/
        classify.py
        alert.py
    hatch/
      company_dna/         # context chunking for course generation
```

## Depends on

- Postgres (read events, write patterns/alerts)  
- Optional: MCP tools for agent-driven fetch  
- [`packages/contracts`](../../packages/contracts/README.md)  

## Related code today

Some orchestration already lives under:

```text
apps/api/app/ai_orchestrator/
```

New Flow B graphs should start in **this app** and call into `backend` only where needed until migration finishes.

## Status

**Scaffold only.**
