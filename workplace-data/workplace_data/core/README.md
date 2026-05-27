# `core/`

Shared **domain logic** that does not call external APIs directly.

| File | Purpose |
|------|---------|
| `providers.py` | Registry of workplace providers (slack, gmail, outlook, teams), OAuth redirect URIs, env-based “configured?” checks |
| `settings.py` | Reads OAuth client IDs/secrets from environment variables |
| `context_pack.py` | `build_agent_context_pack()` — shapes redacted DB rows into Phase 2 / MCP JSON |

## Used by

- Backend routes (`GET /context-pack`)
- `workplace-intelligence` worker (via HTTP, not direct import)
