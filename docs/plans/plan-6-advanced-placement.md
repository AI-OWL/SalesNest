# Plan 6: Advanced Placement & Graduation

## 1. Overview

Advanced Placement allows seasoned sales reps joining a team to skip Hatch modules they have already mastered. Before beginning the full course, a new hire can optionally take a **placement assessment** consisting of a written knowledge quiz and three AI voice calls. The system scores performance per module and automatically skips modules where the rep exceeds a configurable threshold.

### How It Fits Into the Hatch Flow

The placement step inserts between enrollment (Plan 5) and the first module:

```
Plan 2: Invite accepted
    |
Plan 5: Enrollment created in hatch_enrollments
    |
Plan 6 (this plan): Placement assessment (optional)
    |
Plan 5: Learning flow begins (with some modules marked "placed out")
```

### Cross-Plan Connections

- **Plan 3 (Hatch Admin Dashboard):** Admin uses the dashboard to toggle placement on/off, set the skip threshold, and mark modules as never-skippable. The `hatch_config` table from Plan 3 stores the organization's training settings. Placement config lives in its own table but references the same `organization_id` and `course_id`.
- **Plan 4 (Course & Module System):** Placement references `hatch_courses` and `hatch_modules` tables. Quiz questions and call scenarios are tagged with `module_ids` from Plan 4. The placement score determines which modules from the course get skipped.
- **Plan 5 (Learning Flow):** After placement completes, `hatch_module_progress` records are created with `placed_out = true` for skipped modules. The graduation logic in Plan 5 counts placed-out modules as complete. The course overview UI shows placed-out modules as grayed out.

### Assessment Structure

**Part 1 -- Written Knowledge Quiz:**
- 10-20 AI-generated questions derived from the course content and Company DNA.
- Each question is tagged with the module(s) it assesses.
- Multiple-choice format. Scored per-module.

**Part 2 -- Three AI Voice Calls:**
- Call 1: Discovery / needs analysis
- Call 2: Objection handling
- Call 3: Closing / value articulation
- Each call is scored on specific competencies that map to module topics.
- Calls reuse the existing voice training infrastructure (session orchestrator, OpenAI Realtime API, WebSocket).

### Placement Logic

Binary for now (skip or don't skip), designed for graduated placement later:

- Each module gets a combined placement score from quiz performance + call performance.
- If the combined score exceeds the admin-configured threshold (default 80%), the module is skipped.
- Modules marked "never skippable" by the admin are always required regardless of score.
- The data model stores granular per-competency scores so a future iteration can skip only portions of a module (e.g., skip reading but require the milestone call).

---

## 2. Database Models

### 2.1 New Table: `hatch_placement_config`

Stores placement configuration for a course within an organization. One row per course per organization.

**File:** `backend/app/models/hatch_placement_config.py`

```python
"""
Hatch Placement Config Model - Stores placement assessment configuration
for a course within an organization.
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchPlacementConfig(Base):
    __tablename__ = "hatch_placement_config"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    course_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_courses.id"),
        nullable=False,
        index=True,
    )
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id"),
        nullable=False,
        index=True,
    )

    # Master toggle
    enabled = Column(Boolean, nullable=False, default=False)

    # Score threshold (0.0 - 1.0) needed to skip a module
    placement_threshold = Column(Float, nullable=False, default=0.8)

    # AI-generated quiz content
    # Array of objects:
    # {
    #   "question": str,
    #   "options": [str, str, str, str],
    #   "correct_index": int,
    #   "module_ids": [UUID str, ...],
    #   "competency": str
    # }
    quiz_questions = Column(JSONB, nullable=True, default=list)

    # AI-generated call scenarios (exactly 3)
    # Array of objects:
    # {
    #   "title": str,
    #   "description": str,
    #   "persona_config": {
    #       "name": str,
    #       "role": str,
    #       "company": str,
    #       "personality": str,
    #       "system_prompt": str
    #   },
    #   "objectives": [str, ...],
    #   "module_ids": [UUID str, ...],
    #   "competency": str,
    #   "duration_seconds": int
    # }
    call_scenarios = Column(JSONB, nullable=True, default=list)

    # Module UUIDs that can never be skipped via placement
    # Array of UUID strings
    never_skip_module_ids = Column(JSONB, nullable=False, default=list)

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
    organization = relationship("Organization")
```

### 2.2 New Table: `hatch_placement_attempts`

Tracks a single placement attempt by a user. One attempt per enrollment (a user cannot retake placement once completed).

**File:** `backend/app/models/hatch_placement_attempts.py`

```python
"""
Hatch Placement Attempts Model - Tracks a user's placement assessment
attempt including quiz answers, call results, and final module scores.
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class HatchPlacementAttempt(Base):
    __tablename__ = "hatch_placement_attempts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    enrollment_id = Column(
        UUID(as_uuid=True),
        ForeignKey("hatch_enrollments.id"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id"),
        nullable=False,
        index=True,
    )

    # Attempt lifecycle
    status = Column(
        String(20), nullable=False, default="in_progress"
    )  # "in_progress" | "completed"

    # --- Quiz ---
    quiz_submitted = Column(Boolean, nullable=False, default=False)

    # Array of: { "question_index": int, "selected": int, "correct": bool }
    quiz_answers = Column(JSONB, nullable=True, default=list)

    # Overall quiz score (0.0 - 1.0)
    quiz_score = Column(Float, nullable=True)

    # Per-module quiz scores: { "<module_id>": float }
    quiz_module_scores = Column(JSONB, nullable=True)

    # --- Calls ---
    calls_completed = Column(Integer, nullable=False, default=0)

    # Array of:
    # {
    #   "scenario_index": int,
    #   "training_session_id": str (UUID),
    #   "score": float (0.0 - 1.0),
    #   "objectives_met": { "<objective>": bool },
    #   "module_scores": { "<module_id>": float }
    # }
    call_results = Column(JSONB, nullable=True, default=list)

    # --- Combined ---
    # Per-module combined scores (quiz + calls): { "<module_id>": float }
    overall_module_scores = Column(JSONB, nullable=True)

    # Array of module UUID strings that were skipped
    skipped_module_ids = Column(JSONB, nullable=False, default=list)

    # Timestamps
    started_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    completed_at = Column(DateTime(timezone=True), nullable=True)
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
    user = relationship("Profile")
```

### 2.3 Changes to Existing Models

**`hatch_module_progress` (Plan 5) -- add column:**

```python
# Add to existing model in backend/app/models/hatch_module_progress.py
placed_out = Column(Boolean, nullable=False, default=False)
# True if this module was skipped via placement assessment
```

**`hatch_enrollments` (Plan 5) -- add columns:**

```python
# Add to existing model in backend/app/models/hatch_enrollments.py
placement_completed = Column(Boolean, nullable=False, default=False)
placement_attempt_id = Column(
    UUID(as_uuid=True),
    ForeignKey("hatch_placement_attempts.id"),
    nullable=True,
)
```

### 2.4 Model Registration

**File to modify:** `backend/app/models/__init__.py`

Add imports:

```python
from .hatch_placement_config import HatchPlacementConfig
from .hatch_placement_attempts import HatchPlacementAttempt

# Add to __all__:
"HatchPlacementConfig",
"HatchPlacementAttempt",
```

### 2.5 Alembic Migration

```bash
cd backend
alembic revision --autogenerate -m "add hatch_placement_config and hatch_placement_attempts tables"
alembic upgrade head
```

A second migration for the column additions to existing tables:

```bash
alembic revision --autogenerate -m "add placed_out and placement fields to hatch enrollment tables"
alembic upgrade head
```

---

## 3. Backend API

### 3.1 Feature Structure

All placement endpoints live in a new feature module:

```
backend/app/features/hatch_placement/
    __init__.py
    routes.py
    schemas.py
    service.py
    ai_generator.py
    scoring.py
```

### 3.2 Pydantic Schemas

**File:** `backend/app/features/hatch_placement/schemas.py`

```python
"""
Hatch Placement Schemas - Request/response models for placement assessment
"""

from datetime import datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field


# --- Placement Config ---


class CallScenarioPersonaConfig(BaseModel):
    name: str
    role: str
    company: str
    personality: str
    system_prompt: str


class CallScenarioSchema(BaseModel):
    title: str
    description: str
    persona_config: CallScenarioPersonaConfig
    objectives: List[str]
    module_ids: List[str]
    competency: str
    duration_seconds: int = Field(default=300, ge=60, le=900)


class QuizQuestionSchema(BaseModel):
    question: str
    options: List[str] = Field(..., min_length=2, max_length=6)
    correct_index: int = Field(..., ge=0)
    module_ids: List[str]
    competency: str


class PlacementConfigResponse(BaseModel):
    id: str
    course_id: str
    organization_id: str
    enabled: bool
    placement_threshold: float
    quiz_questions: Optional[List[QuizQuestionSchema]] = None
    call_scenarios: Optional[List[CallScenarioSchema]] = None
    never_skip_module_ids: List[str] = []
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class PlacementConfigUpdateRequest(BaseModel):
    enabled: Optional[bool] = None
    placement_threshold: Optional[float] = Field(None, ge=0.0, le=1.0)


class NeverSkipModulesRequest(BaseModel):
    module_ids: List[str]


# --- Placement Attempt ---


class StartPlacementRequest(BaseModel):
    enrollment_id: str


class QuizSubmitRequest(BaseModel):
    answers: List[Dict]
    # Each dict: { "question_index": int, "selected": int }


class QuizSubmitResponse(BaseModel):
    quiz_score: float
    quiz_module_scores: Dict[str, float]
    total_correct: int
    total_questions: int


class CallStartRequest(BaseModel):
    pass  # No body needed; scenario_index is in path


class CallStartResponse(BaseModel):
    training_session_id: str
    scenario: CallScenarioSchema
    websocket_url: str


class CallCompleteRequest(BaseModel):
    training_session_id: str


class CallCompleteResponse(BaseModel):
    scenario_index: int
    score: float
    objectives_met: Dict[str, bool]
    module_scores: Dict[str, float]
    calls_completed: int
    total_calls: int


class PlacementCompleteResponse(BaseModel):
    overall_module_scores: Dict[str, float]
    skipped_module_ids: List[str]
    skipped_module_count: int
    total_modules: int
    placement_threshold: float


class PlacementAttemptResponse(BaseModel):
    id: str
    enrollment_id: str
    user_id: str
    status: str
    quiz_submitted: bool
    quiz_score: Optional[float] = None
    quiz_module_scores: Optional[Dict[str, float]] = None
    calls_completed: int
    call_results: Optional[List[Dict]] = None
    overall_module_scores: Optional[Dict[str, float]] = None
    skipped_module_ids: List[str] = []
    started_at: str
    completed_at: Optional[str] = None

    class Config:
        from_attributes = True


class PlacementResultsResponse(BaseModel):
    attempt: PlacementAttemptResponse
    modules: List[Dict]
    # Each dict: { "module_id": str, "title": str, "score": float|None,
    #              "threshold": float, "skipped": bool, "never_skippable": bool }


# --- Admin Results ---


class AdminPlacementResultRow(BaseModel):
    user_id: str
    user_name: str
    user_email: str
    attempt_id: str
    status: str
    quiz_score: Optional[float] = None
    calls_completed: int
    skipped_count: int
    total_modules: int
    completed_at: Optional[str] = None


class AdminPlacementResultsResponse(BaseModel):
    results: List[AdminPlacementResultRow]
    total_count: int
```

### 3.3 Service Layer

**File:** `backend/app/features/hatch_placement/service.py`

```python
"""
Hatch Placement Service - Business logic for the placement assessment system.

Follows Routes -> Service -> Data architecture.
Service layer handles:
- Placement config CRUD
- Attempt lifecycle (start, quiz submit, call complete, finalize)
- Module score calculation and skip determination
"""

import logging
from datetime import datetime
from typing import Dict, List, Optional, Tuple
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.hatch_placement_attempts import HatchPlacementAttempt
from app.models.hatch_placement_config import HatchPlacementConfig

logger = logging.getLogger(__name__)


class PlacementService:
    def __init__(self, db: Session):
        self.db = db

    # ------------------------------------------------------------------ #
    #  CONFIG
    # ------------------------------------------------------------------ #

    def get_config(self, course_id: UUID, organization_id: UUID) -> Optional[HatchPlacementConfig]:
        """Get placement config for a course in an organization."""
        return (
            self.db.query(HatchPlacementConfig)
            .filter(
                HatchPlacementConfig.course_id == course_id,
                HatchPlacementConfig.organization_id == organization_id,
            )
            .first()
        )

    def upsert_config(
        self, course_id: UUID, organization_id: UUID, data: dict
    ) -> HatchPlacementConfig:
        """Create or update placement config."""
        config = self.get_config(course_id, organization_id)
        if config:
            for key, value in data.items():
                if value is not None and hasattr(config, key):
                    setattr(config, key, value)
        else:
            config = HatchPlacementConfig(
                course_id=course_id,
                organization_id=organization_id,
                **{k: v for k, v in data.items() if v is not None},
            )
            self.db.add(config)
        self.db.commit()
        self.db.refresh(config)
        return config

    def set_never_skip_modules(
        self, course_id: UUID, organization_id: UUID, module_ids: List[str]
    ) -> HatchPlacementConfig:
        """Set the list of modules that can never be skipped."""
        config = self.get_config(course_id, organization_id)
        if not config:
            raise ValueError("Placement config not found. Create it first.")
        config.never_skip_module_ids = module_ids
        self.db.commit()
        self.db.refresh(config)
        return config

    def set_generated_content(
        self,
        course_id: UUID,
        organization_id: UUID,
        quiz_questions: List[dict],
        call_scenarios: List[dict],
    ) -> HatchPlacementConfig:
        """Store AI-generated quiz questions and call scenarios."""
        config = self.get_config(course_id, organization_id)
        if not config:
            raise ValueError("Placement config not found. Create it first.")
        config.quiz_questions = quiz_questions
        config.call_scenarios = call_scenarios
        self.db.commit()
        self.db.refresh(config)
        return config

    # ------------------------------------------------------------------ #
    #  ATTEMPT LIFECYCLE
    # ------------------------------------------------------------------ #

    def get_attempt(self, enrollment_id: UUID) -> Optional[HatchPlacementAttempt]:
        """Get the current placement attempt for an enrollment."""
        return (
            self.db.query(HatchPlacementAttempt)
            .filter(HatchPlacementAttempt.enrollment_id == enrollment_id)
            .first()
        )

    def get_attempt_by_id(self, attempt_id: UUID) -> Optional[HatchPlacementAttempt]:
        """Get a placement attempt by its ID."""
        return (
            self.db.query(HatchPlacementAttempt)
            .filter(HatchPlacementAttempt.id == attempt_id)
            .first()
        )

    def start_attempt(
        self, enrollment_id: UUID, user_id: UUID
    ) -> HatchPlacementAttempt:
        """Start a new placement attempt for an enrollment."""
        existing = self.get_attempt(enrollment_id)
        if existing:
            raise ValueError("Placement attempt already exists for this enrollment.")

        attempt = HatchPlacementAttempt(
            enrollment_id=enrollment_id,
            user_id=user_id,
            status="in_progress",
            started_at=datetime.utcnow(),
        )
        self.db.add(attempt)
        self.db.commit()
        self.db.refresh(attempt)
        return attempt

    def submit_quiz(
        self,
        attempt_id: UUID,
        answers: List[dict],
        quiz_questions: List[dict],
    ) -> Tuple[float, Dict[str, float]]:
        """
        Score quiz answers and update the attempt.

        Args:
            attempt_id: The placement attempt UUID.
            answers: List of { "question_index": int, "selected": int }.
            quiz_questions: The quiz questions from the config (for correct answers
                            and module mappings).

        Returns:
            Tuple of (overall_quiz_score, per_module_scores_dict).
        """
        attempt = self.get_attempt_by_id(attempt_id)
        if not attempt:
            raise ValueError("Placement attempt not found.")
        if attempt.quiz_submitted:
            raise ValueError("Quiz already submitted.")

        # Score each answer
        scored_answers = []
        for ans in answers:
            q_index = ans["question_index"]
            selected = ans["selected"]
            question = quiz_questions[q_index]
            correct = selected == question["correct_index"]
            scored_answers.append(
                {
                    "question_index": q_index,
                    "selected": selected,
                    "correct": correct,
                }
            )

        # Compute overall quiz score
        total_correct = sum(1 for a in scored_answers if a["correct"])
        total_questions = len(scored_answers)
        quiz_score = total_correct / total_questions if total_questions > 0 else 0.0

        # Compute per-module quiz scores
        # For each module, find all questions tagged to it and compute % correct
        module_correct: Dict[str, int] = {}
        module_total: Dict[str, int] = {}
        for i, ans in enumerate(scored_answers):
            question = quiz_questions[ans["question_index"]]
            for module_id in question.get("module_ids", []):
                module_total[module_id] = module_total.get(module_id, 0) + 1
                if ans["correct"]:
                    module_correct[module_id] = module_correct.get(module_id, 0) + 1

        module_scores = {}
        for mid in module_total:
            module_scores[mid] = module_correct.get(mid, 0) / module_total[mid]

        # Persist
        attempt.quiz_submitted = True
        attempt.quiz_answers = scored_answers
        attempt.quiz_score = quiz_score
        attempt.quiz_module_scores = module_scores
        self.db.commit()
        self.db.refresh(attempt)

        return quiz_score, module_scores

    def record_call_result(
        self,
        attempt_id: UUID,
        scenario_index: int,
        training_session_id: str,
        score: float,
        objectives_met: dict,
        module_scores: Dict[str, float],
    ) -> HatchPlacementAttempt:
        """Record the result of a completed placement call."""
        attempt = self.get_attempt_by_id(attempt_id)
        if not attempt:
            raise ValueError("Placement attempt not found.")

        result_entry = {
            "scenario_index": scenario_index,
            "training_session_id": training_session_id,
            "score": score,
            "objectives_met": objectives_met,
            "module_scores": module_scores,
        }

        call_results = list(attempt.call_results or [])
        # Replace if scenario_index already exists (retry)
        call_results = [
            r for r in call_results if r["scenario_index"] != scenario_index
        ]
        call_results.append(result_entry)
        call_results.sort(key=lambda r: r["scenario_index"])

        attempt.call_results = call_results
        attempt.calls_completed = len(call_results)
        self.db.commit()
        self.db.refresh(attempt)
        return attempt

    def complete_placement(
        self,
        attempt_id: UUID,
        config: HatchPlacementConfig,
        all_module_ids: List[str],
    ) -> Tuple[Dict[str, float], List[str]]:
        """
        Finalize placement: combine quiz + call scores per module,
        determine which modules to skip.

        Args:
            attempt_id: The placement attempt UUID.
            config: The placement config (for threshold and never-skip list).
            all_module_ids: All module UUIDs in the course.

        Returns:
            Tuple of (overall_module_scores, skipped_module_ids).
        """
        attempt = self.get_attempt_by_id(attempt_id)
        if not attempt:
            raise ValueError("Placement attempt not found.")
        if attempt.status == "completed":
            raise ValueError("Placement already completed.")

        quiz_scores = attempt.quiz_module_scores or {}
        call_scores = self._aggregate_call_module_scores(attempt.call_results or [])
        never_skip = set(config.never_skip_module_ids or [])
        threshold = config.placement_threshold

        # Combine quiz and call scores per module
        # Weighting: 40% quiz, 60% calls (calls are more representative)
        overall_scores: Dict[str, float] = {}
        for mid in all_module_ids:
            q_score = quiz_scores.get(mid)
            c_score = call_scores.get(mid)

            if q_score is not None and c_score is not None:
                overall_scores[mid] = q_score * 0.4 + c_score * 0.6
            elif q_score is not None:
                overall_scores[mid] = q_score
            elif c_score is not None:
                overall_scores[mid] = c_score
            else:
                # Module not assessed by quiz or calls -- cannot skip
                overall_scores[mid] = 0.0

        # Determine which modules to skip
        skipped = []
        for mid in all_module_ids:
            if mid in never_skip:
                continue
            if overall_scores.get(mid, 0.0) >= threshold:
                skipped.append(mid)

        # Persist
        attempt.overall_module_scores = overall_scores
        attempt.skipped_module_ids = skipped
        attempt.status = "completed"
        attempt.completed_at = datetime.utcnow()
        self.db.commit()
        self.db.refresh(attempt)

        return overall_scores, skipped

    def _aggregate_call_module_scores(
        self, call_results: List[dict]
    ) -> Dict[str, float]:
        """
        Aggregate per-module scores across all calls.
        If multiple calls score the same module, average them.
        """
        module_totals: Dict[str, float] = {}
        module_counts: Dict[str, int] = {}

        for result in call_results:
            for mid, score in result.get("module_scores", {}).items():
                module_totals[mid] = module_totals.get(mid, 0.0) + score
                module_counts[mid] = module_counts.get(mid, 0) + 1

        return {
            mid: module_totals[mid] / module_counts[mid]
            for mid in module_totals
        }

    # ------------------------------------------------------------------ #
    #  ADMIN QUERIES
    # ------------------------------------------------------------------ #

    def get_all_attempts_for_org(
        self, organization_id: UUID
    ) -> List[HatchPlacementAttempt]:
        """Get all placement attempts for an organization (admin view)."""
        # Join through enrollment -> course -> organization
        # For now, filter by user's organization
        from app.models.profiles import Profile

        return (
            self.db.query(HatchPlacementAttempt)
            .join(Profile, HatchPlacementAttempt.user_id == Profile.id)
            .filter(Profile.organization_id == organization_id)
            .order_by(HatchPlacementAttempt.created_at.desc())
            .all()
        )
```

### 3.4 AI Generator

**File:** `backend/app/features/hatch_placement/ai_generator.py`

```python
"""
Hatch Placement AI Generator - Generates quiz questions and call scenarios
from course content and Company DNA using OpenAI.

Follows the same httpx + gpt-4o-mini pattern as:
- backend/app/ai/persona_generator.py
- backend/app/features/hatch_admin/ai_insights.py
"""

import json
import logging
from typing import Dict, List, Tuple

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


class PlacementAIGenerator:
    """
    Generates placement assessment content:
    1. Written quiz questions tagged to modules
    2. Voice call scenarios tagged to module competencies
    """

    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    async def generate_quiz_questions(
        self,
        modules: List[Dict],
        company_dna: Dict,
        product_context: Dict,
        num_questions: int = 15,
    ) -> List[Dict]:
        """
        Generate quiz questions from course modules and Company DNA.

        Args:
            modules: List of module dicts with id, title, description, content_summary.
            company_dna: Company DNA data (industry, ICP, methodology, etc.).
            product_context: Product description, value proposition, objections.
            num_questions: Number of questions to generate (10-20).

        Returns:
            List of question dicts matching QuizQuestionSchema.
        """
        modules_context = self._build_modules_context(modules)
        dna_context = self._build_dna_context(company_dna)
        product_ctx = self._build_product_context(product_context)

        system_prompt = """You are an expert sales training assessment designer.
Given course module information, company context, and product details, generate
multiple-choice quiz questions that test a sales rep's existing knowledge.

Each question MUST:
- Be tagged with one or more module IDs it assesses
- Have exactly 4 answer options (A, B, C, D)
- Have exactly one correct answer
- Test practical sales knowledge, not trivia
- Be specific to the company's industry and sales context

Return ONLY valid JSON."""

        user_prompt = f"""Generate {num_questions} multiple-choice quiz questions for a sales placement assessment.

COURSE MODULES:
{modules_context}

COMPANY CONTEXT:
{dna_context}

PRODUCT CONTEXT:
{product_ctx}

Return JSON with this exact structure:
{{
    "questions": [
        {{
            "question": "The question text",
            "options": ["Option A", "Option B", "Option C", "Option D"],
            "correct_index": 0,
            "module_ids": ["<module_id_1>"],
            "competency": "discovery|objection_handling|product_knowledge|closing|needs_analysis|value_articulation"
        }}
    ]
}}

Distribute questions across all modules. Each module should have at least 1 question.
Focus on practical scenarios a rep would encounter selling this product."""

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
                return result.get("questions", [])

        except Exception as e:
            logger.error(f"Quiz generation failed: {e}")
            raise

    async def generate_call_scenarios(
        self,
        modules: List[Dict],
        company_dna: Dict,
        product_context: Dict,
        sales_outcomes: List[str],
    ) -> List[Dict]:
        """
        Generate 3 call scenarios for placement assessment.

        Args:
            modules: List of module dicts.
            company_dna: Company DNA data.
            product_context: Product description, value proposition.
            sales_outcomes: Selected sales outcomes from hatch_config.

        Returns:
            List of 3 scenario dicts matching CallScenarioSchema.
        """
        modules_context = self._build_modules_context(modules)
        dna_context = self._build_dna_context(company_dna)
        product_ctx = self._build_product_context(product_context)
        outcomes_str = ", ".join(sales_outcomes) if sales_outcomes else "general sales competency"

        system_prompt = """You are an expert sales training scenario designer.
Create exactly 3 AI voice call scenarios for a sales placement assessment.

Each scenario tests different skills:
- Scenario 1: Discovery / needs analysis
- Scenario 2: Objection handling
- Scenario 3: Closing / value articulation

Each scenario includes a detailed persona for the AI buyer to roleplay.

Return ONLY valid JSON."""

        user_prompt = f"""Generate 3 AI call scenarios for a sales placement assessment.

COURSE MODULES:
{modules_context}

COMPANY CONTEXT:
{dna_context}

PRODUCT CONTEXT:
{product_ctx}

SALES OUTCOMES TO TEST: {outcomes_str}

Return JSON with this exact structure:
{{
    "scenarios": [
        {{
            "title": "Discovery Call with VP of Operations",
            "description": "Brief description of the scenario context",
            "persona_config": {{
                "name": "Realistic full name",
                "role": "VP of Operations",
                "company": "Realistic company name",
                "personality": "Direct and analytical, values data",
                "system_prompt": "Detailed roleplay instructions (200-400 words). Include: personality traits, how they communicate, what they care about, their current situation/pain points, how they handle sales calls, what objections they raise, and when they would buy."
            }},
            "objectives": [
                "Identify primary business pain point",
                "Ask at least 3 discovery questions",
                "Qualify the prospect's budget authority"
            ],
            "module_ids": ["<module_ids this scenario tests>"],
            "competency": "discovery",
            "duration_seconds": 300
        }}
    ]
}}

Scenario 1 must focus on discovery/needs analysis.
Scenario 2 must focus on objection handling (persona should raise 2-3 objections).
Scenario 3 must focus on closing and value articulation.

Make personas realistic for the company's ICP. Each scenario should be ~5 minutes (300 seconds).
Tag each scenario with the module IDs it assesses."""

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
                scenarios = result.get("scenarios", [])

                # Ensure exactly 3 scenarios
                if len(scenarios) != 3:
                    logger.warning(
                        f"Expected 3 scenarios, got {len(scenarios)}. Truncating/padding."
                    )
                    scenarios = scenarios[:3]

                return scenarios

        except Exception as e:
            logger.error(f"Call scenario generation failed: {e}")
            raise

    # --- Context Builders ---

    def _build_modules_context(self, modules: List[Dict]) -> str:
        parts = []
        for m in modules:
            parts.append(
                f"- Module ID: {m['id']}\n"
                f"  Title: {m['title']}\n"
                f"  Description: {m.get('description', 'N/A')}\n"
                f"  Topics: {m.get('content_summary', 'N/A')}"
            )
        return "\n".join(parts)

    def _build_dna_context(self, dna: Dict) -> str:
        parts = [
            f"Company: {dna.get('company_name', 'Unknown')}",
            f"Industry: {dna.get('industry', 'Not specified')}",
        ]
        if dna.get("icp_description"):
            parts.append(f"ICP: {dna['icp_description']}")
        if dna.get("prospect_roles"):
            parts.append(f"Prospect Roles: {', '.join(dna['prospect_roles'])}")
        if dna.get("sales_methodology"):
            parts.append(f"Sales Methodology: {dna['sales_methodology']}")
        return "\n".join(parts)

    def _build_product_context(self, ctx: Dict) -> str:
        parts = []
        if ctx.get("product_description"):
            parts.append(f"Product: {ctx['product_description']}")
        if ctx.get("core_value_proposition"):
            parts.append(f"Value Prop: {ctx['core_value_proposition']}")
        if ctx.get("common_objections"):
            parts.append(f"Common Objections: {', '.join(ctx['common_objections'])}")
        return "\n".join(parts) if parts else "No product context provided."
```

### 3.5 Placement Call Scoring

**File:** `backend/app/features/hatch_placement/scoring.py`

```python
"""
Hatch Placement Call Scoring - Scores placement calls against scenario objectives
and maps scores to modules.

Adapts the existing scoring engine pattern from backend/app/features/scoring/engine.py
to evaluate placement-specific objectives rather than general training metrics.
"""

import json
import logging
from typing import Dict, List, Tuple

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


class PlacementCallScorer:
    """
    Scores a placement call by analyzing the transcript against the scenario's
    objectives and mapping results to module competencies.
    """

    def __init__(self):
        self.api_key = settings.OPENAI_API_KEY
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY not configured")

    async def score_placement_call(
        self,
        transcript: List[Dict],
        scenario: Dict,
    ) -> Tuple[float, Dict[str, bool], Dict[str, float]]:
        """
        Score a placement call against its scenario objectives.

        Args:
            transcript: List of { "speaker": "user"|"ai", "message": str }.
            scenario: The call scenario dict from placement config.

        Returns:
            Tuple of:
            - overall_score (0.0 - 1.0)
            - objectives_met: { objective_text: bool }
            - module_scores: { module_id: float (0.0 - 1.0) }
        """
        objectives = scenario.get("objectives", [])
        competency = scenario.get("competency", "general")
        module_ids = scenario.get("module_ids", [])

        transcript_text = self._format_transcript(transcript)

        system_prompt = """You are an expert sales performance evaluator.
Analyze a sales call transcript and evaluate the rep's performance against
specific objectives. Score objectively based on what actually happened in
the conversation.

Return ONLY valid JSON."""

        user_prompt = f"""Evaluate this sales call transcript for a placement assessment.

SCENARIO: {scenario.get('title', 'Sales Call')}
COMPETENCY BEING TESTED: {competency}

OBJECTIVES TO EVALUATE:
{self._format_objectives(objectives)}

TRANSCRIPT:
{transcript_text}

Return JSON with this exact structure:
{{
    "overall_score": 0.85,
    "objectives_met": {{
        "{objectives[0] if objectives else 'objective'}": true
    }},
    "competency_score": 0.85,
    "feedback": "Brief assessment of the rep's performance"
}}

Score overall_score from 0.0 to 1.0 where:
- 0.0-0.3: Poor, did not demonstrate the competency
- 0.3-0.6: Developing, showed some skill but significant gaps
- 0.6-0.8: Competent, solid performance with minor areas to improve
- 0.8-1.0: Expert, demonstrated mastery of the competency

For each objective, return true if the rep accomplished it, false if not.
The competency_score specifically rates the targeted competency ({competency})."""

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
                        "temperature": 0.3,  # Lower temp for consistent scoring
                    },
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                result = json.loads(content)

                overall_score = float(result.get("overall_score", 0.0))
                objectives_met = result.get("objectives_met", {})
                competency_score = float(result.get("competency_score", overall_score))

                # Map the competency score to all modules this scenario tests
                module_scores = {mid: competency_score for mid in module_ids}

                return overall_score, objectives_met, module_scores

        except Exception as e:
            logger.error(f"Placement call scoring failed: {e}")
            raise

    def _format_transcript(self, transcript: List[Dict]) -> str:
        lines = []
        for entry in transcript:
            speaker = "REP" if entry.get("speaker") == "user" else "PROSPECT"
            lines.append(f"{speaker}: {entry.get('message', '')}")
        return "\n".join(lines)

    def _format_objectives(self, objectives: List[str]) -> str:
        return "\n".join(f"- {obj}" for obj in objectives)
```

### 3.6 API Routes

**File:** `backend/app/features/hatch_placement/routes.py`

```python
"""
Hatch Placement Routes - Endpoints for placement assessment
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth.dependencies import get_current_user
from app.features.hatch_placement.schemas import (
    AdminPlacementResultsResponse,
    CallCompleteRequest,
    CallCompleteResponse,
    CallStartResponse,
    NeverSkipModulesRequest,
    PlacementAttemptResponse,
    PlacementCompleteResponse,
    PlacementConfigResponse,
    PlacementConfigUpdateRequest,
    PlacementResultsResponse,
    QuizSubmitRequest,
    QuizSubmitResponse,
    StartPlacementRequest,
)
from app.features.hatch_placement.service import PlacementService

logger = logging.getLogger(__name__)

router = APIRouter()


def _get_service(db: Session) -> PlacementService:
    return PlacementService(db)


# ------------------------------------------------------------------ #
#  CONFIG ENDPOINTS (Admin)
# ------------------------------------------------------------------ #


@router.get("/config", response_model=PlacementConfigResponse)
def get_placement_config(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get placement config for the organization's course."""
    try:
        service = _get_service(db)
        # Resolve org and course from user profile
        org_id, course_id = _resolve_org_and_course(user, db)
        config = service.get_config(course_id, org_id)
        if not config:
            raise HTTPException(status_code=404, detail="Placement config not found")
        return _serialize_config(config)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/config", response_model=PlacementConfigResponse)
def update_placement_config(
    payload: PlacementConfigUpdateRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Create or update placement config (admin only)."""
    try:
        _require_admin(user, db)
        org_id, course_id = _resolve_org_and_course(user, db)
        service = _get_service(db)
        config = service.upsert_config(
            course_id, org_id, payload.model_dump(exclude_none=True)
        )
        return _serialize_config(config)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/config/generate", response_model=PlacementConfigResponse)
async def generate_placement_content(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """AI generates quiz questions and call scenarios from course content."""
    try:
        _require_admin(user, db)
        org_id, course_id = _resolve_org_and_course(user, db)
        service = _get_service(db)

        # Ensure config exists
        config = service.get_config(course_id, org_id)
        if not config:
            config = service.upsert_config(course_id, org_id, {"enabled": False})

        # Load course modules, Company DNA, and product context
        modules = _load_course_modules(course_id, db)
        dna = _load_company_dna(org_id, db)
        product_ctx = _load_product_context(org_id, db)
        sales_outcomes = _load_sales_outcomes(org_id, db)

        from app.features.hatch_placement.ai_generator import PlacementAIGenerator

        generator = PlacementAIGenerator()

        quiz_questions = await generator.generate_quiz_questions(
            modules=modules,
            company_dna=dna,
            product_context=product_ctx,
            num_questions=15,
        )

        call_scenarios = await generator.generate_call_scenarios(
            modules=modules,
            company_dna=dna,
            product_context=product_ctx,
            sales_outcomes=sales_outcomes,
        )

        config = service.set_generated_content(
            course_id, org_id, quiz_questions, call_scenarios
        )
        return _serialize_config(config)

    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Placement content generation failed: {e}")
        raise HTTPException(
            status_code=500, detail=f"Content generation failed: {str(e)}"
        )


@router.post("/config/never-skip", response_model=PlacementConfigResponse)
def set_never_skip_modules(
    payload: NeverSkipModulesRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Set modules that can never be skipped via placement (admin only)."""
    try:
        _require_admin(user, db)
        org_id, course_id = _resolve_org_and_course(user, db)
        service = _get_service(db)
        config = service.set_never_skip_modules(course_id, org_id, payload.module_ids)
        return _serialize_config(config)
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ------------------------------------------------------------------ #
#  ATTEMPT ENDPOINTS (Rep)
# ------------------------------------------------------------------ #


@router.get("/attempt", response_model=PlacementAttemptResponse)
def get_placement_attempt(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get the current user's placement attempt."""
    try:
        enrollment_id = _resolve_enrollment(user, db)
        service = _get_service(db)
        attempt = service.get_attempt(enrollment_id)
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")
        return _serialize_attempt(attempt)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/start", response_model=PlacementAttemptResponse)
def start_placement(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Start a placement attempt."""
    try:
        user_id = UUID(user["sub"])
        enrollment_id = _resolve_enrollment(user, db)
        service = _get_service(db)
        attempt = service.start_attempt(enrollment_id, user_id)
        return _serialize_attempt(attempt)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/quiz/submit", response_model=QuizSubmitResponse)
def submit_quiz(
    payload: QuizSubmitRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Submit quiz answers and get per-module scores."""
    try:
        enrollment_id = _resolve_enrollment(user, db)
        service = _get_service(db)
        attempt = service.get_attempt(enrollment_id)
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")

        org_id, course_id = _resolve_org_and_course(user, db)
        config = service.get_config(course_id, org_id)
        if not config or not config.quiz_questions:
            raise HTTPException(
                status_code=400, detail="No quiz questions configured"
            )

        quiz_score, module_scores = service.submit_quiz(
            attempt.id, payload.answers, config.quiz_questions
        )

        return QuizSubmitResponse(
            quiz_score=quiz_score,
            quiz_module_scores=module_scores,
            total_correct=sum(
                1 for a in (attempt.quiz_answers or []) if a.get("correct")
            ),
            total_questions=len(config.quiz_questions),
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/call/{scenario_index}/start", response_model=CallStartResponse)
async def start_placement_call(
    scenario_index: int,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Start a placement call for a specific scenario. Creates a training session."""
    try:
        if scenario_index < 0 or scenario_index > 2:
            raise HTTPException(
                status_code=400, detail="scenario_index must be 0, 1, or 2"
            )

        org_id, course_id = _resolve_org_and_course(user, db)
        service = _get_service(db)
        config = service.get_config(course_id, org_id)

        if not config or not config.call_scenarios:
            raise HTTPException(
                status_code=400, detail="No call scenarios configured"
            )
        if scenario_index >= len(config.call_scenarios):
            raise HTTPException(status_code=400, detail="Invalid scenario index")

        scenario = config.call_scenarios[scenario_index]

        # Create a training session for this placement call
        # Uses the existing training session infrastructure
        from app.models.training_sessions import TrainingSession
        from app.models.personas import Persona
        import uuid

        user_id = UUID(user["sub"])

        # Create or reuse a placement persona for this scenario
        persona = _get_or_create_placement_persona(
            db, org_id, scenario, scenario_index
        )

        session = TrainingSession(
            id=uuid.uuid4(),
            user_id=user_id,
            persona_id=persona.id,
            session_type="voice",
            status="pending",
            session_metadata={
                "placement": True,
                "scenario_index": scenario_index,
                "scenario_title": scenario["title"],
            },
        )
        db.add(session)
        db.commit()
        db.refresh(session)

        from app.config import settings

        ws_base = settings.FRONTEND_URL or "ws://localhost:8000"
        ws_url = f"{ws_base.replace('http', 'ws')}/api/training/voice/{session.id}"

        return CallStartResponse(
            training_session_id=str(session.id),
            scenario=scenario,
            websocket_url=ws_url,
        )

    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post(
    "/call/{scenario_index}/complete", response_model=CallCompleteResponse
)
async def complete_placement_call(
    scenario_index: int,
    payload: CallCompleteRequest,
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Record placement call result after the call ends and is scored."""
    try:
        enrollment_id = _resolve_enrollment(user, db)
        service = _get_service(db)
        attempt = service.get_attempt(enrollment_id)
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")

        org_id, course_id = _resolve_org_and_course(user, db)
        config = service.get_config(course_id, org_id)
        if not config or not config.call_scenarios:
            raise HTTPException(status_code=400, detail="No call scenarios configured")

        scenario = config.call_scenarios[scenario_index]

        # Get the transcript from the training session
        from app.features.hatch_placement.scoring import PlacementCallScorer
        from app.models.session_transcripts import SessionTranscript

        transcripts = (
            db.query(SessionTranscript)
            .filter(
                SessionTranscript.session_id
                == UUID(payload.training_session_id)
            )
            .order_by(SessionTranscript.timestamp)
            .all()
        )

        transcript_data = [
            {"speaker": t.speaker, "message": t.message} for t in transcripts
        ]

        # Score the call
        scorer = PlacementCallScorer()
        score, objectives_met, module_scores = await scorer.score_placement_call(
            transcript=transcript_data,
            scenario=scenario,
        )

        # Record result
        attempt = service.record_call_result(
            attempt.id,
            scenario_index,
            payload.training_session_id,
            score,
            objectives_met,
            module_scores,
        )

        return CallCompleteResponse(
            scenario_index=scenario_index,
            score=score,
            objectives_met=objectives_met,
            module_scores=module_scores,
            calls_completed=attempt.calls_completed,
            total_calls=len(config.call_scenarios),
        )

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Placement call completion failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/complete", response_model=PlacementCompleteResponse)
def complete_placement(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Finalize placement: calculate module scores and determine skips."""
    try:
        enrollment_id = _resolve_enrollment(user, db)
        service = _get_service(db)
        attempt = service.get_attempt(enrollment_id)
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")

        org_id, course_id = _resolve_org_and_course(user, db)
        config = service.get_config(course_id, org_id)
        if not config:
            raise HTTPException(status_code=400, detail="No placement config found")

        # Get all module IDs for the course
        all_module_ids = _get_all_module_ids(course_id, db)

        overall_scores, skipped = service.complete_placement(
            attempt.id, config, all_module_ids
        )

        # Create placed-out module_progress records
        _create_placed_out_records(enrollment_id, skipped, db)

        # Update enrollment
        _mark_enrollment_placement_done(enrollment_id, attempt.id, db)

        return PlacementCompleteResponse(
            overall_module_scores=overall_scores,
            skipped_module_ids=skipped,
            skipped_module_count=len(skipped),
            total_modules=len(all_module_ids),
            placement_threshold=config.placement_threshold,
        )

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/results", response_model=PlacementResultsResponse)
def get_placement_results(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get placement results for the current user."""
    try:
        enrollment_id = _resolve_enrollment(user, db)
        service = _get_service(db)
        attempt = service.get_attempt(enrollment_id)
        if not attempt:
            raise HTTPException(status_code=404, detail="No placement attempt found")

        org_id, course_id = _resolve_org_and_course(user, db)
        config = service.get_config(course_id, org_id)
        modules = _load_course_modules(course_id, db)

        # Build per-module result list
        module_results = []
        for m in modules:
            mid = str(m["id"])
            score = (attempt.overall_module_scores or {}).get(mid)
            never_skippable = mid in (config.never_skip_module_ids or [])
            skipped = mid in (attempt.skipped_module_ids or [])
            module_results.append(
                {
                    "module_id": mid,
                    "title": m["title"],
                    "score": score,
                    "threshold": config.placement_threshold if config else 0.8,
                    "skipped": skipped,
                    "never_skippable": never_skippable,
                }
            )

        return PlacementResultsResponse(
            attempt=_serialize_attempt(attempt),
            modules=module_results,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ------------------------------------------------------------------ #
#  ADMIN ENDPOINTS
# ------------------------------------------------------------------ #


@router.get("/admin/results", response_model=AdminPlacementResultsResponse)
def get_admin_placement_results(
    db: Session = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Get all placement results for the organization (admin only)."""
    try:
        _require_admin(user, db)
        org_id, course_id = _resolve_org_and_course(user, db)
        service = _get_service(db)

        attempts = service.get_all_attempts_for_org(org_id)
        all_module_ids = _get_all_module_ids(course_id, db)

        from app.models.profiles import Profile

        results = []
        for attempt in attempts:
            profile = (
                db.query(Profile).filter(Profile.id == attempt.user_id).first()
            )
            results.append(
                {
                    "user_id": str(attempt.user_id),
                    "user_name": profile.full_name if profile else "Unknown",
                    "user_email": profile.email if profile else "",
                    "attempt_id": str(attempt.id),
                    "status": attempt.status,
                    "quiz_score": attempt.quiz_score,
                    "calls_completed": attempt.calls_completed,
                    "skipped_count": len(attempt.skipped_module_ids or []),
                    "total_modules": len(all_module_ids),
                    "completed_at": (
                        attempt.completed_at.isoformat()
                        if attempt.completed_at
                        else None
                    ),
                }
            )

        return AdminPlacementResultsResponse(
            results=results, total_count=len(results)
        )
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ------------------------------------------------------------------ #
#  HELPER FUNCTIONS
# ------------------------------------------------------------------ #


def _require_admin(user: dict, db: Session):
    """Verify user is owner or admin."""
    from app.models.profiles import Profile

    profile = db.query(Profile).filter(Profile.id == UUID(user["sub"])).first()
    if not profile or profile.role not in ("owner", "admin"):
        raise PermissionError("Only owners and admins can manage placement config")


def _resolve_org_and_course(user: dict, db: Session):
    """
    Get the user's organization_id and the active course_id for that org.
    Returns (org_id: UUID, course_id: UUID).
    """
    from app.models.profiles import Profile

    profile = db.query(Profile).filter(Profile.id == UUID(user["sub"])).first()
    if not profile or not profile.organization_id:
        raise ValueError("User has no organization")

    # Get the org's active course (Plan 4 defines this; for now, get the first course)
    # This will be refined when Plan 4 is built
    org_id = profile.organization_id

    # Placeholder: get first course for the org
    # Plan 4 will define hatch_courses with an organization_id column
    from sqlalchemy import text

    result = db.execute(
        text(
            "SELECT id FROM hatch_courses WHERE organization_id = :org_id LIMIT 1"
        ),
        {"org_id": str(org_id)},
    ).first()
    if not result:
        raise ValueError("No course found for organization")

    return org_id, UUID(str(result[0]))


def _resolve_enrollment(user: dict, db: Session) -> UUID:
    """Get the user's active enrollment ID."""
    from sqlalchemy import text

    user_id = user["sub"]
    result = db.execute(
        text(
            "SELECT id FROM hatch_enrollments WHERE user_id = :uid "
            "AND status = 'active' LIMIT 1"
        ),
        {"uid": user_id},
    ).first()
    if not result:
        raise ValueError("No active enrollment found")
    return UUID(str(result[0]))


def _load_course_modules(course_id: UUID, db: Session) -> list:
    """Load all modules for a course as a list of dicts."""
    from sqlalchemy import text

    rows = db.execute(
        text(
            "SELECT id, title, description FROM hatch_modules "
            "WHERE course_id = :cid ORDER BY sort_order"
        ),
        {"cid": str(course_id)},
    ).fetchall()
    return [
        {"id": str(r[0]), "title": r[1], "description": r[2] or ""}
        for r in rows
    ]


def _load_company_dna(org_id: UUID, db: Session) -> dict:
    """Load Company DNA as a dict."""
    from sqlalchemy import text

    row = db.execute(
        text(
            "SELECT company_name, industry, icp_description, prospect_roles, "
            "sales_methodology FROM company_dna WHERE organization_id = :oid"
        ),
        {"oid": str(org_id)},
    ).first()
    if not row:
        return {}
    return {
        "company_name": row[0],
        "industry": row[1],
        "icp_description": row[2],
        "prospect_roles": row[3] or [],
        "sales_methodology": row[4],
    }


def _load_product_context(org_id: UUID, db: Session) -> dict:
    """Load product context from hatch_config."""
    from sqlalchemy import text

    row = db.execute(
        text(
            "SELECT product_description, core_value_proposition, common_objections "
            "FROM hatch_config WHERE organization_id = :oid"
        ),
        {"oid": str(org_id)},
    ).first()
    if not row:
        return {}
    return {
        "product_description": row[0],
        "core_value_proposition": row[1],
        "common_objections": row[2] or [],
    }


def _load_sales_outcomes(org_id: UUID, db: Session) -> list:
    """Load sales outcomes from hatch_config."""
    from sqlalchemy import text

    row = db.execute(
        text("SELECT sales_outcomes FROM hatch_config WHERE organization_id = :oid"),
        {"oid": str(org_id)},
    ).first()
    return row[0] if row and row[0] else []


def _get_all_module_ids(course_id: UUID, db: Session) -> list:
    """Get all module IDs for a course."""
    from sqlalchemy import text

    rows = db.execute(
        text(
            "SELECT id FROM hatch_modules WHERE course_id = :cid ORDER BY sort_order"
        ),
        {"cid": str(course_id)},
    ).fetchall()
    return [str(r[0]) for r in rows]


def _get_or_create_placement_persona(
    db: Session, org_id: UUID, scenario: dict, scenario_index: int
):
    """
    Get or create a Persona record for a placement call scenario.
    Reuses existing persona if one exists for this org + scenario index.
    """
    from app.models.personas import Persona
    from sqlalchemy import text
    import uuid

    # Check for existing placement persona
    existing = (
        db.query(Persona)
        .filter(
            Persona.name == f"Placement: {scenario['persona_config']['name']}",
        )
        .first()
    )
    if existing:
        return existing

    persona_cfg = scenario["persona_config"]
    persona = Persona(
        id=uuid.uuid4(),
        name=f"Placement: {persona_cfg['name']}",
        role=persona_cfg.get("role", "Prospect"),
        company=persona_cfg.get("company", ""),
        disc_type="D",  # Default; not used for placement scoring
        system_prompt=persona_cfg.get("system_prompt", ""),
        background=persona_cfg.get("personality", ""),
        tone="professional",
        objection_patterns=[],
    )
    db.add(persona)
    db.commit()
    db.refresh(persona)
    return persona


def _create_placed_out_records(
    enrollment_id: UUID, skipped_module_ids: list, db: Session
):
    """Create hatch_module_progress records with placed_out=True for skipped modules."""
    from sqlalchemy import text
    import uuid

    for mid in skipped_module_ids:
        # Check if record already exists
        existing = db.execute(
            text(
                "SELECT id FROM hatch_module_progress "
                "WHERE enrollment_id = :eid AND module_id = :mid"
            ),
            {"eid": str(enrollment_id), "mid": mid},
        ).first()

        if existing:
            db.execute(
                text(
                    "UPDATE hatch_module_progress SET placed_out = true, "
                    "status = 'completed' WHERE id = :id"
                ),
                {"id": str(existing[0])},
            )
        else:
            db.execute(
                text(
                    "INSERT INTO hatch_module_progress "
                    "(id, enrollment_id, module_id, status, placed_out) "
                    "VALUES (:id, :eid, :mid, 'completed', true)"
                ),
                {
                    "id": str(uuid.uuid4()),
                    "eid": str(enrollment_id),
                    "mid": mid,
                },
            )
    db.commit()


def _mark_enrollment_placement_done(
    enrollment_id: UUID, attempt_id: UUID, db: Session
):
    """Mark the enrollment as having completed placement."""
    from sqlalchemy import text

    db.execute(
        text(
            "UPDATE hatch_enrollments SET placement_completed = true, "
            "placement_attempt_id = :aid WHERE id = :eid"
        ),
        {"aid": str(attempt_id), "eid": str(enrollment_id)},
    )
    db.commit()


def _serialize_config(config) -> dict:
    return {
        "id": str(config.id),
        "course_id": str(config.course_id),
        "organization_id": str(config.organization_id),
        "enabled": config.enabled,
        "placement_threshold": config.placement_threshold,
        "quiz_questions": config.quiz_questions,
        "call_scenarios": config.call_scenarios,
        "never_skip_module_ids": config.never_skip_module_ids or [],
        "created_at": config.created_at.isoformat() if config.created_at else "",
        "updated_at": config.updated_at.isoformat() if config.updated_at else "",
    }


def _serialize_attempt(attempt) -> dict:
    return {
        "id": str(attempt.id),
        "enrollment_id": str(attempt.enrollment_id),
        "user_id": str(attempt.user_id),
        "status": attempt.status,
        "quiz_submitted": attempt.quiz_submitted,
        "quiz_score": attempt.quiz_score,
        "quiz_module_scores": attempt.quiz_module_scores,
        "calls_completed": attempt.calls_completed,
        "call_results": attempt.call_results,
        "overall_module_scores": attempt.overall_module_scores,
        "skipped_module_ids": attempt.skipped_module_ids or [],
        "started_at": attempt.started_at.isoformat() if attempt.started_at else "",
        "completed_at": (
            attempt.completed_at.isoformat() if attempt.completed_at else None
        ),
    }
```

### 3.7 Feature Init and Route Registration

**File:** `backend/app/features/hatch_placement/__init__.py`

```python
"""
Hatch Placement Feature - Advanced placement assessment for Hatch onboarding
"""
```

**File to modify:** `backend/main.py`

Add after the existing router registrations:

```python
from app.features.hatch_placement import routes as hatch_placement_routes

app.include_router(
    hatch_placement_routes.router,
    prefix="/api/hatch/placement",
    tags=["Hatch Placement"],
)
```

### 3.8 Complete Endpoint Summary

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/hatch/placement/config` | Any | Get placement config for the org's course |
| `POST` | `/api/hatch/placement/config` | Admin | Create/update placement config |
| `POST` | `/api/hatch/placement/config/generate` | Admin | AI generates quiz questions and call scenarios |
| `POST` | `/api/hatch/placement/config/never-skip` | Admin | Set never-skippable modules |
| `GET` | `/api/hatch/placement/attempt` | Rep | Get current placement attempt |
| `POST` | `/api/hatch/placement/start` | Rep | Start a placement attempt |
| `POST` | `/api/hatch/placement/quiz/submit` | Rep | Submit quiz answers, get scores |
| `POST` | `/api/hatch/placement/call/{scenario_index}/start` | Rep | Start a placement call |
| `POST` | `/api/hatch/placement/call/{scenario_index}/complete` | Rep | Record call result |
| `POST` | `/api/hatch/placement/complete` | Rep | Finalize placement, determine skips |
| `GET` | `/api/hatch/placement/results` | Rep | Get placement results |
| `GET` | `/api/hatch/placement/admin/results` | Admin | Get all placement results for org |

---

## 4. AI Integration

### 4.1 Quiz Generation (GPT-4o-mini)

**Input:** Course modules (titles, descriptions, content summaries) + Company DNA (industry, ICP, methodology) + Product context (description, value prop, objections).

**Output:** 15 multiple-choice questions, each tagged with `module_ids` and `competency`.

**Pattern:** Same as `backend/app/ai/persona_generator.py` -- uses `httpx.AsyncClient` to call OpenAI with `response_format: {"type": "json_object"}`.

**Quality controls:**
- Questions are distributed across all modules (at least 1 per module).
- Questions test practical sales knowledge, not trivia.
- Questions reference the company's actual industry and product.

### 4.2 Call Scenario Generation (GPT-4o-mini)

**Input:** Same as quiz generation, plus `sales_outcomes` from `hatch_config`.

**Output:** Exactly 3 call scenarios with detailed persona configs, objectives, and module mappings.

**Scenario distribution:**
- Scenario 0: Discovery / needs analysis
- Scenario 1: Objection handling
- Scenario 2: Closing / value articulation

Each scenario includes a full `system_prompt` for the AI buyer persona, ensuring realistic roleplay during the placement call.

### 4.3 Call Scoring (GPT-4o-mini)

**Input:** Call transcript + scenario objectives + competency type.

**Output:** Overall score (0.0-1.0), per-objective pass/fail, per-module score.

**Scoring rubric:**
- 0.0-0.3: Poor -- did not demonstrate the competency
- 0.3-0.6: Developing -- showed some skill but significant gaps
- 0.6-0.8: Competent -- solid performance with minor areas to improve
- 0.8-1.0: Expert -- demonstrated mastery

Uses lower temperature (0.3) for scoring consistency.

### 4.4 Module Score Calculation

Combined score per module = `(quiz_score * 0.4) + (call_score * 0.6)`

Where:
- `quiz_score` for a module = (correct answers tagged to that module) / (total questions tagged to that module)
- `call_score` for a module = average of all call competency scores that map to that module

If only quiz or only calls assess a given module, the available score is used at 100% weight.

---

## 5. Frontend Pages & Components

### 5.1 Pages

All placement pages live under `frontend/src/app/hatch/placement/`:

```
frontend/src/app/hatch/placement/
    page.tsx                          # Landing page: take assessment or skip
    quiz/
        page.tsx                      # Written quiz page
    call/
        [scenarioIndex]/
            page.tsx                  # Placement call page (reuses voice UI)
    results/
        page.tsx                      # Results page
```

### 5.2 Page Details

#### `/hatch/placement` -- Placement Landing Page

**File:** `frontend/src/app/hatch/placement/page.tsx`

Displays two choices:
- Card 1: "Take the Placement Assessment" -- description of what it involves (quiz + 3 calls, ~25 minutes), CTA button starts placement.
- Card 2: "Start from the Beginning" -- description saying the full course covers everything, CTA button skips placement and goes to `/hatch/course`.

Uses `PlacementLanding` component. Checks if placement is enabled (via config endpoint). If placement is disabled, auto-redirects to `/hatch/course`.

If the user already has a placement attempt in progress, shows a "Resume Assessment" card instead.

#### `/hatch/placement/quiz` -- Quiz Page

**File:** `frontend/src/app/hatch/placement/quiz/page.tsx`

Full-screen quiz experience:
- Progress bar at top showing question X of Y.
- One question at a time with 4 option buttons.
- "Next" button advances to the next question.
- "Previous" button goes back (answers are saved in store).
- Final question shows "Submit Quiz" button.
- On submit, calls `POST /api/hatch/placement/quiz/submit`.
- Shows brief score summary, then auto-advances to call 1 setup.

Uses `PlacementQuiz` component. Max 500 lines -- quiz logic in the store.

#### `/hatch/placement/call/[scenarioIndex]` -- Call Page

**File:** `frontend/src/app/hatch/placement/call/[scenarioIndex]/page.tsx`

Two-phase page:

**Phase 1: Briefing** -- Shows scenario title, description, objectives as a checklist, persona preview (name, role, company), and a "Start Call" button. Uses `PlacementCallSetup` component.

**Phase 2: Live Call** -- Reuses the existing voice training UI pattern from `frontend/src/app/training/[sessionId]/page.tsx`. Shows:
- AI speaking/thinking indicators
- Waveform visualization
- End call button
- Timer counting up

After call ends, calls `POST /api/hatch/placement/call/{scenarioIndex}/complete` to score, then shows a brief result card before advancing to the next call or results page.

Uses `PlacementCallUI` component (wraps existing voice session logic).

#### `/hatch/placement/results` -- Results Page

**File:** `frontend/src/app/hatch/placement/results/page.tsx`

Shows placement outcomes:
- Summary card: "You placed out of X modules" with a visual indicator.
- Module list: each module shows its score, the threshold, and whether it was skipped (green check) or required (arrow icon). Never-skippable modules show a lock icon.
- "Begin Course" CTA button navigates to `/hatch/course`.

Uses `PlacementResults` component.

### 5.3 Feature Components

All placement components live in `frontend/src/features/hatch-placement/components/`:

```
frontend/src/features/hatch-placement/
    components/
        PlacementLanding.tsx          # Choice screen (take assessment vs skip)
        PlacementQuiz.tsx             # Quiz UI (questions, options, progress)
        PlacementCallSetup.tsx        # Call briefing before starting
        PlacementCallUI.tsx           # Voice call UI (wraps voice session)
        PlacementResults.tsx          # Results visualization
        PlacementProgress.tsx         # Step progress (Quiz -> Call 1 -> Call 2 -> Call 3)
        ModuleSkipBadge.tsx           # Badge for placed-out modules
        index.ts                      # Barrel export
    api/
        index.ts                      # API client functions
    index.ts                          # Feature barrel export
```

Admin components (added to the existing `hatch-admin` feature):

```
frontend/src/features/hatch-admin/components/
    PlacementConfigForm.tsx           # Admin config (toggle, threshold, never-skip)
    PlacementResultsTable.tsx         # Admin view of all reps' placement results
```

#### PlacementLanding.tsx

```tsx
interface PlacementLandingProps {
  placementEnabled: boolean;
  hasExistingAttempt: boolean;
  attemptStatus: 'in_progress' | 'completed' | null;
  onStartPlacement: () => void;
  onSkipPlacement: () => void;
  onResumePlacement: () => void;
}

// Two large cards side by side:
// Left: "Take Placement Assessment" with icon, description, time estimate
// Right: "Start from the Beginning" with icon, description
// If hasExistingAttempt && status is in_progress: show "Resume" card instead
// Uses Framer Motion for card entrance animations
```

#### PlacementQuiz.tsx

```tsx
interface PlacementQuizProps {
  questions: QuizQuestion[];
  onSubmit: (answers: QuizAnswer[]) => Promise<void>;
}

// Single-question view with:
// - Progress bar (question X / total)
// - Question text
// - 4 radio-button options styled as cards
// - Previous / Next navigation
// - Submit button on final question
// - Loading state during submission
// - Stores answers in local state, syncs to Zustand store
// Max 500 lines. Quiz navigation logic is straightforward.
```

#### PlacementCallSetup.tsx

```tsx
interface PlacementCallSetupProps {
  scenario: CallScenario;
  scenarioIndex: number;
  onStartCall: () => void;
}

// Briefing card showing:
// - Scenario title and description
// - Persona avatar placeholder + name, role, company
// - Objectives checklist (items the rep should try to accomplish)
// - Estimated duration (e.g., "~5 minutes")
// - "Start Call" button with microphone icon
// - Tips: "Speak naturally. The AI will respond like a real prospect."
```

#### PlacementCallUI.tsx

```tsx
interface PlacementCallUIProps {
  sessionId: string;
  scenario: CallScenario;
  scenarioIndex: number;
  onCallComplete: (sessionId: string) => void;
}

// Reuses the same WebSocket voice session pattern as the training page:
// - Connects via useVoiceSessionStore
// - Shows AI state indicators (thinking/speaking)
// - Shows call timer
// - "End Call" button
// - On end: triggers scoring via parent callback
// This component wraps the existing voice infrastructure.
// It does NOT duplicate the WebSocket logic; it imports useVoiceSessionStore.
```

#### PlacementResults.tsx

```tsx
interface PlacementResultsProps {
  overallModuleScores: Record<string, number>;
  skippedModuleIds: string[];
  modules: Array<{
    module_id: string;
    title: string;
    score: number | null;
    threshold: number;
    skipped: boolean;
    never_skippable: boolean;
  }>;
  quizScore: number | null;
  callsCompleted: number;
}

// Summary header: "You placed out of X of Y modules"
// Visual progress bar showing placement coverage
// Module list:
//   - Each module row shows: title, score bar, threshold marker, status badge
//   - Skipped modules: green check + "Placed Out" badge
//   - Required modules: blue arrow + "Required" label
//   - Never-skippable: lock icon + "Always Required" label
// "Begin Course" CTA button at the bottom
```

#### PlacementProgress.tsx

```tsx
interface PlacementProgressProps {
  currentStep: 'quiz' | 'call_1' | 'call_2' | 'call_3' | 'results';
  quizCompleted: boolean;
  callsCompleted: number;
}

// Horizontal stepper showing 5 steps:
// [Quiz] -> [Call 1] -> [Call 2] -> [Call 3] -> [Results]
// Completed steps: green circle with check
// Current step: pulsing blue circle
// Upcoming steps: gray circle
// Animated transitions between steps using Framer Motion
```

#### ModuleSkipBadge.tsx

```tsx
interface ModuleSkipBadgeProps {
  variant: 'placed_out' | 'required' | 'never_skippable';
}

// Small badge component:
// - placed_out: green bg, check icon, "Placed Out" text
// - required: blue bg, arrow icon, "Required" text
// - never_skippable: gray bg, lock icon, "Always Required" text
// Used in course overview (Plan 5) and placement results
```

#### PlacementConfigForm.tsx (Admin)

```tsx
interface PlacementConfigFormProps {
  config: PlacementConfig;
  modules: Module[];
  onSave: (updates: Partial<PlacementConfig>) => Promise<void>;
  onGenerate: () => Promise<void>;
}

// Admin form with sections:
// 1. Enable/Disable toggle
// 2. Placement threshold slider (0% - 100%, default 80%)
// 3. Never-skip modules: checkbox list of all course modules
// 4. Generated content status:
//    - If not generated: "Generate Assessment Content" button
//    - If generated: show quiz question count + call scenario titles
//    - "Regenerate" button to create new content
// 5. Save button
```

#### PlacementResultsTable.tsx (Admin)

```tsx
interface PlacementResultsTableProps {
  results: AdminPlacementResult[];
}

// Data table showing:
// Columns: Rep Name | Email | Status | Quiz Score | Calls | Modules Skipped | Date
// Sortable by each column
// Click row to expand and see detailed per-module scores
// Uses the existing table patterns from the codebase
```

---

## 6. Frontend Store

**File:** `frontend/src/store/hatchPlacementStore.ts`

```typescript
/**
 * Hatch Placement Store
 *
 * Manages placement assessment state: config, attempt lifecycle,
 * quiz answers, call progress, and results.
 *
 * Follows the same Zustand pattern as voiceSessionStore.ts and
 * onboardingStore.ts.
 */

import { create } from 'zustand';
import {
  type PlacementConfig,
  type PlacementAttempt,
  type QuizQuestion,
  type CallScenario,
  type PlacementResults,
  type QuizSubmitResult,
  type CallCompleteResult,
  type PlacementCompleteResult,
  getPlacementConfig,
  getPlacementAttempt,
  startPlacement,
  submitQuiz,
  startPlacementCall,
  completePlacementCall,
  completePlacement,
  getPlacementResults,
} from '@/features/hatch-placement/api';

interface HatchPlacementState {
  // Config
  config: PlacementConfig | null;
  configLoading: boolean;

  // Attempt
  attempt: PlacementAttempt | null;
  attemptLoading: boolean;

  // Quiz state (client-side tracking)
  currentQuestionIndex: number;
  quizAnswers: Record<number, number>; // questionIndex -> selectedOptionIndex
  quizSubmitted: boolean;
  quizResult: QuizSubmitResult | null;

  // Call state
  currentCallScenarioIndex: number;
  callResults: CallCompleteResult[];

  // Results
  placementResults: PlacementResults | null;

  // Overall
  currentStep: 'landing' | 'quiz' | 'call_1' | 'call_2' | 'call_3' | 'results';
  error: string | null;
  loading: boolean;

  // Actions
  fetchConfig: () => Promise<void>;
  fetchAttempt: () => Promise<void>;
  startPlacement: () => Promise<boolean>;

  // Quiz actions
  setQuizAnswer: (questionIndex: number, selectedIndex: number) => void;
  nextQuestion: () => void;
  previousQuestion: () => void;
  submitQuiz: () => Promise<boolean>;

  // Call actions
  startCall: (scenarioIndex: number) => Promise<string | null>;
  completeCall: (scenarioIndex: number, sessionId: string) => Promise<boolean>;

  // Finalization
  completePlacement: () => Promise<boolean>;
  fetchResults: () => Promise<void>;

  // Navigation
  setStep: (step: HatchPlacementState['currentStep']) => void;
  clearError: () => void;
  reset: () => void;
}

export const useHatchPlacementStore = create<HatchPlacementState>((set, get) => ({
  // Initial state
  config: null,
  configLoading: false,
  attempt: null,
  attemptLoading: false,
  currentQuestionIndex: 0,
  quizAnswers: {},
  quizSubmitted: false,
  quizResult: null,
  currentCallScenarioIndex: 0,
  callResults: [],
  placementResults: null,
  currentStep: 'landing',
  error: null,
  loading: false,

  // --- Config ---
  fetchConfig: async () => {
    set({ configLoading: true, error: null });
    try {
      const result = await getPlacementConfig();
      if (result.error) {
        set({ error: result.error, configLoading: false });
        return;
      }
      set({ config: result.data, configLoading: false });
    } catch {
      set({ error: 'Failed to load placement config', configLoading: false });
    }
  },

  // --- Attempt ---
  fetchAttempt: async () => {
    set({ attemptLoading: true });
    try {
      const result = await getPlacementAttempt();
      if (result.status === 404) {
        set({ attempt: null, attemptLoading: false });
        return;
      }
      if (result.data) {
        set({ attempt: result.data, attemptLoading: false });
      }
    } catch {
      set({ attemptLoading: false });
    }
  },

  startPlacement: async () => {
    set({ loading: true, error: null });
    try {
      const result = await startPlacement();
      if (result.error) {
        set({ error: result.error, loading: false });
        return false;
      }
      set({
        attempt: result.data,
        currentStep: 'quiz',
        loading: false,
      });
      return true;
    } catch {
      set({ error: 'Failed to start placement', loading: false });
      return false;
    }
  },

  // --- Quiz ---
  setQuizAnswer: (questionIndex, selectedIndex) => {
    set((state) => ({
      quizAnswers: { ...state.quizAnswers, [questionIndex]: selectedIndex },
    }));
  },

  nextQuestion: () => {
    const { currentQuestionIndex, config } = get();
    const totalQuestions = config?.quiz_questions?.length || 0;
    if (currentQuestionIndex < totalQuestions - 1) {
      set({ currentQuestionIndex: currentQuestionIndex + 1 });
    }
  },

  previousQuestion: () => {
    const { currentQuestionIndex } = get();
    if (currentQuestionIndex > 0) {
      set({ currentQuestionIndex: currentQuestionIndex - 1 });
    }
  },

  submitQuiz: async () => {
    const { quizAnswers } = get();
    set({ loading: true, error: null });
    try {
      const answers = Object.entries(quizAnswers).map(([idx, selected]) => ({
        question_index: parseInt(idx),
        selected,
      }));
      const result = await submitQuiz(answers);
      if (result.error) {
        set({ error: result.error, loading: false });
        return false;
      }
      set({
        quizSubmitted: true,
        quizResult: result.data,
        currentStep: 'call_1',
        currentCallScenarioIndex: 0,
        loading: false,
      });
      return true;
    } catch {
      set({ error: 'Failed to submit quiz', loading: false });
      return false;
    }
  },

  // --- Calls ---
  startCall: async (scenarioIndex) => {
    set({ loading: true, error: null });
    try {
      const result = await startPlacementCall(scenarioIndex);
      if (result.error) {
        set({ error: result.error, loading: false });
        return null;
      }
      set({ loading: false });
      return result.data?.training_session_id || null;
    } catch {
      set({ error: 'Failed to start call', loading: false });
      return null;
    }
  },

  completeCall: async (scenarioIndex, sessionId) => {
    set({ loading: true, error: null });
    try {
      const result = await completePlacementCall(scenarioIndex, sessionId);
      if (result.error) {
        set({ error: result.error, loading: false });
        return false;
      }

      const callResult = result.data!;
      const callResults = [...get().callResults, callResult];

      // Determine next step
      let nextStep: HatchPlacementState['currentStep'];
      if (scenarioIndex === 0) nextStep = 'call_2';
      else if (scenarioIndex === 1) nextStep = 'call_3';
      else nextStep = 'results';

      set({
        callResults,
        currentCallScenarioIndex: scenarioIndex + 1,
        currentStep: nextStep,
        loading: false,
      });
      return true;
    } catch {
      set({ error: 'Failed to complete call', loading: false });
      return false;
    }
  },

  // --- Finalization ---
  completePlacement: async () => {
    set({ loading: true, error: null });
    try {
      const result = await completePlacement();
      if (result.error) {
        set({ error: result.error, loading: false });
        return false;
      }
      set({ currentStep: 'results', loading: false });
      // Fetch full results
      get().fetchResults();
      return true;
    } catch {
      set({ error: 'Failed to complete placement', loading: false });
      return false;
    }
  },

  fetchResults: async () => {
    set({ loading: true });
    try {
      const result = await getPlacementResults();
      if (result.data) {
        set({ placementResults: result.data, loading: false });
      }
    } catch {
      set({ loading: false });
    }
  },

  // --- Navigation ---
  setStep: (step) => set({ currentStep: step }),
  clearError: () => set({ error: null }),
  reset: () =>
    set({
      attempt: null,
      currentQuestionIndex: 0,
      quizAnswers: {},
      quizSubmitted: false,
      quizResult: null,
      currentCallScenarioIndex: 0,
      callResults: [],
      placementResults: null,
      currentStep: 'landing',
      error: null,
      loading: false,
    }),
}));
```

### 6.1 Feature API Client

**File:** `frontend/src/features/hatch-placement/api/index.ts`

```typescript
/**
 * Hatch Placement API Client
 *
 * Uses the authFetch pattern from frontend/src/lib/api/authFetch.ts
 */

import { api } from '@/lib/api/authFetch';

// --- Types ---

export interface PlacementConfig {
  id: string;
  course_id: string;
  organization_id: string;
  enabled: boolean;
  placement_threshold: number;
  quiz_questions: QuizQuestion[] | null;
  call_scenarios: CallScenario[] | null;
  never_skip_module_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correct_index: number;
  module_ids: string[];
  competency: string;
}

export interface CallScenario {
  title: string;
  description: string;
  persona_config: {
    name: string;
    role: string;
    company: string;
    personality: string;
    system_prompt: string;
  };
  objectives: string[];
  module_ids: string[];
  competency: string;
  duration_seconds: number;
}

export interface PlacementAttempt {
  id: string;
  enrollment_id: string;
  user_id: string;
  status: 'in_progress' | 'completed';
  quiz_submitted: boolean;
  quiz_score: number | null;
  quiz_module_scores: Record<string, number> | null;
  calls_completed: number;
  call_results: CallResult[] | null;
  overall_module_scores: Record<string, number> | null;
  skipped_module_ids: string[];
  started_at: string;
  completed_at: string | null;
}

export interface CallResult {
  scenario_index: number;
  training_session_id: string;
  score: number;
  objectives_met: Record<string, boolean>;
  module_scores: Record<string, number>;
}

export interface QuizSubmitResult {
  quiz_score: number;
  quiz_module_scores: Record<string, number>;
  total_correct: number;
  total_questions: number;
}

export interface CallCompleteResult {
  scenario_index: number;
  score: number;
  objectives_met: Record<string, boolean>;
  module_scores: Record<string, number>;
  calls_completed: number;
  total_calls: number;
}

export interface PlacementCompleteResult {
  overall_module_scores: Record<string, number>;
  skipped_module_ids: string[];
  skipped_module_count: number;
  total_modules: number;
  placement_threshold: number;
}

export interface PlacementResults {
  attempt: PlacementAttempt;
  modules: Array<{
    module_id: string;
    title: string;
    score: number | null;
    threshold: number;
    skipped: boolean;
    never_skippable: boolean;
  }>;
}

export interface AdminPlacementResult {
  user_id: string;
  user_name: string;
  user_email: string;
  attempt_id: string;
  status: string;
  quiz_score: number | null;
  calls_completed: number;
  skipped_count: number;
  total_modules: number;
  completed_at: string | null;
}

// --- API Functions ---

export function getPlacementConfig() {
  return api.get<PlacementConfig>('/api/hatch/placement/config');
}

export function updatePlacementConfig(data: Partial<PlacementConfig>) {
  return api.post<PlacementConfig>('/api/hatch/placement/config', data);
}

export function generatePlacementContent() {
  return api.post<PlacementConfig>('/api/hatch/placement/config/generate');
}

export function setNeverSkipModules(moduleIds: string[]) {
  return api.post<PlacementConfig>('/api/hatch/placement/config/never-skip', {
    module_ids: moduleIds,
  });
}

export function getPlacementAttempt() {
  return api.get<PlacementAttempt>('/api/hatch/placement/attempt');
}

export function startPlacement() {
  return api.post<PlacementAttempt>('/api/hatch/placement/start');
}

export function submitQuiz(answers: Array<{ question_index: number; selected: number }>) {
  return api.post<QuizSubmitResult>('/api/hatch/placement/quiz/submit', {
    answers,
  });
}

export function startPlacementCall(scenarioIndex: number) {
  return api.post<{ training_session_id: string; scenario: CallScenario; websocket_url: string }>(
    `/api/hatch/placement/call/${scenarioIndex}/start`
  );
}

export function completePlacementCall(scenarioIndex: number, trainingSessionId: string) {
  return api.post<CallCompleteResult>(
    `/api/hatch/placement/call/${scenarioIndex}/complete`,
    { training_session_id: trainingSessionId }
  );
}

export function completePlacement() {
  return api.post<PlacementCompleteResult>('/api/hatch/placement/complete');
}

export function getPlacementResults() {
  return api.get<PlacementResults>('/api/hatch/placement/results');
}

export function getAdminPlacementResults() {
  return api.get<{ results: AdminPlacementResult[]; total_count: number }>(
    '/api/hatch/placement/admin/results'
  );
}
```

---

## 7. Placement Flow Integration

### 7.1 Entry Point: After Enrollment, Before Course

When a rep is enrolled in a Hatch course (Plan 5), the system checks:

1. Is placement enabled for this course? (`hatch_placement_config.enabled`)
2. Has the rep already completed placement? (`hatch_enrollments.placement_completed`)

**Decision logic (in the course entry page or layout):**

```
if (enrollment.placement_completed):
    -> Go to /hatch/course (normal learning flow)
else if (placementConfig.enabled):
    -> Redirect to /hatch/placement (landing page)
else:
    -> Go to /hatch/course (placement not available)
```

### 7.2 After Placement: Creating Placed-Out Records

When `POST /api/hatch/placement/complete` is called:

1. The service calculates `overall_module_scores` and `skipped_module_ids`.
2. For each skipped module, a `hatch_module_progress` record is created (or updated) with:
   - `status = 'completed'`
   - `placed_out = true`
3. The enrollment is updated:
   - `placement_completed = true`
   - `placement_attempt_id = <attempt_id>`

### 7.3 Course Overview Integration

The course overview page (Plan 5) must handle placed-out modules:

- Placed-out modules appear in the module list but are grayed out.
- They show the `ModuleSkipBadge` with variant `placed_out`.
- They are not clickable (or clicking shows a "You placed out of this module" message).
- The progress bar counts placed-out modules as complete.

### 7.4 Graduation Logic Integration

The graduation check (Plan 5) must account for placement:

```python
# Pseudo-code for graduation check
all_progress = get_module_progress(enrollment_id)
required_modules = get_required_modules(course_id)

for module in required_modules:
    progress = all_progress.get(module.id)
    if not progress:
        return False  # Not started
    if progress.placed_out:
        continue  # Counts as complete
    if progress.status != 'completed':
        return False  # Not finished

return True  # All required modules complete (including placed-out)
```

---

## 8. Flow Diagrams

### 8.1 Placement Decision Flow

```
Rep enrolls in Hatch course
        |
        v
  Is placement enabled?
    |           |
   YES          NO
    |           |
    v           v
  Has rep completed    Go directly to
  placement already?   /hatch/course
    |           |
   YES          NO
    |           |
    v           v
  Go to         Show /hatch/placement
  /hatch/course (landing page)
                  |
                  v
         +------------------+
         |  Choose:         |
         |  [Take Assessment]  [Start from Beginning]
         +------------------+
               |                    |
               v                    v
         Start placement       Go to /hatch/course
         attempt               (no placement)
```

### 8.2 Quiz Flow

```
/hatch/placement/quiz
        |
        v
  Load quiz questions from config
        |
        v
  Display question 1 of N
        |
        v
  +-----------------------------+
  | Question text               |
  | [A] Option 1                |
  | [B] Option 2  <-- selected  |
  | [C] Option 3                |
  | [D] Option 4                |
  |                             |
  | [Previous]  [Next]          |
  +-----------------------------+
        |
        v
  User answers all N questions
  (answers stored in Zustand store)
        |
        v
  [Submit Quiz]
        |
        v
  POST /api/hatch/placement/quiz/submit
  Body: { answers: [{ question_index, selected }] }
        |
        v
  Response: { quiz_score, quiz_module_scores, total_correct, total_questions }
        |
        v
  Brief score display
        |
        v
  Auto-advance to Call 1 setup
```

### 8.3 Call Flow

```
/hatch/placement/call/0  (scenario_index = 0)
        |
        v
  PHASE 1: BRIEFING
  +------------------------------------------+
  | Call 1: Discovery Call                    |
  | "You'll speak with Sarah Chen, VP Ops    |
  |  at TechCorp..."                         |
  |                                          |
  | Objectives:                              |
  | [ ] Identify primary pain point          |
  | [ ] Ask 3+ discovery questions           |
  | [ ] Qualify budget authority              |
  |                                          |
  | Duration: ~5 minutes                     |
  |                                          |
  | [Start Call]                             |
  +------------------------------------------+
        |
        v
  POST /api/hatch/placement/call/0/start
  -> Creates TrainingSession, returns session_id
        |
        v
  PHASE 2: LIVE CALL
  +------------------------------------------+
  | WebSocket connects to /api/training/     |
  | voice/{session_id}                       |
  |                                          |
  | [AI Speaking indicator]                  |
  | [Waveform visualization]                 |
  | Timer: 3:42                              |
  |                                          |
  | [End Call]                               |
  +------------------------------------------+
        |
        v
  User clicks [End Call] or call times out
        |
        v
  POST /api/hatch/placement/call/0/complete
  Body: { training_session_id }
  -> Scores transcript against objectives
  -> Returns: { score, objectives_met, module_scores }
        |
        v
  Brief result display
        |
        v
  Advance to Call 1 (scenario_index = 1)
  ... repeat for Call 2 (scenario_index = 2)
        |
        v
  After Call 3 complete -> finalize
```

### 8.4 Results Calculation Flow

```
POST /api/hatch/placement/complete
        |
        v
  Load quiz_module_scores from attempt
  Load call module_scores from attempt.call_results
        |
        v
  FOR EACH module in course:
        |
        v
  quiz_score_for_module = quiz_module_scores[module_id]
  call_score_for_module = avg(call_results[*].module_scores[module_id])
        |
        v
  IF both quiz and call scores exist:
      combined = quiz * 0.4 + call * 0.6
  ELSE IF only quiz:
      combined = quiz
  ELSE IF only call:
      combined = call
  ELSE:
      combined = 0.0  (module not assessed)
        |
        v
  IF module_id in never_skip_module_ids:
      -> REQUIRED (never skip)
  ELSE IF combined >= placement_threshold:
      -> SKIP (placed out)
  ELSE:
      -> REQUIRED (score too low)
        |
        v
  Save overall_module_scores and skipped_module_ids to attempt
  Create placed-out module_progress records
  Update enrollment.placement_completed = true
        |
        v
  Return results to frontend
```

### 8.5 Admin Config Flow

```
Admin navigates to Hatch Admin Dashboard (Plan 3)
        |
        v
  New section: "Advanced Placement" in dashboard
  or dedicated page: /hatch/admin/placement
        |
        v
  +------------------------------------------+
  | Advanced Placement Configuration         |
  |                                          |
  | [Toggle] Enable Placement Assessment     |
  |                                          |
  | Placement Threshold: [====|====] 80%     |
  |                                          |
  | Never-Skip Modules:                      |
  | [x] Module 1: Onboarding Basics         |
  | [ ] Module 2: Discovery Skills           |
  | [x] Module 3: Company Product Knowledge  |
  | [ ] Module 4: Objection Handling         |
  |                                          |
  | Assessment Content:                      |
  | Status: Not generated                    |
  | [Generate Assessment Content]            |
  |                                          |
  | [Save Configuration]                     |
  +------------------------------------------+
        |
        v
  [Generate Assessment Content] triggers:
  POST /api/hatch/placement/config/generate
  -> AI generates 15 quiz questions + 3 call scenarios
  -> Stored in hatch_placement_config
        |
        v
  Admin can view generated content summary
  Admin can view placement results for all reps
```

---

## 9. File List

### 9.1 New Files to Create

**Backend Models:**

| # | File Path | Purpose |
|---|-----------|---------|
| 1 | `backend/app/models/hatch_placement_config.py` | HatchPlacementConfig SQLAlchemy model |
| 2 | `backend/app/models/hatch_placement_attempts.py` | HatchPlacementAttempt SQLAlchemy model |

**Backend Feature Module:**

| # | File Path | Purpose |
|---|-----------|---------|
| 3 | `backend/app/features/hatch_placement/__init__.py` | Feature module init |
| 4 | `backend/app/features/hatch_placement/schemas.py` | Pydantic request/response schemas |
| 5 | `backend/app/features/hatch_placement/service.py` | Business logic service |
| 6 | `backend/app/features/hatch_placement/ai_generator.py` | AI quiz/scenario generator |
| 7 | `backend/app/features/hatch_placement/scoring.py` | Placement call scorer |
| 8 | `backend/app/features/hatch_placement/routes.py` | FastAPI route handlers |

**Frontend Pages:**

| # | File Path | Purpose |
|---|-----------|---------|
| 9 | `frontend/src/app/hatch/placement/page.tsx` | Placement landing page |
| 10 | `frontend/src/app/hatch/placement/quiz/page.tsx` | Written quiz page |
| 11 | `frontend/src/app/hatch/placement/call/[scenarioIndex]/page.tsx` | Placement call page |
| 12 | `frontend/src/app/hatch/placement/results/page.tsx` | Results page |

**Frontend Feature Components:**

| # | File Path | Purpose |
|---|-----------|---------|
| 13 | `frontend/src/features/hatch-placement/components/PlacementLanding.tsx` | Choice screen component |
| 14 | `frontend/src/features/hatch-placement/components/PlacementQuiz.tsx` | Quiz UI component |
| 15 | `frontend/src/features/hatch-placement/components/PlacementCallSetup.tsx` | Call briefing component |
| 16 | `frontend/src/features/hatch-placement/components/PlacementCallUI.tsx` | Voice call UI wrapper |
| 17 | `frontend/src/features/hatch-placement/components/PlacementResults.tsx` | Results visualization |
| 18 | `frontend/src/features/hatch-placement/components/PlacementProgress.tsx` | Step progress indicator |
| 19 | `frontend/src/features/hatch-placement/components/ModuleSkipBadge.tsx` | Placed-out badge |
| 20 | `frontend/src/features/hatch-placement/components/index.ts` | Barrel export |

**Frontend Admin Components:**

| # | File Path | Purpose |
|---|-----------|---------|
| 21 | `frontend/src/features/hatch-admin/components/PlacementConfigForm.tsx` | Admin config form |
| 22 | `frontend/src/features/hatch-admin/components/PlacementResultsTable.tsx` | Admin results table |

**Frontend API and Store:**

| # | File Path | Purpose |
|---|-----------|---------|
| 23 | `frontend/src/features/hatch-placement/api/index.ts` | API client functions and types |
| 24 | `frontend/src/features/hatch-placement/index.ts` | Feature barrel export |
| 25 | `frontend/src/store/hatchPlacementStore.ts` | Zustand store |

### 9.2 Existing Files to Modify

| # | File Path | Change |
|---|-----------|--------|
| 1 | `backend/app/models/__init__.py` | Add `HatchPlacementConfig` and `HatchPlacementAttempt` imports and `__all__` entries |
| 2 | `backend/main.py` | Import `hatch_placement_routes` and register with `app.include_router(prefix="/api/hatch/placement")` |
| 3 | `backend/app/models/hatch_module_progress.py` (Plan 5) | Add `placed_out = Column(Boolean, nullable=False, default=False)` |
| 4 | `backend/app/models/hatch_enrollments.py` (Plan 5) | Add `placement_completed` and `placement_attempt_id` columns |
| 5 | Plan 5 course overview page (frontend) | Add `ModuleSkipBadge` for placed-out modules, gray out skipped modules |
| 6 | Plan 5 graduation logic (backend service) | Count `placed_out` modules as complete in graduation check |
| 7 | Plan 3 admin dashboard (frontend) | Add placement config section or link to placement admin page |

---

## 10. Implementation Order

### Phase 1: Database Layer

**Step 1:** Create `backend/app/models/hatch_placement_config.py` with the `HatchPlacementConfig` model.

**Step 2:** Create `backend/app/models/hatch_placement_attempts.py` with the `HatchPlacementAttempt` model.

**Step 3:** Update `backend/app/models/__init__.py` to import and export both new models.

**Step 4:** Add `placed_out` column to `hatch_module_progress` model (Plan 5 file).

**Step 5:** Add `placement_completed` and `placement_attempt_id` columns to `hatch_enrollments` model (Plan 5 file).

**Step 6:** Generate and run Alembic migrations:
```bash
cd backend
alembic revision --autogenerate -m "add hatch placement tables and columns"
alembic upgrade head
```

### Phase 2: Backend Feature Module (Core Service)

**Step 7:** Create `backend/app/features/hatch_placement/__init__.py`.

**Step 8:** Create `backend/app/features/hatch_placement/schemas.py` with all Pydantic schemas.

**Step 9:** Create `backend/app/features/hatch_placement/service.py` with `PlacementService` class (config CRUD, attempt lifecycle, score calculation, skip determination).

**Step 10:** Test the service layer independently: create config, start attempt, submit quiz scores, record call scores, complete placement, verify skip logic.

### Phase 3: Backend AI Integration

**Step 11:** Create `backend/app/features/hatch_placement/ai_generator.py` with `PlacementAIGenerator` class (quiz generation, call scenario generation).

**Step 12:** Create `backend/app/features/hatch_placement/scoring.py` with `PlacementCallScorer` class (transcript scoring against objectives).

**Step 13:** Test AI generation with sample course data: verify quiz questions have correct structure, verify 3 call scenarios are generated with proper persona configs.

### Phase 4: Backend Routes

**Step 14:** Create `backend/app/features/hatch_placement/routes.py` with all 12 endpoints.

**Step 15:** Update `backend/main.py` to register the router:
```python
from app.features.hatch_placement import routes as hatch_placement_routes
app.include_router(
    hatch_placement_routes.router,
    prefix="/api/hatch/placement",
    tags=["Hatch Placement"],
)
```

**Step 16:** Test all endpoints with curl/httpie:
- Config CRUD (GET/POST config, POST generate, POST never-skip)
- Attempt lifecycle (POST start, POST quiz/submit, POST call/0/start, POST call/0/complete, POST complete)
- Results (GET results, GET admin/results)

### Phase 5: Frontend API and Store

**Step 17:** Create `frontend/src/features/hatch-placement/api/index.ts` with all API client functions and TypeScript types.

**Step 18:** Create `frontend/src/store/hatchPlacementStore.ts` with Zustand store.

**Step 19:** Create `frontend/src/features/hatch-placement/index.ts` barrel export.

### Phase 6: Frontend Shared Components

**Step 20:** Create `PlacementProgress.tsx` -- step indicator (Quiz, Call 1, Call 2, Call 3, Results).

**Step 21:** Create `ModuleSkipBadge.tsx` -- badge component for placed-out / required / never-skippable states.

**Step 22:** Create `PlacementLanding.tsx` -- choice screen with two cards.

**Step 23:** Create `PlacementQuiz.tsx` -- full quiz UI with question navigation and submission.

**Step 24:** Create `PlacementCallSetup.tsx` -- scenario briefing card with objectives and persona preview.

**Step 25:** Create `PlacementCallUI.tsx` -- voice call wrapper using `useVoiceSessionStore`.

**Step 26:** Create `PlacementResults.tsx` -- results visualization with module scores and skip status.

**Step 27:** Create `frontend/src/features/hatch-placement/components/index.ts` barrel export.

### Phase 7: Frontend Pages

**Step 28:** Create `frontend/src/app/hatch/placement/page.tsx` -- landing page composing `PlacementLanding`.

**Step 29:** Create `frontend/src/app/hatch/placement/quiz/page.tsx` -- quiz page composing `PlacementProgress` + `PlacementQuiz`.

**Step 30:** Create `frontend/src/app/hatch/placement/call/[scenarioIndex]/page.tsx` -- call page composing `PlacementProgress` + `PlacementCallSetup` + `PlacementCallUI`.

**Step 31:** Create `frontend/src/app/hatch/placement/results/page.tsx` -- results page composing `PlacementResults`.

### Phase 8: Admin Components

**Step 32:** Create `PlacementConfigForm.tsx` -- admin configuration form (enable/disable, threshold, never-skip modules, generate content).

**Step 33:** Create `PlacementResultsTable.tsx` -- admin table showing all reps' placement results.

**Step 34:** Add placement config section to the Hatch admin dashboard (Plan 3 page) or create a new admin page at `/hatch/admin/placement`.

### Phase 9: Integration with Plans 3 and 5

**Step 35:** Update the Plan 5 course entry point to check placement status and redirect to `/hatch/placement` if placement is enabled and not yet completed.

**Step 36:** Update the Plan 5 course overview page to show placed-out modules with `ModuleSkipBadge` and gray styling.

**Step 37:** Update the Plan 5 graduation logic to count `placed_out` module progress records as complete.

**Step 38:** Add a placement admin link to the Plan 3 Hatch admin checklist sidebar.

### Phase 10: Polish and End-to-End Testing

**Step 39:** Add loading states, error toasts, and success confirmations to all pages.

**Step 40:** Add Framer Motion animations: card entrance on landing page, progress step transitions, score reveal animations on results page.

**Step 41:** Test the full end-to-end flow:
1. Admin enables placement and generates content.
2. Admin sets threshold to 80% and marks one module as never-skippable.
3. Rep enrolls in course.
4. Rep takes placement assessment (quiz + 3 calls).
5. Rep sees results showing which modules are skipped.
6. Rep enters course with skipped modules grayed out.
7. Rep completes remaining modules and graduates.
8. Admin views placement results for all reps.

**Step 42:** Edge case testing:
- Rep chooses "Start from Beginning" (skip placement entirely).
- Rep starts placement but abandons mid-quiz (can resume later).
- Rep scores below threshold on all modules (no modules skipped).
- Rep scores above threshold on all modules (maximum skip).
- A module is tagged as never-skippable but rep scores 100% on it (still required).
- Placement config is disabled after a rep already started (attempt still valid).

**Step 43:** Verify voice call infrastructure works for placement calls -- same WebSocket flow, same audio handling, same transcript storage, but with placement-specific metadata in the training session.
