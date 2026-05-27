# `persistence/`

**Database access** for workplace tables (SQLAlchemy sessions, queries).

| File | Tables |
|------|--------|
| `data.py` | Connections, events, ingestion jobs, allowlists |
| `intelligence_data.py` | `workplace_intelligence_runs` CRUD, status updates |

## Rules

- No FastAPI `APIRouter` here.
- No Slack/Gmail API calls — only Postgres.
