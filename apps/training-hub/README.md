# training-hub

Sales training scenario catalogs and voice session starters for reps.

Lives as a sibling app under `apps/`. The API **imports** this package (playground,
voice prompts, Kia hidden-buyer). It is not mounted as its own HTTP router.

## Layout

```text
training_hub/
  scenario_voice_start.py
  models/scenario.py     # PredefinedScenario, DISC personality types
  data/                  # Real estate + automobile scenario catalogs
  services/              # Prompt builders for voice sessions
```

## Run

Used in-process by the main API — no separate process:

```bash
# From repo root
make dev

# API only
make -C apps/api dev
```

Requires `PYTHONPATH` to include this directory (set automatically in `apps/api/Makefile`).
