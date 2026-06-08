# ai-orchestrator

LangGraph service for **Flow B** workspace watch — detect patterns in ingested data and draft admin alerts.

## Layout

```text
salesnest_orchestrator/
├── state.py              # WorkspaceWatchState TypedDict
└── graphs/
    └── workspace_watch.py  # load_memory → analyze → draft_alert
```

Graph nodes are implemented in `apps/api/app/ai_orchestrator/nodes/` and shared with the in-process API.

## Run locally

```bash
cd apps/api && source venv/bin/activate
pip install -r ../ai-orchestrator/requirements.txt
python -c "from salesnest_orchestrator.graphs.workspace_watch import build_graph; print(build_graph())"
```
