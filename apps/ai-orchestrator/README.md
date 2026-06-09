# ai-orchestrator

LangGraph deployable for **workspace watch** (Flow B) and **Hatch curriculum** generation.

## Layout

```text
apps/ai-orchestrator/
├── state.py                    # TypedDict — shared StateGraph schema
├── graph.py                    # Graph compilation, checkpointers, interface
├── edges.py                    # Conditional routing (route_if_problem)
├── nodes/                      # Granular async AI logic blocks
│   ├── context_fetcher.py      # Node 1: pull contextual thread / memory chunks
│   ├── critic_evaluator.py     # Node 2: LLM structured analysis
│   └── course_generator.py     # Node 4: micro-module draft for admin
├── prompts/                    # Centralized LLM instruction repository
│   ├── evaluator_critic.py
│   ├── course_designer.py
│   └── workspace/*.j2
├── mcp_data_services/          # MCP client factory + server adapters
├── hatch/                      # Production Hatch lesson generation
└── requirements.txt
```

The FastAPI app adds this folder to `sys.path` via `app/bootstrap_paths.py` so you can
`import hatch`, `from graph import compile_workspace_watch_graph`, etc.

## Run locally

```bash
cd apps/api && source venv/bin/activate
pip install -r ../ai-orchestrator/requirements.txt
python -c "from graph import build_graph; print(build_graph())"
```

## Graph flow (workspace watch)

```text
load_memory (context_fetcher)
    → analyze (critic_evaluator)
        → draft_alert (course_generator)  if route_if_problem
        → END                               otherwise
```

See also: `apps/api/docs/WORKSPACE_INTEGRATIONS.md`.
