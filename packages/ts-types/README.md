# @salesnest/ts-types

**Shared TypeScript types** for the SalesNest frontend (and future clients).

## Purpose

Keeps the web app aligned with API payloads — same field names and enums for workspace connections, admin alerts, and future Flow B features.

## Install / link

This package is **not published to npm**. The frontend links it locally:

```json
"@salesnest/ts-types": "file:../packages/ts-types"
```

After changing types, run from `frontend/`:

```bash
npm install
```

## Usage in frontend

```typescript
import type {
  AdminAlertWire,
  WorkspaceConnectionWire,
} from '@salesnest/ts-types'

// Or subpath:
import type { AdminAlertWire } from '@salesnest/ts-types/workspace-watch'
```

`frontend/next.config.js` includes `@salesnest/ts-types` in `transpilePackages` so Next.js compiles it correctly.

## Adding new types

1. Add types in `src/` (e.g. `src/hatch.ts`).
2. Export from `src/index.ts`.
3. Mirror shapes in Python `packages/contracts` when that package exists.
4. Run `npm install` at repo root if the frontend does not pick up changes (usually hot-reload is enough).

## Files

```text
packages/ts-types/
  package.json
  src/
    index.ts
    workspace-watch.ts
```

## Status

**Active** — wired into the frontend monorepo. Expand types as new API endpoints ship.
