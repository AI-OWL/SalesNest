# `agents/`

LangGraph **multi-agent pipeline** for workplace coaching intelligence.

| File | Agent role |
|------|------------|
| `orchestrator.py` | Full graph: triage → pattern miner → mistake extractor + problem spotter → curriculum drafter → **HITL interrupt** → persist/discard |
| `schemas.py` | Pydantic models for `with_structured_output()` (TriageResult, PatternMinerOutput, etc.) |

## Graph flow (happy path)

```text
load_context → triage → pattern_miner → parallel_specialists → merge_signals
  → curriculum_drafter → admin_review (interrupt) → persist
```

Prompt text is imported from [`../prompts/`](../prompts/README.md).
