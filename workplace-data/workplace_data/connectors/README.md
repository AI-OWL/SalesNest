# `connectors/`

Low-level **provider API clients**. Each file wraps one vendor’s REST/OAuth APIs.

| File | Provider | Used for |
|------|----------|----------|
| `slack.py` | Slack | Channel history, OAuth token exchange |
| `google.py` | Google | Gmail read, OAuth (Gmail / Workspace) |
| `microsoft.py` | Microsoft | Outlook mail, Teams channels, OAuth |

## Rules

- No database access here — callers pass tokens and receive normalized dicts/lists.
- No LangGraph or LLM code.
- Sync orchestration lives in `backend/.../workplace/services/sync_providers.py`.
