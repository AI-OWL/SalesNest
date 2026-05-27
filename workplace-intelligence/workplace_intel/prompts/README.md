# `prompts/`

**LLM system prompts** for workplace intelligence agents.

| File | Contents |
|------|----------|
| `system.py` | All agent system prompts including `PRACTICE_LINKER_SYSTEM`, `QUALITY_CHECK_SYSTEM` |

## How to change behavior

1. Edit strings in `system.py`.
2. Restart `workplace-intelligence-worker` (no graph code change required unless you add new agents).

Do not embed long prompts inside `orchestrator.py` — keep them here for reviewability.
