# CLAUDE.md — SalesNest Backend

This file provides guidance to Claude Code when working on the SalesNest backend.

## Tech Stack

- **Framework:** FastAPI (0.109.0) with Uvicorn
- **Language:** Python 3.11+
- **ORM:** SQLAlchemy 2.0 (declarative base)
- **Database:** PostgreSQL via Supabase
- **Auth:** Supabase JWT (decoded with python-jose)
- **Validation:** Pydantic v2
- **AI:** OpenAI API (Realtime for voice, GPT-4o for text), Perplexity API
- **Search:** Serper, ZenSerp, Brave APIs
- **Formatting:** Black + isort (enforced in CI)

## Directory Structure

```
backend/
├── main.py                      # FastAPI app, CORS, router registration
├── app/
│   ├── config.py                # Settings from environment variables
│   ├── database.py              # SQLAlchemy engine, session factory, Supabase clients
│   ├── models/                  # SQLAlchemy ORM models (one file per table)
│   │   ├── __init__.py          # Barrel import of ALL models
│   │   ├── profiles.py
│   │   ├── organizations.py
│   │   └── ...
│   ├── features/                # Feature modules (one directory per domain)
│   │   └── [feature]/
│   │       ├── __init__.py      # Exports router
│   │       ├── routes.py        # FastAPI route handlers (thin)
│   │       ├── schemas.py       # Pydantic request/response DTOs
│   │       ├── service.py       # Business logic layer
│   │       ├── data.py          # Database access layer (optional, for complex features)
│   │       └── ...              # Additional modules as needed
│   ├── ai/                      # AI integration modules
│   │   ├── openai_provider.py
│   │   ├── prompt_generator.py
│   │   ├── persona_generator.py
│   │   └── ...
│   ├── services/                # Cross-cutting services (email, etc.)
│   ├── utils/                   # Shared utilities
│   └── rbac/                    # Role-based access control
└── requirements.txt
```

## Separation of Concerns — Three-Layer Architecture

Every feature module MUST follow this layered architecture. **Do not blend layers.**

### Layer 1: Routes (`routes.py`)

Routes are the **HTTP interface**. They handle:
- Request parsing (FastAPI does this via Pydantic)
- Authentication (via `Depends`)
- Calling the service layer
- Returning HTTP responses and error codes

Routes do NOT:
- Contain business logic
- Query the database directly
- Import SQLAlchemy models

```python
# features/hatch/routes.py
from fastapi import APIRouter, Depends, HTTPException
from app.features.auth.dependencies import get_current_user
from .schemas import CompanyDnaRequest, CompanyDnaResponse
from .service import HatchService

router = APIRouter()

@router.post("/company-dna", response_model=CompanyDnaResponse)
async def save_company_dna(
    payload: CompanyDnaRequest,
    user: dict = Depends(get_current_user),
):
    user_id = user["sub"]
    service = HatchService()
    result = service.save_company_dna(user_id, payload)
    if not result:
        raise HTTPException(status_code=404, detail="Organization not found")
    return result
```

### Layer 2: Service (`service.py`)

The service layer contains **business logic**. It:
- Orchestrates operations across multiple data calls
- Enforces business rules (authorization, validation beyond schema)
- Calls external services (AI, email, etc.)
- Returns DTOs (not ORM models)

The service layer does NOT:
- Know about HTTP (no `HTTPException`, no status codes)
- Access `Request` or `Response` objects

```python
# features/hatch/service.py
import logging
from uuid import UUID
from app.database import get_db_session
from app.models import CompanyDna, Organization, Profile
from .schemas import CompanyDnaRequest, CompanyDnaResponse

logger = logging.getLogger(__name__)

class HatchService:
    def save_company_dna(self, user_id: str, payload: CompanyDnaRequest) -> CompanyDnaResponse | None:
        with get_db_session() as db:
            profile = db.query(Profile).filter(Profile.id == user_id).first()
            if not profile or not profile.organization_id:
                return None

            dna = db.query(CompanyDna).filter(
                CompanyDna.organization_id == profile.organization_id
            ).first()

            if dna:
                # Update existing
                for field, value in payload.model_dump(exclude_unset=True).items():
                    setattr(dna, field, value)
            else:
                # Create new
                dna = CompanyDna(
                    organization_id=profile.organization_id,
                    **payload.model_dump(),
                )
                db.add(dna)

            db.flush()
            return self._to_response(dna)

    def _to_response(self, dna: CompanyDna) -> CompanyDnaResponse:
        return CompanyDnaResponse(
            id=dna.id,
            organization_id=dna.organization_id,
            company_name=dna.company_name,
            # ... map all fields
        )
```

### Layer 3: Data Access (`data.py`) — Optional

For complex features with many queries, extract database access into a dedicated data layer. For simpler features, the service can use `get_db_session()` directly.

```python
# features/intelligence/data.py
from app.database import get_db_session
from app.models import Lead

class IntelligenceData:
    def get_lead(self, lead_id: UUID, user_id: UUID) -> Lead | None:
        with get_db_session() as db:
            return db.query(Lead).filter(
                Lead.id == lead_id,
                Lead.user_id == user_id,
            ).first()
```

### When to Use Each Pattern

| Complexity | Pattern |
|-----------|---------|
| Simple CRUD (< 3 queries) | Routes → Service (service uses `get_db_session()` directly) |
| Complex domain (multiple tables, business rules) | Routes → Service → Data |
| AI/external API integration | Routes → Service (service calls AI modules in `app/ai/`) |

## Pydantic Schemas (DTOs)

### Rules

1. **Request and response schemas are separate.** Never reuse a request schema as a response.
2. **Use explicit field types.** No `Any` — use `Optional[str]`, `list[str]`, `dict[str, Any]` only for true JSONB blobs.
3. **Validate at the boundary.** Use Pydantic validators for business constraints.
4. **`from_attributes = True`** for schemas that map from SQLAlchemy models.
5. **Enums for fixed choices.** Use `Literal` or `Enum` for status fields, not raw strings.

### Schema Template

```python
# features/hatch/schemas.py
from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field

class CompanyDnaRequest(BaseModel):
    company_name: str = Field(..., max_length=255)
    industry: str = Field(..., max_length=100)
    company_size: Optional[str] = None
    company_one_pager: Optional[str] = Field(None, max_length=5000)
    prospect_roles: list[str] = Field(default_factory=list)
    icp_description: Optional[str] = None
    sales_methodology: Optional[str] = None

class CompanyDnaResponse(BaseModel):
    id: UUID
    organization_id: UUID
    company_name: str
    industry: str
    company_size: Optional[str] = None
    prospect_roles: list[str] = []
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
```

## SQLAlchemy Models

### Rules

1. **One model per file** in `app/models/`. File name matches table name (singular): `company_dna.py` for `company_dna` table.
2. **Always register in `__init__.py`.** Import the model and add to `__all__`.
3. **UUID primary keys.** `Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)`.
4. **Timestamps on every table.** `created_at` and `updated_at` with `DateTime(timezone=True)`.
5. **Explicit relationships.** Use `back_populates` (not `backref`). Define both sides.
6. **JSONB for flexible data.** Use `Column(JSONB, nullable=True, default=dict)` or `default=list`.
7. **Foreign keys with explicit names.** `ForeignKey("table_name.column_name")`.

### Model Template

```python
# models/company_dna.py
import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class CompanyDna(Base):
    __tablename__ = "company_dna"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id"),
        nullable=False,
        unique=True,
    )
    company_name = Column(String(255), nullable=False)
    industry = Column(String(100), nullable=False)
    # ... other columns

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    organization = relationship("Organization", backref="company_dna")
```

## Authentication

### How Auth Works

1. Frontend sends `Authorization: Bearer <jwt_token>` header
2. Backend decodes JWT using `python-jose` with Supabase JWT secret
3. Decoded payload is a dict with `sub` (user UUID), `email`, `aud`, etc.

### Auth Dependency

```python
from app.features.auth.dependencies import get_current_user

@router.get("/my-resource")
async def get_resource(user: dict = Depends(get_current_user)):
    user_id = user["sub"]  # This is the UUID string
    # ...
```

### Authorization Patterns

For role-based access, check the user's profile role:

```python
def require_role(user_id: str, required_roles: list[str], db) -> Profile:
    """Verify user has one of the required roles."""
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if not profile:
        raise ValueError("Profile not found")
    if profile.role not in required_roles:
        raise ValueError("Insufficient permissions")
    return profile
```

Call from the service layer, raise `HTTPException` in the route layer.

## Database Access

### Session Management

```python
from app.database import get_db_session

# In service/data layers (context manager):
with get_db_session() as db:
    result = db.query(Model).filter(...).first()
    # Auto-commits on success, auto-rollbacks on exception

# In route handlers (dependency injection):
from app.database import get_db
@router.get("/items")
def get_items(db: Session = Depends(get_db)):
    return db.query(Item).all()
```

### Rules

1. **Prefer `get_db_session()` context manager** in service/data layers.
2. **Use `Depends(get_db)`** only in route handlers that need direct DB access (rare — prefer service layer).
3. **Never hold sessions across async boundaries.** Open, use, close within a single synchronous block.
4. **Use `.flush()` to get IDs** before commit (context manager auto-commits).

## Error Handling

### Route Layer

```python
@router.post("/resource")
async def create_resource(payload: CreateRequest, user: dict = Depends(get_current_user)):
    try:
        result = service.create(user["sub"], payload)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))

    if not result:
        raise HTTPException(status_code=404, detail="Not found")

    return result
```

### Service Layer

- Raise `ValueError` for business rule violations
- Raise `PermissionError` for authorization failures
- Log and re-raise unexpected exceptions
- Never raise `HTTPException` — that's the route layer's job

## Adding a New Feature — Checklist

1. **Create model** in `app/models/my_model.py`
2. **Register model** in `app/models/__init__.py` (import + `__all__`)
3. **Create feature directory** at `app/features/my_feature/`
4. **Create `__init__.py`** exporting the router
5. **Create `schemas.py`** with request/response Pydantic models
6. **Create `service.py`** with business logic class
7. **Create `routes.py`** with FastAPI route handlers
8. **Register router** in `main.py`: `app.include_router(routes.router, prefix="/api/my-feature", tags=["My Feature"])`
9. **Create migration SQL** if needed (for Supabase, apply via dashboard or migration file)

## Code Formatting

- **Black** for Python formatting (line length 100)
- **isort** for import sorting (profile: black)
- CI checks both — format before committing:
  ```bash
  cd backend
  black app/ main.py
  isort app/ main.py
  ```

## Local Development

```bash
cd backend
source venv/bin/activate
uvicorn main:app --reload  # localhost:8000
```

- Set `DB_MODE=local` in `.env` for local dev mode (bypasses Supabase auth, uses mock user)
- All routes work with mock auth in local mode

## AI Integration Patterns

AI modules live in `app/ai/`. When adding AI-powered features:

1. **Use existing patterns** from `persona_generator.py` or `prompt_generator.py`
2. **Use `httpx.AsyncClient`** for OpenAI API calls (not the OpenAI SDK directly for non-realtime)
3. **Request JSON responses** with `response_format={"type": "json_object"}` when parsing structured output
4. **Use `gpt-5-mini-2025-08-07`** with `reasoning_effort: "minimal"` for cost-effective structured generation (objections, insights, curriculum)
5. **Use `gpt-4o`** for complex analysis (personality profiling, deep research)
6. **Handle failures gracefully** — AI calls can fail; always have fallback behavior
7. **Log prompts and responses** at DEBUG level for troubleshooting

```python
async def generate_insights(self, context: str) -> dict:
    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
            json={
                "model": "gpt-5-mini-2025-08-07",
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": context},
                ],
                "response_format": {"type": "json_object"},
                "temperature": 0.7,
            },
            timeout=30.0,
        )
        response.raise_for_status()
        return response.json()["choices"][0]["message"]["content"]
```

## Testing Notes

- No test framework is currently set up
- When tests are added, they should follow pytest conventions
- Use fixtures for database sessions and mock users
- Test service layer independently of routes
