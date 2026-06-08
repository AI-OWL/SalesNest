# .github/

**GitHub automation** for the monorepo.

## In simple words

| Path | Purpose |
|------|---------|
| [`workflows/`](workflows/) | CI checks on PRs, deploy frontend/backend to AWS |

When `apps/ingestion-worker` and other services are implemented, add **path-filtered** workflows so only affected apps build on each PR (standard MNC practice).

See root [`MONOREPO.md`](../MONOREPO.md).
