# Plan 4: Course & Module System (Hatch Curriculum)

## 1. Overview

The Course & Module System is the core learning infrastructure for SalesNest Hatch. It enables admins to create AI-powered training curricula that onboard new sales hires through structured courses composed of ordered modules. Each module contains rich lesson content (reading blocks, inline quizzes, inline AI call snippets), an optional milestone call (a pass/fail AI conversation gate), and an optional assessment quiz (a pass/fail knowledge check).

### Two-Phase Creation Flow

**Phase 1 -- Agentic Course Scaffolding (Guided Wizard):**
The admin enters a step-by-step guided wizard. An AI agent, pre-loaded with Company DNA and Hatch Config context, asks structured questions one at a time (NOT a free-form chat). After 5-8 questions, the agent generates a complete course scaffolding: course title, description, and an ordered list of modules with titles, descriptions, and content type breakdowns. The full conversation history is persisted for later use by the edit agent.

**Phase 2 -- Content Generation:**
Once the admin approves the scaffolding, AI generates actual content for each module: reading block markdown, quiz questions with answers and explanations, and AI call scenario definitions (persona config, objectives, pass criteria). Content is generated per-module and can be batched. The admin reviews and approves each module's content before publishing.

### Editing Experience

After creation, the admin has two editing modes:
- **AI-Assisted Editing:** Describe changes in plain English. The edit agent has full conversation history from creation plus the current course structure, and uses tool calls to add/remove/reorder modules, edit content, and regenerate blocks.
- **Manual Editing:** Direct drag-and-drop reorder, click-to-edit titles and descriptions, markdown editor for reading content, quiz question editor, and toggle controls for milestone calls and assessment quizzes.

### Course Versioning

When a published course is modified, a new version is created. Reps in progress continue on their assigned version. New reps receive the latest published version.

### Cross-Plan Connections

- **Plan 3 (Hatch Admin Dashboard):** The "Generate Training Curriculum" checklist item (step 4) stubs out to this plan. This plan replaces the stub `POST /api/hatch/admin/generate-curriculum` endpoint with the full wizard flow, and sets `hatch_config.curriculum_generated = true` upon publishing. The curriculum overview page at `/hatch/admin/curriculum` is enhanced with full module CRUD and editing UI.
- **Plan 5 (Rep Learning Experience):** This plan builds the admin-facing course creation and editing. Plan 5 consumes the published course data to render the rep-facing learning interface, track module progress, handle milestone call sessions, and score assessment quizzes.

---

## 2. Database Models (SQLAlchemy)

### 2.1 New Table: `hatch_courses`

Stores course metadata, status, and versioning. One active course per organization (but the table allows multiple for version history and drafts).

**File:** `backend/app/models/hatch_courses.py`

```python
"""
Hatch Course Model - Stores course metadata and versioning for Hatch curricula
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchCourse(Base):
    __tablename__ = "hatch_courses"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id"),
        nullable=False,
        index=True,
    )
    title = Column(String(500), nullable=False)
    description = Column(Text, nullable=True)
    status = Column(
        String(20),
        nullable=False,
        default="draft",
        comment="draft | published | archived",
    )
    version = Column(Integer, nullable=False, default=1)
    created_by = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id"),
        nullable=False,
    )
    published_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    organization = relationship("Organization", backref="hatch_courses")
    creator = relationship("Profile", backref="created_courses")
    modules = relationship(
        "HatchModule",
        back_populates="course",
        cascade="all, delete-orphan",
        order_by="HatchModule.order_index",
    )
    conversations = relationship(
        "HatchCourseConversation",
        back_populates="course",
        cascade="all, delete-orphan",
    )
```

### 2.2 New Table: `hatch_modules`

Stores individual modules within a course. Each module has ordered content blocks and optional milestone call / assessment quiz configurations.

**File:** `backend/app/models/hatch_modules.py`

```python
"""
Hatch Module Model - Stores individual training modules within a course
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchModule(Base):
    __tablename__ = "hatch_modules"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = Column(String(500), nullable=False)
    description = Column(Text, nullable=True)
    order_index = Column(Integer, nullable=False, default=0)
    is_required = Column(Boolean, nullable=False, default=True)

    # Milestone call config (optional standalone AI call gate)
    has_milestone_call = Column(Boolean, nullable=False, default=False)
    milestone_call_config = Column(JSONB, nullable=True)
    # Schema: {
    #   "scenario": "Describe the call scenario",
    #   "persona_config": {
    #     "name": "Alex Chen",
    #     "role": "VP of Sales",
    #     "disc_type": "D",
    #     "industry": "SaaS",
    #     "company_type": "Mid-market",
    #     "background": "...",
    #     "objection_patterns": ["..."]
    #   },
    #   "objectives": ["Handle the budget objection", "Identify the decision maker"],
    #   "pass_criteria": "Rep must address at least 2 of 3 objectives",
    #   "duration_seconds": 300,
    #   "max_attempts": 3
    # }

    # Assessment quiz config (optional standalone quiz gate)
    has_assessment_quiz = Column(Boolean, nullable=False, default=False)
    assessment_quiz_config = Column(JSONB, nullable=True)
    # Schema: {
    #   "questions": [
    #     {
    #       "question": "What is the best approach when...",
    #       "options": ["Option A", "Option B", "Option C", "Option D"],
    #       "correct_index": 2,
    #       "explanation": "Option C is correct because..."
    #     }
    #   ],
    #   "pass_threshold": 0.8,
    #   "max_attempts": 3
    # }

    status = Column(
        String(20),
        nullable=False,
        default="draft",
        comment="draft | ready | published",
    )
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    course = relationship("HatchCourse", back_populates="modules")
    content_blocks = relationship(
        "HatchModuleContentBlock",
        back_populates="module",
        cascade="all, delete-orphan",
        order_by="HatchModuleContentBlock.order_index",
    )
```

### 2.3 New Table: `hatch_module_content_blocks`

Stores individual content blocks within a module. Each block has a type (`reading`, `inline_quiz`, `inline_call`) and a JSONB content payload that varies by type.

**File:** `backend/app/models/hatch_module_content_blocks.py`

```python
"""
Hatch Module Content Block Model - Stores ordered content blocks within a module
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchModuleContentBlock(Base):
    __tablename__ = "hatch_module_content_blocks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_modules.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    block_type = Column(
        String(20),
        nullable=False,
        comment="reading | inline_quiz | inline_call",
    )
    order_index = Column(Integer, nullable=False, default=0)
    content = Column(JSONB, nullable=False)
    # Content schema varies by block_type:
    #
    # reading: {
    #   "markdown": "## Section Title\n\nContent here with **bold** and *italic*..."
    # }
    #
    # inline_quiz: {
    #   "question": "What is the best response when a prospect says...",
    #   "options": ["Option A", "Option B", "Option C", "Option D"],
    #   "correct_index": 1,
    #   "explanation": "Option B is correct because..."
    # }
    #
    # inline_call: {
    #   "scenario": "The prospect just told you they already have a vendor...",
    #   "persona_config": {
    #     "name": "Jordan Lee",
    #     "role": "Procurement Manager",
    #     "disc_type": "C",
    #     "industry": "Manufacturing",
    #     "objection_patterns": ["We already have a solution"]
    #   },
    #   "duration_seconds": 120,
    #   "objectives": ["Acknowledge their current solution", "Ask about gaps"]
    # }

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    module = relationship("HatchModule", back_populates="content_blocks")
```

### 2.4 New Table: `hatch_course_conversations`

Persists the full conversation history from the AI-guided creation wizard and editing sessions. This allows the edit agent to have full context of how and why the course was structured.

**File:** `backend/app/models/hatch_course_conversations.py`

```python
"""
Hatch Course Conversation Model - Stores AI agent conversation history
for course creation and editing sessions
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchCourseConversation(Base):
    __tablename__ = "hatch_course_conversations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    conversation_type = Column(
        String(20),
        nullable=False,
        comment="creation | editing",
    )
    messages = Column(JSONB, nullable=False, default=list)
    # Schema: [
    #   {
    #     "role": "system" | "user" | "assistant",
    #     "content": "Message text",
    #     "timestamp": "2025-01-15T10:30:00Z"
    #   }
    # ]

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    course = relationship("HatchCourse", back_populates="conversations")
```

### 2.5 Model Registration

**File to modify:** `backend/app/models/__init__.py`

Add imports and `__all__` entries:

```python
from .hatch_course_conversations import HatchCourseConversation
from .hatch_courses import HatchCourse
from .hatch_module_content_blocks import HatchModuleContentBlock
from .hatch_modules import HatchModule

# Add to __all__:
"HatchCourse",
"HatchModule",
"HatchModuleContentBlock",
"HatchCourseConversation",
```

### 2.6 Alembic Migration

Generate migration after models are created:

```bash
cd backend
alembic revision --autogenerate -m "add hatch course module and content block tables"
alembic upgrade head
```

---

## 3. Backend API

### 3.1 Feature Structure

All course/module endpoints live in a new feature module:

```
backend/app/features/hatch_courses/
    __init__.py
    routes.py
    schemas.py
    service.py
    ai_scaffolding.py        # Course scaffolding wizard agent
    ai_content_generator.py  # Module content generation
    ai_edit_agent.py         # AI-assisted editing agent
```

### 3.2 Pydantic Schemas

**File:** `backend/app/features/hatch_courses/schemas.py`

```python
"""
Hatch Courses Schemas - Request/response models for course and module CRUD,
AI wizard, content generation, and editing
"""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


# ============================================================
# Content Block Schemas
# ============================================================


class ReadingContent(BaseModel):
    markdown: str = Field(..., min_length=1)


class InlineQuizContent(BaseModel):
    question: str = Field(..., min_length=1)
    options: List[str] = Field(..., min_length=2, max_length=6)
    correct_index: int = Field(..., ge=0)
    explanation: str = Field(..., min_length=1)

    @field_validator("correct_index")
    @classmethod
    def validate_correct_index(cls, v, info):
        # Will be validated against options length at the service layer
        return v


class InlineCallContent(BaseModel):
    scenario: str = Field(..., min_length=1)
    persona_config: Dict[str, Any] = Field(...)
    duration_seconds: int = Field(120, ge=30, le=600)
    objectives: List[str] = Field(..., min_length=1)


class MilestoneCallConfig(BaseModel):
    scenario: str = Field(..., min_length=1)
    persona_config: Dict[str, Any] = Field(...)
    objectives: List[str] = Field(..., min_length=1)
    pass_criteria: str = Field(..., min_length=1)
    duration_seconds: int = Field(300, ge=60, le=1800)
    max_attempts: int = Field(3, ge=1, le=10)


class AssessmentQuizQuestion(BaseModel):
    question: str = Field(..., min_length=1)
    options: List[str] = Field(..., min_length=2, max_length=6)
    correct_index: int = Field(..., ge=0)
    explanation: str = Field(..., min_length=1)


class AssessmentQuizConfig(BaseModel):
    questions: List[AssessmentQuizQuestion] = Field(..., min_length=1)
    pass_threshold: float = Field(0.8, ge=0.0, le=1.0)
    max_attempts: int = Field(3, ge=1, le=10)


# ============================================================
# Content Block CRUD
# ============================================================


class ContentBlockCreate(BaseModel):
    block_type: Literal["reading", "inline_quiz", "inline_call"]
    order_index: Optional[int] = None  # Auto-assigned if not provided
    content: Dict[str, Any] = Field(...)

    @field_validator("content")
    @classmethod
    def validate_content_matches_type(cls, v, info):
        block_type = info.data.get("block_type")
        if block_type == "reading":
            if "markdown" not in v:
                raise ValueError("reading block must have 'markdown' key")
        elif block_type == "inline_quiz":
            for key in ("question", "options", "correct_index", "explanation"):
                if key not in v:
                    raise ValueError(f"inline_quiz block must have '{key}' key")
        elif block_type == "inline_call":
            for key in ("scenario", "persona_config", "objectives"):
                if key not in v:
                    raise ValueError(f"inline_call block must have '{key}' key")
        return v


class ContentBlockUpdate(BaseModel):
    block_type: Optional[Literal["reading", "inline_quiz", "inline_call"]] = None
    order_index: Optional[int] = None
    content: Optional[Dict[str, Any]] = None


class ContentBlockResponse(BaseModel):
    id: str
    module_id: str
    block_type: str
    order_index: int
    content: Dict[str, Any]
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class BlockReorderItem(BaseModel):
    id: str
    order_index: int


class BlockReorderRequest(BaseModel):
    blocks: List[BlockReorderItem]


# ============================================================
# Module CRUD
# ============================================================


class ModuleCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)
    description: Optional[str] = None
    order_index: Optional[int] = None
    is_required: bool = True
    has_milestone_call: bool = False
    has_assessment_quiz: bool = False
    milestone_call_config: Optional[Dict[str, Any]] = None
    assessment_quiz_config: Optional[Dict[str, Any]] = None


class ModuleUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    description: Optional[str] = None
    is_required: Optional[bool] = None
    has_milestone_call: Optional[bool] = None
    has_assessment_quiz: Optional[bool] = None
    milestone_call_config: Optional[Dict[str, Any]] = None
    assessment_quiz_config: Optional[Dict[str, Any]] = None
    status: Optional[Literal["draft", "ready", "published"]] = None


class ModuleResponse(BaseModel):
    id: str
    course_id: str
    title: str
    description: Optional[str] = None
    order_index: int
    is_required: bool
    has_milestone_call: bool
    has_assessment_quiz: bool
    milestone_call_config: Optional[Dict[str, Any]] = None
    assessment_quiz_config: Optional[Dict[str, Any]] = None
    status: str
    content_blocks: List[ContentBlockResponse] = []
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class ModuleReorderItem(BaseModel):
    id: str
    order_index: int


class ModuleReorderRequest(BaseModel):
    modules: List[ModuleReorderItem]


# ============================================================
# Course CRUD
# ============================================================


class CourseCreate(BaseModel):
    title: Optional[str] = None  # Can be auto-generated by AI
    description: Optional[str] = None


class CourseUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    description: Optional[str] = None


class CourseResponse(BaseModel):
    id: str
    organization_id: str
    title: str
    description: Optional[str] = None
    status: str
    version: int
    created_by: str
    published_at: Optional[str] = None
    modules: List[ModuleResponse] = []
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class CourseSummaryResponse(BaseModel):
    """Lightweight course response without nested module content blocks."""
    id: str
    organization_id: str
    title: str
    description: Optional[str] = None
    status: str
    version: int
    module_count: int
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


# ============================================================
# Wizard (Guided Scaffolding)
# ============================================================


class WizardAnswerRequest(BaseModel):
    answer: str = Field(..., min_length=1)


class WizardQuestionResponse(BaseModel):
    question: str
    input_type: Literal["text", "select", "multiselect"]
    options: Optional[List[str]] = None
    is_final: bool = False
    question_number: int
    total_expected: int  # Estimated total questions (5-8)


class ScaffoldingModule(BaseModel):
    title: str
    description: str
    content_types: List[str]  # e.g. ["reading", "inline_quiz", "inline_call"]
    has_milestone_call: bool = False
    has_assessment_quiz: bool = False


class CourseScaffolding(BaseModel):
    title: str
    description: str
    modules: List[ScaffoldingModule]


class ScaffoldingResponse(BaseModel):
    scaffolding: CourseScaffolding
    message: str  # AI summary of what was generated


class ApproveScaffoldingRequest(BaseModel):
    """Optional overrides when approving scaffolding."""
    title: Optional[str] = None
    description: Optional[str] = None


# ============================================================
# Content Generation
# ============================================================


class GenerateContentRequest(BaseModel):
    module_id: Optional[str] = None  # If null, generate for all modules


class GenerateContentResponse(BaseModel):
    modules_generated: int
    modules: List[ModuleResponse]


# ============================================================
# AI-Assisted Editing
# ============================================================


class AiEditRequest(BaseModel):
    instruction: str = Field(
        ..., min_length=1, max_length=2000,
        description="Plain English description of the changes to make"
    )


class AiEditChange(BaseModel):
    action: str  # e.g. "add_module", "remove_module", "edit_module", etc.
    target: str  # What was changed (module title, block type, etc.)
    details: str  # Human-readable summary of the change


class AiEditResponse(BaseModel):
    changes: List[AiEditChange]
    updated_course: CourseResponse
    message: str  # AI summary of what was changed


# ============================================================
# Publish
# ============================================================


class PublishResponse(BaseModel):
    course_id: str
    version: int
    published_at: str
    curriculum_generated: bool
    message: str
```

### 3.3 Service Layer

**File:** `backend/app/features/hatch_courses/service.py`

```python
"""
Hatch Courses Service - Business logic for course, module, and content block CRUD.
Follows the three-layer SOC: Routes -> Service -> Data (inline for this feature).
"""

import logging
from datetime import datetime
from typing import Dict, List, Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.models.hatch_course_conversations import HatchCourseConversation
from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_modules import HatchModule
from app.models.hatch_config import HatchConfig
from app.models.profiles import Profile

logger = logging.getLogger(__name__)


class HatchCourseService:
    def __init__(self, db: Session):
        self.db = db

    # ------------------------------------------------------------------
    # Auth helpers
    # ------------------------------------------------------------------

    def get_profile(self, user_id: UUID) -> Profile:
        profile = self.db.query(Profile).filter(Profile.id == user_id).first()
        if not profile:
            raise ValueError("Profile not found")
        return profile

    def require_owner_or_admin(self, user_id: UUID) -> Profile:
        profile = self.get_profile(user_id)
        if profile.role not in ("owner", "admin"):
            raise PermissionError("Only owners and admins can manage courses")
        if not profile.organization_id:
            raise ValueError("User has no organization")
        return profile

    # ------------------------------------------------------------------
    # Course CRUD
    # ------------------------------------------------------------------

    def create_course(self, organization_id: UUID, created_by: UUID, title: str = "Untitled Course", description: str = None) -> HatchCourse:
        course = HatchCourse(
            organization_id=organization_id,
            title=title,
            description=description,
            status="draft",
            version=1,
            created_by=created_by,
        )
        self.db.add(course)
        self.db.flush()
        return course

    def get_course(self, course_id: UUID) -> Optional[HatchCourse]:
        return (
            self.db.query(HatchCourse)
            .options(
                joinedload(HatchCourse.modules)
                .joinedload(HatchModule.content_blocks)
            )
            .filter(HatchCourse.id == course_id)
            .first()
        )

    def get_course_for_org(self, course_id: UUID, organization_id: UUID) -> Optional[HatchCourse]:
        course = self.get_course(course_id)
        if course and course.organization_id != organization_id:
            raise PermissionError("Course does not belong to this organization")
        return course

    def get_active_course(self, organization_id: UUID) -> Optional[HatchCourse]:
        return (
            self.db.query(HatchCourse)
            .options(
                joinedload(HatchCourse.modules)
                .joinedload(HatchModule.content_blocks)
            )
            .filter(
                HatchCourse.organization_id == organization_id,
                HatchCourse.status == "published",
            )
            .order_by(HatchCourse.version.desc())
            .first()
        )

    def get_draft_course(self, organization_id: UUID) -> Optional[HatchCourse]:
        return (
            self.db.query(HatchCourse)
            .options(
                joinedload(HatchCourse.modules)
                .joinedload(HatchModule.content_blocks)
            )
            .filter(
                HatchCourse.organization_id == organization_id,
                HatchCourse.status == "draft",
            )
            .order_by(HatchCourse.created_at.desc())
            .first()
        )

    def update_course(self, course: HatchCourse, data: dict) -> HatchCourse:
        for key, value in data.items():
            if value is not None and hasattr(course, key):
                setattr(course, key, value)
        self.db.flush()
        return course

    def publish_course(self, course: HatchCourse) -> HatchCourse:
        # Validate all modules are ready
        for module in course.modules:
            if module.status == "draft":
                raise ValueError(
                    f"Module '{module.title}' is still in draft. "
                    "Mark all modules as ready before publishing."
                )

        # If there is already a published course, archive it
        existing_published = (
            self.db.query(HatchCourse)
            .filter(
                HatchCourse.organization_id == course.organization_id,
                HatchCourse.status == "published",
                HatchCourse.id != course.id,
            )
            .all()
        )
        for old_course in existing_published:
            old_course.status = "archived"

        course.status = "published"
        course.published_at = datetime.utcnow()

        # Update hatch_config.curriculum_generated
        config = (
            self.db.query(HatchConfig)
            .filter(HatchConfig.organization_id == course.organization_id)
            .first()
        )
        if config:
            config.curriculum_generated = True
            # Update checklist progress
            if config.setup_checklist_progress:
                config.setup_checklist_progress["generate_curriculum"] = True

        self.db.flush()
        return course

    # ------------------------------------------------------------------
    # Module CRUD
    # ------------------------------------------------------------------

    def add_module(self, course_id: UUID, data: dict) -> HatchModule:
        # Auto-assign order_index if not provided
        if data.get("order_index") is None:
            max_order = (
                self.db.query(func.max(HatchModule.order_index))
                .filter(HatchModule.course_id == course_id)
                .scalar()
            )
            data["order_index"] = (max_order or 0) + 1

        module = HatchModule(course_id=course_id, **data)
        self.db.add(module)
        self.db.flush()
        return module

    def update_module(self, module: HatchModule, data: dict) -> HatchModule:
        for key, value in data.items():
            if value is not None and hasattr(module, key):
                setattr(module, key, value)
        self.db.flush()
        return module

    def delete_module(self, module: HatchModule) -> None:
        self.db.delete(module)
        self.db.flush()

    def get_module(self, module_id: UUID) -> Optional[HatchModule]:
        return (
            self.db.query(HatchModule)
            .options(joinedload(HatchModule.content_blocks))
            .filter(HatchModule.id == module_id)
            .first()
        )

    def reorder_modules(self, course_id: UUID, order_items: List[dict]) -> List[HatchModule]:
        modules = (
            self.db.query(HatchModule)
            .filter(HatchModule.course_id == course_id)
            .all()
        )
        module_map = {str(m.id): m for m in modules}
        for item in order_items:
            module = module_map.get(item["id"])
            if module:
                module.order_index = item["order_index"]
        self.db.flush()
        return sorted(modules, key=lambda m: m.order_index)

    # ------------------------------------------------------------------
    # Content Block CRUD
    # ------------------------------------------------------------------

    def add_content_block(self, module_id: UUID, data: dict) -> HatchModuleContentBlock:
        if data.get("order_index") is None:
            max_order = (
                self.db.query(func.max(HatchModuleContentBlock.order_index))
                .filter(HatchModuleContentBlock.module_id == module_id)
                .scalar()
            )
            data["order_index"] = (max_order or 0) + 1

        block = HatchModuleContentBlock(module_id=module_id, **data)
        self.db.add(block)
        self.db.flush()
        return block

    def update_content_block(self, block: HatchModuleContentBlock, data: dict) -> HatchModuleContentBlock:
        for key, value in data.items():
            if value is not None and hasattr(block, key):
                setattr(block, key, value)
        self.db.flush()
        return block

    def delete_content_block(self, block: HatchModuleContentBlock) -> None:
        self.db.delete(block)
        self.db.flush()

    def get_content_block(self, block_id: UUID) -> Optional[HatchModuleContentBlock]:
        return self.db.query(HatchModuleContentBlock).filter(HatchModuleContentBlock.id == block_id).first()

    def reorder_blocks(self, module_id: UUID, order_items: List[dict]) -> List[HatchModuleContentBlock]:
        blocks = (
            self.db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.module_id == module_id)
            .all()
        )
        block_map = {str(b.id): b for b in blocks}
        for item in order_items:
            block = block_map.get(item["id"])
            if block:
                block.order_index = item["order_index"]
        self.db.flush()
        return sorted(blocks, key=lambda b: b.order_index)

    # ------------------------------------------------------------------
    # Conversation CRUD
    # ------------------------------------------------------------------

    def create_conversation(self, course_id: UUID, conversation_type: str, messages: list = None) -> HatchCourseConversation:
        convo = HatchCourseConversation(
            course_id=course_id,
            conversation_type=conversation_type,
            messages=messages or [],
        )
        self.db.add(convo)
        self.db.flush()
        return convo

    def get_creation_conversation(self, course_id: UUID) -> Optional[HatchCourseConversation]:
        return (
            self.db.query(HatchCourseConversation)
            .filter(
                HatchCourseConversation.course_id == course_id,
                HatchCourseConversation.conversation_type == "creation",
            )
            .first()
        )

    def append_message(self, conversation: HatchCourseConversation, role: str, content: str) -> None:
        messages = list(conversation.messages or [])
        messages.append({
            "role": role,
            "content": content,
            "timestamp": datetime.utcnow().isoformat(),
        })
        conversation.messages = messages
        self.db.flush()

    # ------------------------------------------------------------------
    # Scaffolding helpers
    # ------------------------------------------------------------------

    def create_modules_from_scaffolding(self, course: HatchCourse, scaffolding: dict) -> List[HatchModule]:
        """Create module records from AI-generated scaffolding."""
        course.title = scaffolding["title"]
        course.description = scaffolding.get("description", "")

        modules = []
        for idx, mod_data in enumerate(scaffolding.get("modules", [])):
            module = HatchModule(
                course_id=course.id,
                title=mod_data["title"],
                description=mod_data.get("description", ""),
                order_index=idx + 1,
                is_required=True,
                has_milestone_call=mod_data.get("has_milestone_call", False),
                has_assessment_quiz=mod_data.get("has_assessment_quiz", False),
                status="draft",
            )
            self.db.add(module)
            modules.append(module)

        self.db.flush()
        return modules

    # ------------------------------------------------------------------
    # Serialization helpers
    # ------------------------------------------------------------------

    def serialize_course(self, course: HatchCourse) -> dict:
        return {
            "id": str(course.id),
            "organization_id": str(course.organization_id),
            "title": course.title,
            "description": course.description,
            "status": course.status,
            "version": course.version,
            "created_by": str(course.created_by),
            "published_at": course.published_at.isoformat() if course.published_at else None,
            "modules": [self.serialize_module(m) for m in sorted(course.modules, key=lambda m: m.order_index)],
            "created_at": course.created_at.isoformat() if course.created_at else "",
            "updated_at": course.updated_at.isoformat() if course.updated_at else "",
        }

    def serialize_module(self, module: HatchModule) -> dict:
        return {
            "id": str(module.id),
            "course_id": str(module.course_id),
            "title": module.title,
            "description": module.description,
            "order_index": module.order_index,
            "is_required": module.is_required,
            "has_milestone_call": module.has_milestone_call,
            "has_assessment_quiz": module.has_assessment_quiz,
            "milestone_call_config": module.milestone_call_config,
            "assessment_quiz_config": module.assessment_quiz_config,
            "status": module.status,
            "content_blocks": [
                self.serialize_block(b)
                for b in sorted(module.content_blocks, key=lambda b: b.order_index)
            ],
            "created_at": module.created_at.isoformat() if module.created_at else "",
            "updated_at": module.updated_at.isoformat() if module.updated_at else "",
        }

    def serialize_block(self, block: HatchModuleContentBlock) -> dict:
        return {
            "id": str(block.id),
            "module_id": str(block.module_id),
            "block_type": block.block_type,
            "order_index": block.order_index,
            "content": block.content,
            "created_at": block.created_at.isoformat() if block.created_at else "",
            "updated_at": block.updated_at.isoformat() if block.updated_at else "",
        }
```

### 3.4 API Routes

**File:** `backend/app/features/hatch_courses/routes.py`

```python
"""
Hatch Courses Routes - Endpoints for course creation, module CRUD,
AI wizard, content generation, and publishing
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.dependencies import get_current_user
from app.features.hatch_courses.schemas import (
    AiEditRequest,
    AiEditResponse,
    ApproveScaffoldingRequest,
    BlockReorderRequest,
    ContentBlockCreate,
    ContentBlockResponse,
    ContentBlockUpdate,
    CourseCreate,
    CourseResponse,
    CourseUpdate,
    GenerateContentRequest,
    GenerateContentResponse,
    ModuleCreate,
    ModuleReorderRequest,
    ModuleResponse,
    ModuleUpdate,
    PublishResponse,
    ScaffoldingResponse,
    WizardAnswerRequest,
    WizardQuestionResponse,
)
from app.features.hatch_courses.service import HatchCourseService

logger = logging.getLogger(__name__)

router = APIRouter()


def _get_service(db: Session) -> HatchCourseService:
    return HatchCourseService(db)


def _get_org_id(user: dict, db: Session) -> tuple:
    """Extract org_id and user_id from authenticated user."""
    service = _get_service(db)
    profile = service.require_owner_or_admin(UUID(user["sub"]))
    return profile.organization_id, UUID(user["sub"])


# ============================================================
# Course endpoints
# ============================================================


@router.post("/create", response_model=CourseResponse)
async def create_course(
    payload: CourseCreate,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Create a new draft course and initialize the creation conversation."""
    try:
        org_id, user_id = _get_org_id(user, db)
        service = _get_service(db)

        course = service.create_course(
            organization_id=org_id,
            created_by=user_id,
            title=payload.title or "Untitled Course",
            description=payload.description,
        )

        # Create the creation conversation
        service.create_conversation(course.id, "creation")

        db.commit()
        db.refresh(course)

        # Re-fetch with joins
        course = service.get_course(course.id)
        return service.serialize_course(course)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/{course_id}", response_model=CourseResponse)
def get_course(
    course_id: str,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get full course with modules and content blocks."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")
        return service.serialize_course(course)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/{course_id}", response_model=CourseResponse)
def update_course(
    course_id: str,
    payload: CourseUpdate,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Update course metadata (title, description)."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        course = service.update_course(course, payload.model_dump(exclude_none=True))
        db.commit()
        course = service.get_course(course.id)
        return service.serialize_course(course)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/active", response_model=CourseResponse)
def get_active_course(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get the active published course for the organization."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_active_course(org_id)
        if not course:
            raise HTTPException(status_code=404, detail="No active course found")
        return service.serialize_course(course)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{course_id}/publish", response_model=PublishResponse)
def publish_course(
    course_id: str,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Publish the course. Archives any previously published version."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")
        if course.status == "published":
            raise HTTPException(status_code=400, detail="Course is already published")

        course = service.publish_course(course)
        db.commit()

        return PublishResponse(
            course_id=str(course.id),
            version=course.version,
            published_at=course.published_at.isoformat(),
            curriculum_generated=True,
            message="Course published successfully. New hires will see this curriculum.",
        )
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================
# Wizard endpoints
# ============================================================


@router.post("/{course_id}/wizard/next")
async def wizard_next(
    course_id: str,
    payload: WizardAnswerRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Submit answer to current wizard question, get next question or scaffolding."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        from app.features.hatch_courses.ai_scaffolding import CourseScaffoldingAgent

        agent = CourseScaffoldingAgent(db, course)
        result = await agent.process_answer(payload.answer)

        db.commit()
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Wizard next failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}")


@router.post("/{course_id}/wizard/generate-scaffolding", response_model=ScaffoldingResponse)
async def generate_scaffolding(
    course_id: str,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Force generate scaffolding from the current wizard conversation."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        from app.features.hatch_courses.ai_scaffolding import CourseScaffoldingAgent

        agent = CourseScaffoldingAgent(db, course)
        result = await agent.generate_scaffolding()

        db.commit()
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Generate scaffolding failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}")


@router.post("/{course_id}/approve-scaffolding", response_model=CourseResponse)
async def approve_scaffolding(
    course_id: str,
    payload: ApproveScaffoldingRequest = None,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Approve scaffolding and create module records from it."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        from app.features.hatch_courses.ai_scaffolding import CourseScaffoldingAgent

        agent = CourseScaffoldingAgent(db, course)
        scaffolding = agent.get_latest_scaffolding()
        if not scaffolding:
            raise HTTPException(
                status_code=400,
                detail="No scaffolding found. Complete the wizard first.",
            )

        # Apply optional overrides
        if payload and payload.title:
            scaffolding["title"] = payload.title
        if payload and payload.description:
            scaffolding["description"] = payload.description

        service.create_modules_from_scaffolding(course, scaffolding)
        db.commit()

        course = service.get_course(course.id)
        return service.serialize_course(course)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================
# Content generation
# ============================================================


@router.post("/{course_id}/generate-content", response_model=GenerateContentResponse)
async def generate_content(
    course_id: str,
    payload: GenerateContentRequest = None,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Generate AI content for modules (all or specific module)."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        from app.features.hatch_courses.ai_content_generator import ContentGenerator

        generator = ContentGenerator(db, course)

        module_id = None
        if payload and payload.module_id:
            module_id = UUID(payload.module_id)

        modules = await generator.generate_content(module_id=module_id)
        db.commit()

        return GenerateContentResponse(
            modules_generated=len(modules),
            modules=[service.serialize_module(m) for m in modules],
        )
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Content generation failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}")


# ============================================================
# Module CRUD
# ============================================================


@router.post("/{course_id}/modules", response_model=ModuleResponse)
def add_module(
    course_id: str,
    payload: ModuleCreate,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Add a new module to the course."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        module = service.add_module(course.id, payload.model_dump(exclude_none=True))
        db.commit()
        module = service.get_module(module.id)
        return service.serialize_module(module)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/{course_id}/modules/{module_id}", response_model=ModuleResponse)
def update_module(
    course_id: str,
    module_id: str,
    payload: ModuleUpdate,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Update a module's metadata and config."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        module = service.get_module(UUID(module_id))
        if not module or str(module.course_id) != course_id:
            raise HTTPException(status_code=404, detail="Module not found")

        module = service.update_module(module, payload.model_dump(exclude_none=True))
        db.commit()
        module = service.get_module(module.id)
        return service.serialize_module(module)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/{course_id}/modules/{module_id}")
def delete_module(
    course_id: str,
    module_id: str,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Delete a module from the course."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        module = service.get_module(UUID(module_id))
        if not module or str(module.course_id) != course_id:
            raise HTTPException(status_code=404, detail="Module not found")

        service.delete_module(module)
        db.commit()
        return {"message": "Module deleted successfully"}
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/{course_id}/modules/reorder")
def reorder_modules(
    course_id: str,
    payload: ModuleReorderRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Reorder modules within a course."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        modules = service.reorder_modules(
            course.id,
            [item.model_dump() for item in payload.modules],
        )
        db.commit()
        return {"message": "Modules reordered", "count": len(modules)}
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================
# Content Block CRUD
# ============================================================


@router.post("/modules/{module_id}/blocks", response_model=ContentBlockResponse)
def add_content_block(
    module_id: str,
    payload: ContentBlockCreate,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Add a content block to a module."""
    try:
        _get_org_id(user, db)  # Auth check
        service = _get_service(db)
        module = service.get_module(UUID(module_id))
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")

        block = service.add_content_block(
            module.id, payload.model_dump(exclude_none=True)
        )
        db.commit()
        return service.serialize_block(block)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/modules/{module_id}/blocks/{block_id}", response_model=ContentBlockResponse)
def update_content_block(
    module_id: str,
    block_id: str,
    payload: ContentBlockUpdate,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Update a content block."""
    try:
        _get_org_id(user, db)
        service = _get_service(db)
        block = service.get_content_block(UUID(block_id))
        if not block or str(block.module_id) != module_id:
            raise HTTPException(status_code=404, detail="Block not found")

        block = service.update_content_block(
            block, payload.model_dump(exclude_none=True)
        )
        db.commit()
        return service.serialize_block(block)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/modules/{module_id}/blocks/{block_id}")
def delete_content_block(
    module_id: str,
    block_id: str,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Delete a content block."""
    try:
        _get_org_id(user, db)
        service = _get_service(db)
        block = service.get_content_block(UUID(block_id))
        if not block or str(block.module_id) != module_id:
            raise HTTPException(status_code=404, detail="Block not found")

        service.delete_content_block(block)
        db.commit()
        return {"message": "Block deleted successfully"}
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/modules/{module_id}/blocks/reorder")
def reorder_blocks(
    module_id: str,
    payload: BlockReorderRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Reorder content blocks within a module."""
    try:
        _get_org_id(user, db)
        service = _get_service(db)
        module = service.get_module(UUID(module_id))
        if not module:
            raise HTTPException(status_code=404, detail="Module not found")

        blocks = service.reorder_blocks(
            module.id,
            [item.model_dump() for item in payload.blocks],
        )
        db.commit()
        return {"message": "Blocks reordered", "count": len(blocks)}
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ============================================================
# AI-assisted editing
# ============================================================


@router.post("/{course_id}/edit-with-ai", response_model=AiEditResponse)
async def edit_with_ai(
    course_id: str,
    payload: AiEditRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Send a plain English edit instruction. AI applies changes to the course."""
    try:
        org_id, _ = _get_org_id(user, db)
        service = _get_service(db)
        course = service.get_course_for_org(UUID(course_id), org_id)
        if not course:
            raise HTTPException(status_code=404, detail="Course not found")

        from app.features.hatch_courses.ai_edit_agent import EditAgent

        agent = EditAgent(db, course)
        result = await agent.process_instruction(payload.instruction)

        db.commit()

        # Re-fetch the course for updated state
        course = service.get_course(course.id)
        result["updated_course"] = service.serialize_course(course)
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"AI edit failed: {e}")
        raise HTTPException(status_code=500, detail=f"AI editing failed: {str(e)}")
```

### 3.5 Route Registration

**File to modify:** `backend/main.py`

Add import and registration:

```python
from app.features.hatch_courses import routes as hatch_courses_routes

# Add to router registrations:
app.include_router(
    hatch_courses_routes.router,
    prefix="/api/hatch/courses",
    tags=["Hatch Courses"],
)
```

### 3.6 Feature `__init__.py`

**File:** `backend/app/features/hatch_courses/__init__.py`

```python
"""
Hatch Courses Feature - Course creation, module CRUD, AI scaffolding, and editing
"""
```

### 3.7 Complete Endpoint Summary

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/hatch/courses/create` | Create new draft course |
| `GET` | `/api/hatch/courses/{course_id}` | Get full course with modules and blocks |
| `PUT` | `/api/hatch/courses/{course_id}` | Update course metadata |
| `GET` | `/api/hatch/courses/active` | Get active published course for org |
| `POST` | `/api/hatch/courses/{course_id}/publish` | Publish course |
| `POST` | `/api/hatch/courses/{course_id}/wizard/next` | Wizard: submit answer, get next question |
| `POST` | `/api/hatch/courses/{course_id}/wizard/generate-scaffolding` | Force generate scaffolding |
| `POST` | `/api/hatch/courses/{course_id}/approve-scaffolding` | Approve scaffolding, create modules |
| `POST` | `/api/hatch/courses/{course_id}/generate-content` | Generate AI content for modules |
| `POST` | `/api/hatch/courses/{course_id}/modules` | Add module |
| `PUT` | `/api/hatch/courses/{course_id}/modules/{module_id}` | Update module |
| `DELETE` | `/api/hatch/courses/{course_id}/modules/{module_id}` | Delete module |
| `PUT` | `/api/hatch/courses/{course_id}/modules/reorder` | Reorder modules |
| `POST` | `/api/hatch/courses/modules/{module_id}/blocks` | Add content block |
| `PUT` | `/api/hatch/courses/modules/{module_id}/blocks/{block_id}` | Update block |
| `DELETE` | `/api/hatch/courses/modules/{module_id}/blocks/{block_id}` | Delete block |
| `PUT` | `/api/hatch/courses/modules/{module_id}/blocks/reorder` | Reorder blocks |
| `POST` | `/api/hatch/courses/{course_id}/edit-with-ai` | AI-assisted editing |

All endpoints require authentication via `get_current_user` and verify the user is an owner or admin with an organization.

---

## 4. AI Integration

### 4.1 Course Scaffolding Agent

**File:** `backend/app/features/hatch_courses/ai_scaffolding.py`

The scaffolding agent drives the guided wizard. It is NOT a free-form chat -- it asks structured questions one at a time, each informed by previous answers. After 5-8 questions, it generates a course scaffolding.

```python
"""
Course Scaffolding Agent - Guided wizard that asks structured questions
and generates course scaffolding from Company DNA + admin answers.

Uses GPT-4o for the conversational wizard (needs contextual question generation).
Uses GPT-4o-mini for the final scaffolding generation (structured JSON output).
"""

import json
import logging
from typing import Dict, Optional, Union

import httpx

from app.config import settings
from app.models.company_dna import CompanyDNA
from app.models.hatch_config import HatchConfig
from app.models.hatch_courses import HatchCourse

logger = logging.getLogger(__name__)

# Maximum questions before forcing scaffolding generation
MAX_QUESTIONS = 8
MIN_QUESTIONS = 5


class CourseScaffoldingAgent:
    """
    Manages the step-by-step guided wizard for course creation.

    Flow:
    1. Admin calls /wizard/next with an answer (or empty string for first call)
    2. Agent evaluates conversation so far
    3. If < MIN_QUESTIONS asked: returns next question
    4. If >= MIN_QUESTIONS and agent decides it has enough: generates scaffolding
    5. If >= MAX_QUESTIONS: forces scaffolding generation
    """

    def __init__(self, db, course: HatchCourse):
        self.db = db
        self.course = course
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    def _get_company_context(self) -> str:
        """Build context string from Company DNA and Hatch Config."""
        dna = (
            self.db.query(CompanyDNA)
            .filter(CompanyDNA.organization_id == self.course.organization_id)
            .first()
        )
        config = (
            self.db.query(HatchConfig)
            .filter(HatchConfig.organization_id == self.course.organization_id)
            .first()
        )

        parts = []
        if dna:
            parts.append(f"COMPANY: {dna.company_name}")
            if dna.industry:
                parts.append(f"INDUSTRY: {dna.industry}")
            if dna.company_description:
                parts.append(f"DESCRIPTION: {dna.company_description}")
            if dna.icp_description:
                parts.append(f"ICP: {dna.icp_description}")
            if dna.prospect_roles:
                parts.append(f"PROSPECT ROLES: {', '.join(dna.prospect_roles)}")
            if dna.sales_methodology:
                parts.append(f"SALES METHODOLOGY: {dna.sales_methodology}")
            if dna.ai_generated_objections:
                objs = [o.get("objection", "") for o in dna.ai_generated_objections[:5]]
                parts.append(f"TOP OBJECTIONS: {'; '.join(objs)}")

        if config:
            if config.sales_outcomes:
                parts.append(f"SALES OUTCOMES: {', '.join(config.sales_outcomes)}")
            if config.product_description:
                parts.append(f"PRODUCT: {config.product_description}")
            if config.core_value_proposition:
                parts.append(f"VALUE PROP: {config.core_value_proposition}")
            if config.training_duration:
                parts.append(f"TRAINING DURATION: {config.training_duration}")
            if config.training_mix:
                parts.append(f"TRAINING MIX: {json.dumps(config.training_mix)}")

        return "\n".join(parts) if parts else "No company context available."

    def _get_conversation(self):
        """Get or create the creation conversation."""
        from app.features.hatch_courses.service import HatchCourseService
        service = HatchCourseService(self.db)
        convo = service.get_creation_conversation(self.course.id)
        if not convo:
            convo = service.create_conversation(self.course.id, "creation")
        return convo

    def _count_user_answers(self, messages: list) -> int:
        """Count how many user answers have been given."""
        return sum(1 for m in messages if m.get("role") == "user")

    async def process_answer(self, answer: str) -> Union[dict, dict]:
        """
        Process the admin's answer and return the next question or scaffolding.

        Returns either:
        - WizardQuestionResponse dict (next question)
        - ScaffoldingResponse dict (generated scaffolding, when done)
        """
        from app.features.hatch_courses.service import HatchCourseService
        service = HatchCourseService(self.db)

        convo = self._get_conversation()

        # Add the user's answer (skip for first call if answer is empty init)
        if answer and answer.strip():
            service.append_message(convo, "user", answer)

        messages = convo.messages or []
        answer_count = self._count_user_answers(messages)

        # If we've hit max questions, force scaffolding
        if answer_count >= MAX_QUESTIONS:
            return await self.generate_scaffolding()

        # Ask GPT-4o to decide: ask another question or generate scaffolding
        company_context = self._get_company_context()

        system_prompt = f"""You are a sales training curriculum designer helping an admin create
a new hire onboarding course. You have the company's context below.

COMPANY CONTEXT:
{company_context}

Your job is to ask the admin structured questions to understand what the course should cover.
You are conducting a guided wizard, NOT a free-form chat. Ask ONE question at a time.

Questions should cover topics like:
- Top challenges new hires face in their first month
- Which objections new hires struggle with most
- Specific product features that take longest to learn
- What a successful first call looks like at their company
- How important competitive knowledge is
- Key sales stages reps need to master
- Common mistakes new reps make
- What existing training materials exist (if any)

You have asked {answer_count} questions so far. You should ask between {MIN_QUESTIONS} and {MAX_QUESTIONS} total.

If you have enough context to design a good curriculum (at least {MIN_QUESTIONS} answers),
respond with EXACTLY: {{"ready": true, "summary": "Brief summary of what you learned"}}

Otherwise, respond with EXACTLY:
{{"ready": false, "question": "Your next question", "input_type": "text", "options": null}}

For select/multiselect questions use:
{{"ready": false, "question": "Your question", "input_type": "select" or "multiselect", "options": ["Option A", "Option B", ...]}}

Return ONLY valid JSON. No extra text."""

        # Build message history for the API call
        api_messages = [{"role": "system", "content": system_prompt}]
        for msg in messages:
            if msg["role"] in ("user", "assistant"):
                api_messages.append({"role": msg["role"], "content": msg["content"]})

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-4o",
                        "messages": api_messages,
                        "response_format": {"type": "json_object"},
                        "temperature": 0.7,
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                result = json.loads(content)

                if result.get("ready"):
                    # Agent says it has enough context -- generate scaffolding
                    service.append_message(convo, "assistant", f"[Ready to generate] {result.get('summary', '')}")
                    return await self.generate_scaffolding()
                else:
                    # Store the question and return it
                    question_text = result.get("question", "Tell me more about your sales process.")
                    service.append_message(convo, "assistant", question_text)

                    return {
                        "question": question_text,
                        "input_type": result.get("input_type", "text"),
                        "options": result.get("options"),
                        "is_final": False,
                        "question_number": answer_count + 1,
                        "total_expected": MAX_QUESTIONS,
                    }

        except Exception as e:
            logger.error(f"Scaffolding agent failed: {e}")
            raise

    async def generate_scaffolding(self) -> dict:
        """Generate course scaffolding from conversation history."""
        from app.features.hatch_courses.service import HatchCourseService
        service = HatchCourseService(self.db)

        convo = self._get_conversation()
        messages = convo.messages or []
        company_context = self._get_company_context()

        # Build the conversation summary
        conversation_text = ""
        for msg in messages:
            if msg["role"] == "user":
                conversation_text += f"Admin: {msg['content']}\n"
            elif msg["role"] == "assistant":
                conversation_text += f"Agent: {msg['content']}\n"

        system_prompt = """You are a sales training curriculum architect. Based on the company context
and the admin's answers, generate a complete course scaffolding as JSON.

The course should be structured as modules, each self-contained. A typical course has 5-10 modules.

Module content types:
- "reading": Text/markdown content blocks for the rep to study
- "inline_quiz": Quiz questions embedded within the lesson flow
- "inline_call": Short AI practice call snippets integrated into the lesson
- Milestone calls: Standalone pass/fail AI call scenarios (set has_milestone_call=true)
- Assessment quizzes: Standalone multi-question quizzes (set has_assessment_quiz=true)

Return ONLY valid JSON matching this exact schema:
{
    "title": "Course title",
    "description": "2-3 sentence course description",
    "modules": [
        {
            "title": "Module title",
            "description": "Module description (2-3 sentences)",
            "content_types": ["reading", "inline_quiz", "inline_call"],
            "has_milestone_call": false,
            "has_assessment_quiz": false
        }
    ]
}

Guidelines:
- First module should be foundational (company overview, product knowledge)
- Middle modules cover core skills (discovery, objection handling, etc.)
- Later modules cover advanced scenarios and putting it all together
- Include milestone calls for critical skill modules (objection handling, discovery, closing)
- Include assessment quizzes for knowledge-heavy modules (product, competitive)
- Every module should have at least reading + one interactive element"""

        user_prompt = f"""COMPANY CONTEXT:
{company_context}

ADMIN CONVERSATION:
{conversation_text}

Generate the course scaffolding now."""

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
                scaffolding = json.loads(content)

                # Store the scaffolding in the conversation as a special message
                service.append_message(
                    convo,
                    "assistant",
                    f"[SCAFFOLDING]{json.dumps(scaffolding)}",
                )

                return {
                    "scaffolding": scaffolding,
                    "message": f"Generated course '{scaffolding.get('title', '')}' with {len(scaffolding.get('modules', []))} modules.",
                }

        except Exception as e:
            logger.error(f"Scaffolding generation failed: {e}")
            raise

    def get_latest_scaffolding(self) -> Optional[dict]:
        """Extract the latest scaffolding from conversation history."""
        convo = self._get_conversation()
        messages = convo.messages or []

        # Find the last scaffolding message (search from end)
        for msg in reversed(messages):
            if msg.get("role") == "assistant" and msg.get("content", "").startswith("[SCAFFOLDING]"):
                scaffolding_json = msg["content"][len("[SCAFFOLDING]"):]
                return json.loads(scaffolding_json)

        return None
```

### 4.2 Content Generator

**File:** `backend/app/features/hatch_courses/ai_content_generator.py`

```python
"""
Content Generator - Generates module content (reading, quizzes, call scenarios)
using GPT-4o-mini for cost-effective bulk generation.

Uses Company DNA for realistic, org-specific content.
"""

import json
import logging
from typing import List, Optional
from uuid import UUID

import httpx

from app.config import settings
from app.models.company_dna import CompanyDNA
from app.models.hatch_config import HatchConfig
from app.models.hatch_courses import HatchCourse
from app.models.hatch_modules import HatchModule

logger = logging.getLogger(__name__)


class ContentGenerator:
    """
    Generates actual content for course modules:
    - Reading blocks (markdown)
    - Inline quiz questions
    - Inline call scenario configs
    - Milestone call configs
    - Assessment quiz configs
    """

    def __init__(self, db, course: HatchCourse):
        self.db = db
        self.course = course
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    def _get_company_context(self) -> str:
        """Build company context (same pattern as scaffolding agent)."""
        dna = (
            self.db.query(CompanyDNA)
            .filter(CompanyDNA.organization_id == self.course.organization_id)
            .first()
        )
        config = (
            self.db.query(HatchConfig)
            .filter(HatchConfig.organization_id == self.course.organization_id)
            .first()
        )

        parts = []
        if dna:
            parts.append(f"COMPANY: {dna.company_name}")
            if dna.industry:
                parts.append(f"INDUSTRY: {dna.industry}")
            if dna.company_description:
                parts.append(f"DESCRIPTION: {dna.company_description}")
            if dna.icp_description:
                parts.append(f"ICP: {dna.icp_description}")
            if dna.prospect_roles:
                parts.append(f"PROSPECT ROLES: {', '.join(dna.prospect_roles)}")
            if dna.sales_methodology:
                parts.append(f"SALES METHODOLOGY: {dna.sales_methodology}")
            if dna.ai_generated_objections:
                objs = [o.get("objection", "") for o in dna.ai_generated_objections]
                parts.append(f"OBJECTIONS: {'; '.join(objs)}")

        if config:
            if config.product_description:
                parts.append(f"PRODUCT: {config.product_description}")
            if config.core_value_proposition:
                parts.append(f"VALUE PROP: {config.core_value_proposition}")
            if config.common_objections:
                parts.append(f"COMMON OBJECTIONS: {', '.join(config.common_objections)}")
            if config.common_buying_scenarios:
                parts.append(f"BUYING SCENARIOS: {', '.join(config.common_buying_scenarios)}")

        return "\n".join(parts) if parts else "No company context available."

    async def generate_content(self, module_id: Optional[UUID] = None) -> List[HatchModule]:
        """Generate content for all modules or a specific module."""
        from app.features.hatch_courses.service import HatchCourseService
        service = HatchCourseService(self.db)

        if module_id:
            modules = [service.get_module(module_id)]
            if not modules[0]:
                raise ValueError("Module not found")
        else:
            modules = (
                self.db.query(HatchModule)
                .filter(HatchModule.course_id == self.course.id)
                .order_by(HatchModule.order_index)
                .all()
            )

        company_context = self._get_company_context()

        for module in modules:
            await self._generate_module_content(service, module, company_context)
            module.status = "ready"

        self.db.flush()
        return modules

    async def _generate_module_content(self, service, module: HatchModule, company_context: str) -> None:
        """Generate all content blocks for a single module."""
        system_prompt = f"""You are a sales training content creator. Generate training content
for a module in a new hire onboarding course.

COMPANY CONTEXT:
{company_context}

MODULE: {module.title}
DESCRIPTION: {module.description or 'No description'}

Generate content as JSON with this schema:
{{
    "reading_blocks": [
        {{"markdown": "## Section Title\\n\\nContent in markdown..."}}
    ],
    "inline_quizzes": [
        {{
            "question": "Question text",
            "options": ["A", "B", "C", "D"],
            "correct_index": 0,
            "explanation": "Why this answer is correct"
        }}
    ],
    "inline_calls": [
        {{
            "scenario": "Brief scenario description",
            "persona_config": {{
                "name": "Persona Name",
                "role": "Their Title",
                "disc_type": "D|I|S|C",
                "industry": "Industry",
                "company_type": "Company type",
                "background": "Brief background",
                "objection_patterns": ["Objection 1"]
            }},
            "duration_seconds": 120,
            "objectives": ["Objective 1", "Objective 2"]
        }}
    ]
}}

Guidelines:
- Generate 2-4 reading blocks with real, actionable sales training content
- Generate 2-3 inline quizzes that test comprehension
- Generate 1-2 inline call scenarios relevant to the module topic
- Reading content should be 200-400 words per block
- Quiz questions should have 4 options with clear correct answers
- Call scenarios should be realistic and achievable in 2 minutes
- Use the company's actual product, ICP, and objections in the content
- Make content specific and practical, not generic"""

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
                            {"role": "user", "content": f"Generate content for the module: {module.title}"},
                        ],
                        "response_format": {"type": "json_object"},
                        "temperature": 0.7,
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                result = json.loads(content)

                # Create content blocks from the generated content
                order = 0

                # Reading blocks
                for reading in result.get("reading_blocks", []):
                    order += 1
                    service.add_content_block(module.id, {
                        "block_type": "reading",
                        "order_index": order,
                        "content": {"markdown": reading.get("markdown", "")},
                    })

                # Inline quizzes (interleaved with reading)
                for quiz in result.get("inline_quizzes", []):
                    order += 1
                    service.add_content_block(module.id, {
                        "block_type": "inline_quiz",
                        "order_index": order,
                        "content": {
                            "question": quiz.get("question", ""),
                            "options": quiz.get("options", []),
                            "correct_index": quiz.get("correct_index", 0),
                            "explanation": quiz.get("explanation", ""),
                        },
                    })

                # Inline calls
                for call in result.get("inline_calls", []):
                    order += 1
                    service.add_content_block(module.id, {
                        "block_type": "inline_call",
                        "order_index": order,
                        "content": {
                            "scenario": call.get("scenario", ""),
                            "persona_config": call.get("persona_config", {}),
                            "duration_seconds": call.get("duration_seconds", 120),
                            "objectives": call.get("objectives", []),
                        },
                    })

                # Generate milestone call config if flagged
                if module.has_milestone_call:
                    module.milestone_call_config = await self._generate_milestone_config(
                        module, company_context
                    )

                # Generate assessment quiz config if flagged
                if module.has_assessment_quiz:
                    module.assessment_quiz_config = await self._generate_assessment_config(
                        module, company_context
                    )

        except Exception as e:
            logger.error(f"Content generation failed for module {module.title}: {e}")
            raise

    async def _generate_milestone_config(self, module: HatchModule, company_context: str) -> dict:
        """Generate milestone call configuration for a module."""
        prompt = f"""Generate a milestone call scenario for a sales training module.

COMPANY CONTEXT:
{company_context}

MODULE: {module.title}
DESCRIPTION: {module.description or ''}

Return JSON:
{{
    "scenario": "Detailed scenario description (2-3 sentences)",
    "persona_config": {{
        "name": "Realistic name",
        "role": "Prospect title",
        "disc_type": "D|I|S|C",
        "industry": "Industry",
        "company_type": "Company type",
        "background": "Brief background",
        "objection_patterns": ["Objection 1", "Objection 2"]
    }},
    "objectives": ["Objective 1", "Objective 2", "Objective 3"],
    "pass_criteria": "Description of what the rep must demonstrate to pass",
    "duration_seconds": 300,
    "max_attempts": 3
}}"""

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": "Generate a realistic sales training call scenario. Return ONLY valid JSON."},
                            {"role": "user", "content": prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        "temperature": 0.7,
                    },
                )
                response.raise_for_status()
                data = response.json()
                return json.loads(data["choices"][0]["message"]["content"])
        except Exception as e:
            logger.error(f"Milestone config generation failed: {e}")
            return {
                "scenario": f"Practice scenario for {module.title}",
                "persona_config": {"name": "Alex Chen", "role": "VP Sales", "disc_type": "D"},
                "objectives": ["Demonstrate key skills from this module"],
                "pass_criteria": "Complete the call addressing the main objectives",
                "duration_seconds": 300,
                "max_attempts": 3,
            }

    async def _generate_assessment_config(self, module: HatchModule, company_context: str) -> dict:
        """Generate assessment quiz configuration for a module."""
        prompt = f"""Generate an assessment quiz for a sales training module.

COMPANY CONTEXT:
{company_context}

MODULE: {module.title}
DESCRIPTION: {module.description or ''}

Return JSON:
{{
    "questions": [
        {{
            "question": "Question text",
            "options": ["A", "B", "C", "D"],
            "correct_index": 0,
            "explanation": "Why this is correct"
        }}
    ],
    "pass_threshold": 0.8,
    "max_attempts": 3
}}

Generate 5-8 questions that test real understanding, not trivia."""

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": "Generate assessment quiz questions. Return ONLY valid JSON."},
                            {"role": "user", "content": prompt},
                        ],
                        "response_format": {"type": "json_object"},
                        "temperature": 0.7,
                    },
                )
                response.raise_for_status()
                data = response.json()
                return json.loads(data["choices"][0]["message"]["content"])
        except Exception as e:
            logger.error(f"Assessment config generation failed: {e}")
            return {
                "questions": [
                    {
                        "question": f"Placeholder question for {module.title}",
                        "options": ["Option A", "Option B", "Option C", "Option D"],
                        "correct_index": 0,
                        "explanation": "Placeholder explanation",
                    }
                ],
                "pass_threshold": 0.8,
                "max_attempts": 3,
            }
```

### 4.3 Edit Agent

**File:** `backend/app/features/hatch_courses/ai_edit_agent.py`

```python
"""
Edit Agent - AI-assisted course editing using tool calls.

Receives plain English instructions and applies structured changes
to the course using function-call-like tool definitions.

Uses GPT-4o for understanding complex edit requests.
Has full conversation history from the creation phase for context.
"""

import json
import logging
from typing import Dict, List
from uuid import UUID

import httpx

from app.config import settings
from app.models.hatch_courses import HatchCourse

logger = logging.getLogger(__name__)

# Tool definitions for the edit agent (OpenAI function calling format)
EDIT_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "add_module",
            "description": "Add a new module to the course",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string", "description": "Module title"},
                    "description": {"type": "string", "description": "Module description"},
                    "order_index": {"type": "integer", "description": "Position in course (1-based)"},
                    "has_milestone_call": {"type": "boolean"},
                    "has_assessment_quiz": {"type": "boolean"},
                },
                "required": ["title", "description"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "remove_module",
            "description": "Remove a module from the course",
            "parameters": {
                "type": "object",
                "properties": {
                    "module_title": {"type": "string", "description": "Title of module to remove"},
                },
                "required": ["module_title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "edit_module",
            "description": "Edit a module's title, description, or flags",
            "parameters": {
                "type": "object",
                "properties": {
                    "module_title": {"type": "string", "description": "Current title of module to edit"},
                    "new_title": {"type": "string"},
                    "new_description": {"type": "string"},
                    "has_milestone_call": {"type": "boolean"},
                    "has_assessment_quiz": {"type": "boolean"},
                    "is_required": {"type": "boolean"},
                },
                "required": ["module_title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "reorder_modules",
            "description": "Reorder modules in the course",
            "parameters": {
                "type": "object",
                "properties": {
                    "module_order": {
                        "type": "array",
                        "items": {"type": "string"},
                        "description": "List of module titles in desired order",
                    },
                },
                "required": ["module_order"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "regenerate_content",
            "description": "Regenerate all content for a specific module",
            "parameters": {
                "type": "object",
                "properties": {
                    "module_title": {"type": "string", "description": "Title of module to regenerate"},
                    "guidance": {"type": "string", "description": "Optional guidance for regeneration"},
                },
                "required": ["module_title"],
            },
        },
    },
]


class EditAgent:
    """
    AI agent that processes plain English edit instructions
    and applies structured changes to the course.
    """

    def __init__(self, db, course: HatchCourse):
        self.db = db
        self.course = course
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    def _build_course_summary(self) -> str:
        """Build a text summary of the current course structure."""
        lines = [f"COURSE: {self.course.title}"]
        lines.append(f"DESCRIPTION: {self.course.description or 'None'}")
        lines.append(f"STATUS: {self.course.status}")
        lines.append(f"\nMODULES ({len(self.course.modules)}):")

        for m in sorted(self.course.modules, key=lambda x: x.order_index):
            flags = []
            if m.has_milestone_call:
                flags.append("milestone_call")
            if m.has_assessment_quiz:
                flags.append("assessment_quiz")
            if not m.is_required:
                flags.append("optional")
            flag_str = f" [{', '.join(flags)}]" if flags else ""
            blocks_count = len(m.content_blocks) if m.content_blocks else 0
            lines.append(
                f"  {m.order_index}. {m.title} ({m.status}, {blocks_count} blocks){flag_str}"
            )
            if m.description:
                lines.append(f"     {m.description[:100]}...")

        return "\n".join(lines)

    def _get_conversation_context(self) -> str:
        """Get the creation conversation for context."""
        from app.features.hatch_courses.service import HatchCourseService
        service = HatchCourseService(self.db)
        convo = service.get_creation_conversation(self.course.id)
        if not convo or not convo.messages:
            return "No creation conversation available."

        lines = ["CREATION CONVERSATION:"]
        for msg in convo.messages:
            if msg["role"] == "user":
                lines.append(f"  Admin: {msg['content'][:200]}")
            elif msg["role"] == "assistant" and not msg["content"].startswith("[SCAFFOLDING]"):
                lines.append(f"  Agent: {msg['content'][:200]}")
        return "\n".join(lines)

    async def process_instruction(self, instruction: str) -> dict:
        """Process a plain English edit instruction and apply changes."""
        from app.features.hatch_courses.service import HatchCourseService
        service = HatchCourseService(self.db)

        course_summary = self._build_course_summary()
        conversation_context = self._get_conversation_context()

        system_prompt = f"""You are an AI course editor. The admin wants to modify their sales training course.
You have the current course structure and the original creation conversation for context.

CURRENT COURSE:
{course_summary}

{conversation_context}

Use the provided tools to make the requested changes. You may call multiple tools.
After making changes, provide a brief summary of what you changed."""

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": "gpt-4o",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": instruction},
                        ],
                        "tools": EDIT_TOOLS,
                        "tool_choice": "auto",
                        "temperature": 0.3,
                    },
                )
                response.raise_for_status()
                data = response.json()
                message = data["choices"][0]["message"]

                changes = []
                tool_calls = message.get("tool_calls", [])

                for tool_call in tool_calls:
                    func_name = tool_call["function"]["name"]
                    func_args = json.loads(tool_call["function"]["arguments"])

                    change = await self._execute_tool(service, func_name, func_args)
                    changes.append(change)

                # Store the edit in the editing conversation
                edit_convo = self.db.query(
                    __import__("app.models.hatch_course_conversations", fromlist=["HatchCourseConversation"]).HatchCourseConversation
                ).filter_by(
                    course_id=self.course.id,
                    conversation_type="editing",
                ).first()

                if not edit_convo:
                    edit_convo = service.create_conversation(self.course.id, "editing")

                service.append_message(edit_convo, "user", instruction)
                service.append_message(
                    edit_convo,
                    "assistant",
                    json.dumps({"changes": [c for c in changes]}),
                )

                summary_text = message.get("content", "Changes applied successfully.")

                return {
                    "changes": changes,
                    "message": summary_text or f"Applied {len(changes)} change(s) to the course.",
                    "updated_course": {},  # Filled by route handler after re-fetch
                }

        except Exception as e:
            logger.error(f"Edit agent failed: {e}")
            raise

    async def _execute_tool(self, service, func_name: str, func_args: dict) -> dict:
        """Execute a tool call and return a change record."""
        modules = sorted(self.course.modules, key=lambda m: m.order_index)
        module_by_title = {m.title.lower(): m for m in modules}

        if func_name == "add_module":
            module = service.add_module(self.course.id, {
                "title": func_args["title"],
                "description": func_args.get("description", ""),
                "order_index": func_args.get("order_index"),
                "has_milestone_call": func_args.get("has_milestone_call", False),
                "has_assessment_quiz": func_args.get("has_assessment_quiz", False),
            })
            return {
                "action": "add_module",
                "target": func_args["title"],
                "details": f"Added module '{func_args['title']}' at position {module.order_index}",
            }

        elif func_name == "remove_module":
            title = func_args["module_title"].lower()
            module = module_by_title.get(title)
            if module:
                service.delete_module(module)
                return {
                    "action": "remove_module",
                    "target": func_args["module_title"],
                    "details": f"Removed module '{func_args['module_title']}'",
                }
            return {
                "action": "remove_module",
                "target": func_args["module_title"],
                "details": f"Module '{func_args['module_title']}' not found",
            }

        elif func_name == "edit_module":
            title = func_args["module_title"].lower()
            module = module_by_title.get(title)
            if module:
                updates = {}
                if "new_title" in func_args:
                    updates["title"] = func_args["new_title"]
                if "new_description" in func_args:
                    updates["description"] = func_args["new_description"]
                if "has_milestone_call" in func_args:
                    updates["has_milestone_call"] = func_args["has_milestone_call"]
                if "has_assessment_quiz" in func_args:
                    updates["has_assessment_quiz"] = func_args["has_assessment_quiz"]
                if "is_required" in func_args:
                    updates["is_required"] = func_args["is_required"]

                service.update_module(module, updates)
                return {
                    "action": "edit_module",
                    "target": func_args["module_title"],
                    "details": f"Updated module: {', '.join(f'{k}={v}' for k, v in updates.items())}",
                }
            return {
                "action": "edit_module",
                "target": func_args["module_title"],
                "details": f"Module '{func_args['module_title']}' not found",
            }

        elif func_name == "reorder_modules":
            order_list = func_args.get("module_order", [])
            reorder_items = []
            for idx, title in enumerate(order_list):
                module = module_by_title.get(title.lower())
                if module:
                    reorder_items.append({"id": str(module.id), "order_index": idx + 1})
            if reorder_items:
                service.reorder_modules(self.course.id, reorder_items)
            return {
                "action": "reorder_modules",
                "target": "all modules",
                "details": f"Reordered {len(reorder_items)} modules",
            }

        elif func_name == "regenerate_content":
            title = func_args["module_title"].lower()
            module = module_by_title.get(title)
            if module:
                # Delete existing content blocks
                for block in list(module.content_blocks or []):
                    service.delete_content_block(block)

                # Regenerate
                from app.features.hatch_courses.ai_content_generator import ContentGenerator
                generator = ContentGenerator(self.db, self.course)
                await generator._generate_module_content(
                    service, module, generator._get_company_context()
                )
                return {
                    "action": "regenerate_content",
                    "target": func_args["module_title"],
                    "details": f"Regenerated all content for '{func_args['module_title']}'",
                }
            return {
                "action": "regenerate_content",
                "target": func_args["module_title"],
                "details": f"Module '{func_args['module_title']}' not found",
            }

        return {
            "action": func_name,
            "target": "unknown",
            "details": f"Unknown tool: {func_name}",
        }
```

### 4.4 AI Model Selection Summary

| Task | Model | Rationale |
|------|-------|-----------|
| Wizard question generation | GPT-4o | Needs contextual reasoning to ask good follow-up questions |
| Scaffolding generation | GPT-4o-mini | Structured JSON output from gathered context; cost-effective |
| Module content generation | GPT-4o-mini | Bulk content (reading, quizzes, calls); cost-effective |
| Milestone call config | GPT-4o-mini | Structured persona/scenario JSON |
| Assessment quiz config | GPT-4o-mini | Structured quiz JSON |
| Edit agent (instruction parsing) | GPT-4o | Complex natural language understanding + tool selection |

All AI calls use the existing `httpx.AsyncClient` pattern with `response_format: {"type": "json_object"}` for structured output, matching `backend/app/ai/persona_generator.py` and `backend/app/features/hatch_admin/ai_insights.py`.

---

## 5. Frontend Pages & Components

### 5.1 Page Structure

All course admin pages live under `frontend/src/app/hatch/admin/course/`:

```
frontend/src/app/hatch/admin/course/
    page.tsx                              # Course overview (module list, status, publish)
    create/
        page.tsx                          # Guided wizard for course creation
    modules/
        [moduleId]/
            page.tsx                      # Module detail/editor page
    edit/
        page.tsx                          # AI-assisted edit panel
```

### 5.2 Course Overview Page

**File:** `frontend/src/app/hatch/admin/course/page.tsx`

Displays the full course structure with actionable controls:

- **Header:** Course title (editable inline), description, status badge (draft/published), version number
- **Action bar:** "Generate Content" button (if modules have no content), "Publish" button (if all modules ready), "Edit with AI" link
- **Module list:** `ModuleList` component with drag-and-drop reorder, each module rendered as a `ModuleCard`
- **Empty state:** If no course exists, shows "Create Course" CTA linking to `/hatch/admin/course/create`
- **Bottom bar:** "Add Module" button, module count summary

Uses `useHatchCourseStore` for data fetching and mutations.

### 5.3 Course Creation Wizard Page

**File:** `frontend/src/app/hatch/admin/course/create/page.tsx`

The guided Q&A wizard interface:

- **Layout:** Full-width card with conversation-style UI (NOT a chat bubble UI -- clean form-style)
- **Flow:**
  1. Page loads, calls `POST /api/hatch/courses/create` to create a draft course
  2. Calls `/wizard/next` with empty answer to get the first question
  3. Renders `CourseWizard` component showing one question at a time
  4. Admin types answer (or selects from options), clicks "Next"
  5. Calls `/wizard/next` with the answer, gets next question or scaffolding
  6. When scaffolding is returned, renders `CourseScaffoldingPreview`
  7. Admin reviews and clicks "Approve" to call `/approve-scaffolding`
  8. Redirects to course overview page

- **Progress indicator:** Question X of ~Y (estimated), progress bar
- **Skip option:** "Generate Now" button to force scaffolding after minimum questions

### 5.4 Module Editor Page

**File:** `frontend/src/app/hatch/admin/course/modules/[moduleId]/page.tsx`

Full editing view for a single module:

- **Header:** Module title (editable), description (editable), status badge, required/optional toggle
- **Content blocks section:** Ordered list of `ContentBlockEditor` components, each rendering the appropriate sub-editor based on `block_type`
- **Add block controls:** Buttons to add reading, quiz, or call block
- **Milestone call section:** Toggle + `CallBlockEditor` for the milestone call config (if enabled)
- **Assessment quiz section:** Toggle + quiz editor for the assessment quiz config (if enabled)
- **Footer:** "Mark as Ready" button, "Back to Course" link, "Regenerate Content" button

### 5.5 AI Edit Page

**File:** `frontend/src/app/hatch/admin/course/edit/page.tsx`

AI-assisted editing panel:

- **Layout:** Split view -- left side shows current course structure (read-only), right side has the edit input
- **Input:** Large text area for typing edit instructions in plain English
- **Examples:** Clickable example instructions ("Add a module about competitive positioning", "Make module 3 optional", "Move the objection handling module to position 2")
- **Submission:** Calls `POST /api/hatch/courses/{id}/edit-with-ai`
- **Result display:** Shows list of changes made with before/after diffs, "Accept Changes" or "Undo" buttons

### 5.6 Feature Components

**Directory:** `frontend/src/features/hatch-course/components/`

#### CourseWizard.tsx

```tsx
interface CourseWizardProps {
  courseId: string;
  onScaffoldingGenerated: (scaffolding: CourseScaffolding) => void;
}

// Renders one question at a time with text/select/multiselect input
// Shows progress bar (question X of ~8)
// "Next" button submits answer and fetches next question
// "Generate Now" button appears after MIN_QUESTIONS (5)
// Loading state while AI generates next question
// Framer Motion slide-up animation between questions
```

#### CourseScaffoldingPreview.tsx

```tsx
interface CourseScaffoldingPreviewProps {
  scaffolding: CourseScaffolding;
  onApprove: (overrides?: { title?: string; description?: string }) => void;
  onRegenerate: () => void;
}

// Displays: course title (editable), description (editable)
// Module list preview: title, description, content type badges
// "Approve & Create Modules" button
// "Regenerate" button to re-run scaffolding
// Framer Motion staggered reveal of modules
```

#### ModuleList.tsx

```tsx
interface ModuleListProps {
  modules: ModuleResponse[];
  courseId: string;
  onReorder: (items: ModuleReorderItem[]) => void;
}

// Sortable list using @dnd-kit/sortable or native HTML drag
// Renders ModuleCard for each module
// Handles drag-and-drop reorder, calls onReorder with new positions
// "Add Module" button at bottom
```

#### ModuleCard.tsx

```tsx
interface ModuleCardProps {
  module: ModuleResponse;
  courseId: string;
  index: number;
  isDragging?: boolean;
}

// Summary card showing:
// - Drag handle (left edge)
// - Order number + title
// - Description (truncated)
// - Content type badges (reading, quiz, call icons)
// - Status badge (draft/ready/published)
// - Required/optional indicator
// - Milestone call / assessment quiz indicators
// - "Edit" link to /hatch/admin/course/modules/[id]
// - "Delete" button with confirmation
// Uses Card, Badge from src/components/ui/
```

#### ModuleEditor.tsx

```tsx
interface ModuleEditorProps {
  moduleId: string;
  courseId: string;
}

// Full module editing view
// Manages content block list with add/remove/reorder
// Renders ContentBlockEditor for each block
// Milestone call toggle + config editor
// Assessment quiz toggle + config editor
// "Mark as Ready" / "Mark as Draft" status toggle
// "Regenerate Content" button
```

#### ContentBlockEditor.tsx

```tsx
interface ContentBlockEditorProps {
  block: ContentBlockResponse;
  onUpdate: (blockId: string, data: ContentBlockUpdate) => void;
  onDelete: (blockId: string) => void;
}

// Switches rendering by block_type:
// - "reading" -> ReadingBlockEditor
// - "inline_quiz" -> QuizBlockEditor
// - "inline_call" -> CallBlockEditor
// Drag handle for reordering
// Delete button with confirmation
// Block type badge
```

#### ReadingBlockEditor.tsx

```tsx
interface ReadingBlockEditorProps {
  content: { markdown: string };
  onChange: (content: { markdown: string }) => void;
}

// Markdown editor with:
// - Textarea with monospace font
// - Live preview toggle (rendered markdown on the right)
// - Basic toolbar: bold, italic, heading, list, link
// - Character/word count
// Uses Tailwind prose styles for preview
```

#### QuizBlockEditor.tsx

```tsx
interface QuizBlockEditorProps {
  content: InlineQuizContent;
  onChange: (content: InlineQuizContent) => void;
}

// Quiz question editor with:
// - Question text input
// - Dynamic option list (add/remove, min 2 max 6)
// - Radio button to select correct answer
// - Explanation textarea
// - Preview mode showing how the quiz will appear to reps
```

#### CallBlockEditor.tsx

```tsx
interface CallBlockEditorProps {
  content: InlineCallContent | MilestoneCallConfig;
  onChange: (content: any) => void;
  isMilestone?: boolean;
}

// AI call scenario editor with:
// - Scenario description textarea
// - Persona config section (name, role, DISC type select, industry, objections)
// - Duration input (seconds)
// - Objectives list (add/remove)
// - Pass criteria input (milestone only)
// - Max attempts input (milestone only)
```

#### AiEditPanel.tsx

```tsx
interface AiEditPanelProps {
  courseId: string;
  course: CourseResponse;
  onChangesApplied: () => void;
}

// AI editing panel:
// - Large text input for instructions
// - Example instruction chips (clickable to pre-fill)
// - "Apply Changes" button
// - Loading state with "AI is thinking..." animation
// - Changes result display: list of AiEditChange items
// - "Accept" and "Undo" buttons for each change
// Uses Framer Motion for result animations
```

#### CoursePublishModal.tsx

```tsx
interface CoursePublishModalProps {
  course: CourseResponse;
  isOpen: boolean;
  onClose: () => void;
  onPublish: () => void;
}

// Confirmation modal showing:
// - Course title and module count
// - Pre-publish checklist (all modules ready? content generated?)
// - Warning about version implications
// - "Publish" and "Cancel" buttons
// Uses Dialog from src/components/ui/dialog.tsx
```

---

## 6. Frontend Store

**File:** `frontend/src/store/hatchCourseStore.ts`

```typescript
/**
 * Hatch Course Store
 *
 * Manages state for course creation, module CRUD, wizard progress,
 * content generation, and AI editing. Follows Zustand patterns from
 * existing stores (voiceSessionStore, hatchAdminStore).
 */

import { create } from 'zustand';
import { api } from '@/lib/api/authFetch';

// ============================================================
// Types
// ============================================================

export interface ContentBlock {
  id: string;
  module_id: string;
  block_type: 'reading' | 'inline_quiz' | 'inline_call';
  order_index: number;
  content: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface Module {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_required: boolean;
  has_milestone_call: boolean;
  has_assessment_quiz: boolean;
  milestone_call_config: Record<string, any> | null;
  assessment_quiz_config: Record<string, any> | null;
  status: string;
  content_blocks: ContentBlock[];
  created_at: string;
  updated_at: string;
}

export interface Course {
  id: string;
  organization_id: string;
  title: string;
  description: string | null;
  status: string;
  version: number;
  created_by: string;
  published_at: string | null;
  modules: Module[];
  created_at: string;
  updated_at: string;
}

export interface WizardQuestion {
  question: string;
  input_type: 'text' | 'select' | 'multiselect';
  options: string[] | null;
  is_final: boolean;
  question_number: number;
  total_expected: number;
}

export interface CourseScaffolding {
  title: string;
  description: string;
  modules: Array<{
    title: string;
    description: string;
    content_types: string[];
    has_milestone_call: boolean;
    has_assessment_quiz: boolean;
  }>;
}

export interface AiEditChange {
  action: string;
  target: string;
  details: string;
}

// ============================================================
// Store
// ============================================================

interface HatchCourseState {
  // Data
  course: Course | null;
  currentModule: Module | null;

  // Wizard state
  wizardCourseId: string | null;
  wizardQuestion: WizardQuestion | null;
  wizardAnswers: string[];
  scaffolding: CourseScaffolding | null;

  // AI edit state
  editChanges: AiEditChange[] | null;

  // Loading states
  loading: boolean;
  saving: boolean;
  generatingContent: boolean;
  wizardLoading: boolean;
  editingWithAi: boolean;
  publishing: boolean;

  // Error
  error: string | null;

  // --- Course actions ---
  fetchCourse: (courseId: string) => Promise<void>;
  fetchActiveCourse: () => Promise<void>;
  createCourse: (title?: string, description?: string) => Promise<string | null>;
  updateCourse: (courseId: string, data: { title?: string; description?: string }) => Promise<boolean>;
  publishCourse: (courseId: string) => Promise<boolean>;

  // --- Wizard actions ---
  startWizard: () => Promise<string | null>;
  submitWizardAnswer: (answer: string) => Promise<void>;
  forceGenerateScaffolding: () => Promise<void>;
  approveScaffolding: (overrides?: { title?: string; description?: string }) => Promise<boolean>;

  // --- Module actions ---
  addModule: (courseId: string, data: { title: string; description?: string }) => Promise<boolean>;
  updateModule: (courseId: string, moduleId: string, data: Record<string, any>) => Promise<boolean>;
  deleteModule: (courseId: string, moduleId: string) => Promise<boolean>;
  reorderModules: (courseId: string, items: Array<{ id: string; order_index: number }>) => Promise<boolean>;
  fetchModule: (moduleId: string) => Promise<void>;

  // --- Content block actions ---
  addContentBlock: (moduleId: string, data: Record<string, any>) => Promise<boolean>;
  updateContentBlock: (moduleId: string, blockId: string, data: Record<string, any>) => Promise<boolean>;
  deleteContentBlock: (moduleId: string, blockId: string) => Promise<boolean>;
  reorderBlocks: (moduleId: string, items: Array<{ id: string; order_index: number }>) => Promise<boolean>;

  // --- AI actions ---
  generateContent: (courseId: string, moduleId?: string) => Promise<boolean>;
  editWithAi: (courseId: string, instruction: string) => Promise<boolean>;

  // --- Utility ---
  clearError: () => void;
  reset: () => void;
}

export const useHatchCourseStore = create<HatchCourseState>((set, get) => ({
  // Initial state
  course: null,
  currentModule: null,
  wizardCourseId: null,
  wizardQuestion: null,
  wizardAnswers: [],
  scaffolding: null,
  editChanges: null,
  loading: false,
  saving: false,
  generatingContent: false,
  wizardLoading: false,
  editingWithAi: false,
  publishing: false,
  error: null,

  // --- Course actions ---

  fetchCourse: async (courseId: string) => {
    set({ loading: true, error: null });
    try {
      const result = await api.get<Course>(`/api/hatch/courses/${courseId}`);
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({ course: result.data, loading: false });
    } catch {
      set({ error: 'Failed to load course', loading: false });
    }
  },

  fetchActiveCourse: async () => {
    set({ loading: true, error: null });
    try {
      const result = await api.get<Course>('/api/hatch/courses/active');
      if (result.status === 404) {
        set({ course: null, loading: false });
        return;
      }
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({ course: result.data, loading: false });
    } catch {
      set({ error: 'Failed to load course', loading: false });
    }
  },

  createCourse: async (title?: string, description?: string) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post<Course>('/api/hatch/courses/create', { title, description });
      if (result.error) {
        set({ error: result.error, saving: false });
        return null;
      }
      set({ course: result.data, saving: false });
      return result.data?.id ?? null;
    } catch {
      set({ error: 'Failed to create course', saving: false });
      return null;
    }
  },

  updateCourse: async (courseId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.put<Course>(`/api/hatch/courses/${courseId}`, data);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      set({ course: result.data, saving: false });
      return true;
    } catch {
      set({ error: 'Failed to update course', saving: false });
      return false;
    }
  },

  publishCourse: async (courseId) => {
    set({ publishing: true, error: null });
    try {
      const result = await api.post<any>(`/api/hatch/courses/${courseId}/publish`);
      if (result.error) {
        set({ error: result.error, publishing: false });
        return false;
      }
      // Refresh the course
      await get().fetchCourse(courseId);
      set({ publishing: false });
      return true;
    } catch {
      set({ error: 'Failed to publish course', publishing: false });
      return false;
    }
  },

  // --- Wizard actions ---

  startWizard: async () => {
    set({ wizardLoading: true, error: null, wizardAnswers: [], scaffolding: null });
    try {
      // Create the course first
      const courseId = await get().createCourse();
      if (!courseId) return null;

      set({ wizardCourseId: courseId });

      // Get the first question
      const result = await api.post<any>(`/api/hatch/courses/${courseId}/wizard/next`, { answer: '' });
      if (result.error) {
        set({ error: result.error, wizardLoading: false });
        return null;
      }

      if (result.data?.scaffolding) {
        set({ scaffolding: result.data.scaffolding, wizardLoading: false });
      } else {
        set({ wizardQuestion: result.data, wizardLoading: false });
      }
      return courseId;
    } catch {
      set({ error: 'Failed to start wizard', wizardLoading: false });
      return null;
    }
  },

  submitWizardAnswer: async (answer: string) => {
    const { wizardCourseId } = get();
    if (!wizardCourseId) return;

    set({ wizardLoading: true, error: null });
    try {
      set((state) => ({ wizardAnswers: [...state.wizardAnswers, answer] }));

      const result = await api.post<any>(
        `/api/hatch/courses/${wizardCourseId}/wizard/next`,
        { answer }
      );
      if (result.error) {
        set({ error: result.error, wizardLoading: false });
        return;
      }

      if (result.data?.scaffolding) {
        set({ scaffolding: result.data.scaffolding, wizardQuestion: null, wizardLoading: false });
      } else {
        set({ wizardQuestion: result.data, wizardLoading: false });
      }
    } catch {
      set({ error: 'Failed to submit answer', wizardLoading: false });
    }
  },

  forceGenerateScaffolding: async () => {
    const { wizardCourseId } = get();
    if (!wizardCourseId) return;

    set({ wizardLoading: true, error: null });
    try {
      const result = await api.post<any>(
        `/api/hatch/courses/${wizardCourseId}/wizard/generate-scaffolding`
      );
      if (result.error) {
        set({ error: result.error, wizardLoading: false });
        return;
      }
      set({
        scaffolding: result.data?.scaffolding,
        wizardQuestion: null,
        wizardLoading: false,
      });
    } catch {
      set({ error: 'Failed to generate scaffolding', wizardLoading: false });
    }
  },

  approveScaffolding: async (overrides) => {
    const { wizardCourseId } = get();
    if (!wizardCourseId) return false;

    set({ saving: true, error: null });
    try {
      const result = await api.post<Course>(
        `/api/hatch/courses/${wizardCourseId}/approve-scaffolding`,
        overrides || {}
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      set({ course: result.data, saving: false });
      return true;
    } catch {
      set({ error: 'Failed to approve scaffolding', saving: false });
      return false;
    }
  },

  // --- Module actions ---

  addModule: async (courseId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post<Module>(`/api/hatch/courses/${courseId}/modules`, data);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      await get().fetchCourse(courseId);
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to add module', saving: false });
      return false;
    }
  },

  updateModule: async (courseId, moduleId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.put<Module>(
        `/api/hatch/courses/${courseId}/modules/${moduleId}`,
        data
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      set({ currentModule: result.data, saving: false });
      return true;
    } catch {
      set({ error: 'Failed to update module', saving: false });
      return false;
    }
  },

  deleteModule: async (courseId, moduleId) => {
    set({ saving: true, error: null });
    try {
      const result = await api.delete(`/api/hatch/courses/${courseId}/modules/${moduleId}`);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      await get().fetchCourse(courseId);
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to delete module', saving: false });
      return false;
    }
  },

  reorderModules: async (courseId, items) => {
    set({ saving: true, error: null });
    try {
      const result = await api.put(`/api/hatch/courses/${courseId}/modules/reorder`, {
        modules: items,
      });
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      await get().fetchCourse(courseId);
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to reorder modules', saving: false });
      return false;
    }
  },

  fetchModule: async (moduleId: string) => {
    // Fetch from the course's modules if already loaded
    const { course } = get();
    if (course) {
      const module = course.modules.find((m) => m.id === moduleId);
      if (module) {
        set({ currentModule: module });
        return;
      }
    }
    set({ currentModule: null });
  },

  // --- Content block actions ---

  addContentBlock: async (moduleId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.post(`/api/hatch/courses/modules/${moduleId}/blocks`, data);
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      // Refresh the course to get updated blocks
      const { course } = get();
      if (course) await get().fetchCourse(course.id);
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to add block', saving: false });
      return false;
    }
  },

  updateContentBlock: async (moduleId, blockId, data) => {
    set({ saving: true, error: null });
    try {
      const result = await api.put(
        `/api/hatch/courses/modules/${moduleId}/blocks/${blockId}`,
        data
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      const { course } = get();
      if (course) await get().fetchCourse(course.id);
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to update block', saving: false });
      return false;
    }
  },

  deleteContentBlock: async (moduleId, blockId) => {
    set({ saving: true, error: null });
    try {
      const result = await api.delete(
        `/api/hatch/courses/modules/${moduleId}/blocks/${blockId}`
      );
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      const { course } = get();
      if (course) await get().fetchCourse(course.id);
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to delete block', saving: false });
      return false;
    }
  },

  reorderBlocks: async (moduleId, items) => {
    set({ saving: true, error: null });
    try {
      const result = await api.put(`/api/hatch/courses/modules/${moduleId}/blocks/reorder`, {
        blocks: items,
      });
      if (result.error) {
        set({ error: result.error, saving: false });
        return false;
      }
      const { course } = get();
      if (course) await get().fetchCourse(course.id);
      set({ saving: false });
      return true;
    } catch {
      set({ error: 'Failed to reorder blocks', saving: false });
      return false;
    }
  },

  // --- AI actions ---

  generateContent: async (courseId, moduleId) => {
    set({ generatingContent: true, error: null });
    try {
      const body: Record<string, any> = {};
      if (moduleId) body.module_id = moduleId;

      const result = await api.post<any>(
        `/api/hatch/courses/${courseId}/generate-content`,
        body
      );
      if (result.error) {
        set({ error: result.error, generatingContent: false });
        return false;
      }
      await get().fetchCourse(courseId);
      set({ generatingContent: false });
      return true;
    } catch {
      set({ error: 'Failed to generate content', generatingContent: false });
      return false;
    }
  },

  editWithAi: async (courseId, instruction) => {
    set({ editingWithAi: true, error: null, editChanges: null });
    try {
      const result = await api.post<any>(
        `/api/hatch/courses/${courseId}/edit-with-ai`,
        { instruction }
      );
      if (result.error) {
        set({ error: result.error, editingWithAi: false });
        return false;
      }
      set({
        editChanges: result.data?.changes || [],
        course: result.data?.updated_course || get().course,
        editingWithAi: false,
      });
      return true;
    } catch {
      set({ error: 'Failed to apply AI edit', editingWithAi: false });
      return false;
    }
  },

  // --- Utility ---
  clearError: () => set({ error: null }),
  reset: () =>
    set({
      course: null,
      currentModule: null,
      wizardCourseId: null,
      wizardQuestion: null,
      wizardAnswers: [],
      scaffolding: null,
      editChanges: null,
      loading: false,
      saving: false,
      generatingContent: false,
      wizardLoading: false,
      editingWithAi: false,
      publishing: false,
      error: null,
    }),
}));
```

---

## 7. Flow Diagrams

### 7.1 Course Creation Wizard Flow

```
Admin clicks "Create Course" on /hatch/admin/course
            |
            v
POST /api/hatch/courses/create
  --> Creates draft HatchCourse + empty creation conversation
  --> Returns course_id
            |
            v
POST /api/hatch/courses/{id}/wizard/next  { answer: "" }
  --> Scaffolding agent reads Company DNA + Hatch Config
  --> Generates first question based on company context
  --> Appends question to conversation
  --> Returns: { question, input_type, question_number: 1, total_expected: 8 }
            |
            v
    +---------------------------------------+
    | CourseWizard renders question          |
    | Admin types answer, clicks "Next"     |
    +---------------------------------------+
            |
            v
POST /api/hatch/courses/{id}/wizard/next  { answer: "..." }
  --> Appends answer to conversation
  --> GPT-4o evaluates: enough context? (5-8 questions)
  --> If not enough: returns next question
  --> If enough OR 8 questions reached: generates scaffolding
            |
            v  (repeat 5-8 times)
            |
    +---------------------------------------+
    | Scaffolding generated!                |
    | CourseScaffoldingPreview renders:     |
    | - Course title + description          |
    | - Module list with badges             |
    | [Approve]  [Regenerate]              |
    +---------------------------------------+
            |
            v (Admin clicks Approve)
POST /api/hatch/courses/{id}/approve-scaffolding
  --> Creates HatchModule records from scaffolding
  --> Updates course title + description
  --> Returns full CourseResponse
            |
            v
Redirect to /hatch/admin/course (overview page)
```

### 7.2 Content Generation Flow

```
Admin on /hatch/admin/course clicks "Generate Content"
            |
            v
POST /api/hatch/courses/{id}/generate-content  { module_id: null }
            |
            v
ContentGenerator iterates each module:
  For each module:
    1. Build company context (DNA + Config)
    2. Call GPT-4o-mini with module title + description + context
    3. Parse JSON response into content blocks
    4. Create HatchModuleContentBlock records:
       - reading blocks (markdown)
       - inline quiz blocks (question, options, answer)
       - inline call blocks (scenario, persona, objectives)
    5. If has_milestone_call: generate milestone config
    6. If has_assessment_quiz: generate assessment config
    7. Set module.status = "ready"
            |
            v
Return GenerateContentResponse with all modules
            |
            v
Frontend refreshes course, shows content in ModuleCards
```

### 7.3 AI-Assisted Editing Flow

```
Admin on /hatch/admin/course/edit types:
  "Add a module about competitive positioning after module 2"
            |
            v
POST /api/hatch/courses/{id}/edit-with-ai  { instruction: "..." }
            |
            v
EditAgent:
  1. Loads current course structure
  2. Loads creation conversation for context
  3. Sends to GPT-4o with tool definitions
  4. GPT-4o returns tool_calls: [
       { function: "add_module", args: { title: "Competitive Positioning", ... } }
     ]
  5. Agent executes each tool call via service layer
  6. Records changes + stores in editing conversation
            |
            v
Return AiEditResponse:
  { changes: [{ action: "add_module", target: "Competitive Positioning", details: "..." }],
    updated_course: { ... },
    message: "Added 'Competitive Positioning' module at position 3" }
            |
            v
Frontend shows change list, admin reviews
```

### 7.4 Manual Editing Flow

```
Admin on /hatch/admin/course (overview):
  - Drag-and-drop reorder modules
    --> PUT /api/hatch/courses/{id}/modules/reorder

  - Click module title to edit inline
    --> PUT /api/hatch/courses/{id}/modules/{mid}

  - Delete module
    --> DELETE /api/hatch/courses/{id}/modules/{mid}

  - Click "Edit" on module card
    --> Navigate to /hatch/admin/course/modules/[moduleId]

Admin on /hatch/admin/course/modules/[moduleId]:
  - Edit reading content (markdown editor)
    --> PUT /api/hatch/courses/modules/{mid}/blocks/{bid}

  - Edit quiz questions
    --> PUT /api/hatch/courses/modules/{mid}/blocks/{bid}

  - Add new content block
    --> POST /api/hatch/courses/modules/{mid}/blocks

  - Delete content block
    --> DELETE /api/hatch/courses/modules/{mid}/blocks/{bid}

  - Toggle milestone call / assessment quiz
    --> PUT /api/hatch/courses/{id}/modules/{mid}

  - Mark module as Ready
    --> PUT /api/hatch/courses/{id}/modules/{mid} { status: "ready" }
```

### 7.5 Publishing Flow

```
Admin on /hatch/admin/course clicks "Publish"
            |
            v
CoursePublishModal opens:
  - Shows course summary (title, X modules)
  - Pre-flight check: all modules status === "ready"?
  - If any draft modules: show warning, disable publish
            |
            v (All ready, admin clicks "Publish")
POST /api/hatch/courses/{id}/publish
  - Archives any existing published courses for this org
  - Sets course.status = "published"
  - Sets course.published_at = now
  - Sets hatch_config.curriculum_generated = true
  - Updates checklist progress
            |
            v
Return PublishResponse
  - Frontend shows success toast
  - Course status badge updates to "published"
  - Hatch admin checklist item 4 marked complete
```

---

## 8. File List

### 8.1 New Files to Create

**Backend Models:**

| # | File Path | Purpose |
|---|-----------|---------|
| 1 | `backend/app/models/hatch_courses.py` | HatchCourse SQLAlchemy model |
| 2 | `backend/app/models/hatch_modules.py` | HatchModule SQLAlchemy model |
| 3 | `backend/app/models/hatch_module_content_blocks.py` | HatchModuleContentBlock SQLAlchemy model |
| 4 | `backend/app/models/hatch_course_conversations.py` | HatchCourseConversation SQLAlchemy model |

**Backend Feature Module:**

| # | File Path | Purpose |
|---|-----------|---------|
| 5 | `backend/app/features/hatch_courses/__init__.py` | Feature module init |
| 6 | `backend/app/features/hatch_courses/schemas.py` | Pydantic request/response schemas |
| 7 | `backend/app/features/hatch_courses/service.py` | Business logic service (CRUD, serialization) |
| 8 | `backend/app/features/hatch_courses/routes.py` | FastAPI route handlers (18 endpoints) |
| 9 | `backend/app/features/hatch_courses/ai_scaffolding.py` | Course scaffolding wizard agent |
| 10 | `backend/app/features/hatch_courses/ai_content_generator.py` | Module content generation |
| 11 | `backend/app/features/hatch_courses/ai_edit_agent.py` | AI-assisted editing agent |

**Frontend Pages:**

| # | File Path | Purpose |
|---|-----------|---------|
| 12 | `frontend/src/app/hatch/admin/course/page.tsx` | Course overview page |
| 13 | `frontend/src/app/hatch/admin/course/create/page.tsx` | Guided wizard page |
| 14 | `frontend/src/app/hatch/admin/course/modules/[moduleId]/page.tsx` | Module editor page |
| 15 | `frontend/src/app/hatch/admin/course/edit/page.tsx` | AI edit panel page |

**Frontend Feature Components:**

| # | File Path | Purpose |
|---|-----------|---------|
| 16 | `frontend/src/features/hatch-course/components/CourseWizard.tsx` | Guided Q&A wizard |
| 17 | `frontend/src/features/hatch-course/components/CourseScaffoldingPreview.tsx` | Scaffolding preview + approve |
| 18 | `frontend/src/features/hatch-course/components/ModuleList.tsx` | Sortable module list |
| 19 | `frontend/src/features/hatch-course/components/ModuleCard.tsx` | Module summary card |
| 20 | `frontend/src/features/hatch-course/components/ModuleEditor.tsx` | Full module editing view |
| 21 | `frontend/src/features/hatch-course/components/ContentBlockEditor.tsx` | Block editor dispatcher |
| 22 | `frontend/src/features/hatch-course/components/ReadingBlockEditor.tsx` | Markdown reading editor |
| 23 | `frontend/src/features/hatch-course/components/QuizBlockEditor.tsx` | Quiz question editor |
| 24 | `frontend/src/features/hatch-course/components/CallBlockEditor.tsx` | AI call scenario editor |
| 25 | `frontend/src/features/hatch-course/components/AiEditPanel.tsx` | AI-assisted editing UI |
| 26 | `frontend/src/features/hatch-course/components/CoursePublishModal.tsx` | Publish confirmation modal |
| 27 | `frontend/src/features/hatch-course/components/index.ts` | Barrel export |

**Frontend Store and Feature:**

| # | File Path | Purpose |
|---|-----------|---------|
| 28 | `frontend/src/store/hatchCourseStore.ts` | Zustand store for course state |
| 29 | `frontend/src/features/hatch-course/index.ts` | Feature barrel export |

### 8.2 Existing Files to Modify

| # | File Path | Change |
|---|-----------|--------|
| 1 | `backend/app/models/__init__.py` | Add imports for `HatchCourse`, `HatchModule`, `HatchModuleContentBlock`, `HatchCourseConversation` and add to `__all__` |
| 2 | `backend/main.py` | Import `hatch_courses_routes` and register with `app.include_router(prefix="/api/hatch/courses")` |
| 3 | `frontend/src/app/hatch/admin/curriculum/page.tsx` | Replace Plan 3 stub with link to `/hatch/admin/course/create` (or show course overview if course exists) |

---

## 9. Implementation Order

### Phase 1: Database Layer

**Step 1:** Create `backend/app/models/hatch_courses.py` with the `HatchCourse` model (UUID PK, organization FK, title, description, status, version, created_by FK, published_at, timestamps, relationships).

**Step 2:** Create `backend/app/models/hatch_modules.py` with the `HatchModule` model (UUID PK, course FK, title, description, order_index, is_required, milestone/assessment flags and JSONB configs, status, timestamps, relationships).

**Step 3:** Create `backend/app/models/hatch_module_content_blocks.py` with the `HatchModuleContentBlock` model (UUID PK, module FK, block_type, order_index, content JSONB, timestamps, relationship).

**Step 4:** Create `backend/app/models/hatch_course_conversations.py` with the `HatchCourseConversation` model (UUID PK, course FK, conversation_type, messages JSONB, timestamps, relationship).

**Step 5:** Update `backend/app/models/__init__.py` to import all four new models and add to `__all__`.

**Step 6:** Generate and run Alembic migration:
```bash
cd backend
alembic revision --autogenerate -m "add hatch course module and content block tables"
alembic upgrade head
```

### Phase 2: Backend Service and Schemas

**Step 7:** Create `backend/app/features/hatch_courses/__init__.py`.

**Step 8:** Create `backend/app/features/hatch_courses/schemas.py` with all Pydantic schemas: content block types, CRUD schemas for blocks/modules/courses, wizard schemas, scaffolding schemas, content generation schemas, AI edit schemas, publish schema.

**Step 9:** Create `backend/app/features/hatch_courses/service.py` with `HatchCourseService` class: auth helpers, course CRUD (create, get, get_for_org, get_active, get_draft, update, publish), module CRUD (add, update, delete, get, reorder), content block CRUD (add, update, delete, get, reorder), conversation CRUD, scaffolding helpers, serialization helpers.

### Phase 3: Backend Routes

**Step 10:** Create `backend/app/features/hatch_courses/routes.py` with all 18 endpoints: course CRUD (create, get, update, get active, publish), wizard (next, generate-scaffolding, approve-scaffolding), content generation, module CRUD (add, update, delete, reorder), block CRUD (add, update, delete, reorder), AI editing.

**Step 11:** Update `backend/main.py` to register the router at `/api/hatch/courses`.

**Step 12:** Test the course and module CRUD endpoints with curl/httpie:
- POST /api/hatch/courses/create
- GET /api/hatch/courses/{id}
- POST /api/hatch/courses/{id}/modules
- PUT /api/hatch/courses/{id}/modules/{mid}
- DELETE /api/hatch/courses/{id}/modules/{mid}

### Phase 4: AI Agents

**Step 13:** Create `backend/app/features/hatch_courses/ai_scaffolding.py` with `CourseScaffoldingAgent`: company context builder, conversation management, wizard question flow (GPT-4o), scaffolding generation (GPT-4o-mini), scaffolding extraction from conversation.

**Step 14:** Create `backend/app/features/hatch_courses/ai_content_generator.py` with `ContentGenerator`: module content generation (GPT-4o-mini), reading/quiz/call block creation, milestone call config generation, assessment quiz config generation.

**Step 15:** Create `backend/app/features/hatch_courses/ai_edit_agent.py` with `EditAgent`: tool definitions (add/remove/edit/reorder modules, regenerate content), instruction processing (GPT-4o with function calling), tool execution, conversation logging.

**Step 16:** Test the AI wizard flow end-to-end:
- Create course -> submit 5+ wizard answers -> generate scaffolding -> approve -> generate content -> verify all blocks created

### Phase 5: Frontend Store

**Step 17:** Create `frontend/src/store/hatchCourseStore.ts` with Zustand store: course state, wizard state, module/block actions, AI action (content gen, editing), loading/error states.

**Step 18:** Create `frontend/src/features/hatch-course/index.ts` barrel export.

### Phase 6: Frontend Components

**Step 19:** Create `CourseWizard.tsx` -- guided Q&A wizard with one-question-at-a-time UI, progress bar, text/select/multiselect inputs, "Generate Now" shortcut.

**Step 20:** Create `CourseScaffoldingPreview.tsx` -- scaffolding preview with editable title/description, module list, approve/regenerate buttons.

**Step 21:** Create `ModuleCard.tsx` -- summary card with title, description, content type badges, status badge, required indicator, edit/delete controls.

**Step 22:** Create `ModuleList.tsx` -- sortable list of ModuleCards with drag-and-drop reorder, "Add Module" button.

**Step 23:** Create `ReadingBlockEditor.tsx` -- markdown editor with live preview toggle, basic toolbar.

**Step 24:** Create `QuizBlockEditor.tsx` -- question text, dynamic option list, correct answer selector, explanation field.

**Step 25:** Create `CallBlockEditor.tsx` -- scenario editor, persona config form, duration/objectives/pass criteria inputs.

**Step 26:** Create `ContentBlockEditor.tsx` -- dispatcher that renders the correct sub-editor based on block_type.

**Step 27:** Create `ModuleEditor.tsx` -- full module editing view composing content block list, milestone/assessment toggles, status controls.

**Step 28:** Create `AiEditPanel.tsx` -- instruction input, example chips, change result display, accept/undo controls.

**Step 29:** Create `CoursePublishModal.tsx` -- publish confirmation with pre-flight checks, using Dialog from ui components.

**Step 30:** Create `frontend/src/features/hatch-course/components/index.ts` barrel export.

### Phase 7: Frontend Pages

**Step 31:** Create `frontend/src/app/hatch/admin/course/page.tsx` -- course overview page composing ModuleList, action bar (generate content, publish, edit with AI), empty state with create CTA.

**Step 32:** Create `frontend/src/app/hatch/admin/course/create/page.tsx` -- wizard page composing CourseWizard and CourseScaffoldingPreview with wizard flow management.

**Step 33:** Create `frontend/src/app/hatch/admin/course/modules/[moduleId]/page.tsx` -- module editor page composing ModuleEditor with save/status controls.

**Step 34:** Create `frontend/src/app/hatch/admin/course/edit/page.tsx` -- AI edit page composing AiEditPanel with split-view layout.

### Phase 8: Integration and Polish

**Step 35:** Update `frontend/src/app/hatch/admin/curriculum/page.tsx` (Plan 3 stub) to check for existing course and either show course overview summary or link to create wizard.

**Step 36:** Wire the Hatch admin checklist: "Generate Training Curriculum" step now links to `/hatch/admin/course` instead of calling the stub endpoint.

**Step 37:** Add form validation on all frontend editors: markdown min length, quiz option count, correct index bounds, required fields.

**Step 38:** Add loading states (skeletons, spinners) and error toasts across all pages and actions.

**Step 39:** Add Framer Motion animations: wizard question slide transitions, scaffolding module stagger reveal, module card drag feedback, publish celebration.

**Step 40:** Test the full flow end-to-end:
1. Navigate to `/hatch/admin/course`
2. Click "Create Course" -> wizard starts
3. Answer 5-8 questions -> scaffolding generated
4. Approve scaffolding -> modules created
5. Click "Generate Content" -> AI populates all blocks
6. Edit module content manually -> verify saves
7. Use AI edit panel -> verify changes applied
8. Mark all modules as ready -> publish
9. Verify `hatch_config.curriculum_generated = true`
10. Verify Hatch admin checklist item 4 marked complete

**Step 41:** Test course versioning: modify a published course, verify new version is created, verify reps on old version are unaffected.

**Step 42:** Add navigation guard: redirect non-owner/admin users away from `/hatch/admin/course/*`.

---

## 10. Cross-Plan Integration Notes

### Connection to Plan 3 (Hatch Admin Dashboard)

- **Replaces the stub:** The `POST /api/hatch/admin/generate-curriculum` stub endpoint (Plan 3, section 3.5) is superseded by the full course creation flow in this plan. The stub can remain as a redirect/shortcut that creates a course and redirects to the wizard, or it can be removed.
- **Checklist item 4:** The "Generate Training Curriculum" checklist item now links to `/hatch/admin/course`. When a course is published, `hatch_config.curriculum_generated` is set to `true` and the checklist progress is updated.
- **Curriculum overview page:** The stub at `/hatch/admin/curriculum` (Plan 3, section 5.9) is enhanced to either show the course overview (if a course exists) or the creation CTA.
- **Data dependencies:** This plan reads from `company_dna` and `hatch_config` tables (created in Plan 3) to generate context-aware course content.

### Connection to Plan 5 (Rep Learning Experience)

- **Published course consumption:** Plan 5 reads from `hatch_courses` (status=published), `hatch_modules`, and `hatch_module_content_blocks` to render the rep-facing learning UI.
- **Module progress tracking:** Plan 5 will create a `hatch_module_progress` table to track rep completion per module (not defined in this plan).
- **Milestone call integration:** Plan 5 uses `milestone_call_config` JSONB to configure AI voice training sessions using the existing `SessionOrchestrator` in `backend/app/ai/session_orchestrator.py`.
- **Assessment quiz grading:** Plan 5 uses `assessment_quiz_config` JSONB to render quizzes and grade them against `correct_index` and `pass_threshold`.
- **Version pinning:** When a rep starts a course, Plan 5 records the `course.version` in their progress record. They continue on that version even if a new version is published.

### Data Flow Summary

```
Plan 3 (Hatch Admin)          Plan 4 (This Plan)           Plan 5 (Rep Learning)
====================          ====================         =====================
company_dna      ---------> AI scaffolding agent
hatch_config     ---------> AI content generator
                             |
                             v
                         hatch_courses
                         hatch_modules
                         hatch_module_content_blocks
                         hatch_course_conversations
                             |
                             |--- publish_course() -------> hatch_config.curriculum_generated = true
                             |                              checklist progress updated
                             |
                             |--- published course -------> Rep reads modules
                             |                              Rep takes inline quizzes
                             |                              Rep does inline calls
                             |                              Rep attempts milestone calls
                             |                              Rep takes assessment quizzes
                             |
                             v
                         Course versioning:
                         - New version on edit after publish
                         - Reps pinned to their assigned version
                         - New reps get latest version
```