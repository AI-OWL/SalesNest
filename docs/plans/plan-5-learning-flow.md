# Plan 5: Hatch Learning Flow

## 1. Overview

The Hatch Learning Flow is the new-hire (rep) experience of progressing through their assigned onboarding course. When a team owner invites a rep with Hatch enabled (Plan 2), and that rep creates their account, they are routed into a gated learning experience. Until the rep completes all required modules and graduates, they cannot access the main SalesNest application.

The learning flow renders each module as a scrollable lesson page composed of ordered content blocks (reading, inline quizzes, inline AI calls). Modules may additionally require a milestone AI voice call and/or a formal assessment quiz. Progress is tracked per-block, per-module, and per-course. Admins can monitor every rep's progress in real time.

**Cross-plan connections:**

- **Plan 2 (Team Invitations):** Provides the `team_invitations` table with `hatch_required` flag. When a rep accepts an invite where `hatch_required = true`, Plan 5 creates their enrollment.
- **Plan 3 (Hatch Admin Dashboard):** Provides `hatch_config` with completion rules (`must_complete_all_modules`, `can_skip_optional`, `can_retry_failed`, `min_ai_calls`, `min_passing_score`) that govern graduation logic.
- **Plan 4 (Course & Module System):** Provides `hatch_courses`, `hatch_modules`, and `hatch_module_content_blocks` tables that define the course content consumed by this plan.
- **Plan 6 (Placement Test):** Will optionally allow reps to skip modules they already know. Plan 5 builds the sequential progression; Plan 6 adds skip logic on top.
- **Existing Voice Training Infrastructure:** The `SessionOrchestrator`, `OpenAIRealtimeProvider`, `PersonaPromptGenerator`, `TrainingSession`, `SessionScore`, and `Persona` models are reused for Hatch AI calls. The `voiceSessionStore` and training session page patterns are adapted for embedded and standalone call widgets.

---

## 2. Database Models

### 2.1 New Table: `hatch_enrollments`

Tracks a rep's enrollment in a Hatch course. One enrollment per user per course.

**File:** `backend/app/models/hatch_enrollment.py`

```python
"""
Hatch Enrollment Model - Tracks a rep's enrollment and progress through a Hatch course
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchEnrollment(Base):
    __tablename__ = "hatch_enrollments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id"),
        nullable=False,
        index=True,
    )
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id"),
        nullable=False,
        index=True,
    )
    course_version = Column(Integer, nullable=False, default=1)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id"),
        nullable=False,
        index=True,
    )
    status = Column(
        String(20),
        nullable=False,
        default="enrolled",
    )  # enrolled, in_progress, completed, graduated

    enrolled_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    graduated_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    user = relationship("Profile", backref="hatch_enrollments")
    course = relationship("HatchCourse", backref="enrollments")
    organization = relationship("Organization", backref="hatch_enrollments")
    module_progress = relationship(
        "HatchModuleProgress",
        back_populates="enrollment",
        cascade="all, delete-orphan",
        order_by="HatchModuleProgress.created_at",
    )
```

### 2.2 New Table: `hatch_module_progress`

Tracks per-module progress within an enrollment.

**File:** `backend/app/models/hatch_module_progress.py`

```python
"""
Hatch Module Progress Model - Tracks a rep's progress through a single module
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchModuleProgress(Base):
    __tablename__ = "hatch_module_progress"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    enrollment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_enrollments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    module_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_modules.id"),
        nullable=False,
        index=True,
    )
    status = Column(
        String(20),
        nullable=False,
        default="not_started",
    )  # not_started, in_progress, completed, failed

    # Content block tracking
    content_blocks_completed = Column(JSONB, nullable=False, default=list)
    # Array of completed block UUIDs, e.g. ["uuid1", "uuid2"]

    # Milestone call tracking
    milestone_call_passed = Column(Boolean, nullable=True)
    milestone_call_score = Column(Float, nullable=True)
    milestone_call_attempts = Column(Integer, nullable=False, default=0)
    milestone_call_session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("training_sessions.id", ondelete="SET NULL"),
        nullable=True,
    )

    # Assessment quiz tracking
    assessment_quiz_passed = Column(Boolean, nullable=True)
    assessment_quiz_score = Column(Float, nullable=True)
    assessment_quiz_attempts = Column(Integer, nullable=False, default=0)

    # Time tracking
    time_spent_seconds = Column(Integer, nullable=False, default=0)

    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    enrollment = relationship("HatchEnrollment", back_populates="module_progress")
    module = relationship("HatchModule", backref="progress_records")
    milestone_session = relationship("TrainingSession", backref="hatch_milestone_progress")
    quiz_attempts = relationship(
        "HatchQuizAttempt",
        back_populates="module_progress",
        cascade="all, delete-orphan",
        order_by="HatchQuizAttempt.attempted_at",
    )
    call_attempts = relationship(
        "HatchCallAttempt",
        back_populates="module_progress",
        cascade="all, delete-orphan",
        order_by="HatchCallAttempt.attempted_at",
    )
```

### 2.3 New Table: `hatch_quiz_attempts`

Records each quiz attempt (both inline and assessment).

**File:** `backend/app/models/hatch_quiz_attempt.py`

```python
"""
Hatch Quiz Attempt Model - Records individual quiz attempts
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchQuizAttempt(Base):
    __tablename__ = "hatch_quiz_attempts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_progress_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_module_progress.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    quiz_type = Column(
        String(20),
        nullable=False,
    )  # inline, assessment
    block_id = Column(
        UUID(as_uuid=True),
        nullable=True,
    )  # For inline quizzes, references hatch_module_content_blocks.id

    answers = Column(JSONB, nullable=False, default=list)
    # Array of { question_index: int, selected: int, correct: bool }

    score = Column(Float, nullable=False, default=0.0)
    passed = Column(Boolean, nullable=False, default=False)
    attempted_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    # Relationships
    module_progress = relationship("HatchModuleProgress", back_populates="quiz_attempts")
```

### 2.4 New Table: `hatch_call_attempts`

Records each AI call attempt (both inline and milestone).

**File:** `backend/app/models/hatch_call_attempt.py`

```python
"""
Hatch Call Attempt Model - Records individual AI call attempts
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchCallAttempt(Base):
    __tablename__ = "hatch_call_attempts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    module_progress_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_module_progress.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    call_type = Column(
        String(20),
        nullable=False,
    )  # inline, milestone
    block_id = Column(
        UUID(as_uuid=True),
        nullable=True,
    )  # For inline calls, references hatch_module_content_blocks.id

    training_session_id = Column(
        UUID(as_uuid=True),
        ForeignKey("training_sessions.id", ondelete="SET NULL"),
        nullable=True,
    )

    objectives_met = Column(JSONB, nullable=False, default=list)
    # Array of { objective: str, met: bool }

    score = Column(Float, nullable=False, default=0.0)
    passed = Column(Boolean, nullable=False, default=False)
    attempted_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    duration_seconds = Column(Integer, nullable=False, default=0)

    # Relationships
    module_progress = relationship("HatchModuleProgress", back_populates="call_attempts")
    training_session = relationship("TrainingSession", backref="hatch_call_attempts")
```

### 2.5 Profile Model Addition

**File to modify:** `backend/app/models/profiles.py`

Add a `hatch_required` column to the `Profile` model:

```python
# Add after the existing onboarding_completed column:
hatch_required = Column(Boolean, nullable=False, default=False)
```

This flag is set to `True` when a rep accepts an invitation where `hatch_required = true`. It is the primary gate check.

### 2.6 Model Registration

**File to modify:** `backend/app/models/__init__.py`

Add imports and `__all__` entries for all four new models:

```python
from .hatch_enrollment import HatchEnrollment
from .hatch_module_progress import HatchModuleProgress
from .hatch_quiz_attempt import HatchQuizAttempt
from .hatch_call_attempt import HatchCallAttempt

# Add to __all__:
"HatchEnrollment",
"HatchModuleProgress",
"HatchQuizAttempt",
"HatchCallAttempt",
```

### 2.7 Migration

Generate migration after models are created:

```bash
cd backend
alembic revision --autogenerate -m "add hatch learning flow tables"
alembic upgrade head
```

---

## 3. Backend API

### 3.1 Feature Structure

All Hatch learning endpoints live in a new feature module:

```
backend/app/features/hatch_learning/
    __init__.py
    routes.py
    schemas.py
    service.py
    data.py
    call_integration.py
```

The admin monitoring endpoints are added to the existing `hatch_admin` feature module:

```
backend/app/features/hatch_admin/
    ...existing files...
    monitoring_routes.py      # NEW
    monitoring_service.py     # NEW
    monitoring_schemas.py     # NEW
```

### 3.2 Pydantic Schemas

**File:** `backend/app/features/hatch_learning/schemas.py`

```python
"""
Hatch Learning Schemas - Request/response models for the rep learning experience
"""

from datetime import datetime
from typing import Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field


# --- Enrollment ---

class EnrollmentResponse(BaseModel):
    id: UUID
    user_id: UUID
    course_id: UUID
    course_version: int
    organization_id: UUID
    status: Literal["enrolled", "in_progress", "completed", "graduated"]
    enrolled_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    graduated_at: Optional[datetime] = None
    course_title: str
    course_description: Optional[str] = None
    modules: List["ModuleOverviewResponse"]
    progress_percent: float  # 0.0 - 100.0

    class Config:
        from_attributes = True


class ModuleOverviewResponse(BaseModel):
    id: UUID
    title: str
    description: Optional[str] = None
    order_index: int
    is_required: bool
    has_milestone_call: bool
    has_assessment_quiz: bool
    status: Literal["not_started", "in_progress", "completed", "failed"]
    milestone_call_passed: Optional[bool] = None
    milestone_call_score: Optional[float] = None
    assessment_quiz_passed: Optional[bool] = None
    assessment_quiz_score: Optional[float] = None
    time_spent_seconds: int = 0

    class Config:
        from_attributes = True


# --- Module Content ---

class ContentBlockResponse(BaseModel):
    id: UUID
    block_type: Literal["reading", "inline_quiz", "inline_call"]
    order_index: int
    title: Optional[str] = None
    content: Optional[dict] = None  # JSONB content varies by type
    is_completed: bool = False

    class Config:
        from_attributes = True


class ModuleDetailResponse(BaseModel):
    id: UUID
    title: str
    description: Optional[str] = None
    order_index: int
    is_required: bool
    has_milestone_call: bool
    has_assessment_quiz: bool
    milestone_call_config: Optional[dict] = None
    assessment_quiz_config: Optional[dict] = None
    content_blocks: List[ContentBlockResponse]
    progress: Optional["ModuleProgressResponse"] = None

    class Config:
        from_attributes = True


class ModuleProgressResponse(BaseModel):
    id: UUID
    status: Literal["not_started", "in_progress", "completed", "failed"]
    content_blocks_completed: List[str]  # List of block ID strings
    milestone_call_passed: Optional[bool] = None
    milestone_call_score: Optional[float] = None
    milestone_call_attempts: int = 0
    assessment_quiz_passed: Optional[bool] = None
    assessment_quiz_score: Optional[float] = None
    assessment_quiz_attempts: int = 0
    time_spent_seconds: int = 0
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- Quiz Submission ---

class QuizAnswerItem(BaseModel):
    question_index: int
    selected: int  # Index of selected option


class InlineQuizSubmitRequest(BaseModel):
    answer: QuizAnswerItem


class AssessmentQuizSubmitRequest(BaseModel):
    answers: List[QuizAnswerItem]


class QuizResultResponse(BaseModel):
    attempt_id: UUID
    quiz_type: Literal["inline", "assessment"]
    score: float
    passed: bool
    answers: List[Dict]
    total_questions: int
    correct_count: int

    class Config:
        from_attributes = True


# --- Call Integration ---

class StartCallResponse(BaseModel):
    training_session_id: UUID
    persona_id: UUID
    scenario: Optional[str] = None
    objectives: List[str] = []
    websocket_url: str


class CompleteCallRequest(BaseModel):
    training_session_id: UUID
    duration_seconds: int = 0


class CallResultResponse(BaseModel):
    attempt_id: UUID
    call_type: Literal["inline", "milestone"]
    score: float
    passed: bool
    objectives_met: List[Dict]
    duration_seconds: int

    class Config:
        from_attributes = True


# --- Block Completion ---

class BlockCompleteRequest(BaseModel):
    time_spent_seconds: int = Field(0, ge=0)


# --- Progress Summary ---

class ProgressSummaryResponse(BaseModel):
    enrollment_id: UUID
    enrollment_status: str
    course_title: str
    total_modules: int
    completed_modules: int
    required_modules: int
    completed_required_modules: int
    progress_percent: float
    total_time_spent_seconds: int
    can_graduate: bool

    class Config:
        from_attributes = True


# --- Graduation ---

class GraduationResponse(BaseModel):
    success: bool
    message: str
    graduated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- Module Completion ---

class ModuleCompleteResponse(BaseModel):
    success: bool
    message: str
    status: str
    next_module_id: Optional[UUID] = None

    class Config:
        from_attributes = True
```

### 3.3 Data Access Layer

**File:** `backend/app/features/hatch_learning/data.py`

```python
"""
Hatch Learning Data Access - Database queries for the learning experience
"""

import logging
from typing import List, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.hatch_call_attempt import HatchCallAttempt
from app.models.hatch_enrollment import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_quiz_attempt import HatchQuizAttempt
from app.models.profiles import Profile

logger = logging.getLogger(__name__)


class HatchLearningData:
    def __init__(self, db: Session):
        self.db = db

    # --- Enrollment ---

    def get_enrollment_by_user(self, user_id: UUID) -> Optional[HatchEnrollment]:
        """Get the active enrollment for a user (most recent)."""
        return (
            self.db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.user_id == user_id,
                HatchEnrollment.status.in_(["enrolled", "in_progress", "completed"]),
            )
            .order_by(HatchEnrollment.enrolled_at.desc())
            .first()
        )

    def get_enrollment_by_id(self, enrollment_id: UUID) -> Optional[HatchEnrollment]:
        return (
            self.db.query(HatchEnrollment)
            .filter(HatchEnrollment.id == enrollment_id)
            .first()
        )

    def create_enrollment(
        self, user_id: UUID, course_id: UUID, course_version: int, organization_id: UUID
    ) -> HatchEnrollment:
        enrollment = HatchEnrollment(
            user_id=user_id,
            course_id=course_id,
            course_version=course_version,
            organization_id=organization_id,
            status="enrolled",
        )
        self.db.add(enrollment)
        self.db.flush()
        return enrollment

    # --- Module Progress ---

    def get_module_progress(
        self, enrollment_id: UUID, module_id: UUID
    ) -> Optional[HatchModuleProgress]:
        return (
            self.db.query(HatchModuleProgress)
            .filter(
                HatchModuleProgress.enrollment_id == enrollment_id,
                HatchModuleProgress.module_id == module_id,
            )
            .first()
        )

    def get_all_module_progress(
        self, enrollment_id: UUID
    ) -> List[HatchModuleProgress]:
        return (
            self.db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id == enrollment_id)
            .all()
        )

    def create_module_progress(
        self, enrollment_id: UUID, module_id: UUID
    ) -> HatchModuleProgress:
        progress = HatchModuleProgress(
            enrollment_id=enrollment_id,
            module_id=module_id,
            status="not_started",
        )
        self.db.add(progress)
        self.db.flush()
        return progress

    def get_or_create_module_progress(
        self, enrollment_id: UUID, module_id: UUID
    ) -> HatchModuleProgress:
        existing = self.get_module_progress(enrollment_id, module_id)
        if existing:
            return existing
        return self.create_module_progress(enrollment_id, module_id)

    # --- Quiz Attempts ---

    def create_quiz_attempt(
        self,
        module_progress_id: UUID,
        quiz_type: str,
        block_id: Optional[UUID],
        answers: list,
        score: float,
        passed: bool,
    ) -> HatchQuizAttempt:
        attempt = HatchQuizAttempt(
            module_progress_id=module_progress_id,
            quiz_type=quiz_type,
            block_id=block_id,
            answers=answers,
            score=score,
            passed=passed,
        )
        self.db.add(attempt)
        self.db.flush()
        return attempt

    # --- Call Attempts ---

    def create_call_attempt(
        self,
        module_progress_id: UUID,
        call_type: str,
        block_id: Optional[UUID],
        training_session_id: UUID,
        objectives_met: list,
        score: float,
        passed: bool,
        duration_seconds: int,
    ) -> HatchCallAttempt:
        attempt = HatchCallAttempt(
            module_progress_id=module_progress_id,
            call_type=call_type,
            block_id=block_id,
            training_session_id=training_session_id,
            objectives_met=objectives_met,
            score=score,
            passed=passed,
            duration_seconds=duration_seconds,
        )
        self.db.add(attempt)
        self.db.flush()
        return attempt

    # --- Profile ---

    def get_profile(self, user_id: UUID) -> Optional[Profile]:
        return self.db.query(Profile).filter(Profile.id == user_id).first()

    def mark_profile_graduated(self, user_id: UUID) -> None:
        profile = self.get_profile(user_id)
        if profile:
            profile.hatch_required = False
```

### 3.4 Service Layer

**File:** `backend/app/features/hatch_learning/service.py`

```python
"""
Hatch Learning Service - Business logic for the rep learning experience
"""

import logging
from datetime import datetime
from typing import List, Optional, Tuple
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.hatch_config import HatchConfig
from app.models.hatch_enrollment import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress

from .data import HatchLearningData

logger = logging.getLogger(__name__)


class HatchLearningService:
    def __init__(self, db: Session):
        self.db = db
        self.data = HatchLearningData(db)

    # --- Enrollment ---

    def get_enrollment(self, user_id: UUID) -> Optional[HatchEnrollment]:
        """Get the active enrollment for the current user."""
        return self.data.get_enrollment_by_user(user_id)

    def get_enrollment_with_progress(self, user_id: UUID) -> Optional[dict]:
        """Get enrollment with all module progress for the overview page."""
        enrollment = self.data.get_enrollment_by_user(user_id)
        if not enrollment:
            return None

        # Load course and modules (from Plan 4 tables)
        course = enrollment.course
        if not course:
            return None

        # Get all modules for the course, ordered
        from app.models.hatch_module import HatchModule

        modules = (
            self.db.query(HatchModule)
            .filter(HatchModule.course_id == course.id)
            .order_by(HatchModule.order_index)
            .all()
        )

        # Get all progress records for this enrollment
        all_progress = self.data.get_all_module_progress(enrollment.id)
        progress_by_module = {str(p.module_id): p for p in all_progress}

        # Build module overview list
        module_overviews = []
        for module in modules:
            progress = progress_by_module.get(str(module.id))
            module_overviews.append({
                "id": module.id,
                "title": module.title,
                "description": module.description,
                "order_index": module.order_index,
                "is_required": module.is_required,
                "has_milestone_call": module.has_milestone_call,
                "has_assessment_quiz": module.has_assessment_quiz,
                "status": progress.status if progress else "not_started",
                "milestone_call_passed": progress.milestone_call_passed if progress else None,
                "milestone_call_score": progress.milestone_call_score if progress else None,
                "assessment_quiz_passed": progress.assessment_quiz_passed if progress else None,
                "assessment_quiz_score": progress.assessment_quiz_score if progress else None,
                "time_spent_seconds": progress.time_spent_seconds if progress else 0,
            })

        # Calculate progress percent
        required_modules = [m for m in modules if m.is_required]
        completed_required = [
            m for m in required_modules
            if progress_by_module.get(str(m.id))
            and progress_by_module[str(m.id)].status == "completed"
        ]
        total = len(required_modules) if required_modules else len(modules)
        completed = len(completed_required) if required_modules else len([
            p for p in all_progress if p.status == "completed"
        ])
        progress_percent = (completed / total * 100) if total > 0 else 0.0

        return {
            "id": enrollment.id,
            "user_id": enrollment.user_id,
            "course_id": enrollment.course_id,
            "course_version": enrollment.course_version,
            "organization_id": enrollment.organization_id,
            "status": enrollment.status,
            "enrolled_at": enrollment.enrolled_at,
            "started_at": enrollment.started_at,
            "completed_at": enrollment.completed_at,
            "graduated_at": enrollment.graduated_at,
            "course_title": course.title if hasattr(course, "title") else "",
            "course_description": course.description if hasattr(course, "description") else None,
            "modules": module_overviews,
            "progress_percent": round(progress_percent, 1),
        }

    # --- Module Operations ---

    def start_module(self, user_id: UUID, module_id: UUID) -> HatchModuleProgress:
        """Mark a module as started. Creates progress record if needed."""
        enrollment = self._require_enrollment(user_id)

        # Update enrollment status if first module
        if enrollment.status == "enrolled":
            enrollment.status = "in_progress"
            enrollment.started_at = datetime.utcnow()

        progress = self.data.get_or_create_module_progress(enrollment.id, module_id)

        if progress.status == "not_started":
            progress.status = "in_progress"
            progress.started_at = datetime.utcnow()

        self.db.commit()
        return progress

    def complete_block(
        self, user_id: UUID, block_id: UUID, time_spent_seconds: int = 0
    ) -> dict:
        """Mark a content block as completed."""
        enrollment = self._require_enrollment(user_id)

        # Find which module this block belongs to
        from app.models.hatch_module_content_block import HatchModuleContentBlock

        block = (
            self.db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.id == block_id)
            .first()
        )
        if not block:
            raise ValueError("Content block not found")

        progress = self.data.get_or_create_module_progress(
            enrollment.id, block.module_id
        )

        # Add block to completed list if not already there
        block_id_str = str(block_id)
        completed = list(progress.content_blocks_completed or [])
        if block_id_str not in completed:
            completed.append(block_id_str)
            progress.content_blocks_completed = completed

        # Update time spent
        progress.time_spent_seconds = (progress.time_spent_seconds or 0) + time_spent_seconds

        self.db.commit()
        return {"block_id": str(block_id), "completed": True}

    def submit_inline_quiz(
        self, user_id: UUID, module_id: UUID, block_id: UUID, answer: dict
    ) -> dict:
        """Submit an inline quiz answer. Returns immediate feedback."""
        enrollment = self._require_enrollment(user_id)
        progress = self.data.get_or_create_module_progress(enrollment.id, module_id)

        # Load block config to get correct answer
        from app.models.hatch_module_content_block import HatchModuleContentBlock

        block = (
            self.db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.id == block_id)
            .first()
        )
        if not block or block.block_type != "inline_quiz":
            raise ValueError("Invalid inline quiz block")

        content = block.content or {}
        correct_answer_index = content.get("correct_answer", 0)
        is_correct = answer["selected"] == correct_answer_index
        score = 100.0 if is_correct else 0.0

        # Record attempt
        answers_data = [{
            "question_index": answer["question_index"],
            "selected": answer["selected"],
            "correct": is_correct,
        }]

        attempt = self.data.create_quiz_attempt(
            module_progress_id=progress.id,
            quiz_type="inline",
            block_id=block_id,
            answers=answers_data,
            score=score,
            passed=is_correct,
        )

        # Mark block as completed if correct
        if is_correct:
            completed = list(progress.content_blocks_completed or [])
            block_id_str = str(block_id)
            if block_id_str not in completed:
                completed.append(block_id_str)
                progress.content_blocks_completed = completed

        self.db.commit()

        return {
            "attempt_id": attempt.id,
            "quiz_type": "inline",
            "score": score,
            "passed": is_correct,
            "answers": answers_data,
            "total_questions": 1,
            "correct_count": 1 if is_correct else 0,
        }

    def submit_assessment_quiz(
        self, user_id: UUID, module_id: UUID, answers: list
    ) -> dict:
        """Submit assessment quiz answers. Scores against pass threshold."""
        enrollment = self._require_enrollment(user_id)
        progress = self.data.get_or_create_module_progress(enrollment.id, module_id)

        # Load module to get assessment config
        from app.models.hatch_module import HatchModule

        module = self.db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if not module or not module.has_assessment_quiz:
            raise ValueError("Module does not have an assessment quiz")

        config = module.assessment_quiz_config or {}
        questions = config.get("questions", [])
        pass_threshold = config.get("pass_threshold", 70)

        # Grade answers
        graded_answers = []
        correct_count = 0
        for answer in answers:
            q_index = answer["question_index"]
            if q_index < len(questions):
                correct_idx = questions[q_index].get("correct_answer", 0)
                is_correct = answer["selected"] == correct_idx
                if is_correct:
                    correct_count += 1
                graded_answers.append({
                    "question_index": q_index,
                    "selected": answer["selected"],
                    "correct": is_correct,
                })

        total = len(questions)
        score = (correct_count / total * 100) if total > 0 else 0.0
        passed = score >= pass_threshold

        # Record attempt
        attempt = self.data.create_quiz_attempt(
            module_progress_id=progress.id,
            quiz_type="assessment",
            block_id=None,
            answers=graded_answers,
            score=score,
            passed=passed,
        )

        # Update progress
        progress.assessment_quiz_score = score
        progress.assessment_quiz_passed = passed
        progress.assessment_quiz_attempts = (progress.assessment_quiz_attempts or 0) + 1

        self.db.commit()

        return {
            "attempt_id": attempt.id,
            "quiz_type": "assessment",
            "score": score,
            "passed": passed,
            "answers": graded_answers,
            "total_questions": total,
            "correct_count": correct_count,
        }

    def complete_module(self, user_id: UUID, module_id: UUID) -> dict:
        """
        Attempt to mark a module as complete.
        Validates all requirements: content blocks viewed, milestone call passed,
        assessment quiz passed.
        """
        enrollment = self._require_enrollment(user_id)
        progress = self.data.get_or_create_module_progress(enrollment.id, module_id)

        # Load module
        from app.models.hatch_module import HatchModule
        from app.models.hatch_module_content_block import HatchModuleContentBlock

        module = self.db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if not module:
            raise ValueError("Module not found")

        # Check all content blocks completed
        all_blocks = (
            self.db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.module_id == module_id)
            .all()
        )
        completed_ids = set(progress.content_blocks_completed or [])
        all_block_ids = {str(b.id) for b in all_blocks}
        if not all_block_ids.issubset(completed_ids):
            missing = all_block_ids - completed_ids
            raise ValueError(
                f"Not all content blocks completed. Missing: {len(missing)} blocks."
            )

        # Check milestone call if required
        if module.has_milestone_call and not progress.milestone_call_passed:
            # Check if retries allowed
            config = self._get_hatch_config(enrollment.organization_id)
            if config and config.can_retry_failed:
                raise ValueError(
                    "Milestone call not passed. You can retry the call."
                )
            else:
                raise ValueError("Milestone call not passed.")

        # Check assessment quiz if required
        if module.has_assessment_quiz and not progress.assessment_quiz_passed:
            config = self._get_hatch_config(enrollment.organization_id)
            if config and config.can_retry_failed:
                raise ValueError(
                    "Assessment quiz not passed. You can retry the quiz."
                )
            else:
                raise ValueError("Assessment quiz not passed.")

        # All requirements met -- mark complete
        progress.status = "completed"
        progress.completed_at = datetime.utcnow()

        # Find next module
        from app.models.hatch_module import HatchModule

        next_module = (
            self.db.query(HatchModule)
            .filter(
                HatchModule.course_id == module.course_id,
                HatchModule.order_index > module.order_index,
            )
            .order_by(HatchModule.order_index)
            .first()
        )

        self.db.commit()

        return {
            "success": True,
            "message": "Module completed successfully.",
            "status": "completed",
            "next_module_id": next_module.id if next_module else None,
        }

    # --- Graduation ---

    def check_and_graduate(self, user_id: UUID) -> dict:
        """Check if all requirements met and graduate the rep."""
        enrollment = self._require_enrollment(user_id)
        config = self._get_hatch_config(enrollment.organization_id)

        from app.models.hatch_module import HatchModule

        modules = (
            self.db.query(HatchModule)
            .filter(HatchModule.course_id == enrollment.course_id)
            .all()
        )

        all_progress = self.data.get_all_module_progress(enrollment.id)
        progress_by_module = {str(p.module_id): p for p in all_progress}

        # Check completion based on config
        if config and config.must_complete_all_modules:
            required = [m for m in modules if m.is_required]
        else:
            required = modules

        for module in required:
            progress = progress_by_module.get(str(module.id))
            if not progress or progress.status != "completed":
                if config and config.can_skip_optional and not module.is_required:
                    continue
                return {
                    "success": False,
                    "message": f"Module '{module.title}' not yet completed.",
                    "graduated_at": None,
                }

        # All requirements met -- graduate
        now = datetime.utcnow()
        enrollment.status = "graduated"
        enrollment.completed_at = now
        enrollment.graduated_at = now

        # Remove the Hatch gate from profile
        self.data.mark_profile_graduated(user_id)

        self.db.commit()

        return {
            "success": True,
            "message": "Congratulations! You have graduated from Hatch.",
            "graduated_at": now,
        }

    # --- Progress Summary ---

    def get_progress_summary(self, user_id: UUID) -> Optional[dict]:
        """Get overall course progress summary."""
        enrollment = self.data.get_enrollment_by_user(user_id)
        if not enrollment:
            return None

        from app.models.hatch_module import HatchModule

        modules = (
            self.db.query(HatchModule)
            .filter(HatchModule.course_id == enrollment.course_id)
            .all()
        )

        all_progress = self.data.get_all_module_progress(enrollment.id)
        progress_by_module = {str(p.module_id): p for p in all_progress}

        required_modules = [m for m in modules if m.is_required]
        completed_all = [
            p for p in all_progress if p.status == "completed"
        ]
        completed_required = [
            m for m in required_modules
            if progress_by_module.get(str(m.id))
            and progress_by_module[str(m.id)].status == "completed"
        ]

        total_time = sum(p.time_spent_seconds or 0 for p in all_progress)

        total = len(required_modules) if required_modules else len(modules)
        completed = len(completed_required) if required_modules else len(completed_all)
        progress_percent = (completed / total * 100) if total > 0 else 0.0

        # Check if can graduate
        can_graduate = completed >= total and total > 0

        course = enrollment.course
        return {
            "enrollment_id": enrollment.id,
            "enrollment_status": enrollment.status,
            "course_title": course.title if hasattr(course, "title") else "",
            "total_modules": len(modules),
            "completed_modules": len(completed_all),
            "required_modules": len(required_modules),
            "completed_required_modules": len(completed_required),
            "progress_percent": round(progress_percent, 1),
            "total_time_spent_seconds": total_time,
            "can_graduate": can_graduate,
        }

    # --- Private Helpers ---

    def _require_enrollment(self, user_id: UUID) -> HatchEnrollment:
        enrollment = self.data.get_enrollment_by_user(user_id)
        if not enrollment:
            raise ValueError("No active Hatch enrollment found")
        if enrollment.status == "graduated":
            raise ValueError("Already graduated from Hatch")
        return enrollment

    def _get_hatch_config(self, organization_id: UUID) -> Optional[HatchConfig]:
        return (
            self.db.query(HatchConfig)
            .filter(HatchConfig.organization_id == organization_id)
            .first()
        )
```

### 3.5 Call Integration Module

**File:** `backend/app/features/hatch_learning/call_integration.py`

```python
"""
Hatch Call Integration - Bridges between Hatch learning and the existing
voice training infrastructure (SessionOrchestrator, TrainingSession, etc.)
"""

import logging
from typing import Dict, List, Optional, Tuple
from uuid import UUID, uuid4

from sqlalchemy.orm import Session

from app.config import settings
from app.models.personas import Persona
from app.models.training_sessions import TrainingSession

logger = logging.getLogger(__name__)


class HatchCallIntegration:
    """
    Creates Hatch-specific training sessions by configuring
    personas and scenarios from module call configs.
    """

    def __init__(self, db: Session):
        self.db = db

    def create_hatch_training_session(
        self,
        user_id: UUID,
        call_config: Dict,
        organization_id: UUID,
    ) -> Tuple[TrainingSession, UUID]:
        """
        Create a training session configured for a Hatch call.

        Args:
            user_id: The rep's user ID
            call_config: The call configuration from the module
                Expected keys:
                - persona_config: { name, industry, disc_type, tone, background,
                                    system_prompt, objection_patterns }
                - scenario: str
                - objectives: list[str]
                - pass_threshold: float (0-100)
                - max_duration_seconds: int (optional)
            organization_id: The org ID

        Returns:
            Tuple of (TrainingSession, persona_id)
        """
        persona_config = call_config.get("persona_config", {})

        # Find or create a Hatch-specific persona
        persona = self._get_or_create_hatch_persona(persona_config)

        # Create training session with Hatch metadata
        session = TrainingSession(
            id=uuid4(),
            user_id=user_id,
            persona_id=persona.id,
            session_type="voice",
            status="pending",
            session_metadata={
                "source": "hatch",
                "scenario": call_config.get("scenario", ""),
                "objectives": call_config.get("objectives", []),
                "pass_threshold": call_config.get("pass_threshold", 70),
                "max_duration_seconds": call_config.get("max_duration_seconds"),
                "organization_id": str(organization_id),
            },
        )
        self.db.add(session)
        self.db.flush()

        return session, persona.id

    def evaluate_call_objectives(
        self,
        training_session_id: UUID,
        objectives: List[str],
    ) -> Tuple[List[Dict], float, bool]:
        """
        Evaluate whether a completed call met its objectives.
        Uses the existing SessionScore and AI analysis pipeline.

        Args:
            training_session_id: The completed training session
            objectives: List of objective strings to evaluate

        Returns:
            Tuple of (objectives_met_list, overall_score, passed)
        """
        session = (
            self.db.query(TrainingSession)
            .filter(TrainingSession.id == training_session_id)
            .first()
        )

        if not session:
            raise ValueError("Training session not found")

        metadata = session.session_metadata or {}
        pass_threshold = metadata.get("pass_threshold", 70)

        # Get session score if available
        overall_score = 0.0
        if session.scores:
            score_record = session.scores
            overall_score = float(score_record.overall_score or 0)

        # Evaluate objectives against transcript/score
        # For now, use overall score as proxy for objective completion.
        # Future enhancement: use AI to evaluate each objective individually.
        objectives_met = []
        for objective in objectives:
            met = overall_score >= pass_threshold
            objectives_met.append({
                "objective": objective,
                "met": met,
            })

        passed = overall_score >= pass_threshold

        return objectives_met, overall_score, passed

    def _get_or_create_hatch_persona(self, persona_config: Dict) -> Persona:
        """
        Get an existing Hatch persona or create a new one from the config.
        Hatch personas are identified by a naming convention: "hatch_<name>".
        """
        name = persona_config.get("name", "Hatch Prospect")
        hatch_name = f"hatch_{name}"

        # Look for existing
        existing = (
            self.db.query(Persona)
            .filter(Persona.name == hatch_name)
            .first()
        )
        if existing:
            return existing

        # Create new
        persona = Persona(
            name=hatch_name,
            industry=persona_config.get("industry", "Technology"),
            disc_type=persona_config.get("disc_type", "D"),
            tone=persona_config.get("tone"),
            background=persona_config.get("background"),
            system_prompt=persona_config.get(
                "system_prompt",
                f"You are {name}, a buyer in a sales training scenario.",
            ),
            objection_patterns=persona_config.get("objection_patterns", []),
            is_active=True,
        )
        self.db.add(persona)
        self.db.flush()

        return persona

    def get_websocket_url(self, session_id: UUID) -> str:
        """Build the WebSocket URL for a training session."""
        ws_base = settings.WS_URL if hasattr(settings, "WS_URL") else "ws://localhost:8000"
        return f"{ws_base}/api/training/voice/{session_id}"
```

### 3.6 API Routes

**File:** `backend/app/features/hatch_learning/routes.py`

```python
"""
Hatch Learning Routes - Endpoints for the rep learning experience
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.dependencies import get_current_user

from .call_integration import HatchCallIntegration
from .schemas import (
    AssessmentQuizSubmitRequest,
    BlockCompleteRequest,
    CallResultResponse,
    CompleteCallRequest,
    EnrollmentResponse,
    GraduationResponse,
    InlineQuizSubmitRequest,
    ModuleCompleteResponse,
    ModuleDetailResponse,
    ProgressSummaryResponse,
    QuizResultResponse,
    StartCallResponse,
)
from .service import HatchLearningService

logger = logging.getLogger(__name__)

router = APIRouter()


# --- Enrollment ---


@router.get("/enrollment", response_model=EnrollmentResponse)
def get_enrollment(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get current user's Hatch enrollment with course and progress overview."""
    user_id = UUID(user["sub"])
    service = HatchLearningService(db)
    result = service.get_enrollment_with_progress(user_id)
    if not result:
        raise HTTPException(status_code=404, detail="No active Hatch enrollment found")
    return result


# --- Module Content ---


@router.get("/modules/{module_id}", response_model=ModuleDetailResponse)
def get_module_detail(
    module_id: UUID,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get module content with all blocks for the learning view."""
    user_id = UUID(user["sub"])
    service = HatchLearningService(db)

    enrollment = service.get_enrollment(user_id)
    if not enrollment:
        raise HTTPException(status_code=404, detail="No active enrollment")

    # Load module with content blocks
    from app.models.hatch_module import HatchModule
    from app.models.hatch_module_content_block import HatchModuleContentBlock

    module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
    if not module:
        raise HTTPException(status_code=404, detail="Module not found")

    blocks = (
        db.query(HatchModuleContentBlock)
        .filter(HatchModuleContentBlock.module_id == module_id)
        .order_by(HatchModuleContentBlock.order_index)
        .all()
    )

    # Get progress
    progress = service.data.get_module_progress(enrollment.id, module_id)
    completed_blocks = set(progress.content_blocks_completed or []) if progress else set()

    block_responses = []
    for block in blocks:
        block_responses.append({
            "id": block.id,
            "block_type": block.block_type,
            "order_index": block.order_index,
            "title": block.title if hasattr(block, "title") else None,
            "content": block.content,
            "is_completed": str(block.id) in completed_blocks,
        })

    progress_response = None
    if progress:
        progress_response = {
            "id": progress.id,
            "status": progress.status,
            "content_blocks_completed": [
                str(b) for b in (progress.content_blocks_completed or [])
            ],
            "milestone_call_passed": progress.milestone_call_passed,
            "milestone_call_score": progress.milestone_call_score,
            "milestone_call_attempts": progress.milestone_call_attempts,
            "assessment_quiz_passed": progress.assessment_quiz_passed,
            "assessment_quiz_score": progress.assessment_quiz_score,
            "assessment_quiz_attempts": progress.assessment_quiz_attempts,
            "time_spent_seconds": progress.time_spent_seconds,
            "started_at": progress.started_at,
            "completed_at": progress.completed_at,
        }

    return {
        "id": module.id,
        "title": module.title,
        "description": module.description,
        "order_index": module.order_index,
        "is_required": module.is_required,
        "has_milestone_call": module.has_milestone_call,
        "has_assessment_quiz": module.has_assessment_quiz,
        "milestone_call_config": module.milestone_call_config,
        "assessment_quiz_config": module.assessment_quiz_config,
        "content_blocks": block_responses,
        "progress": progress_response,
    }


# --- Module Start ---


@router.post("/modules/{module_id}/start")
def start_module(
    module_id: UUID,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Mark a module as started."""
    user_id = UUID(user["sub"])
    try:
        service = HatchLearningService(db)
        progress = service.start_module(user_id, module_id)
        return {"status": progress.status, "started_at": str(progress.started_at)}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Block Completion ---


@router.post("/blocks/{block_id}/complete")
def complete_block(
    block_id: UUID,
    payload: BlockCompleteRequest = BlockCompleteRequest(),
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Mark a content block as completed."""
    user_id = UUID(user["sub"])
    try:
        service = HatchLearningService(db)
        return service.complete_block(user_id, block_id, payload.time_spent_seconds)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Inline Quiz ---


@router.post(
    "/modules/{module_id}/inline-quiz/{block_id}/submit",
    response_model=QuizResultResponse,
)
def submit_inline_quiz(
    module_id: UUID,
    block_id: UUID,
    payload: InlineQuizSubmitRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Submit an inline quiz answer."""
    user_id = UUID(user["sub"])
    try:
        service = HatchLearningService(db)
        return service.submit_inline_quiz(
            user_id, module_id, block_id, payload.answer.model_dump()
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Assessment Quiz ---


@router.post(
    "/modules/{module_id}/quiz/submit",
    response_model=QuizResultResponse,
)
def submit_assessment_quiz(
    module_id: UUID,
    payload: AssessmentQuizSubmitRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Submit assessment quiz answers."""
    user_id = UUID(user["sub"])
    try:
        service = HatchLearningService(db)
        return service.submit_assessment_quiz(
            user_id, module_id, [a.model_dump() for a in payload.answers]
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Milestone Call ---


@router.post(
    "/modules/{module_id}/milestone-call/start",
    response_model=StartCallResponse,
)
def start_milestone_call(
    module_id: UUID,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Start a milestone AI call for a module."""
    user_id = UUID(user["sub"])
    try:
        service = HatchLearningService(db)
        enrollment = service._require_enrollment(user_id)

        from app.models.hatch_module import HatchModule

        module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
        if not module or not module.has_milestone_call:
            raise HTTPException(
                status_code=400, detail="Module does not have a milestone call"
            )

        call_config = module.milestone_call_config or {}
        integration = HatchCallIntegration(db)

        session, persona_id = integration.create_hatch_training_session(
            user_id=user_id,
            call_config=call_config,
            organization_id=enrollment.organization_id,
        )

        db.commit()

        return {
            "training_session_id": session.id,
            "persona_id": persona_id,
            "scenario": call_config.get("scenario"),
            "objectives": call_config.get("objectives", []),
            "websocket_url": integration.get_websocket_url(session.id),
        }

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post(
    "/modules/{module_id}/milestone-call/complete",
    response_model=CallResultResponse,
)
def complete_milestone_call(
    module_id: UUID,
    payload: CompleteCallRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Record milestone call result after call completes."""
    user_id = UUID(user["sub"])
    try:
        service = HatchLearningService(db)
        enrollment = service._require_enrollment(user_id)
        progress = service.data.get_or_create_module_progress(
            enrollment.id, module_id
        )

        from app.models.hatch_module import HatchModule

        module = db.query(HatchModule).filter(HatchModule.id == module_id).first()
        call_config = module.milestone_call_config or {}

        integration = HatchCallIntegration(db)
        objectives_met, score, passed = integration.evaluate_call_objectives(
            training_session_id=payload.training_session_id,
            objectives=call_config.get("objectives", []),
        )

        # Record attempt
        attempt = service.data.create_call_attempt(
            module_progress_id=progress.id,
            call_type="milestone",
            block_id=None,
            training_session_id=payload.training_session_id,
            objectives_met=objectives_met,
            score=score,
            passed=passed,
            duration_seconds=payload.duration_seconds,
        )

        # Update progress
        progress.milestone_call_score = score
        progress.milestone_call_passed = passed
        progress.milestone_call_attempts = (progress.milestone_call_attempts or 0) + 1
        progress.milestone_call_session_id = payload.training_session_id

        db.commit()

        return {
            "attempt_id": attempt.id,
            "call_type": "milestone",
            "score": score,
            "passed": passed,
            "objectives_met": objectives_met,
            "duration_seconds": payload.duration_seconds,
        }

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Inline Call ---


@router.post(
    "/modules/{module_id}/inline-call/{block_id}/start",
    response_model=StartCallResponse,
)
def start_inline_call(
    module_id: UUID,
    block_id: UUID,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Start an inline AI call embedded in a lesson."""
    user_id = UUID(user["sub"])
    try:
        service = HatchLearningService(db)
        enrollment = service._require_enrollment(user_id)

        from app.models.hatch_module_content_block import HatchModuleContentBlock

        block = (
            db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.id == block_id)
            .first()
        )
        if not block or block.block_type != "inline_call":
            raise HTTPException(
                status_code=400, detail="Invalid inline call block"
            )

        call_config = block.content or {}
        integration = HatchCallIntegration(db)

        session, persona_id = integration.create_hatch_training_session(
            user_id=user_id,
            call_config=call_config,
            organization_id=enrollment.organization_id,
        )

        db.commit()

        return {
            "training_session_id": session.id,
            "persona_id": persona_id,
            "scenario": call_config.get("scenario"),
            "objectives": call_config.get("objectives", []),
            "websocket_url": integration.get_websocket_url(session.id),
        }

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post(
    "/modules/{module_id}/inline-call/{block_id}/complete",
    response_model=CallResultResponse,
)
def complete_inline_call(
    module_id: UUID,
    block_id: UUID,
    payload: CompleteCallRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Record inline call result."""
    user_id = UUID(user["sub"])
    try:
        service = HatchLearningService(db)
        enrollment = service._require_enrollment(user_id)
        progress = service.data.get_or_create_module_progress(
            enrollment.id, module_id
        )

        from app.models.hatch_module_content_block import HatchModuleContentBlock

        block = (
            db.query(HatchModuleContentBlock)
            .filter(HatchModuleContentBlock.id == block_id)
            .first()
        )
        call_config = block.content or {}

        integration = HatchCallIntegration(db)
        objectives_met, score, passed = integration.evaluate_call_objectives(
            training_session_id=payload.training_session_id,
            objectives=call_config.get("objectives", []),
        )

        attempt = service.data.create_call_attempt(
            module_progress_id=progress.id,
            call_type="inline",
            block_id=block_id,
            training_session_id=payload.training_session_id,
            objectives_met=objectives_met,
            score=score,
            passed=passed,
            duration_seconds=payload.duration_seconds,
        )

        # Mark block as completed if passed
        if passed:
            completed = list(progress.content_blocks_completed or [])
            bid = str(block_id)
            if bid not in completed:
                completed.append(bid)
                progress.content_blocks_completed = completed

        db.commit()

        return {
            "attempt_id": attempt.id,
            "call_type": "inline",
            "score": score,
            "passed": passed,
            "objectives_met": objectives_met,
            "duration_seconds": payload.duration_seconds,
        }

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Module Completion ---


@router.post(
    "/modules/{module_id}/complete",
    response_model=ModuleCompleteResponse,
)
def complete_module(
    module_id: UUID,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Mark module as complete after all requirements are met."""
    user_id = UUID(user["sub"])
    try:
        service = HatchLearningService(db)
        return service.complete_module(user_id, module_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# --- Progress ---


@router.get("/progress", response_model=ProgressSummaryResponse)
def get_progress(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get overall course progress summary."""
    user_id = UUID(user["sub"])
    service = HatchLearningService(db)
    result = service.get_progress_summary(user_id)
    if not result:
        raise HTTPException(status_code=404, detail="No active enrollment")
    return result


# --- Graduation ---


@router.post("/graduate", response_model=GraduationResponse)
def graduate(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Check requirements and graduate the rep from Hatch."""
    user_id = UUID(user["sub"])
    try:
        service = HatchLearningService(db)
        return service.check_and_graduate(user_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
```

### 3.7 Admin Monitoring Endpoints

**File:** `backend/app/features/hatch_admin/monitoring_schemas.py`

```python
"""
Hatch Admin Monitoring Schemas - Progress tracking for admins
"""

from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel


class RepModuleProgressItem(BaseModel):
    module_id: UUID
    module_title: str
    order_index: int
    status: Literal["not_started", "in_progress", "completed", "failed"]
    milestone_call_passed: Optional[bool] = None
    milestone_call_score: Optional[float] = None
    assessment_quiz_passed: Optional[bool] = None
    assessment_quiz_score: Optional[float] = None
    time_spent_seconds: int = 0

    class Config:
        from_attributes = True


class RepProgressSummary(BaseModel):
    user_id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    enrollment_status: str
    enrolled_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    graduated_at: Optional[datetime] = None
    progress_percent: float
    completed_modules: int
    total_modules: int
    total_time_spent_seconds: int

    class Config:
        from_attributes = True


class RepDetailedProgress(BaseModel):
    user_id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    enrollment_status: str
    enrolled_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    graduated_at: Optional[datetime] = None
    progress_percent: float
    modules: List[RepModuleProgressItem]
    total_time_spent_seconds: int

    class Config:
        from_attributes = True


class AllRepsProgressResponse(BaseModel):
    reps: List[RepProgressSummary]
    total_enrolled: int
    total_graduated: int
    average_progress_percent: float
    average_completion_time_seconds: Optional[float] = None

    class Config:
        from_attributes = True
```

**File:** `backend/app/features/hatch_admin/monitoring_routes.py`

```python
"""
Hatch Admin Monitoring Routes - Admin endpoints for tracking rep progress
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.dependencies import get_current_user

from .monitoring_schemas import AllRepsProgressResponse, RepDetailedProgress
from .monitoring_service import HatchMonitoringService
from .service import HatchAdminService

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("/progress", response_model=AllRepsProgressResponse)
def get_all_progress(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get all rep enrollment progress for the organization."""
    try:
        admin_service = HatchAdminService(db)
        profile = admin_service.require_owner_or_admin(UUID(user["sub"]))
        org_id = profile.organization_id

        monitoring = HatchMonitoringService(db)
        return monitoring.get_all_reps_progress(org_id)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/progress/{user_id}", response_model=RepDetailedProgress)
def get_rep_progress(
    user_id: UUID,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get detailed progress for a specific rep."""
    try:
        admin_service = HatchAdminService(db)
        profile = admin_service.require_owner_or_admin(UUID(user["sub"]))
        org_id = profile.organization_id

        monitoring = HatchMonitoringService(db)
        result = monitoring.get_rep_detailed_progress(user_id, org_id)
        if not result:
            raise HTTPException(status_code=404, detail="Rep enrollment not found")
        return result
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
```

**File:** `backend/app/features/hatch_admin/monitoring_service.py`

```python
"""
Hatch Admin Monitoring Service - Business logic for tracking rep progress
"""

import logging
from typing import List, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.hatch_enrollment import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.profiles import Profile

logger = logging.getLogger(__name__)


class HatchMonitoringService:
    def __init__(self, db: Session):
        self.db = db

    def get_all_reps_progress(self, organization_id: UUID) -> dict:
        """Get progress summary for all enrolled reps in an organization."""
        enrollments = (
            self.db.query(HatchEnrollment)
            .filter(HatchEnrollment.organization_id == organization_id)
            .all()
        )

        reps = []
        total_graduated = 0
        total_progress = 0.0
        completion_times = []

        for enrollment in enrollments:
            profile = (
                self.db.query(Profile)
                .filter(Profile.id == enrollment.user_id)
                .first()
            )

            all_progress = (
                self.db.query(HatchModuleProgress)
                .filter(HatchModuleProgress.enrollment_id == enrollment.id)
                .all()
            )

            from app.models.hatch_module import HatchModule

            modules = (
                self.db.query(HatchModule)
                .filter(HatchModule.course_id == enrollment.course_id)
                .all()
            )

            completed = [p for p in all_progress if p.status == "completed"]
            total_time = sum(p.time_spent_seconds or 0 for p in all_progress)
            total = len(modules) if modules else 1
            progress_pct = (len(completed) / total * 100) if total > 0 else 0

            if enrollment.status == "graduated":
                total_graduated += 1
                if enrollment.started_at and enrollment.graduated_at:
                    delta = (enrollment.graduated_at - enrollment.started_at).total_seconds()
                    completion_times.append(delta)

            total_progress += progress_pct

            reps.append({
                "user_id": enrollment.user_id,
                "full_name": profile.full_name if profile else None,
                "email": profile.email if profile else None,
                "enrollment_status": enrollment.status,
                "enrolled_at": enrollment.enrolled_at,
                "started_at": enrollment.started_at,
                "completed_at": enrollment.completed_at,
                "graduated_at": enrollment.graduated_at,
                "progress_percent": round(progress_pct, 1),
                "completed_modules": len(completed),
                "total_modules": total,
                "total_time_spent_seconds": total_time,
            })

        avg_progress = (total_progress / len(reps)) if reps else 0
        avg_completion = (
            sum(completion_times) / len(completion_times)
        ) if completion_times else None

        return {
            "reps": reps,
            "total_enrolled": len(enrollments),
            "total_graduated": total_graduated,
            "average_progress_percent": round(avg_progress, 1),
            "average_completion_time_seconds": avg_completion,
        }

    def get_rep_detailed_progress(
        self, user_id: UUID, organization_id: UUID
    ) -> Optional[dict]:
        """Get detailed module-by-module progress for a specific rep."""
        enrollment = (
            self.db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.user_id == user_id,
                HatchEnrollment.organization_id == organization_id,
            )
            .first()
        )

        if not enrollment:
            return None

        profile = (
            self.db.query(Profile)
            .filter(Profile.id == user_id)
            .first()
        )

        from app.models.hatch_module import HatchModule

        modules = (
            self.db.query(HatchModule)
            .filter(HatchModule.course_id == enrollment.course_id)
            .order_by(HatchModule.order_index)
            .all()
        )

        all_progress = (
            self.db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id == enrollment.id)
            .all()
        )
        progress_by_module = {str(p.module_id): p for p in all_progress}

        module_items = []
        for module in modules:
            prog = progress_by_module.get(str(module.id))
            module_items.append({
                "module_id": module.id,
                "module_title": module.title,
                "order_index": module.order_index,
                "status": prog.status if prog else "not_started",
                "milestone_call_passed": prog.milestone_call_passed if prog else None,
                "milestone_call_score": prog.milestone_call_score if prog else None,
                "assessment_quiz_passed": prog.assessment_quiz_passed if prog else None,
                "assessment_quiz_score": prog.assessment_quiz_score if prog else None,
                "time_spent_seconds": prog.time_spent_seconds if prog else 0,
            })

        completed = [p for p in all_progress if p.status == "completed"]
        total_time = sum(p.time_spent_seconds or 0 for p in all_progress)
        total = len(modules) if modules else 1
        progress_pct = (len(completed) / total * 100) if total > 0 else 0

        return {
            "user_id": user_id,
            "full_name": profile.full_name if profile else None,
            "email": profile.email if profile else None,
            "enrollment_status": enrollment.status,
            "enrolled_at": enrollment.enrolled_at,
            "started_at": enrollment.started_at,
            "completed_at": enrollment.completed_at,
            "graduated_at": enrollment.graduated_at,
            "progress_percent": round(progress_pct, 1),
            "modules": module_items,
            "total_time_spent_seconds": total_time,
        }
```

### 3.8 Feature Init and Route Registration

**File:** `backend/app/features/hatch_learning/__init__.py`

```python
"""
Hatch Learning Feature - Rep learning experience for Hatch onboarding
"""
```

**File to modify:** `backend/main.py`

Add the imports and router registrations:

```python
from app.features.hatch_learning import routes as hatch_learning_routes
from app.features.hatch_admin import monitoring_routes as hatch_monitoring_routes

# Add to the router registrations section:
app.include_router(
    hatch_learning_routes.router,
    prefix="/api/hatch/learn",
    tags=["Hatch Learning"],
)
app.include_router(
    hatch_monitoring_routes.router,
    prefix="/api/hatch/admin",
    tags=["Hatch Admin Monitoring"],
)
```

### 3.9 Complete Endpoint Summary

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/hatch/learn/enrollment` | Get current user's enrollment with course + module overview |
| `GET` | `/api/hatch/learn/modules/{module_id}` | Get module content with all blocks |
| `POST` | `/api/hatch/learn/modules/{module_id}/start` | Mark module as started |
| `POST` | `/api/hatch/learn/blocks/{block_id}/complete` | Mark a content block as completed |
| `POST` | `/api/hatch/learn/modules/{module_id}/inline-quiz/{block_id}/submit` | Submit inline quiz answer |
| `POST` | `/api/hatch/learn/modules/{module_id}/quiz/submit` | Submit assessment quiz answers |
| `POST` | `/api/hatch/learn/modules/{module_id}/milestone-call/start` | Start a milestone AI call |
| `POST` | `/api/hatch/learn/modules/{module_id}/milestone-call/complete` | Record milestone call result |
| `POST` | `/api/hatch/learn/modules/{module_id}/inline-call/{block_id}/start` | Start inline AI call |
| `POST` | `/api/hatch/learn/modules/{module_id}/inline-call/{block_id}/complete` | Record inline call result |
| `POST` | `/api/hatch/learn/modules/{module_id}/complete` | Mark module as complete |
| `GET` | `/api/hatch/learn/progress` | Get overall progress summary |
| `POST` | `/api/hatch/learn/graduate` | Graduate the rep |
| `GET` | `/api/hatch/admin/progress` | Admin: all reps' progress |
| `GET` | `/api/hatch/admin/progress/{user_id}` | Admin: specific rep's detailed progress |

---

## 4. Voice Training Integration

### 4.1 How Hatch Calls Use Existing Infrastructure

The existing voice training system (`app/ai/session_orchestrator.py`, `app/ai/openai_provider.py`, `app/ai/prompt_generator.py`) was built for open-ended practice sessions against configurable Persona models. Hatch calls reuse this entire pipeline with two key adaptations:

1. **Persona creation from module config** -- Instead of using a pre-existing Persona from the database, Hatch creates (or reuses) a persona defined in the module's `milestone_call_config` or inline block's `content.persona_config`. The `HatchCallIntegration._get_or_create_hatch_persona()` method handles this, using a `hatch_` naming prefix to distinguish Hatch personas.

2. **Objective-based scoring** -- Standard training calls produce a general `SessionScore` (tonality, pacing, objection handling, overall). Hatch calls additionally evaluate against specific learning objectives defined in the module config. The `HatchCallIntegration.evaluate_call_objectives()` method takes the completed session's score and checks it against the `pass_threshold` from the call config.

### 4.2 Call Lifecycle

```
Admin defines module with milestone_call_config:
  {
    "persona_config": { "name": "Sarah Chen", "industry": "SaaS", "disc_type": "C", ... },
    "scenario": "Cold call to VP of Engineering evaluating dev tools",
    "objectives": [
      "Identify the prospect's main pain point",
      "Handle the 'we already have a solution' objection",
      "Secure a follow-up meeting"
    ],
    "pass_threshold": 70,
    "max_duration_seconds": 300
  }
```

**Step 1 -- Rep starts call:**
- Frontend calls `POST /api/hatch/learn/modules/{id}/milestone-call/start`
- Backend creates a `Persona` from `persona_config` (or finds existing)
- Backend creates a `TrainingSession` with `session_metadata.source = "hatch"` and the objectives/scenario
- Returns `training_session_id`, `persona_id`, `websocket_url`, `objectives`

**Step 2 -- Voice conversation:**
- Frontend connects to WebSocket at the returned `websocket_url`
- Uses the same `voiceSessionStore` and audio recording/playback hooks
- `SessionOrchestrator` runs exactly as it does for standard training
- The `PersonaPromptGenerator.generate_prompt()` is called with the Hatch persona + scenario

**Step 3 -- Rep ends call:**
- Frontend calls `endSession()` on the voice store
- Backend `SessionOrchestrator.end()` saves transcript, computes `SessionScore`
- Frontend then calls `POST /api/hatch/learn/modules/{id}/milestone-call/complete` with the `training_session_id`
- Backend evaluates objectives against the `SessionScore.overall_score` and `pass_threshold`
- Creates `HatchCallAttempt` record with `objectives_met`, `score`, `passed`
- Updates `HatchModuleProgress.milestone_call_score`, `milestone_call_passed`, `milestone_call_attempts`

### 4.3 Inline Calls vs. Milestone Calls

| Aspect | Inline Call | Milestone Call |
|--------|------------|----------------|
| Trigger | Block embedded in lesson content | Standalone section after lesson |
| Config source | `hatch_module_content_blocks.content` | `hatch_modules.milestone_call_config` |
| Duration | Short (1-3 min), focused scenario | Full call (3-10 min), comprehensive |
| Scoring | Pass/fail, marks block complete | Pass/fail with score, gates module completion |
| UI | Compact widget inside lesson scroll | Full-screen call interface |
| Retry | Always retryable (practice) | Governed by `hatch_config.can_retry_failed` |

### 4.4 Prompt Generation for Hatch Calls

The existing `PersonaPromptGenerator.generate_prompt(persona, scenario)` already accepts a `scenario` parameter. Hatch calls pass the module's scenario text, which gives the AI specific context:

```python
# In SessionOrchestrator.start():
system_prompt = PersonaPromptGenerator.generate_prompt(
    self.persona,
    scenario=scenario  # e.g., "Cold call to VP Engineering evaluating dev tools"
)
```

The persona's `system_prompt` field (created from `milestone_call_config.persona_config.system_prompt`) can include Hatch-specific instructions like: "The rep needs to demonstrate they can identify your pain point and handle the objection that you already have a solution."

---

## 5. Frontend Pages and Components

### 5.1 Page Structure

All Hatch learning pages live under `frontend/src/app/hatch/learn/`:

```
frontend/src/app/hatch/
    learn/
        page.tsx                          # Course overview / dashboard
        layout.tsx                        # Learning layout (no main app nav)
        modules/
            [moduleId]/
                page.tsx                  # Module learning view
        complete/
            page.tsx                      # Graduation / completion page
```

### 5.2 Learning Layout

**File:** `frontend/src/app/hatch/learn/layout.tsx`

```tsx
'use client';

import { ReactNode } from 'react';

interface HatchLearnLayoutProps {
  children: ReactNode;
}

export default function HatchLearnLayout({ children }: HatchLearnLayoutProps) {
  // No ProtectedRoute here -- the Hatch gate itself IS the protection.
  // The layout omits the main SalesNest AppShell/sidebar
  // to provide an immersive learning experience.
  return (
    <div className="min-h-screen bg-gradient-surface">
      {/* Minimal Hatch header */}
      <header className="sticky top-0 z-50 border-b border-border bg-card/80 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-primary flex items-center justify-center">
              <span className="text-white font-bold text-sm">H</span>
            </div>
            <span className="font-semibold text-foreground">Hatch Onboarding</span>
          </div>
          {/* Progress indicator slot -- populated by child pages */}
          <div id="hatch-header-slot" />
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-6xl mx-auto px-6 py-8">
        {children}
      </main>
    </div>
  );
}
```

### 5.3 Course Overview Page

**File:** `frontend/src/app/hatch/learn/page.tsx`

The course overview is the rep's home base. It shows:
- Course title and description
- Overall progress bar (e.g., "3 of 8 modules completed -- 37.5%")
- Ordered list of `ModuleCard` components with status badges
- Current module is highlighted; future modules are dimmed
- "Continue Learning" CTA button that navigates to the current module
- Time spent summary

Key behavior:
- On mount, calls `useHatchLearningStore.fetchEnrollment()`
- Maps `enrollment.modules` to `ModuleCard` components
- Clicking a completed module opens it in read-only review mode
- Clicking the current (in-progress or next not-started) module navigates to it

### 5.4 Module Learning View

**File:** `frontend/src/app/hatch/learn/modules/[moduleId]/page.tsx`

This is the core learning page. It renders a scrollable lesson composed of ordered content blocks, followed by optional milestone call and assessment quiz sections.

Page structure (top to bottom):
1. **Module header** -- title, description, progress (X of Y blocks complete)
2. **Content blocks** -- rendered in order by `LessonView` component:
   - `reading` blocks render via `ReadingBlock` (markdown text)
   - `inline_quiz` blocks render via `InlineQuizBlock` (interactive question)
   - `inline_call` blocks render via `InlineCallBlock` (compact call widget)
3. **Milestone Call Section** (if `has_milestone_call`) -- rendered via `MilestoneCallSection`
4. **Assessment Quiz Section** (if `has_assessment_quiz`) -- rendered via `AssessmentQuizSection`
5. **Module Completion Banner** -- rendered via `ModuleCompletionBanner` when all requirements met

Key behavior:
- On mount, calls `POST /modules/{id}/start` (idempotent)
- Fetches module detail with `GET /modules/{id}`
- As rep scrolls past reading blocks, auto-marks them complete via `POST /blocks/{id}/complete`
- Uses intersection observer for scroll tracking
- Time-on-page tracked and sent on block completion

### 5.5 Graduation Page

**File:** `frontend/src/app/hatch/learn/complete/page.tsx`

Shown after the rep completes all required modules and graduates. Displays:
- `GraduationCelebration` component with confetti animation (reuses the pattern from `AchievementCelebration`)
- "You're ready!" message with course completion stats
- Time spent, modules completed, average quiz score, call scores
- "Enter SalesNest" CTA button that navigates to the main app dashboard

### 5.6 Feature Components

All components at `frontend/src/features/hatch-learning/components/`:

#### `CourseOverview.tsx`
Full course view with module list and progress. Receives enrollment data from the store. Renders the progress bar and module cards.

```tsx
interface CourseOverviewProps {
  enrollment: EnrollmentData;
  onModuleClick: (moduleId: string) => void;
}
```

#### `ModuleCard.tsx`
Single module card in the course overview.

```tsx
interface ModuleCardProps {
  module: ModuleOverview;
  isCurrent: boolean;
  isLocked: boolean;  // Future modules are locked until prior completes
  onClick: () => void;
}
// Renders: order number, title, description, status badge (not started / in progress /
// completed / failed), progress indicators for call and quiz if applicable.
// Uses Framer Motion for hover/tap animations.
```

#### `ModuleProgressBar.tsx`
Visual progress bar showing completion through the course.

```tsx
interface ModuleProgressBarProps {
  completedModules: number;
  totalModules: number;
  progressPercent: number;
}
// Horizontal progress bar with step indicators.
// Completed steps show green checks, current step pulses, future steps are gray.
```

#### `LessonView.tsx`
Renders ordered content blocks for a module. Acts as the orchestrator for reading, quiz, and call blocks.

```tsx
interface LessonViewProps {
  blocks: ContentBlock[];
  onBlockComplete: (blockId: string, timeSpent: number) => void;
  onInlineQuizSubmit: (blockId: string, answer: QuizAnswer) => Promise<QuizResult>;
  onInlineCallStart: (blockId: string) => Promise<CallStartResult>;
  onInlineCallComplete: (blockId: string, sessionId: string) => Promise<CallResult>;
}
// Maps block_type to the correct component.
// Uses IntersectionObserver to detect when reading blocks scroll into view.
```

#### `ReadingBlock.tsx`
Renders markdown reading content using a markdown renderer.

```tsx
interface ReadingBlockProps {
  block: ContentBlock;
  isCompleted: boolean;
  onVisible: () => void;  // Called when block scrolls into view
}
// Renders block.content.markdown as formatted HTML.
// Shows a subtle check icon when completed.
```

#### `InlineQuizBlock.tsx`
Interactive quiz question embedded in the lesson flow.

```tsx
interface InlineQuizBlockProps {
  block: ContentBlock;
  isCompleted: boolean;
  onSubmit: (answer: QuizAnswer) => Promise<QuizResult>;
}
// Renders: question text, multiple choice options as selectable cards.
// On submit: shows immediate feedback (correct/incorrect) with explanation.
// If correct, block is marked complete. If incorrect, can retry.
// Uses Framer Motion for answer reveal animation.
```

#### `InlineCallBlock.tsx`
Embedded AI call practice widget -- compact call UI within the lesson.

```tsx
interface InlineCallBlockProps {
  block: ContentBlock;
  isCompleted: boolean;
  onStart: () => Promise<CallStartResult>;
  onComplete: (sessionId: string) => Promise<CallResult>;
}
// Compact card showing: scenario description, objectives checklist,
// "Start Practice Call" button.
// When active: shows a mini call interface (mic button, timer, AI status indicator).
// Reuses hooks from useAudioRecorder and useAudioPlayback.
// On completion: shows pass/fail result inline.
```

#### `MilestoneCallSection.tsx`
Standalone milestone call section after the lesson content.

```tsx
interface MilestoneCallSectionProps {
  callConfig: MilestoneCallConfig;
  progress: ModuleProgress;
  canRetry: boolean;
  onStart: () => Promise<CallStartResult>;
  onComplete: (sessionId: string, duration: number) => Promise<CallResult>;
}
// Full-width section with:
// - Scenario description and what the rep needs to demonstrate
// - Objectives checklist
// - "Begin Milestone Call" button (opens full-screen call UI)
// - After completion: score display, pass/fail badge, objectives met/missed
// - If failed and canRetry: "Retry Call" button
// - Previous attempts list with scores
```

#### `AssessmentQuizSection.tsx`
Standalone assessment quiz with multiple questions.

```tsx
interface AssessmentQuizSectionProps {
  quizConfig: AssessmentQuizConfig;
  progress: ModuleProgress;
  canRetry: boolean;
  onSubmit: (answers: QuizAnswer[]) => Promise<QuizResult>;
}
// Full-width section with:
// - Quiz title and instructions
// - Questions rendered one at a time or all at once (configurable)
// - Multiple choice answers as selectable cards
// - "Submit Quiz" button
// - After submission: score, pass/fail, per-question feedback
// - If failed and canRetry: "Retry Quiz" button
// - Previous attempts list with scores
```

#### `ModuleCompletionBanner.tsx`
Shows at the bottom of the module page when all requirements are met.

```tsx
interface ModuleCompletionBannerProps {
  moduleTitle: string;
  nextModuleId: string | null;
  isLastModule: boolean;
  onComplete: () => void;
  onNextModule: () => void;
  onGraduate: () => void;
}
// Shows: "Module Complete!" with checkmark animation.
// If next module exists: "Continue to Next Module" button.
// If last module: "Complete Course" button that triggers graduation.
// Uses Framer Motion for slide-up entrance.
```

#### `GraduationCelebration.tsx`
Graduation animation following the pattern of `AchievementCelebration` component.

```tsx
interface GraduationCelebrationProps {
  courseName: string;
  stats: { modulesCompleted: number; totalTime: string; avgScore: number };
  onContinue: () => void;
}
// Full-screen celebration:
// - Confetti burst (canvas-confetti, same as AchievementCelebration)
// - Animated graduation cap icon
// - "You've Graduated!" headline
// - Course completion stats
// - "Enter SalesNest" CTA button
// Uses Framer Motion spring animations matching the existing celebration pattern.
```

### 5.7 Admin Components (Additions to `src/features/hatch-admin/components/`)

#### `RepProgressTable.tsx`

```tsx
interface RepProgressTableProps {
  reps: RepProgressSummary[];
  onRepClick: (userId: string) => void;
}
// Table with columns: Name, Email, Status, Progress %, Modules Completed,
// Time Spent, Enrolled Date.
// Each row is clickable to open detailed view.
// Progress column shows a mini progress bar.
// Status column shows badge (enrolled, in_progress, graduated).
// Sortable by progress % and status.
```

#### `RepDetailProgress.tsx`

```tsx
interface RepDetailProgressProps {
  detail: RepDetailedProgress;
  onBack: () => void;
}
// Header: rep name, email, enrollment status, overall progress bar.
// Module list: ordered cards showing per-module status, scores, time.
// Each module card shows:
//   - Status badge
//   - Milestone call score (if applicable)
//   - Assessment quiz score (if applicable)
//   - Time spent
// Timeline view showing when each module was started/completed.
```

### 5.8 Component Barrel Export

**File:** `frontend/src/features/hatch-learning/components/index.ts`

```typescript
export { CourseOverview } from './CourseOverview';
export { ModuleCard } from './ModuleCard';
export { ModuleProgressBar } from './ModuleProgressBar';
export { LessonView } from './LessonView';
export { ReadingBlock } from './ReadingBlock';
export { InlineQuizBlock } from './InlineQuizBlock';
export { InlineCallBlock } from './InlineCallBlock';
export { MilestoneCallSection } from './MilestoneCallSection';
export { AssessmentQuizSection } from './AssessmentQuizSection';
export { ModuleCompletionBanner } from './ModuleCompletionBanner';
export { GraduationCelebration } from './GraduationCelebration';
```

---

## 6. Frontend Store

**File:** `frontend/src/store/hatchLearningStore.ts`

```typescript
/**
 * Hatch Learning Store
 *
 * Manages enrollment, module progress, block completion, quiz/call state
 * for the rep learning experience.
 *
 * Follows the same Zustand pattern as authStore.ts and hatchAdminStore.ts.
 */

import { create } from 'zustand';
import { api } from '@/lib/api/authFetch';

// --- Types ---

export interface ModuleOverview {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_required: boolean;
  has_milestone_call: boolean;
  has_assessment_quiz: boolean;
  status: 'not_started' | 'in_progress' | 'completed' | 'failed';
  milestone_call_passed: boolean | null;
  milestone_call_score: number | null;
  assessment_quiz_passed: boolean | null;
  assessment_quiz_score: number | null;
  time_spent_seconds: number;
}

export interface Enrollment {
  id: string;
  user_id: string;
  course_id: string;
  course_version: number;
  organization_id: string;
  status: 'enrolled' | 'in_progress' | 'completed' | 'graduated';
  enrolled_at: string;
  started_at: string | null;
  completed_at: string | null;
  graduated_at: string | null;
  course_title: string;
  course_description: string | null;
  modules: ModuleOverview[];
  progress_percent: number;
}

export interface ContentBlock {
  id: string;
  block_type: 'reading' | 'inline_quiz' | 'inline_call';
  order_index: number;
  title: string | null;
  content: Record<string, unknown> | null;
  is_completed: boolean;
}

export interface ModuleProgress {
  id: string;
  status: string;
  content_blocks_completed: string[];
  milestone_call_passed: boolean | null;
  milestone_call_score: number | null;
  milestone_call_attempts: number;
  assessment_quiz_passed: boolean | null;
  assessment_quiz_score: number | null;
  assessment_quiz_attempts: number;
  time_spent_seconds: number;
  started_at: string | null;
  completed_at: string | null;
}

export interface ModuleDetail {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_required: boolean;
  has_milestone_call: boolean;
  has_assessment_quiz: boolean;
  milestone_call_config: Record<string, unknown> | null;
  assessment_quiz_config: Record<string, unknown> | null;
  content_blocks: ContentBlock[];
  progress: ModuleProgress | null;
}

export interface ProgressSummary {
  enrollment_id: string;
  enrollment_status: string;
  course_title: string;
  total_modules: number;
  completed_modules: number;
  required_modules: number;
  completed_required_modules: number;
  progress_percent: number;
  total_time_spent_seconds: number;
  can_graduate: boolean;
}

export interface QuizResult {
  attempt_id: string;
  quiz_type: 'inline' | 'assessment';
  score: number;
  passed: boolean;
  answers: Array<{ question_index: number; selected: number; correct: boolean }>;
  total_questions: number;
  correct_count: number;
}

export interface CallStartResult {
  training_session_id: string;
  persona_id: string;
  scenario: string | null;
  objectives: string[];
  websocket_url: string;
}

export interface CallResult {
  attempt_id: string;
  call_type: 'inline' | 'milestone';
  score: number;
  passed: boolean;
  objectives_met: Array<{ objective: string; met: boolean }>;
  duration_seconds: number;
}

export interface GraduationResult {
  success: boolean;
  message: string;
  graduated_at: string | null;
}

// --- Store Interface ---

interface HatchLearningState {
  // Data
  enrollment: Enrollment | null;
  currentModule: ModuleDetail | null;
  progressSummary: ProgressSummary | null;

  // UI state
  loading: boolean;
  moduleLoading: boolean;
  submitting: boolean;
  error: string | null;
  initialized: boolean;

  // Quiz/call results (transient)
  lastQuizResult: QuizResult | null;
  lastCallResult: CallResult | null;
  activeCallSession: CallStartResult | null;

  // Actions
  fetchEnrollment: () => Promise<void>;
  fetchModule: (moduleId: string) => Promise<void>;
  fetchProgress: () => Promise<void>;

  startModule: (moduleId: string) => Promise<void>;
  completeBlock: (blockId: string, timeSpent?: number) => Promise<void>;

  submitInlineQuiz: (
    moduleId: string,
    blockId: string,
    answer: { question_index: number; selected: number }
  ) => Promise<QuizResult | null>;

  submitAssessmentQuiz: (
    moduleId: string,
    answers: Array<{ question_index: number; selected: number }>
  ) => Promise<QuizResult | null>;

  startMilestoneCall: (moduleId: string) => Promise<CallStartResult | null>;
  completeMilestoneCall: (
    moduleId: string,
    sessionId: string,
    duration: number
  ) => Promise<CallResult | null>;

  startInlineCall: (
    moduleId: string,
    blockId: string
  ) => Promise<CallStartResult | null>;
  completeInlineCall: (
    moduleId: string,
    blockId: string,
    sessionId: string,
    duration: number
  ) => Promise<CallResult | null>;

  completeModule: (moduleId: string) => Promise<{ success: boolean; next_module_id?: string }>;
  graduate: () => Promise<GraduationResult | null>;

  clearError: () => void;
  clearCallSession: () => void;
}

export const useHatchLearningStore = create<HatchLearningState>((set, get) => ({
  // Initial state
  enrollment: null,
  currentModule: null,
  progressSummary: null,
  loading: false,
  moduleLoading: false,
  submitting: false,
  error: null,
  initialized: false,
  lastQuizResult: null,
  lastCallResult: null,
  activeCallSession: null,

  // --- Fetch Actions ---

  fetchEnrollment: async () => {
    const { initialized, loading } = get();
    if (loading) return;
    set({ loading: true, error: null });
    try {
      const result = await api.get<Enrollment>('/api/hatch/learn/enrollment');
      if (result.error) {
        set({ error: result.error, loading: false, initialized: true });
        return;
      }
      set({ enrollment: result.data, loading: false, initialized: true });
    } catch (err: any) {
      set({ error: err.message || 'Failed to load enrollment', loading: false, initialized: true });
    }
  },

  fetchModule: async (moduleId: string) => {
    set({ moduleLoading: true, error: null });
    try {
      const result = await api.get<ModuleDetail>(`/api/hatch/learn/modules/${moduleId}`);
      if (result.error) {
        set({ error: result.error, moduleLoading: false });
        return;
      }
      set({ currentModule: result.data, moduleLoading: false });
    } catch (err: any) {
      set({ error: err.message || 'Failed to load module', moduleLoading: false });
    }
  },

  fetchProgress: async () => {
    try {
      const result = await api.get<ProgressSummary>('/api/hatch/learn/progress');
      if (result.data) {
        set({ progressSummary: result.data });
      }
    } catch (err) {
      console.error('Failed to fetch progress:', err);
    }
  },

  // --- Module Actions ---

  startModule: async (moduleId: string) => {
    try {
      await api.post(`/api/hatch/learn/modules/${moduleId}/start`);
    } catch (err) {
      console.error('Failed to start module:', err);
    }
  },

  completeBlock: async (blockId: string, timeSpent: number = 0) => {
    try {
      await api.post(`/api/hatch/learn/blocks/${blockId}/complete`, {
        time_spent_seconds: timeSpent,
      });

      // Update current module's block completion state locally
      const currentModule = get().currentModule;
      if (currentModule) {
        const updatedBlocks = currentModule.content_blocks.map((b) =>
          b.id === blockId ? { ...b, is_completed: true } : b
        );
        set({
          currentModule: { ...currentModule, content_blocks: updatedBlocks },
        });
      }
    } catch (err) {
      console.error('Failed to complete block:', err);
    }
  },

  // --- Quiz Actions ---

  submitInlineQuiz: async (moduleId, blockId, answer) => {
    set({ submitting: true, error: null });
    try {
      const result = await api.post<QuizResult>(
        `/api/hatch/learn/modules/${moduleId}/inline-quiz/${blockId}/submit`,
        { answer }
      );
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({ lastQuizResult: result.data, submitting: false });

      // If passed, update block completion locally
      if (result.data?.passed) {
        const currentModule = get().currentModule;
        if (currentModule) {
          const updatedBlocks = currentModule.content_blocks.map((b) =>
            b.id === blockId ? { ...b, is_completed: true } : b
          );
          set({
            currentModule: { ...currentModule, content_blocks: updatedBlocks },
          });
        }
      }

      return result.data;
    } catch (err: any) {
      set({ error: err.message, submitting: false });
      return null;
    }
  },

  submitAssessmentQuiz: async (moduleId, answers) => {
    set({ submitting: true, error: null });
    try {
      const result = await api.post<QuizResult>(
        `/api/hatch/learn/modules/${moduleId}/quiz/submit`,
        { answers }
      );
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({ lastQuizResult: result.data, submitting: false });

      // Refresh module to get updated progress
      get().fetchModule(moduleId);

      return result.data;
    } catch (err: any) {
      set({ error: err.message, submitting: false });
      return null;
    }
  },

  // --- Call Actions ---

  startMilestoneCall: async (moduleId) => {
    set({ submitting: true, error: null });
    try {
      const result = await api.post<CallStartResult>(
        `/api/hatch/learn/modules/${moduleId}/milestone-call/start`
      );
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({ activeCallSession: result.data, submitting: false });
      return result.data;
    } catch (err: any) {
      set({ error: err.message, submitting: false });
      return null;
    }
  },

  completeMilestoneCall: async (moduleId, sessionId, duration) => {
    set({ submitting: true, error: null });
    try {
      const result = await api.post<CallResult>(
        `/api/hatch/learn/modules/${moduleId}/milestone-call/complete`,
        { training_session_id: sessionId, duration_seconds: duration }
      );
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({
        lastCallResult: result.data,
        activeCallSession: null,
        submitting: false,
      });

      // Refresh module progress
      get().fetchModule(moduleId);

      return result.data;
    } catch (err: any) {
      set({ error: err.message, submitting: false });
      return null;
    }
  },

  startInlineCall: async (moduleId, blockId) => {
    set({ submitting: true, error: null });
    try {
      const result = await api.post<CallStartResult>(
        `/api/hatch/learn/modules/${moduleId}/inline-call/${blockId}/start`
      );
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({ activeCallSession: result.data, submitting: false });
      return result.data;
    } catch (err: any) {
      set({ error: err.message, submitting: false });
      return null;
    }
  },

  completeInlineCall: async (moduleId, blockId, sessionId, duration) => {
    set({ submitting: true, error: null });
    try {
      const result = await api.post<CallResult>(
        `/api/hatch/learn/modules/${moduleId}/inline-call/${blockId}/complete`,
        { training_session_id: sessionId, duration_seconds: duration }
      );
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({
        lastCallResult: result.data,
        activeCallSession: null,
        submitting: false,
      });

      // If passed, update block locally
      if (result.data?.passed) {
        const currentModule = get().currentModule;
        if (currentModule) {
          const updatedBlocks = currentModule.content_blocks.map((b) =>
            b.id === blockId ? { ...b, is_completed: true } : b
          );
          set({
            currentModule: { ...currentModule, content_blocks: updatedBlocks },
          });
        }
      }

      return result.data;
    } catch (err: any) {
      set({ error: err.message, submitting: false });
      return null;
    }
  },

  // --- Completion Actions ---

  completeModule: async (moduleId) => {
    set({ submitting: true, error: null });
    try {
      const result = await api.post<{
        success: boolean;
        message: string;
        status: string;
        next_module_id: string | null;
      }>(`/api/hatch/learn/modules/${moduleId}/complete`);

      if (result.error) {
        set({ error: result.error, submitting: false });
        return { success: false };
      }

      set({ submitting: false });

      // Refresh enrollment to reflect new module status
      get().fetchEnrollment();
      get().fetchProgress();

      return {
        success: result.data?.success ?? false,
        next_module_id: result.data?.next_module_id ?? undefined,
      };
    } catch (err: any) {
      set({ error: err.message, submitting: false });
      return { success: false };
    }
  },

  graduate: async () => {
    set({ submitting: true, error: null });
    try {
      const result = await api.post<GraduationResult>('/api/hatch/learn/graduate');
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({ submitting: false });

      // Refresh enrollment
      if (result.data?.success) {
        get().fetchEnrollment();
      }

      return result.data;
    } catch (err: any) {
      set({ error: err.message, submitting: false });
      return null;
    }
  },

  // --- Utility ---

  clearError: () => set({ error: null }),
  clearCallSession: () => set({ activeCallSession: null }),
}));
```

---

## 7. Hatch Access Gate

### 7.1 How the Gate Works

The Hatch access gate prevents reps with `hatch_required = true` and a non-graduated enrollment from accessing SalesNest. The gate is enforced at the frontend routing layer.

### 7.2 Modify `ProtectedRoute.tsx`

**File to modify:** `frontend/src/components/auth/ProtectedRoute.tsx`

Add a Hatch gate check after the onboarding check. The existing `ProtectedRoute` already checks `profile.onboarding_completed` and redirects to `/onboarding`. Add a similar check for Hatch:

```tsx
// After the onboarding check (line ~63):

/* Check Hatch status - redirect if Hatch required and not graduated */
useEffect(() => {
  if (
    authState === 'authenticated' &&
    profile &&
    hasCheckedOnboarding &&
    profile.onboarding_completed
  ) {
    // If hatch_required is true, check enrollment status
    if (profile.hatch_required) {
      // Redirect to Hatch learning page
      // (Unless we're already on /hatch/learn)
      const pathname = window.location.pathname;
      if (!pathname.startsWith('/hatch/learn')) {
        router.replace('/hatch/learn');
      }
    }
  }
}, [authState, profile, hasCheckedOnboarding, router]);
```

### 7.3 Gate Removal on Graduation

When the rep graduates (via `POST /api/hatch/learn/graduate`):
1. Backend sets `enrollment.status = "graduated"` and `enrollment.graduated_at = now`
2. Backend sets `profile.hatch_required = False` via `data.mark_profile_graduated()`
3. Frontend store refreshes enrollment, sees graduated status
4. Frontend navigates to `/hatch/learn/complete` (graduation page)
5. On "Enter SalesNest" click, navigates to `/` (main dashboard)
6. `ProtectedRoute` no longer redirects because `profile.hatch_required` is now `false`

### 7.4 Read-Only Access After Graduation

After graduation, the rep can still access `/hatch/learn` to review content:
- Enrollment status is "graduated", all modules show as completed
- Content blocks are viewable but quiz/call actions are disabled
- The `useHatchLearningStore` checks enrollment status and sets a `readOnly` flag
- Components conditionally disable interactive elements when `readOnly = true`

### 7.5 Backend Gate Check (Optional Middleware)

For extra security, add a backend utility that can be used in non-Hatch routes to verify the user is not Hatch-gated:

```python
# backend/app/utils/hatch_gate.py

from uuid import UUID
from sqlalchemy.orm import Session
from app.models.profiles import Profile


def is_hatch_gated(user_id: UUID, db: Session) -> bool:
    """Check if a user is gated by Hatch (required but not graduated)."""
    profile = db.query(Profile).filter(Profile.id == user_id).first()
    if not profile:
        return False
    return profile.hatch_required
```

This can be called from any route handler that should be restricted for Hatch-gated users. The primary enforcement is frontend-side; this is a safety net.

---

## 8. Flow Diagrams

### 8.1 Module Learning Flow

```
Rep clicks module from Course Overview
        |
        v
  POST /modules/{id}/start
  (status -> in_progress)
        |
        v
  GET /modules/{id}
  (load content blocks)
        |
        v
  +---------------------------+
  | LESSON CONTENT (scrollable)|
  |                            |
  | [Reading Block 1]          |  <-- IntersectionObserver fires
  |   Scroll past              |      POST /blocks/{id}/complete
  |                            |
  | [Inline Quiz Block]        |  <-- Rep answers question
  |   Submit answer            |      POST /modules/{id}/inline-quiz/{bid}/submit
  |   -> Immediate feedback    |      If correct -> block marked complete
  |   -> If wrong, can retry   |
  |                            |
  | [Reading Block 2]          |  <-- Auto-complete on scroll
  |                            |
  | [Inline Call Block]        |  <-- Rep clicks "Start Practice Call"
  |   POST .../inline-call/{bid}/start
  |   -> WebSocket voice session
  |   -> Rep ends call
  |   POST .../inline-call/{bid}/complete
  |   -> Score + pass/fail     |
  |                            |
  +---------------------------+
        |
        v (all blocks completed?)
        |
  +---------------------------+
  | MILESTONE CALL (if module  |
  |   has has_milestone_call)  |
  |                            |
  | Show scenario + objectives |
  | Rep clicks "Begin Call"    |
  |   POST .../milestone-call/start
  |   -> Full voice session    |
  |   -> Rep ends call         |
  |   POST .../milestone-call/complete
  |   -> Scored against objectives
  |   -> Pass/fail             |
  |   -> If fail + can_retry:  |
  |      "Retry" button shown  |
  +---------------------------+
        |
        v (milestone passed?)
        |
  +---------------------------+
  | ASSESSMENT QUIZ (if module |
  |   has has_assessment_quiz) |
  |                            |
  | Show questions             |
  | Rep answers all, submits   |
  |   POST .../quiz/submit     |
  |   -> Scored vs threshold   |
  |   -> Pass/fail             |
  |   -> If fail + can_retry:  |
  |      "Retry" button shown  |
  +---------------------------+
        |
        v (quiz passed?)
        |
  POST /modules/{id}/complete
  (validates all requirements)
        |
        v
  ModuleCompletionBanner
  -> "Continue to Next Module" or "Complete Course"
```

### 8.2 Milestone Call Flow

```
  Rep clicks "Begin Milestone Call"
        |
        v
  POST /api/hatch/learn/modules/{id}/milestone-call/start
        |
        +-- Backend creates Persona from milestone_call_config.persona_config
        +-- Backend creates TrainingSession with metadata.source = "hatch"
        +-- Returns { training_session_id, persona_id, websocket_url, objectives }
        |
        v
  Frontend connects to websocket_url
  (uses voiceSessionStore.connect)
        |
        v
  +------------------------------+
  | VOICE CALL IN PROGRESS       |
  |                               |
  | SessionOrchestrator handles:  |
  | - Audio routing               |
  | - Transcript accumulation     |
  | - Persona behavior via prompt |
  |                               |
  | Rep sees: AI avatar, status,  |
  |   mic button, timer,          |
  |   objectives checklist        |
  +------------------------------+
        |
  Rep clicks "End Call"
        |
        v
  voiceSessionStore.endSession()
  SessionOrchestrator.end() -> saves transcript, scores session
        |
        v
  Frontend receives session_ended event
        |
        v
  POST /api/hatch/learn/modules/{id}/milestone-call/complete
    { training_session_id, duration_seconds }
        |
        +-- Backend evaluates objectives via HatchCallIntegration
        +-- Creates HatchCallAttempt record
        +-- Updates HatchModuleProgress
        +-- Returns { score, passed, objectives_met }
        |
        v
  Frontend shows result:
  - Score display
  - Objectives met/missed checklist
  - Pass: green badge, proceed
  - Fail + can_retry: "Retry Call" button
  - Fail + no retry: "Module Locked" message
```

### 8.3 Quiz Submission Flow

```
  INLINE QUIZ (single question in lesson)
  =========================================
  Rep selects answer option
        |
        v
  POST /api/hatch/learn/modules/{mid}/inline-quiz/{bid}/submit
    { answer: { question_index: 0, selected: 2 } }
        |
        v
  Backend checks against block.content.correct_answer
        |
        v
  Returns { score, passed, answers[{correct: bool}] }
        |
        v
  Frontend shows:
  - Correct: green highlight, checkmark, explanation
  - Incorrect: red highlight, correct answer shown, explanation
  - Block marked complete only on correct answer
  - Can retry if incorrect


  ASSESSMENT QUIZ (multiple questions after lesson)
  ==================================================
  Rep answers all questions, clicks "Submit"
        |
        v
  POST /api/hatch/learn/modules/{mid}/quiz/submit
    { answers: [{ question_index: 0, selected: 1 }, ...] }
        |
        v
  Backend grades all answers against assessment_quiz_config.questions
  Calculates score = correct_count / total * 100
  Compares to pass_threshold
        |
        v
  Returns { score, passed, answers, total_questions, correct_count }
        |
        v
  Frontend shows:
  - Score: "85% (17/20 correct)"
  - Pass: green banner, can proceed
  - Fail: red banner, per-question review
  - If can_retry: "Retake Quiz" button
  - Attempt count incremented
```

### 8.4 Graduation Flow

```
  Rep completes last required module
        |
        v
  ModuleCompletionBanner shows "Complete Course" button
        |
        v
  POST /api/hatch/learn/graduate
        |
        v
  Backend checks all required modules completed:
    for each required module:
      - progress.status == "completed"?
      - milestone_call_passed (if has_milestone_call)?
      - assessment_quiz_passed (if has_assessment_quiz)?
        |
        +-- Any missing? Return { success: false, message: "Module X not complete" }
        |
        +-- All complete:
            - enrollment.status = "graduated"
            - enrollment.graduated_at = now
            - profile.hatch_required = False
            - Return { success: true, graduated_at }
        |
        v
  Frontend navigates to /hatch/learn/complete
        |
        v
  GraduationCelebration component:
  - Confetti animation (canvas-confetti)
  - "You've Graduated!" message
  - Course stats (modules, time, scores)
  - "Enter SalesNest" button
        |
        v
  Rep clicks "Enter SalesNest"
        |
        v
  router.push("/")
  ProtectedRoute no longer redirects (hatch_required = false)
  Rep accesses full SalesNest application
```

### 8.5 Admin Monitoring Flow

```
  Admin navigates to Hatch Admin Dashboard
        |
        v
  GET /api/hatch/admin/progress
        |
        v
  RepProgressTable shows all enrolled reps:
  +------+--------+--------+----------+---------+-------+
  | Name | Email  | Status | Progress | Modules | Time  |
  +------+--------+--------+----------+---------+-------+
  | Alice| a@co   | in_prog| ===60%   | 3/5     | 2h10m |
  | Bob  | b@co   | grad   | ===100%  | 5/5     | 4h30m |
  | Carol| c@co   | enrolled| =0%     | 0/5     | 0m    |
  +------+--------+--------+----------+---------+-------+
        |
  Admin clicks a rep row
        |
        v
  GET /api/hatch/admin/progress/{user_id}
        |
        v
  RepDetailProgress shows module-by-module breakdown:
  +-----+-------------------+--------+------+------+-------+
  | #   | Module            | Status | Call | Quiz | Time  |
  +-----+-------------------+--------+------+------+-------+
  | 1   | Company Overview  | done   | --   | 90%  | 15m   |
  | 2   | Discovery Skills  | done   | 85   | --   | 45m   |
  | 3   | Objection Handling| in_prog| fail | --   | 30m   |
  | 4   | Closing Techniques| locked | --   | --   | --    |
  | 5   | Final Assessment  | locked | --   | --   | --    |
  +-----+-------------------+--------+------+------+-------+
```

---

## 9. File List

### 9.1 New Files to Create

**Backend Models:**

| # | File Path | Purpose |
|---|-----------|---------|
| 1 | `backend/app/models/hatch_enrollment.py` | HatchEnrollment SQLAlchemy model |
| 2 | `backend/app/models/hatch_module_progress.py` | HatchModuleProgress SQLAlchemy model |
| 3 | `backend/app/models/hatch_quiz_attempt.py` | HatchQuizAttempt SQLAlchemy model |
| 4 | `backend/app/models/hatch_call_attempt.py` | HatchCallAttempt SQLAlchemy model |

**Backend Feature Module (hatch_learning):**

| # | File Path | Purpose |
|---|-----------|---------|
| 5 | `backend/app/features/hatch_learning/__init__.py` | Feature module init |
| 6 | `backend/app/features/hatch_learning/schemas.py` | Pydantic request/response schemas |
| 7 | `backend/app/features/hatch_learning/data.py` | Data access layer |
| 8 | `backend/app/features/hatch_learning/service.py` | Business logic service |
| 9 | `backend/app/features/hatch_learning/call_integration.py` | Voice training bridge |
| 10 | `backend/app/features/hatch_learning/routes.py` | FastAPI route handlers |

**Backend Admin Monitoring (additions to hatch_admin):**

| # | File Path | Purpose |
|---|-----------|---------|
| 11 | `backend/app/features/hatch_admin/monitoring_schemas.py` | Admin monitoring Pydantic schemas |
| 12 | `backend/app/features/hatch_admin/monitoring_service.py` | Admin monitoring business logic |
| 13 | `backend/app/features/hatch_admin/monitoring_routes.py` | Admin monitoring route handlers |

**Backend Utility:**

| # | File Path | Purpose |
|---|-----------|---------|
| 14 | `backend/app/utils/hatch_gate.py` | Backend Hatch gate check utility |

**Frontend Pages:**

| # | File Path | Purpose |
|---|-----------|---------|
| 15 | `frontend/src/app/hatch/learn/layout.tsx` | Learning layout (minimal header, no app shell) |
| 16 | `frontend/src/app/hatch/learn/page.tsx` | Course overview / dashboard |
| 17 | `frontend/src/app/hatch/learn/modules/[moduleId]/page.tsx` | Module learning view |
| 18 | `frontend/src/app/hatch/learn/complete/page.tsx` | Graduation / completion page |

**Frontend Feature Components (hatch-learning):**

| # | File Path | Purpose |
|---|-----------|---------|
| 19 | `frontend/src/features/hatch-learning/components/CourseOverview.tsx` | Full course view with modules and progress |
| 20 | `frontend/src/features/hatch-learning/components/ModuleCard.tsx` | Module card in course overview |
| 21 | `frontend/src/features/hatch-learning/components/ModuleProgressBar.tsx` | Visual course progress bar |
| 22 | `frontend/src/features/hatch-learning/components/LessonView.tsx` | Renders ordered content blocks |
| 23 | `frontend/src/features/hatch-learning/components/ReadingBlock.tsx` | Markdown reading content |
| 24 | `frontend/src/features/hatch-learning/components/InlineQuizBlock.tsx` | Interactive quiz in lesson flow |
| 25 | `frontend/src/features/hatch-learning/components/InlineCallBlock.tsx` | Embedded AI call practice widget |
| 26 | `frontend/src/features/hatch-learning/components/MilestoneCallSection.tsx` | Standalone milestone call section |
| 27 | `frontend/src/features/hatch-learning/components/AssessmentQuizSection.tsx` | Standalone assessment quiz section |
| 28 | `frontend/src/features/hatch-learning/components/ModuleCompletionBanner.tsx` | Module completion status banner |
| 29 | `frontend/src/features/hatch-learning/components/GraduationCelebration.tsx` | Graduation confetti and celebration |
| 30 | `frontend/src/features/hatch-learning/components/index.ts` | Barrel export |

**Frontend Admin Components (additions to hatch-admin):**

| # | File Path | Purpose |
|---|-----------|---------|
| 31 | `frontend/src/features/hatch-admin/components/RepProgressTable.tsx` | Table of all reps with progress |
| 32 | `frontend/src/features/hatch-admin/components/RepDetailProgress.tsx` | Detailed view of one rep's progress |

**Frontend Store and API:**

| # | File Path | Purpose |
|---|-----------|---------|
| 33 | `frontend/src/store/hatchLearningStore.ts` | Zustand store for learning experience |
| 34 | `frontend/src/features/hatch-learning/api/index.ts` | API client functions (optional -- store uses `api` directly) |
| 35 | `frontend/src/features/hatch-learning/index.ts` | Feature barrel export |

### 9.2 Existing Files to Modify

| # | File Path | Change |
|---|-----------|--------|
| 1 | `backend/app/models/__init__.py` | Import + `__all__` for `HatchEnrollment`, `HatchModuleProgress`, `HatchQuizAttempt`, `HatchCallAttempt` |
| 2 | `backend/app/models/profiles.py` | Add `hatch_required = Column(Boolean, nullable=False, default=False)` |
| 3 | `backend/main.py` | Import and register `hatch_learning_routes` (prefix `/api/hatch/learn`) and `hatch_monitoring_routes` (prefix `/api/hatch/admin`) |
| 4 | `frontend/src/components/auth/ProtectedRoute.tsx` | Add Hatch gate check: if `profile.hatch_required`, redirect to `/hatch/learn` |

---

## 10. Implementation Order

### Phase 1: Database Layer

**Step 1:** Create `backend/app/models/hatch_enrollment.py` with the `HatchEnrollment` model.

**Step 2:** Create `backend/app/models/hatch_module_progress.py` with the `HatchModuleProgress` model.

**Step 3:** Create `backend/app/models/hatch_quiz_attempt.py` with the `HatchQuizAttempt` model.

**Step 4:** Create `backend/app/models/hatch_call_attempt.py` with the `HatchCallAttempt` model.

**Step 5:** Add `hatch_required` column to `backend/app/models/profiles.py`.

**Step 6:** Update `backend/app/models/__init__.py` to import and export all four new models.

**Step 7:** Generate and run Alembic migration:
```bash
cd backend
alembic revision --autogenerate -m "add hatch learning flow tables and profile hatch_required"
alembic upgrade head
```

### Phase 2: Backend Data and Service Layer

**Step 8:** Create `backend/app/features/hatch_learning/__init__.py`.

**Step 9:** Create `backend/app/features/hatch_learning/schemas.py` with all Pydantic schemas.

**Step 10:** Create `backend/app/features/hatch_learning/data.py` with `HatchLearningData` class.

**Step 11:** Create `backend/app/features/hatch_learning/service.py` with `HatchLearningService` class.

**Step 12:** Create `backend/app/features/hatch_learning/call_integration.py` with `HatchCallIntegration` class.

### Phase 3: Backend Routes

**Step 13:** Create `backend/app/features/hatch_learning/routes.py` with all 13 rep-facing endpoints.

**Step 14:** Create `backend/app/features/hatch_admin/monitoring_schemas.py` with admin monitoring schemas.

**Step 15:** Create `backend/app/features/hatch_admin/monitoring_service.py` with `HatchMonitoringService` class.

**Step 16:** Create `backend/app/features/hatch_admin/monitoring_routes.py` with 2 admin monitoring endpoints.

**Step 17:** Update `backend/main.py` to register both routers:
```python
from app.features.hatch_learning import routes as hatch_learning_routes
from app.features.hatch_admin import monitoring_routes as hatch_monitoring_routes

app.include_router(hatch_learning_routes.router, prefix="/api/hatch/learn", tags=["Hatch Learning"])
app.include_router(hatch_monitoring_routes.router, prefix="/api/hatch/admin", tags=["Hatch Admin Monitoring"])
```

**Step 18:** Create `backend/app/utils/hatch_gate.py` utility.

**Step 19:** Test all endpoints with curl/Postman:
- GET enrollment, GET module detail, POST start module
- POST complete block, POST submit inline quiz, POST submit assessment quiz
- POST start/complete milestone call, POST start/complete inline call
- POST complete module, GET progress, POST graduate
- GET admin progress, GET admin rep detail

### Phase 4: Frontend Store and API

**Step 20:** Create `frontend/src/store/hatchLearningStore.ts` with the full Zustand store.

**Step 21:** Create `frontend/src/features/hatch-learning/api/index.ts` (if using separate API module pattern) or confirm store uses `api` from `authFetch.ts` directly.

**Step 22:** Create `frontend/src/features/hatch-learning/index.ts` barrel export.

### Phase 5: Frontend Shared Components

**Step 23:** Create `ModuleProgressBar.tsx` -- course progress visualization.

**Step 24:** Create `ModuleCard.tsx` -- module card with status badge and progress indicators.

**Step 25:** Create `CourseOverview.tsx` -- full course view composing progress bar and module cards.

**Step 26:** Create `ReadingBlock.tsx` -- markdown content renderer with completion tracking.

**Step 27:** Create `InlineQuizBlock.tsx` -- interactive quiz with answer feedback animation.

**Step 28:** Create `InlineCallBlock.tsx` -- compact embedded call widget using voice session hooks.

**Step 29:** Create `LessonView.tsx` -- content block orchestrator with IntersectionObserver.

**Step 30:** Create `MilestoneCallSection.tsx` -- standalone call section with objectives and scoring.

**Step 31:** Create `AssessmentQuizSection.tsx` -- multi-question quiz with submission and scoring.

**Step 32:** Create `ModuleCompletionBanner.tsx` -- completion status with navigation.

**Step 33:** Create `GraduationCelebration.tsx` -- confetti celebration following AchievementCelebration pattern.

**Step 34:** Create `frontend/src/features/hatch-learning/components/index.ts` barrel export.

### Phase 6: Frontend Pages

**Step 35:** Create `frontend/src/app/hatch/learn/layout.tsx` -- minimal Hatch learning layout.

**Step 36:** Create `frontend/src/app/hatch/learn/page.tsx` -- course overview page composing `CourseOverview`.

**Step 37:** Create `frontend/src/app/hatch/learn/modules/[moduleId]/page.tsx` -- module learning page composing `LessonView`, `MilestoneCallSection`, `AssessmentQuizSection`, `ModuleCompletionBanner`.

**Step 38:** Create `frontend/src/app/hatch/learn/complete/page.tsx` -- graduation page composing `GraduationCelebration`.

### Phase 7: Admin Monitoring UI

**Step 39:** Create `frontend/src/features/hatch-admin/components/RepProgressTable.tsx`.

**Step 40:** Create `frontend/src/features/hatch-admin/components/RepDetailProgress.tsx`.

**Step 41:** Add admin monitoring page or section to the existing Hatch admin dashboard (Plan 3 pages).

### Phase 8: Access Gate and Integration

**Step 42:** Modify `frontend/src/components/auth/ProtectedRoute.tsx` to add the Hatch gate check.

**Step 43:** Test the full gate: create user with `hatch_required = true`, verify redirect to `/hatch/learn`.

**Step 44:** Test graduation: complete all modules, verify `hatch_required` flipped to `false`, verify access to SalesNest.

**Step 45:** Test read-only mode: after graduation, navigate to `/hatch/learn`, verify content viewable but actions disabled.

### Phase 9: Polish and Integration Testing

**Step 46:** Add loading states and error handling to all pages (loading spinners matching existing pattern from `ProtectedRoute`).

**Step 47:** Add Framer Motion animations: module card hover, quiz answer feedback, block completion checkmarks, progress bar fill, graduation celebration entrance.

**Step 48:** Wire the Hatch enrollment creation: when a rep accepts an invitation with `hatch_required = true` (Plan 2), auto-create `HatchEnrollment` for the active course.

**Step 49:** Test voice calls end-to-end: start milestone call from Hatch module, verify WebSocket connects, conversation flows, scoring returns, pass/fail updates progress.

**Step 50:** Test inline calls end-to-end: start inline call from lesson block, verify compact call UI, scoring, block completion.

**Step 51:** Test admin monitoring: enroll multiple test reps, progress through modules, verify admin table and detail views update correctly.

**Step 52:** Cross-browser testing of voice calls in Hatch context (Chrome, Firefox, Safari).

**Step 53:** Performance check: verify module loading time with large content blocks (reading + multiple quiz + call blocks).

---

## 11. Cross-Plan Integration Notes

### Connection to Plan 2 (Team Invitations)

- When a rep accepts an invitation where `hatch_required = true`, the invitation acceptance handler must:
  1. Set `profile.hatch_required = True` on the new profile
  2. Create a `HatchEnrollment` for the rep, pointing to the org's active `HatchCourse`
  3. Create `HatchModuleProgress` records for all modules (status: "not_started")
- Plan 2's invitation acceptance code needs to call into `HatchLearningService` or the data layer to create the enrollment.

### Connection to Plan 3 (Hatch Admin Dashboard)

- `hatch_config` fields (`must_complete_all_modules`, `can_skip_optional`, `can_retry_failed`, `min_passing_score`) are read by `HatchLearningService` to enforce completion rules and retry policies.
- Admin monitoring endpoints are added to the `hatch_admin` feature module using the existing authentication pattern (`require_owner_or_admin`).

### Connection to Plan 4 (Course & Module System)

- This plan consumes `hatch_courses`, `hatch_modules`, and `hatch_module_content_blocks` tables.
- Model names referenced: `HatchCourse`, `HatchModule`, `HatchModuleContentBlock`.
- The `milestone_call_config` and `assessment_quiz_config` JSONB columns on `hatch_modules` define the call/quiz configurations consumed by this plan.
- The `content` JSONB column on `hatch_module_content_blocks` contains the block-specific data (markdown text, quiz questions, call config).

### Connection to Plan 6 (Placement Test)

- Plan 6 will allow reps to skip modules they already know by taking a placement test.
- The `HatchModuleProgress.status` can be set to "completed" by Plan 6 without the rep going through the content.
- Plan 5 builds the sequential progression; Plan 6 adds skip logic on top by modifying progress records.

### Data Flow Summary

```
Plan 2 (Invitations)         Plan 5 (This Plan)           Plan 3 (Admin Config)
====================         ==================           ====================
Rep accepts invite  -------> Creates HatchEnrollment      hatch_config read for:
hatch_required=true          Creates ModuleProgress        - completion rules
                             records                       - retry policies
                                                           - min_passing_score

Plan 4 (Course System)       Plan 5 (This Plan)           Existing Voice Training
======================       ==================           =======================
hatch_courses         -----> Enrollment references         SessionOrchestrator
hatch_modules         -----> Module detail views           OpenAIRealtimeProvider
hatch_module_content_ -----> Content block rendering       PersonaPromptGenerator
blocks                       Quiz grading                  TrainingSession model
                             Call config extraction        SessionScore model
                                                           voiceSessionStore

Plan 5 (This Plan)           Admin Dashboard
==================           ================
hatch_enrollments    -------> RepProgressTable
hatch_module_progress ------> RepDetailProgress
hatch_quiz_attempts  -------> Score tracking
hatch_call_attempts  -------> Call score tracking

Plan 5 (This Plan)           Plan 6 (Placement)
==================           ==================
Sequential progression ----> Plan 6 adds skip logic
ModuleProgress records <---- Plan 6 may mark modules
                              as "completed" via placement
```
