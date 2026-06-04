# packages/

**Shared libraries** used by apps and the frontend. Nothing here is deployed alone.

## Packages

| Folder | npm / import name | Consumer |
|--------|-------------------|----------|
| [`ts-types/`](ts-types/README.md) | `@salesnest/ts-types` | **frontend** (active) |
| [`contracts/`](contracts/README.md) | (future) | API, workers |
| [`config/`](config/README.md) | (future) | Python apps |
| [`connectors/`](connectors/README.md) | (future) | ingestion, MCP |
| [`ingestion-core/`](ingestion-core/README.md) | (future) | ingestion-worker |

## JavaScript / TypeScript

`@salesnest/ts-types` is linked into the frontend via `file:../packages/ts-types` in `frontend/package.json`. Run `npm install` inside `frontend/` after type changes.

## Python (future)

When Python packages have code:

```bash
pip install -e packages/config -e packages/connectors
```

## Rules

1. Packages must not import from `apps/` or `frontend/`.
2. Keep packages focused — one clear responsibility each.

See [`MONOREPO.md`](../MONOREPO.md).
