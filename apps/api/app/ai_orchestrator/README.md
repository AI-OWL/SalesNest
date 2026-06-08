# AI Orchestrator (future: `salesnest-ai-orchestrator`)

This package groups AI orchestration that will move to a dedicated repository later.

| Subfolder | Future repo | Contents |
|-----------|-------------|----------|
| `realtime/` | (shim) | Re-exports from `app.ai` — live voice sessions |
| `prompts/` | (shim) | Re-exports from `app.prompts` — Jinja call templates |
| `hatch/` | **here** | Hatch curriculum: Company DNA lessons, module assessment, admin alerts |

Do **not** import Hatch features from `app.ai` directly for new code — add modules under `hatch/`.
