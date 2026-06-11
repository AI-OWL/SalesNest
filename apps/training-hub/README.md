# training-hub

Predefined sales training scenarios and voice session starters for reps.

Lives as a sibling app under `apps/`; the API mounts its routes at `/api/training-hub`.

## Layout

```text
training_hub/
  routes.py              # FastAPI router
  scenario_voice_start.py
  models/scenario.py     # PredefinedScenario, DISC personality types
  data/                  # Real estate + automobile scenario catalogs
  services/              # Prompt builders for voice sessions
```

## Run

Training Hub is served by the main API — no separate process:

```bash
# From repo root
make dev

# API only
make -C apps/api dev
```

Requires `PYTHONPATH` to include this directory (set automatically in `apps/api/Makefile`).
