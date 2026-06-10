# Decoupled core business logic

Services sit between FastAPI routes and SQLAlchemy models.

| Module | Description |
|--------|-------------|
| `token_service.py` | Token decryption and OAuth automatic refresh loops |
| `notification_service.py` | WebSocket dispatch, Slack alerts, dead-letter queues |
| `lms_service.py` | Database sync for newly created course modules |

Additional domain services (`social/`, `emotion/`, `personality/`, etc.) support voice training and enrichment.
