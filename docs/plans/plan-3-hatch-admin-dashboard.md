# Plan 3: Hatch Admin Dashboard

## 1. Overview

The Hatch Admin Dashboard is a Stripe-style setup checklist that guides team owners through configuring their Hatch onboarding program before inviting new hires. When a team owner opts into Hatch, they land on a persistent checklist page. Each checklist item maps to a configuration step: defining Company DNA, selecting sales outcomes, providing product/messaging context, generating a training curriculum, setting completion rules, configuring training structure, and finally inviting new hires.

All seven checklist items must be completed before invitations can be sent. The dashboard tracks progress via a persistent sidebar checklist and stores configuration in two new database tables: `company_dna` and `hatch_config`. AI integration generates industry-specific objections and insights from the Company DNA data using the existing OpenAI pipeline.

**Cross-plan connections:**
- **Plan 2 (Invitations):** Checklist item 7 ("Invite New Hires") links to the invitation system built in Plan 2. This plan does NOT build the invitation UI -- it links to it.
- **Plan 4 (Course/Module System):** Checklist item 4 ("Generate Training Curriculum") triggers curriculum generation and displays a stub overview. The full module CRUD, editing UI, and curriculum builder are covered in Plan 4. This plan builds the trigger endpoint and a read-only curriculum overview page.

---

## 2. Database Changes

### 2.1 New Table: `company_dna`

Stores the organization's Company DNA configuration. One row per organization (unique constraint on `organization_id`).

**File:** `backend/app/models/company_dna.py`

```python
"""
Company DNA Model - Stores organization identity, ICP, and AI-generated insights for Hatch
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class CompanyDNA(Base):
    __tablename__ = "company_dna"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id"),
        nullable=False,
        unique=True,
        index=True,
    )

    # Basic company info (pre-filled from Organization where possible)
    company_name = Column(String(255), nullable=False)
    industry = Column(String(255), nullable=True)
    company_size = Column(String(100), nullable=True)  # e.g. "51-200", "201-500"
    company_one_pager = Column(Text, nullable=True)
    company_description = Column(Text, nullable=True)
    company_website = Column(String(512), nullable=True)

    # ICP / Prospect definition
    prospect_roles = Column(JSONB, nullable=True, default=list)
    # Example: ["CTO", "VP Sales", "Founder", "Head of Ops"]
    icp_description = Column(Text, nullable=True)
    prospect_company_size_range = Column(String(100), nullable=True)
    # e.g. "10-50", "51-200", "201-1000"

    # Sales methodology
    sales_methodology = Column(Text, nullable=True)
    # e.g. "MEDDIC", "Challenger Sale", "SPIN", or free text

    # AI-generated fields (populated by /generate-insights endpoint)
    ai_generated_objections = Column(JSONB, nullable=True, default=list)
    # Example: [{"objection": "...", "category": "price|timing|competitor|trust|need", "severity": "high|medium|low"}]
    ai_insights = Column(JSONB, nullable=True, default=dict)
    # Example: {"industry_trends": [...], "common_pain_points": [...], "recommended_talk_tracks": [...]}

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

### 2.2 New Table: `hatch_config`

Stores all Hatch configuration that is NOT Company DNA: sales outcomes, product context, training structure, completion rules, and checklist progress. One row per organization.

**File:** `backend/app/models/hatch_config.py`

```python
"""
Hatch Config Model - Stores Hatch onboarding program configuration
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchConfig(Base):
    __tablename__ = "hatch_config"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id"),
        nullable=False,
        unique=True,
        index=True,
    )

    # --- Item 2: Sales Outcomes ---
    sales_outcomes = Column(JSONB, nullable=True, default=list)
    # Example: ["clear_problem_articulation", "strong_discovery", "objections_handled"]
    # Admins pick 2-3 from a predefined set

    # --- Item 3: Product & Messaging Context ---
    product_description = Column(Text, nullable=True)
    core_value_proposition = Column(Text, nullable=True)
    common_objections = Column(JSONB, nullable=True, default=list)
    # Example: ["Too expensive", "Already have a solution", "Need to talk to my boss"]
    common_buying_scenarios = Column(JSONB, nullable=True, default=list)
    # Example: ["Inbound demo request", "Cold outreach follow-up", "Renewal/upsell"]

    # --- Item 6: Training Structure ---
    # Part 1: Duration
    training_duration = Column(
        String(50), nullable=True, default="standard"
    )  # "fast_track" | "standard" | "deep_ramp"

    # Part 2: Training Mix (must total 100, min 30% AI calls)
    training_mix = Column(
        JSONB, nullable=True, default=lambda: {"reading": 30, "ai_calls": 40, "quizzes": 30}
    )
    # Example: {"reading": 30, "ai_calls": 40, "quizzes": 30}

    # Part 3: Live Practice Requirements
    min_ai_calls = Column(Integer, nullable=True, default=5)
    min_passing_score = Column(Integer, nullable=True, default=70)
    # Score is 0-100

    # --- Item 5: Completion Rules ---
    must_complete_all_modules = Column(Boolean, nullable=True, default=True)
    can_skip_optional = Column(Boolean, nullable=True, default=False)
    can_retry_failed = Column(Boolean, nullable=True, default=True)

    # --- Item 4: Curriculum Generation Status ---
    curriculum_generated = Column(Boolean, nullable=False, default=False)
    # Set to True after AI generates curriculum (Plan 4 builds the actual curriculum data)

    # --- Overall Setup Status ---
    setup_completed = Column(Boolean, nullable=False, default=False)
    # True when ALL checklist items are done

    setup_checklist_progress = Column(
        JSONB,
        nullable=False,
        default=lambda: {
            "company_dna": False,
            "sales_outcomes": False,
            "product_context": False,
            "generate_curriculum": False,
            "completion_rules": False,
            "training_structure": False,
            "invite_new_hires": False,
        },
    )

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    organization = relationship("Organization", backref="hatch_config")
```

### 2.3 Model Registration

**File to modify:** `backend/app/models/__init__.py`

Add imports and `__all__` entries:

```python
from .company_dna import CompanyDNA
from .hatch_config import HatchConfig

# Add to __all__:
"CompanyDNA",
"HatchConfig",
```

### 2.4 Alembic Migration

Generate migration after models are created:

```bash
cd backend
alembic revision --autogenerate -m "add company_dna and hatch_config tables"
alembic upgrade head
```

---

## 3. Backend API

### 3.1 Feature Structure

All Hatch admin endpoints live in a new feature module:

```
backend/app/features/hatch_admin/
    __init__.py
    routes.py
    schemas.py
    service.py
    ai_insights.py
```

### 3.2 Pydantic Schemas

**File:** `backend/app/features/hatch_admin/schemas.py`

```python
"""
Hatch Admin Schemas - Request/response models for Hatch admin configuration
"""

from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator


# --- Company DNA ---

class CompanyDNACreate(BaseModel):
    company_name: str = Field(..., min_length=1, max_length=255)
    industry: Optional[str] = None
    company_size: Optional[str] = None
    company_one_pager: Optional[str] = None
    company_description: Optional[str] = None
    company_website: Optional[str] = None
    prospect_roles: Optional[List[str]] = None
    icp_description: Optional[str] = None
    prospect_company_size_range: Optional[str] = None
    sales_methodology: Optional[str] = None


class CompanyDNAResponse(BaseModel):
    id: str
    organization_id: str
    company_name: str
    industry: Optional[str] = None
    company_size: Optional[str] = None
    company_one_pager: Optional[str] = None
    company_description: Optional[str] = None
    company_website: Optional[str] = None
    prospect_roles: Optional[List[str]] = None
    icp_description: Optional[str] = None
    prospect_company_size_range: Optional[str] = None
    sales_methodology: Optional[str] = None
    ai_generated_objections: Optional[List[dict]] = None
    ai_insights: Optional[dict] = None
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class GenerateInsightsResponse(BaseModel):
    ai_generated_objections: List[dict]
    ai_insights: dict


# --- Hatch Config ---

VALID_SALES_OUTCOMES = [
    "clear_problem_articulation",
    "strong_discovery",
    "objections_handled",
    "buyer_engagement",
    "controlled_conversation_flow",
]

VALID_TRAINING_DURATIONS = ["fast_track", "standard", "deep_ramp"]


class HatchConfigUpdate(BaseModel):
    """Partial update for hatch config. All fields optional so admins can save
    one section at a time (sales outcomes, product context, training structure,
    completion rules)."""

    # Sales Outcomes (Item 2)
    sales_outcomes: Optional[List[str]] = None

    # Product & Messaging Context (Item 3)
    product_description: Optional[str] = None
    core_value_proposition: Optional[str] = None
    common_objections: Optional[List[str]] = None
    common_buying_scenarios: Optional[List[str]] = None

    # Training Structure (Item 6)
    training_duration: Optional[Literal["fast_track", "standard", "deep_ramp"]] = None
    training_mix: Optional[Dict[str, int]] = None
    min_ai_calls: Optional[int] = Field(None, ge=1, le=50)
    min_passing_score: Optional[int] = Field(None, ge=0, le=100)

    # Completion Rules (Item 5)
    must_complete_all_modules: Optional[bool] = None
    can_skip_optional: Optional[bool] = None
    can_retry_failed: Optional[bool] = None

    @field_validator("sales_outcomes")
    @classmethod
    def validate_sales_outcomes(cls, v):
        if v is not None:
            if len(v) < 2 or len(v) > 3:
                raise ValueError("Must select 2-3 sales outcomes")
            for outcome in v:
                if outcome not in VALID_SALES_OUTCOMES:
                    raise ValueError(f"Invalid sales outcome: {outcome}")
        return v

    @field_validator("training_mix")
    @classmethod
    def validate_training_mix(cls, v):
        if v is not None:
            required_keys = {"reading", "ai_calls", "quizzes"}
            if set(v.keys()) != required_keys:
                raise ValueError(f"training_mix must have keys: {required_keys}")
            total = sum(v.values())
            if total != 100:
                raise ValueError(f"training_mix must total 100, got {total}")
            if v.get("ai_calls", 0) < 30:
                raise ValueError("AI calls must be at least 30%")
            for key, val in v.items():
                if val < 0:
                    raise ValueError(f"{key} cannot be negative")
        return v


class HatchConfigResponse(BaseModel):
    id: str
    organization_id: str
    sales_outcomes: Optional[List[str]] = None
    product_description: Optional[str] = None
    core_value_proposition: Optional[str] = None
    common_objections: Optional[List[str]] = None
    common_buying_scenarios: Optional[List[str]] = None
    training_duration: Optional[str] = None
    training_mix: Optional[Dict[str, int]] = None
    min_ai_calls: Optional[int] = None
    min_passing_score: Optional[int] = None
    must_complete_all_modules: Optional[bool] = None
    can_skip_optional: Optional[bool] = None
    can_retry_failed: Optional[bool] = None
    curriculum_generated: bool = False
    setup_completed: bool = False
    setup_checklist_progress: dict
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


# --- Checklist ---

class ChecklistItemStatus(BaseModel):
    key: str
    label: str
    completed: bool
    order: int
    route: str  # Frontend route for this step


class ChecklistResponse(BaseModel):
    items: List[ChecklistItemStatus]
    completed_count: int
    total_count: int
    all_completed: bool


# --- Dashboard ---

class DashboardResponse(BaseModel):
    checklist: ChecklistResponse
    organization_name: str
    has_company_dna: bool
    has_hatch_config: bool
    invited_count: int  # Number of invitations sent (from Plan 2)
    setup_completed: bool
```

### 3.3 Service Layer

**File:** `backend/app/features/hatch_admin/service.py`

```python
"""
Hatch Admin Service - Business logic for Hatch configuration
"""

import logging
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.company_dna import CompanyDNA
from app.models.hatch_config import HatchConfig
from app.models.organizations import Organization
from app.models.profiles import Profile

logger = logging.getLogger(__name__)

CHECKLIST_ITEMS = [
    {
        "key": "company_dna",
        "label": "Define Company DNA",
        "order": 1,
        "route": "/hatch/admin/company-dna",
    },
    {
        "key": "sales_outcomes",
        "label": "Define Sales Outcomes",
        "order": 2,
        "route": "/hatch/admin/sales-outcomes",
    },
    {
        "key": "product_context",
        "label": "Product & Messaging Context",
        "order": 3,
        "route": "/hatch/admin/product-context",
    },
    {
        "key": "generate_curriculum",
        "label": "Generate Training Curriculum",
        "order": 4,
        "route": "/hatch/admin/curriculum",
    },
    {
        "key": "completion_rules",
        "label": "Set Completion Rules",
        "order": 5,
        "route": "/hatch/admin/completion-rules",
    },
    {
        "key": "training_structure",
        "label": "Configure Training Structure",
        "order": 6,
        "route": "/hatch/admin/training-structure",
    },
    {
        "key": "invite_new_hires",
        "label": "Invite New Hires",
        "order": 7,
        "route": "/hatch/admin/invite",
    },
]


class HatchAdminService:
    def __init__(self, db: Session):
        self.db = db

    def get_profile(self, user_id: UUID) -> Profile:
        profile = self.db.query(Profile).filter(Profile.id == user_id).first()
        if not profile:
            raise ValueError("Profile not found")
        return profile

    def require_owner_or_admin(self, user_id: UUID) -> Profile:
        profile = self.get_profile(user_id)
        if profile.role not in ("owner", "admin"):
            raise PermissionError("Only owners and admins can configure Hatch")
        if not profile.organization_id:
            raise ValueError("User has no organization")
        return profile

    # --- Company DNA ---

    def get_company_dna(self, organization_id: UUID) -> Optional[CompanyDNA]:
        return (
            self.db.query(CompanyDNA)
            .filter(CompanyDNA.organization_id == organization_id)
            .first()
        )

    def upsert_company_dna(self, organization_id: UUID, data: dict) -> CompanyDNA:
        existing = self.get_company_dna(organization_id)

        if existing:
            for key, value in data.items():
                if value is not None:
                    setattr(existing, key, value)
            self.db.commit()
            self.db.refresh(existing)
            return existing
        else:
            # Pre-fill from organization
            org = self.db.query(Organization).filter(
                Organization.id == organization_id
            ).first()
            dna = CompanyDNA(
                organization_id=organization_id,
                company_name=data.get("company_name") or (org.name if org else ""),
                industry=data.get("industry") or (org.industry if org else None),
                **{k: v for k, v in data.items() if k not in ("company_name", "industry") and v is not None},
            )
            self.db.add(dna)
            self.db.commit()
            self.db.refresh(dna)
            return dna

    def update_dna_ai_fields(
        self, organization_id: UUID, objections: list, insights: dict
    ) -> CompanyDNA:
        dna = self.get_company_dna(organization_id)
        if not dna:
            raise ValueError("Company DNA not found. Create it first.")
        dna.ai_generated_objections = objections
        dna.ai_insights = insights
        self.db.commit()
        self.db.refresh(dna)
        return dna

    # --- Hatch Config ---

    def get_or_create_config(self, organization_id: UUID) -> HatchConfig:
        config = (
            self.db.query(HatchConfig)
            .filter(HatchConfig.organization_id == organization_id)
            .first()
        )
        if not config:
            config = HatchConfig(organization_id=organization_id)
            self.db.add(config)
            self.db.commit()
            self.db.refresh(config)
        return config

    def update_config(self, organization_id: UUID, data: dict) -> HatchConfig:
        config = self.get_or_create_config(organization_id)
        for key, value in data.items():
            if value is not None and hasattr(config, key):
                setattr(config, key, value)
        self.db.commit()
        self.db.refresh(config)
        return config

    # --- Checklist Progress ---

    def compute_checklist_progress(self, organization_id: UUID) -> dict:
        """Recompute checklist progress from actual data, not just stored flags."""
        dna = self.get_company_dna(organization_id)
        config = self.get_or_create_config(organization_id)

        progress = {
            "company_dna": self._is_dna_complete(dna),
            "sales_outcomes": self._is_sales_outcomes_complete(config),
            "product_context": self._is_product_context_complete(config),
            "generate_curriculum": config.curriculum_generated,
            "completion_rules": self._is_completion_rules_complete(config),
            "training_structure": self._is_training_structure_complete(config),
            "invite_new_hires": False,
            # Invite status comes from Plan 2 invitation count.
            # For now, this is set to True when at least 1 invite has been sent.
            # Will be updated when Plan 2 integration is wired up.
        }

        # Persist the computed progress
        config.setup_checklist_progress = progress
        config.setup_completed = all(progress.values())
        self.db.commit()
        self.db.refresh(config)

        return progress

    def _is_dna_complete(self, dna: Optional[CompanyDNA]) -> bool:
        if not dna:
            return False
        # Minimum required fields
        return bool(
            dna.company_name
            and dna.industry
            and dna.icp_description
            and dna.prospect_roles
            and len(dna.prospect_roles) > 0
        )

    def _is_sales_outcomes_complete(self, config: HatchConfig) -> bool:
        return bool(
            config.sales_outcomes
            and isinstance(config.sales_outcomes, list)
            and 2 <= len(config.sales_outcomes) <= 3
        )

    def _is_product_context_complete(self, config: HatchConfig) -> bool:
        return bool(config.product_description and config.core_value_proposition)

    def _is_completion_rules_complete(self, config: HatchConfig) -> bool:
        # Completion rules are complete if they have been explicitly set
        return config.must_complete_all_modules is not None

    def _is_training_structure_complete(self, config: HatchConfig) -> bool:
        return bool(
            config.training_duration
            and config.training_mix
            and config.min_ai_calls is not None
            and config.min_passing_score is not None
        )

    def get_checklist(self, organization_id: UUID) -> dict:
        progress = self.compute_checklist_progress(organization_id)
        items = []
        for item_def in CHECKLIST_ITEMS:
            items.append(
                {
                    "key": item_def["key"],
                    "label": item_def["label"],
                    "completed": progress.get(item_def["key"], False),
                    "order": item_def["order"],
                    "route": item_def["route"],
                }
            )
        completed_count = sum(1 for i in items if i["completed"])
        return {
            "items": items,
            "completed_count": completed_count,
            "total_count": len(items),
            "all_completed": completed_count == len(items),
        }
```

### 3.4 AI Insights Generator

**File:** `backend/app/features/hatch_admin/ai_insights.py`

```python
"""
Hatch AI Insights Generator - Uses OpenAI to generate industry-specific
objections and insights from Company DNA data.

Follows the same pattern as backend/app/ai/persona_generator.py:
- Uses httpx.AsyncClient for OpenAI API calls
- Uses gpt-4o-mini with JSON response format
- Returns structured data
"""

import json
import logging
from typing import Dict, Tuple, List

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


class HatchInsightsGenerator:
    """
    Generates industry-specific objections and sales insights from
    Company DNA using OpenAI.
    """

    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    async def generate_insights(self, dna_data: Dict) -> Tuple[List[dict], dict]:
        """
        Generate objections and insights from Company DNA.

        Args:
            dna_data: Dict with company_name, industry, company_description,
                      icp_description, prospect_roles, sales_methodology, etc.

        Returns:
            Tuple of (objections_list, insights_dict)
            - objections_list: List of {"objection": str, "category": str, "severity": str}
            - insights_dict: {"industry_trends": [...], "common_pain_points": [...],
                              "recommended_talk_tracks": [...]}
        """
        context = self._build_context(dna_data)

        system_prompt = """You are an expert B2B sales strategist and trainer.
Given a company's DNA and ICP information, generate realistic sales objections
that their reps will encounter, along with industry-specific insights.

Return ONLY valid JSON matching the schema below. Be specific to the industry,
company size, and buyer personas described."""

        user_prompt = f"""Analyze this company's sales context and generate objections and insights:

{context}

Generate a JSON object with this exact structure:
{{
    "objections": [
        {{
            "objection": "The specific objection text a prospect would say",
            "category": "price|timing|competitor|trust|need|authority|inertia",
            "severity": "high|medium|low",
            "typical_role": "Which prospect role typically raises this"
        }}
    ],
    "insights": {{
        "industry_trends": ["Trend relevant to their sales motion (3-5 items)"],
        "common_pain_points": ["Pain points their ICP experiences (3-5 items)"],
        "recommended_talk_tracks": [
            {{
                "scenario": "Brief scenario description",
                "approach": "Recommended approach for this scenario"
            }}
        ],
        "competitive_landscape_notes": "Brief note on what competitors likely offer",
        "buying_cycle_estimate": "Typical buying cycle length for this ICP"
    }}
}}

Generate 8-12 objections covering multiple categories.
Make everything specific to their industry ({dna_data.get('industry', 'technology')})
and ICP ({dna_data.get('icp_description', 'not specified')})."""

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        "temperature": 0.7,
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                result = json.loads(content)

                objections = result.get("objections", [])
                insights = result.get("insights", {})

                return objections, insights

        except Exception as e:
            logger.error(f"OpenAI insights generation failed: {e}")
            raise

    def _build_context(self, dna_data: Dict) -> str:
        parts = []
        parts.append(f"COMPANY: {dna_data.get('company_name', 'Unknown')}")
        parts.append(f"INDUSTRY: {dna_data.get('industry', 'Not specified')}")

        if dna_data.get("company_size"):
            parts.append(f"COMPANY SIZE: {dna_data['company_size']} employees")
        if dna_data.get("company_description"):
            parts.append(f"DESCRIPTION: {dna_data['company_description']}")
        if dna_data.get("company_one_pager"):
            parts.append(f"ONE-PAGER: {dna_data['company_one_pager']}")
        if dna_data.get("company_website"):
            parts.append(f"WEBSITE: {dna_data['company_website']}")

        parts.append("\n--- TARGET BUYER ---")
        if dna_data.get("prospect_roles"):
            roles = ", ".join(dna_data["prospect_roles"])
            parts.append(f"PROSPECT ROLES: {roles}")
        if dna_data.get("icp_description"):
            parts.append(f"ICP: {dna_data['icp_description']}")
        if dna_data.get("prospect_company_size_range"):
            parts.append(
                f"TARGET COMPANY SIZE: {dna_data['prospect_company_size_range']}"
            )
        if dna_data.get("sales_methodology"):
            parts.append(f"SALES METHODOLOGY: {dna_data['sales_methodology']}")

        return "\n".join(parts)
```

### 3.5 API Routes

**File:** `backend/app/features/hatch_admin/routes.py`

```python
"""
Hatch Admin Routes - Endpoints for configuring Hatch onboarding programs
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.dependencies import get_current_user
from app.features.hatch_admin.ai_insights import HatchInsightsGenerator
from app.features.hatch_admin.schemas import (
    ChecklistResponse,
    CompanyDNACreate,
    CompanyDNAResponse,
    DashboardResponse,
    GenerateInsightsResponse,
    HatchConfigResponse,
    HatchConfigUpdate,
)
from app.features.hatch_admin.service import HatchAdminService

logger = logging.getLogger(__name__)

router = APIRouter()


def _get_service(db: Session) -> HatchAdminService:
    return HatchAdminService(db)


def _get_org_id(user: dict, db: Session) -> UUID:
    """Extract org_id from authenticated user. Raises if not owner/admin."""
    service = _get_service(db)
    profile = service.require_owner_or_admin(UUID(user["sub"]))
    return profile.organization_id


# --- Company DNA ---


@router.post("/company-dna", response_model=CompanyDNAResponse)
def upsert_company_dna(
    payload: CompanyDNACreate,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Create or update Company DNA for the organization."""
    try:
        org_id = _get_org_id(user, db)
        service = _get_service(db)
        dna = service.upsert_company_dna(org_id, payload.model_dump(exclude_none=True))
        # Recompute checklist after saving
        service.compute_checklist_progress(org_id)
        return _serialize_dna(dna)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/company-dna", response_model=CompanyDNAResponse)
def get_company_dna(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get Company DNA for the organization."""
    try:
        org_id = _get_org_id(user, db)
        service = _get_service(db)
        dna = service.get_company_dna(org_id)
        if not dna:
            raise HTTPException(status_code=404, detail="Company DNA not found")
        return _serialize_dna(dna)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/company-dna/generate-insights", response_model=GenerateInsightsResponse)
async def generate_insights(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Generate AI objections and insights from Company DNA."""
    try:
        org_id = _get_org_id(user, db)
        service = _get_service(db)
        dna = service.get_company_dna(org_id)
        if not dna:
            raise HTTPException(
                status_code=400, detail="Create Company DNA first"
            )

        # Build dict from DNA model for the AI generator
        dna_data = {
            "company_name": dna.company_name,
            "industry": dna.industry,
            "company_size": dna.company_size,
            "company_description": dna.company_description,
            "company_one_pager": dna.company_one_pager,
            "company_website": dna.company_website,
            "prospect_roles": dna.prospect_roles,
            "icp_description": dna.icp_description,
            "prospect_company_size_range": dna.prospect_company_size_range,
            "sales_methodology": dna.sales_methodology,
        }

        generator = HatchInsightsGenerator()
        objections, insights = await generator.generate_insights(dna_data)

        # Persist results
        service.update_dna_ai_fields(org_id, objections, insights)

        return GenerateInsightsResponse(
            ai_generated_objections=objections,
            ai_insights=insights,
        )

    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"AI insights generation failed: {e}")
        raise HTTPException(
            status_code=500, detail=f"Failed to generate insights: {str(e)}"
        )


# --- Hatch Config ---


@router.post("/config", response_model=HatchConfigResponse)
def update_hatch_config(
    payload: HatchConfigUpdate,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Create or update Hatch configuration (sales outcomes, product context,
    training structure, completion rules). Send only the fields you want to update."""
    try:
        org_id = _get_org_id(user, db)
        service = _get_service(db)
        config = service.update_config(org_id, payload.model_dump(exclude_none=True))
        # Recompute checklist after saving
        service.compute_checklist_progress(org_id)
        return _serialize_config(config)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/config", response_model=HatchConfigResponse)
def get_hatch_config(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get Hatch configuration for the organization."""
    try:
        org_id = _get_org_id(user, db)
        service = _get_service(db)
        config = service.get_or_create_config(org_id)
        return _serialize_config(config)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Checklist ---


@router.get("/checklist", response_model=ChecklistResponse)
def get_checklist(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get setup checklist progress."""
    try:
        org_id = _get_org_id(user, db)
        service = _get_service(db)
        return service.get_checklist(org_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Curriculum Generation (Stub for Plan 4) ---


@router.post("/generate-curriculum")
async def generate_curriculum(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Trigger AI curriculum generation from Company DNA and config.
    This is a stub -- Plan 4 will implement the actual generation logic.
    For now, it marks curriculum_generated=True in hatch_config."""
    try:
        org_id = _get_org_id(user, db)
        service = _get_service(db)

        # Verify prerequisites
        dna = service.get_company_dna(org_id)
        if not dna:
            raise HTTPException(
                status_code=400, detail="Complete Company DNA first"
            )

        config = service.get_or_create_config(org_id)
        if not service._is_sales_outcomes_complete(config):
            raise HTTPException(
                status_code=400, detail="Define sales outcomes first"
            )
        if not service._is_product_context_complete(config):
            raise HTTPException(
                status_code=400, detail="Complete product context first"
            )

        # Stub: Mark as generated
        # Plan 4 will replace this with actual AI curriculum generation
        config.curriculum_generated = True
        db.commit()

        # Recompute checklist
        service.compute_checklist_progress(org_id)

        return {
            "success": True,
            "message": "Curriculum generation triggered. Plan 4 will provide full implementation.",
            "curriculum_generated": True,
        }

    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Dashboard ---


@router.get("/dashboard", response_model=DashboardResponse)
def get_dashboard(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get aggregated dashboard data: checklist status, org info, invited count."""
    try:
        org_id = _get_org_id(user, db)
        service = _get_service(db)

        checklist = service.get_checklist(org_id)
        dna = service.get_company_dna(org_id)
        config = service.get_or_create_config(org_id)

        # Get org name
        from app.models.organizations import Organization
        org = db.query(Organization).filter(Organization.id == org_id).first()

        # Invited count -- placeholder until Plan 2 integration
        # When Plan 2 is built, query the invitations table here
        invited_count = 0

        return DashboardResponse(
            checklist=checklist,
            organization_name=org.name if org else "",
            has_company_dna=dna is not None,
            has_hatch_config=True,  # Always exists (get_or_create)
            invited_count=invited_count,
            setup_completed=config.setup_completed,
        )

    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Serialization Helpers ---


def _serialize_dna(dna) -> dict:
    return {
        "id": str(dna.id),
        "organization_id": str(dna.organization_id),
        "company_name": dna.company_name,
        "industry": dna.industry,
        "company_size": dna.company_size,
        "company_one_pager": dna.company_one_pager,
        "company_description": dna.company_description,
        "company_website": dna.company_website,
        "prospect_roles": dna.prospect_roles,
        "icp_description": dna.icp_description,
        "prospect_company_size_range": dna.prospect_company_size_range,
        "sales_methodology": dna.sales_methodology,
        "ai_generated_objections": dna.ai_generated_objections,
        "ai_insights": dna.ai_insights,
        "created_at": dna.created_at.isoformat() if dna.created_at else "",
        "updated_at": dna.updated_at.isoformat() if dna.updated_at else "",
    }


def _serialize_config(config) -> dict:
    return {
        "id": str(config.id),
        "organization_id": str(config.organization_id),
        "sales_outcomes": config.sales_outcomes,
        "product_description": config.product_description,
        "core_value_proposition": config.core_value_proposition,
        "common_objections": config.common_objections,
        "common_buying_scenarios": config.common_buying_scenarios,
        "training_duration": config.training_duration,
        "training_mix": config.training_mix,
        "min_ai_calls": config.min_ai_calls,
        "min_passing_score": config.min_passing_score,
        "must_complete_all_modules": config.must_complete_all_modules,
        "can_skip_optional": config.can_skip_optional,
        "can_retry_failed": config.can_retry_failed,
        "curriculum_generated": config.curriculum_generated,
        "setup_completed": config.setup_completed,
        "setup_checklist_progress": config.setup_checklist_progress,
        "created_at": config.created_at.isoformat() if config.created_at else "",
        "updated_at": config.updated_at.isoformat() if config.updated_at else "",
    }
```

### 3.6 Route Registration

**File to modify:** `backend/main.py`

Add the import and router registration:

```python
from app.features.hatch_admin import routes as hatch_admin_routes

# Add to the router registrations section:
app.include_router(
    hatch_admin_routes.router,
    prefix="/api/hatch/admin",
    tags=["Hatch Admin"],
)
```

### 3.7 Feature `__init__.py`

**File:** `backend/app/features/hatch_admin/__init__.py`

```python
"""
Hatch Admin Feature - Configuration dashboard for Hatch onboarding programs
"""
```

### 3.8 Complete Endpoint Summary

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/hatch/admin/company-dna` | Create/update Company DNA |
| `GET` | `/api/hatch/admin/company-dna` | Get Company DNA |
| `POST` | `/api/hatch/admin/company-dna/generate-insights` | AI generates objections/insights |
| `POST` | `/api/hatch/admin/config` | Update Hatch config (partial) |
| `GET` | `/api/hatch/admin/config` | Get Hatch config |
| `GET` | `/api/hatch/admin/checklist` | Get checklist progress |
| `POST` | `/api/hatch/admin/generate-curriculum` | Trigger curriculum generation (stub) |
| `GET` | `/api/hatch/admin/dashboard` | Aggregated dashboard data |

All endpoints require authentication via `get_current_user` and verify the user is an owner or admin with an organization.

---

## 4. AI Integration Details

### 4.1 How "Generate Insights from DNA" Works

The AI insights feature follows the same pattern as the existing `PersonaGenerator` in `backend/app/ai/persona_generator.py`:

1. **Input:** Company DNA fields are assembled into a structured text context by `HatchInsightsGenerator._build_context()`.

2. **API Call:** Uses `httpx.AsyncClient` to call OpenAI's `gpt-4o-mini` model with `response_format: {"type": "json_object"}` -- identical to the pattern in `persona_generator.py` lines 138-166.

3. **System Prompt:** Instructs the model to act as a B2B sales strategist and return structured JSON with objections and insights.

4. **User Prompt:** Includes the full Company DNA context and requests:
   - 8-12 objections categorized by type (price, timing, competitor, trust, need, authority, inertia) and severity
   - Industry trends, common pain points, recommended talk tracks, competitive notes, buying cycle estimate

5. **Output:** Parsed JSON is stored in `CompanyDNA.ai_generated_objections` and `CompanyDNA.ai_insights` JSONB columns.

6. **Error Handling:** Follows the same try/except pattern as `PersonaGenerator._generate_with_openai()`, logging errors and re-raising.

### 4.2 Where AI Data Flows

The AI-generated objections flow downstream into:
- **Persona system prompts** (Plan 4): When generating training personas, these org-specific objections feed into persona behavior
- **AI scoring** (existing): Sales outcomes from `hatch_config.sales_outcomes` define what the scoring engine evaluates
- **Curriculum generation** (Plan 4): AI uses Company DNA + objections + outcomes to generate training modules

---

## 5. Frontend Pages and Components

### 5.1 Page Structure

All Hatch admin pages live under `frontend/src/app/hatch/admin/`:

```
frontend/src/app/hatch/admin/
    page.tsx                          # Main dashboard with checklist
    layout.tsx                        # Shared layout with persistent sidebar
    company-dna/
        page.tsx                      # Company DNA form
    sales-outcomes/
        page.tsx                      # Sales outcomes selection
    product-context/
        page.tsx                      # Product & messaging form
    training-structure/
        page.tsx                      # Training structure config
    completion-rules/
        page.tsx                      # Completion rules form
    curriculum/
        page.tsx                      # Curriculum overview (stub)
    invite/
        page.tsx                      # Links to invitation system
```

### 5.2 Shared Layout with Persistent Sidebar

**File:** `frontend/src/app/hatch/admin/layout.tsx`

```tsx
'use client';

import { ReactNode } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { HatchChecklistSidebar } from '@/features/hatch-admin/components/HatchChecklistSidebar';

interface HatchAdminLayoutProps {
  children: ReactNode;
}

export default function HatchAdminLayout({ children }: HatchAdminLayoutProps) {
  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen bg-gradient-surface">
          <div className="flex">
            {/* Persistent Checklist Sidebar */}
            <aside className="w-80 min-h-screen border-r border-border bg-card/50 p-6 sticky top-0">
              <HatchChecklistSidebar />
            </aside>

            {/* Main Content Area */}
            <main className="flex-1 p-8 max-w-4xl">
              {children}
            </main>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
```

### 5.3 Main Dashboard Page

**File:** `frontend/src/app/hatch/admin/page.tsx`

The main dashboard shows:
- Welcome header with organization name
- Overall progress ring (X/7 completed)
- Quick-action cards for each incomplete step
- Summary stats (invited count, setup status)
- "Complete Setup" CTA when all items done

Key elements:
- Uses `useHatchAdminStore` to fetch dashboard data
- Renders `ProgressRing` component showing completion
- Maps checklist items to clickable cards with status indicators
- Links to each sub-page via Next.js router

### 5.4 Company DNA Page

**File:** `frontend/src/app/hatch/admin/company-dna/page.tsx`

Multi-section form with:
- **Company Info Section:** company_name (pre-filled), industry (pre-filled), company_size (dropdown), company_website (input), company_one_pager (textarea), company_description (textarea)
- **Target Buyer Section:** prospect_roles (multi-select/tag input), icp_description (textarea), prospect_company_size_range (dropdown)
- **Sales Approach Section:** sales_methodology (select + free text)
- **AI Insights Section:** "Generate Insights" button that calls `/generate-insights` and shows results (objections table, insights cards)
- Save button calls `POST /api/hatch/admin/company-dna`

Uses existing UI components: `Card`, `Input`, `Button`, `Label`, `Select` from `frontend/src/components/ui/`.

### 5.5 Sales Outcomes Page

**File:** `frontend/src/app/hatch/admin/sales-outcomes/page.tsx`

Interactive selection UI:
- 5 outcome cards displayed in a grid
- Each card has an icon, title, and description
- Toggle selection (2-3 required, validated client-side)
- Selected cards get a highlighted border and checkmark
- Save button calls `POST /api/hatch/admin/config` with `{ sales_outcomes: [...] }`

Predefined outcomes:
1. "Clear Problem Articulation" -- Rep clearly identifies and articulates the prospect's problem
2. "Strong Discovery" -- Rep asks insightful discovery questions
3. "Objections Handled Confidently" -- Rep handles objections without hesitation
4. "Buyer Engagement" -- Prospect asks questions and shows interest
5. "Controlled Conversation Flow" -- Rep guides the conversation effectively

### 5.6 Product Context Page

**File:** `frontend/src/app/hatch/admin/product-context/page.tsx`

Simple form with:
- "What are you selling?" (textarea, `product_description`)
- "Core value proposition" (textarea, `core_value_proposition`)
- "Common objections your reps face" (dynamic list, add/remove items, `common_objections`)
- "Common buying scenarios" (dynamic list, add/remove items, `common_buying_scenarios`)
- Save button calls `POST /api/hatch/admin/config`

### 5.7 Training Structure Page

**File:** `frontend/src/app/hatch/admin/training-structure/page.tsx`

Four-part configuration page:

**Part 1 - Training Duration:**
Three selectable cards:
- Fast Track (2-3 days) -- icon: lightning bolt
- Standard (1 week) -- icon: clock
- Deep Ramp (2-3 weeks) -- icon: mountain

**Part 2 - Training Mix:**
Three sliders for Reading %, AI Calls %, Quizzes %:
- Uses custom `TrainingMixSlider` component
- Sliders are linked so total always equals 100%
- AI Calls has a minimum floor of 30%
- Visual pie chart or bar showing the distribution

**Part 3 - Live Practice Requirements:**
- Minimum AI calls (number input, `min_ai_calls`)
- Minimum passing score (number input with 0-100 range, `min_passing_score`)

**Part 4 - Module Completion Rules (moved here from Item 5):**
This section is visually grouped within Training Structure but saves to the same config fields.

Save button calls `POST /api/hatch/admin/config` with all training structure fields.

### 5.8 Completion Rules Page

**File:** `frontend/src/app/hatch/admin/completion-rules/page.tsx`

Toggle/checkbox form:
- "Must complete all modules" (toggle, `must_complete_all_modules`)
- "Can skip optional modules" (toggle, `can_skip_optional`)
- "Can retry failed modules" (toggle, `can_retry_failed`)
- Save button calls `POST /api/hatch/admin/config`

### 5.9 Curriculum Overview Page (Stub for Plan 4)

**File:** `frontend/src/app/hatch/admin/curriculum/page.tsx`

Shows:
- If curriculum not generated: "Generate Curriculum" button + prerequisites checklist (DNA, outcomes, product context must be done)
- If curriculum generated: read-only list of generated modules (stub data for now)
- "Edit Curriculum" button (disabled, labeled "Coming in Phase 2")
- Calls `POST /api/hatch/admin/generate-curriculum` to trigger generation

### 5.10 Invite Page (Links to Plan 2)

**File:** `frontend/src/app/hatch/admin/invite/page.tsx`

Shows:
- Status message: if setup is complete, show invite UI link; if not, show which steps remain
- "Invite New Hires" button links to `/team/invite` (Plan 2 route)
- Count of invitations already sent
- Note: The actual invitation form/modal is built in Plan 2. This page is a gateway.

### 5.11 Feature Components

All Hatch admin components live in `frontend/src/features/hatch-admin/components/`:

```
frontend/src/features/hatch-admin/
    components/
        HatchChecklistSidebar.tsx     # Persistent sidebar with checklist items
        ChecklistItem.tsx             # Single checklist item with status indicator
        ProgressRing.tsx              # Circular progress indicator (X/7)
        TrainingMixSlider.tsx         # Linked triple slider for training mix
        TrainingDurationCard.tsx      # Selectable duration option card
        SalesOutcomeCard.tsx          # Selectable outcome card with toggle
        DynamicListInput.tsx          # Add/remove list items (for objections, scenarios)
        InsightsDisplay.tsx           # Display AI-generated insights and objections
        SetupCompleteBanner.tsx       # Success banner when all items completed
    api/
        index.ts                      # API client functions
    index.ts                          # Barrel export
```

#### HatchChecklistSidebar

```tsx
// Key behavior:
// - Fetches checklist from store on mount
// - Renders ordered list of ChecklistItem components
// - Highlights current page (matches pathname to item.route)
// - Shows overall progress bar at top
// - "Complete" items show green check, "incomplete" show empty circle
// - Current item shows blue highlight
// - Items link to their respective routes via next/navigation
```

#### ChecklistItem

```tsx
interface ChecklistItemProps {
  label: string;
  completed: boolean;
  active: boolean;     // Currently viewing this step
  route: string;
  order: number;
}
// Renders: order number | status icon | label
// Uses framer-motion for check animation on completion
```

#### ProgressRing

```tsx
interface ProgressRingProps {
  completed: number;
  total: number;
  size?: number;       // px, default 120
}
// SVG circular progress ring
// Center text: "X/7"
// Color transitions: red (0-2) -> yellow (3-5) -> green (6-7)
```

#### TrainingMixSlider

```tsx
interface TrainingMixSliderProps {
  value: { reading: number; ai_calls: number; quizzes: number };
  onChange: (value: { reading: number; ai_calls: number; quizzes: number }) => void;
  minAiCalls?: number;  // Default 30
}
// Three linked range sliders
// When one slider moves, the others adjust proportionally to keep total at 100
// AI calls slider has a minimum floor (30%)
// Shows percentage labels next to each slider
// Visual bar chart below showing distribution
```

### 5.12 Feature API Client

**File:** `frontend/src/features/hatch-admin/api/index.ts`

```typescript
/**
 * Hatch Admin API Client
 *
 * Uses the authFetch pattern from frontend/src/lib/api/authFetch.ts
 */

import { api } from '@/lib/api/authFetch';

// --- Types ---

export interface CompanyDNA {
  id: string;
  organization_id: string;
  company_name: string;
  industry: string | null;
  company_size: string | null;
  company_one_pager: string | null;
  company_description: string | null;
  company_website: string | null;
  prospect_roles: string[] | null;
  icp_description: string | null;
  prospect_company_size_range: string | null;
  sales_methodology: string | null;
  ai_generated_objections: Array<{
    objection: string;
    category: string;
    severity: string;
    typical_role?: string;
  }> | null;
  ai_insights: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyDNAInput {
  company_name: string;
  industry?: string;
  company_size?: string;
  company_one_pager?: string;
  company_description?: string;
  company_website?: string;
  prospect_roles?: string[];
  icp_description?: string;
  prospect_company_size_range?: string;
  sales_methodology?: string;
}

export interface HatchConfig {
  id: string;
  organization_id: string;
  sales_outcomes: string[] | null;
  product_description: string | null;
  core_value_proposition: string | null;
  common_objections: string[] | null;
  common_buying_scenarios: string[] | null;
  training_duration: string | null;
  training_mix: { reading: number; ai_calls: number; quizzes: number } | null;
  min_ai_calls: number | null;
  min_passing_score: number | null;
  must_complete_all_modules: boolean | null;
  can_skip_optional: boolean | null;
  can_retry_failed: boolean | null;
  curriculum_generated: boolean;
  setup_completed: boolean;
  setup_checklist_progress: Record<string, boolean>;
  created_at: string;
  updated_at: string;
}

export interface HatchConfigInput {
  sales_outcomes?: string[];
  product_description?: string;
  core_value_proposition?: string;
  common_objections?: string[];
  common_buying_scenarios?: string[];
  training_duration?: 'fast_track' | 'standard' | 'deep_ramp';
  training_mix?: { reading: number; ai_calls: number; quizzes: number };
  min_ai_calls?: number;
  min_passing_score?: number;
  must_complete_all_modules?: boolean;
  can_skip_optional?: boolean;
  can_retry_failed?: boolean;
}

export interface ChecklistItem {
  key: string;
  label: string;
  completed: boolean;
  order: number;
  route: string;
}

export interface ChecklistData {
  items: ChecklistItem[];
  completed_count: number;
  total_count: number;
  all_completed: boolean;
}

export interface DashboardData {
  checklist: ChecklistData;
  organization_name: string;
  has_company_dna: boolean;
  has_hatch_config: boolean;
  invited_count: number;
  setup_completed: boolean;
}

export interface GenerateInsightsResult {
  ai_generated_objections: Array<{
    objection: string;
    category: string;
    severity: string;
    typical_role?: string;
  }>;
  ai_insights: Record<string, unknown>;
}

// --- API Functions ---

export async function getCompanyDNA() {
  return api.get<CompanyDNA>('/api/hatch/admin/company-dna');
}

export async function saveCompanyDNA(data: CompanyDNAInput) {
  return api.post<CompanyDNA>('/api/hatch/admin/company-dna', data);
}

export async function generateInsights() {
  return api.post<GenerateInsightsResult>(
    '/api/hatch/admin/company-dna/generate-insights'
  );
}

export async function getHatchConfig() {
  return api.get<HatchConfig>('/api/hatch/admin/config');
}

export async function saveHatchConfig(data: HatchConfigInput) {
  return api.post<HatchConfig>('/api/hatch/admin/config', data);
}

export async function getChecklist() {
  return api.get<ChecklistData>('/api/hatch/admin/checklist');
}

export async function triggerCurriculumGeneration() {
  return api.post<{ success: boolean; message: string }>(
    '/api/hatch/admin/generate-curriculum'
  );
}

export async function getDashboard() {
  return api.get<DashboardData>('/api/hatch/admin/dashboard');
}
```

---

## 6. Frontend Store

**File:** `frontend/src/store/hatchAdminStore.ts`

```typescript
/**
 * Hatch Admin Store
 *
 * Manages state for the Hatch admin setup dashboard.
 * Follows the same Zustand pattern as authStore.ts, onboardingStore.ts, etc.
 */

import { create } from 'zustand';
import {
  type CompanyDNA,
  type CompanyDNAInput,
  type HatchConfig,
  type HatchConfigInput,
  type ChecklistData,
  type DashboardData,
  type GenerateInsightsResult,
  getCompanyDNA,
  saveCompanyDNA,
  generateInsights,
  getHatchConfig,
  saveHatchConfig,
  getChecklist,
  triggerCurriculumGeneration,
  getDashboard,
} from '@/features/hatch-admin/api';

interface HatchAdminState {
  // Data
  companyDNA: CompanyDNA | null;
  hatchConfig: HatchConfig | null;
  checklist: ChecklistData | null;
  dashboard: DashboardData | null;

  // Loading states
  loading: boolean;
  saving: boolean;
  generatingInsights: boolean;
  generatingCurriculum: boolean;

  // Error state
  error: string | null;

  // Actions
  fetchDashboard: () => Promise<void>;
  fetchChecklist: () => Promise<void>;
  fetchCompanyDNA: () => Promise<void>;
  fetchHatchConfig: () => Promise<void>;

  saveCompanyDNA: (data: CompanyDNAInput) => Promise<boolean>;
  saveHatchConfig: (data: HatchConfigInput) => Promise<boolean>;

  generateInsights: () => Promise<GenerateInsightsResult | null>;
  generateCurriculum: () => Promise<boolean>;

  clearError: () => void;
}

export const useHatchAdminStore = create<HatchAdminState>((set, get) => ({
  // Initial state
  companyDNA: null,
  hatchConfig: null,
  checklist: null,
  dashboard: null,
  loading: false,
  saving: false,
  generatingInsights: false,
  generatingCurriculum: false,
  error: null,

  // --- Fetch Actions ---

  fetchDashboard: async () => {
    set({ loading: true, error: null });
    try {
      const result = await getDashboard();
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({
        dashboard: result.data,
        checklist: result.data?.checklist ?? null,
        loading: false,
      });
    } catch (err) {
      set({ error: 'Failed to load dashboard', loading: false });
    }
  },

  fetchChecklist: async () => {
    try {
      const result = await getChecklist();
      if (result.data) {
        set({ checklist: result.data });
      }
    } catch (err) {
      console.error('Failed to fetch checklist:', err);
    }
  },

  fetchCompanyDNA: async () => {
    set({ loading: true, error: null });
    try {
      const result = await getCompanyDNA();
      if (result.status === 404) {
        // No DNA yet, that's fine
        set({ companyDNA: null, loading: false });
        return;
      }
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({ companyDNA: result.data, loading: false });
    } catch (err) {
      set({ error: 'Failed to load Company DNA', loading: false });
    }
  },

  fetchHatchConfig: async () => {
    set({ loading: true, error: null });
    try {
      const result = await getHatchConfig();
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({ hatchConfig: result.data, loading: false });
    } catch (err) {
      set({ error: 'Failed to load config', loading: false });
    }
  },

  // --- Save Actions ---

  saveCompanyDNA: async (data: CompanyDNAInput) => {
    set({ saving: true, error: null });
    try {
      const result = await saveCompanyDNA(data);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      set({ companyDNA: result.data, saving: false });
      // Refresh checklist after save
      get().fetchChecklist();
      return true;
    } catch (err) {
      set({ error: 'Failed to save Company DNA', saving: false });
      return false;
    }
  },

  saveHatchConfig: async (data: HatchConfigInput) => {
    set({ saving: true, error: null });
    try {
      const result = await saveHatchConfig(data);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      set({ hatchConfig: result.data, saving: false });
      // Refresh checklist after save
      get().fetchChecklist();
      return true;
    } catch (err) {
      set({ error: 'Failed to save config', saving: false });
      return false;
    }
  },

  // --- AI Actions ---

  generateInsights: async () => {
    set({ generatingInsights: true, error: null });
    try {
      const result = await generateInsights();
      if (result.error) {
        set({ error: result.error, generatingInsights: false });
        return null;
      }
      // Refresh DNA to get updated AI fields
      get().fetchCompanyDNA();
      set({ generatingInsights: false });
      return result.data;
    } catch (err) {
      set({ error: 'Failed to generate insights', generatingInsights: false });
      return null;
    }
  },

  generateCurriculum: async () => {
    set({ generatingCurriculum: true, error: null });
    try {
      const result = await triggerCurriculumGeneration();
      if (result.error) {
        set({ error: result.error, generatingCurriculum: false });
        return false;
      }
      set({ generatingCurriculum: false });
      // Refresh checklist and config
      get().fetchChecklist();
      get().fetchHatchConfig();
      return true;
    } catch (err) {
      set({ error: 'Failed to generate curriculum', generatingCurriculum: false });
      return false;
    }
  },

  clearError: () => set({ error: null }),
}));
```

---

## 7. Flow Diagram

```
                    HATCH ADMIN SETUP FLOW
                    ======================

  Owner opts into Hatch
          |
          v
  +-------------------+
  | /hatch/admin      |  <-- Main Dashboard
  | (Setup Checklist)  |      Shows progress ring, welcome message
  +-------------------+
          |
          | Persistent sidebar visible on ALL sub-pages
          | Sidebar shows: [1] [2] [3] [4] [5] [6] [7]
          |                 ^current step highlighted
          v
  +----------------------------------------------+
  |                                              |
  |  STEP 1: Company DNA (/hatch/admin/company-dna)
  |  - Fill company info (pre-filled from org)   |
  |  - Define ICP and prospect roles             |
  |  - Set sales methodology                     |
  |  - [Generate AI Insights] button             |
  |    --> POST /api/hatch/admin/company-dna/generate-insights
  |    --> OpenAI gpt-4o-mini generates objections + insights
  |    --> Results displayed inline               |
  |  - [Save & Continue]                         |
  |    --> POST /api/hatch/admin/company-dna     |
  |                                              |
  +----------------------------------------------+
          |
          v
  +----------------------------------------------+
  |                                              |
  |  STEP 2: Sales Outcomes (/hatch/admin/sales-outcomes)
  |  - Select 2-3 outcomes from 5 options        |
  |  - Toggle cards on/off                       |
  |  - [Save & Continue]                         |
  |    --> POST /api/hatch/admin/config          |
  |         { sales_outcomes: [...] }            |
  |                                              |
  +----------------------------------------------+
          |
          v
  +----------------------------------------------+
  |                                              |
  |  STEP 3: Product Context (/hatch/admin/product-context)
  |  - Product description textarea              |
  |  - Core value proposition textarea           |
  |  - Common objections (add/remove list)       |
  |  - Common buying scenarios (add/remove list) |
  |  - [Save & Continue]                         |
  |    --> POST /api/hatch/admin/config          |
  |                                              |
  +----------------------------------------------+
          |
          v
  +----------------------------------------------+
  |                                              |
  |  STEP 4: Generate Curriculum (/hatch/admin/curriculum)
  |  - Prerequisites check (steps 1-3 complete?) |
  |  - [Generate Curriculum] button              |
  |    --> POST /api/hatch/admin/generate-curriculum
  |    --> Stub in Plan 3, full impl in Plan 4   |
  |  - Shows curriculum overview (read-only)     |
  |  - "Edit Curriculum" disabled (Plan 4)       |
  |                                              |
  +----------------------------------------------+
          |
          v
  +----------------------------------------------+
  |                                              |
  |  STEP 5: Completion Rules (/hatch/admin/completion-rules)
  |  - Must complete all modules (toggle)        |
  |  - Can skip optional (toggle)                |
  |  - Can retry failed (toggle)                 |
  |  - [Save & Continue]                         |
  |    --> POST /api/hatch/admin/config          |
  |                                              |
  +----------------------------------------------+
          |
          v
  +----------------------------------------------+
  |                                              |
  |  STEP 6: Training Structure (/hatch/admin/training-structure)
  |  - Duration: Fast Track | Standard | Deep Ramp
  |  - Training Mix: Reading % / AI Calls % / Quizzes %
  |    (linked sliders, total=100, AI min 30%)   |
  |  - Min AI calls (number)                     |
  |  - Min passing score (0-100)                 |
  |  - [Save & Continue]                         |
  |    --> POST /api/hatch/admin/config          |
  |                                              |
  +----------------------------------------------+
          |
          v
  +----------------------------------------------+
  |                                              |
  |  STEP 7: Invite New Hires (/hatch/admin/invite)
  |  - Shows setup completion status             |
  |  - If all steps done:                        |
  |    --> Link to /team/invite (Plan 2)         |
  |  - If steps remain:                          |
  |    --> Shows which steps are incomplete       |
  |  - Invited count display                     |
  |                                              |
  +----------------------------------------------+
          |
          v
  Setup Complete!
  --> setup_completed = true in hatch_config
  --> Admin can now invite reps who get Hatch onboarding
```

---

## 8. Complete File List

### 8.1 New Files to Create

**Backend:**

| # | File Path | Purpose |
|---|-----------|---------|
| 1 | `backend/app/models/company_dna.py` | CompanyDNA SQLAlchemy model |
| 2 | `backend/app/models/hatch_config.py` | HatchConfig SQLAlchemy model |
| 3 | `backend/app/features/hatch_admin/__init__.py` | Feature module init |
| 4 | `backend/app/features/hatch_admin/schemas.py` | Pydantic request/response schemas |
| 5 | `backend/app/features/hatch_admin/service.py` | Business logic service |
| 6 | `backend/app/features/hatch_admin/ai_insights.py` | OpenAI insights generator |
| 7 | `backend/app/features/hatch_admin/routes.py` | FastAPI route handlers |

**Frontend Pages:**

| # | File Path | Purpose |
|---|-----------|---------|
| 8 | `frontend/src/app/hatch/admin/layout.tsx` | Shared layout with sidebar |
| 9 | `frontend/src/app/hatch/admin/page.tsx` | Main dashboard |
| 10 | `frontend/src/app/hatch/admin/company-dna/page.tsx` | Company DNA form |
| 11 | `frontend/src/app/hatch/admin/sales-outcomes/page.tsx` | Sales outcomes selection |
| 12 | `frontend/src/app/hatch/admin/product-context/page.tsx` | Product & messaging form |
| 13 | `frontend/src/app/hatch/admin/training-structure/page.tsx` | Training structure config |
| 14 | `frontend/src/app/hatch/admin/completion-rules/page.tsx` | Completion rules form |
| 15 | `frontend/src/app/hatch/admin/curriculum/page.tsx` | Curriculum overview stub |
| 16 | `frontend/src/app/hatch/admin/invite/page.tsx` | Invite gateway page |

**Frontend Feature Components:**

| # | File Path | Purpose |
|---|-----------|---------|
| 17 | `frontend/src/features/hatch-admin/components/HatchChecklistSidebar.tsx` | Persistent checklist sidebar |
| 18 | `frontend/src/features/hatch-admin/components/ChecklistItem.tsx` | Individual checklist item |
| 19 | `frontend/src/features/hatch-admin/components/ProgressRing.tsx` | Circular progress indicator |
| 20 | `frontend/src/features/hatch-admin/components/TrainingMixSlider.tsx` | Linked triple slider |
| 21 | `frontend/src/features/hatch-admin/components/TrainingDurationCard.tsx` | Selectable duration card |
| 22 | `frontend/src/features/hatch-admin/components/SalesOutcomeCard.tsx` | Selectable outcome card |
| 23 | `frontend/src/features/hatch-admin/components/DynamicListInput.tsx` | Add/remove list items |
| 24 | `frontend/src/features/hatch-admin/components/InsightsDisplay.tsx` | AI insights display |
| 25 | `frontend/src/features/hatch-admin/components/SetupCompleteBanner.tsx` | Completion success banner |
| 26 | `frontend/src/features/hatch-admin/components/index.ts` | Barrel export |

**Frontend API and Store:**

| # | File Path | Purpose |
|---|-----------|---------|
| 27 | `frontend/src/features/hatch-admin/api/index.ts` | API client functions |
| 28 | `frontend/src/features/hatch-admin/index.ts` | Feature barrel export |
| 29 | `frontend/src/store/hatchAdminStore.ts` | Zustand store |

### 8.2 Existing Files to Modify

| # | File Path | Change |
|---|-----------|--------|
| 1 | `backend/app/models/__init__.py` | Add `CompanyDNA` and `HatchConfig` imports and `__all__` entries |
| 2 | `backend/main.py` | Import `hatch_admin_routes` and register with `app.include_router(prefix="/api/hatch/admin")` |

---

## 9. Implementation Order

### Phase 1: Database Layer (Backend)

**Step 1:** Create `backend/app/models/company_dna.py` with the `CompanyDNA` model.

**Step 2:** Create `backend/app/models/hatch_config.py` with the `HatchConfig` model.

**Step 3:** Update `backend/app/models/__init__.py` to import and export both new models.

**Step 4:** Generate and run Alembic migration:
```bash
cd backend
alembic revision --autogenerate -m "add company_dna and hatch_config tables"
alembic upgrade head
```

### Phase 2: Backend Feature Module

**Step 5:** Create `backend/app/features/hatch_admin/__init__.py`.

**Step 6:** Create `backend/app/features/hatch_admin/schemas.py` with all Pydantic schemas (CompanyDNACreate, CompanyDNAResponse, HatchConfigUpdate, HatchConfigResponse, ChecklistResponse, DashboardResponse, GenerateInsightsResponse).

**Step 7:** Create `backend/app/features/hatch_admin/service.py` with `HatchAdminService` class (all business logic: CRUD, checklist computation, validation).

**Step 8:** Create `backend/app/features/hatch_admin/ai_insights.py` with `HatchInsightsGenerator` class (OpenAI integration).

**Step 9:** Create `backend/app/features/hatch_admin/routes.py` with all 8 endpoints.

**Step 10:** Update `backend/main.py` to register the router:
```python
from app.features.hatch_admin import routes as hatch_admin_routes
app.include_router(hatch_admin_routes.router, prefix="/api/hatch/admin", tags=["Hatch Admin"])
```

**Step 11:** Test all endpoints with curl/httpie/Postman:
- POST/GET company-dna
- POST generate-insights (requires OpenAI key)
- POST/GET config
- GET checklist
- POST generate-curriculum
- GET dashboard

### Phase 3: Frontend API and Store

**Step 12:** Create `frontend/src/features/hatch-admin/api/index.ts` with all API client functions and TypeScript types.

**Step 13:** Create `frontend/src/store/hatchAdminStore.ts` with Zustand store.

**Step 14:** Create `frontend/src/features/hatch-admin/index.ts` barrel export.

### Phase 4: Frontend Shared Components

**Step 15:** Create `frontend/src/features/hatch-admin/components/ProgressRing.tsx`.

**Step 16:** Create `frontend/src/features/hatch-admin/components/ChecklistItem.tsx`.

**Step 17:** Create `frontend/src/features/hatch-admin/components/HatchChecklistSidebar.tsx`.

**Step 18:** Create `frontend/src/features/hatch-admin/components/TrainingMixSlider.tsx`.

**Step 19:** Create `frontend/src/features/hatch-admin/components/TrainingDurationCard.tsx`.

**Step 20:** Create `frontend/src/features/hatch-admin/components/SalesOutcomeCard.tsx`.

**Step 21:** Create `frontend/src/features/hatch-admin/components/DynamicListInput.tsx`.

**Step 22:** Create `frontend/src/features/hatch-admin/components/InsightsDisplay.tsx`.

**Step 23:** Create `frontend/src/features/hatch-admin/components/SetupCompleteBanner.tsx`.

**Step 24:** Create `frontend/src/features/hatch-admin/components/index.ts` barrel export.

### Phase 5: Frontend Pages

**Step 25:** Create `frontend/src/app/hatch/admin/layout.tsx` (shared layout with sidebar).

**Step 26:** Create `frontend/src/app/hatch/admin/page.tsx` (main dashboard).

**Step 27:** Create `frontend/src/app/hatch/admin/company-dna/page.tsx` (Company DNA form with AI insights).

**Step 28:** Create `frontend/src/app/hatch/admin/sales-outcomes/page.tsx` (outcome selection cards).

**Step 29:** Create `frontend/src/app/hatch/admin/product-context/page.tsx` (product & messaging form).

**Step 30:** Create `frontend/src/app/hatch/admin/curriculum/page.tsx` (curriculum stub page).

**Step 31:** Create `frontend/src/app/hatch/admin/completion-rules/page.tsx` (completion rules toggles).

**Step 32:** Create `frontend/src/app/hatch/admin/training-structure/page.tsx` (duration, mix sliders, practice requirements).

**Step 33:** Create `frontend/src/app/hatch/admin/invite/page.tsx` (invite gateway linking to Plan 2).

### Phase 6: Integration and Polish

**Step 34:** Wire sidebar navigation -- ensure pathname matching highlights the current step correctly across all pages.

**Step 35:** Add form validation on all pages (client-side validation matching Pydantic validators).

**Step 36:** Add loading states, error toasts, and success confirmations to all save/generate actions.

**Step 37:** Add Framer Motion animations: checklist check animation, progress ring animation, card selection transitions.

**Step 38:** Test the full flow end-to-end: create org -> navigate to /hatch/admin -> complete all 7 steps -> verify setup_completed flips to true.

**Step 39:** Add navigation guard: if user is not owner/admin, redirect away from /hatch/admin.

---

## 10. Cross-Plan Integration Notes

### Connection to Plan 2 (Invitations)

- Checklist item 7 ("Invite New Hires") links to the invitation system route built in Plan 2.
- The `DashboardResponse.invited_count` field will query the invitations table once Plan 2 is built. For now it returns 0.
- The `setup_checklist_progress.invite_new_hires` flag will be set to `True` when at least one invitation has been sent (Plan 2 will call back to update this).
- Plan 2 should expose a function or endpoint that this plan can query for invitation count by organization_id.

### Connection to Plan 4 (Course/Module System)

- The `POST /api/hatch/admin/generate-curriculum` endpoint is a stub. Plan 4 will:
  1. Replace the stub with actual AI curriculum generation logic
  2. Create curriculum/module tables and models
  3. Build the full module CRUD and editing UI
  4. Connect the generated curriculum to the training engine
- Plan 4 will read from `company_dna` and `hatch_config` tables to generate context-aware curriculum.
- The `hatch_config.curriculum_generated` boolean flag is the handoff point -- Plan 4 sets this to `True` after successful generation.
- The curriculum overview page (`/hatch/admin/curriculum`) will be enhanced in Plan 4 to show actual module data and provide editing capabilities.

### Data Flow Summary

```
Plan 3 (This Plan)              Plan 2                Plan 4
==================              ======                ======
company_dna table     ----->    (reads DNA for        (reads DNA for
hatch_config table              invite context)        curriculum gen)
                                                       |
checklist.invite_new_hires <--- invitation_count       |
                                                       |
hatch_config.curriculum_generated <------------------- sets true
                                                       |
/hatch/admin/curriculum page  <----------------------- enhanced with
                                                       module CRUD
```
