# shared-contracts

**Why this exists:** When you split the monorepo into separate repos (`backend`, `frontend`, `mcp-server`, `workplace-data`, `workplace-intelligence`), services still need the **same JSON shapes** for HTTP and SQS messages. This folder is the single source of truth for those shapes.

## What lives here

| Path | Consumers |
|------|-----------|
| `python/salesnest_contracts/workplace.py` | Python services (optional `pip install -e shared-contracts/python`) |
| `typescript/workplace/types.ts` | Frontend (copy or publish as npm package later) |

## Main contracts

- **Context pack** — `org_id`, `metadata`, `events[].body_redacted` (Phase 2 agent input)
- **Intelligence run** — status, `summary_signals`, `coaching_patterns.proposals`
- **Event list** — legacy admin event API

## Rules

1. Change the contract here **first**, then update backend `dto.py` and frontend `types.ts` to match.
2. Do not import `backend` or `frontend` from this package.
3. Version bumps in this package should trigger coordinated releases across services.

## Install (Python)

```bash
pip install -e shared-contracts/python
```

```python
from salesnest_contracts import WorkplaceContextPackContract
```
