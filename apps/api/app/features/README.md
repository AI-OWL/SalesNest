# Feature-driven API layer (FastAPI routers)

Domain routers mounted from `main.py`. Key groups from the architecture diagram:

## Identity & platform connection — `auth/`

| File | Description |
|------|-------------|
| `routes.py` | Next.js app login, session management, Supabase JWT |
| `oauth_slack.py` | Slack OAuth connect callback |
| `oauth_gdrive.py` | Google Workspace OAuth connect callback |

## Inbound real-time push — `webhooks/`

| File | Description |
|------|-------------|
| `router.py` | Directs paths to provider-specific handlers |
| `slack_events.py` | Fast-handshake consumer for Slack thread events |
| `gdrive_events.py` | Fallback endpoint for file modification hooks |

## Admin actions — `admin_dashboard/`

| File | Description |
|------|-------------|
| `router.py` | Fetch active flagged alerts + monitoring |
| `course_actions.py` | Single-click endpoint to resume paused LangGraph / SQS jobs |

Other feature folders (`workspace/`, `hatch_*`, `company_dna/`, etc.) follow the same pattern: `routes.py` + `service.py` + `dto.py`.
