# Workplace intelligence agents (LangGraph)

## Pipeline

```text
load_context → triage ──skip──→ END
                ↓ continue
         pattern_miner → parallel_specialists → merge_signals
                → practice_linker → curriculum_drafter → quality_check
                → admin_review (HITL interrupt) → persist | discard → END
```

| Folder | Purpose |
|--------|---------|
| [`nodes/`](nodes/README.md) | One specialist per file |
| [`schemas.py`](schemas.py) | Structured LLM outputs (Pydantic) |
| [`state.py`](state.py) | Graph state type |
| [`graph.py`](graph.py) | Build graph + run/resume |
| [`orchestrator.py`](orchestrator.py) | Public import surface |

## Run locally

See [`../../scripts/run_local_graph.py`](../../scripts/run_local_graph.py) and repo [`Makefile`](../../../../Makefile) targets.
