"""
Hatch Learning Schemas - Pydantic request/response DTOs
"""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional, Union
from uuid import UUID

from pydantic import BaseModel, Field

# --- Content Block Schemas ---


class ContentBlockResponse(BaseModel):
    id: UUID
    block_type: str
    order_index: int
    title: Optional[str] = None
    content: Optional[dict] = None
    is_completed: bool = False

    class Config:
        from_attributes = True


# --- Module Schemas ---


class ArenaProgressSummary(BaseModel):
    stages: list[dict] = Field(default_factory=list)
    total_sessions: int = 0
    graduated: bool = False
    current_stage: Optional[str] = None
    current_stage_attempt: Optional[int] = None


class ModuleSummary(BaseModel):
    id: UUID
    title: str
    description: Optional[str] = None
    order_index: int
    is_required: bool
    has_milestone_call: bool
    has_assessment_quiz: bool
    status: str
    progress_status: str = "not_started"
    blocks_completed: int = 0
    blocks_total: int = 0
    archetype: Optional[str] = None
    arena_progress: Optional[ArenaProgressSummary] = None
    assessment_quiz_score: Optional[float] = None
    mcq_score: Optional[float] = None
    activity_score: Optional[float] = None
    voice_score: Optional[float] = None
    module_score: Optional[float] = None
    last_touched_at: Optional[datetime] = None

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
    block_flow: Optional[list[str]] = None
    archetype: Optional[str] = None
    milestone_call_config: Optional[dict] = None
    assessment_quiz_config: Optional[dict] = None
    content_blocks: list[ContentBlockResponse] = Field(default_factory=list)
    progress_status: str = "not_started"
    blocks_completed: list[str] = Field(default_factory=list)
    milestone_call_passed: Optional[bool] = None
    milestone_call_score: Optional[float] = None
    milestone_call_attempts: int = 0
    assessment_quiz_passed: Optional[bool] = None
    assessment_quiz_score: Optional[float] = None
    assessment_quiz_attempts: int = 0
    time_spent_seconds: int = 0
    end_of_module_practice: Optional[dict] = None
    module_practice_progress: Optional[dict] = None

    class Config:
        from_attributes = True


# --- Enrollment Schemas ---


class EnrollmentResponse(BaseModel):
    id: UUID
    course_id: UUID
    course_title: str
    course_description: Optional[str] = None
    course_version: Optional[str] = None
    status: str
    enrolled_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    graduated_at: Optional[datetime] = None
    modules: list[ModuleSummary] = Field(default_factory=list)
    completed_modules: int = 0
    total_modules: int = 0
    progress_percent: float = 0.0
    experience_level: str = "fresher"
    veteran_fast_track_hint: Optional[str] = None

    class Config:
        from_attributes = True


# --- Quiz Schemas ---


class QuizAnswer(BaseModel):
    question_id: str
    selected_answer: str


class InlineQuizSubmitRequest(BaseModel):
    answers: list[QuizAnswer]
    idempotency_key: Optional[str] = None


class AssessmentQuizSubmitRequest(BaseModel):
    answers: list[QuizAnswer]
    idempotency_key: Optional[str] = None


class ModulePracticeCompleteRequest(BaseModel):
    score: float
    passed: bool = True


class ModulePracticeCompleteResponse(BaseModel):
    passed: bool
    attempts: int
    last_score: float


class QuizResultResponse(BaseModel):
    score: float
    passed: bool
    total_questions: int
    correct_answers: int
    feedback: Optional[dict] = None


class PersonalizedQuizResponse(BaseModel):
    """Per-learner MCQ payload (Company Information and other dynamicPerLearner blocks)."""

    question: str
    options: list[str]
    correctIndex: int = 0
    feedbackRight: Optional[str] = None
    feedbackWrong: Optional[str] = None
    dynamicPerLearner: bool = True


# --- Call Schemas ---


class CallStartResponse(BaseModel):
    call_attempt_id: UUID
    training_session_id: Optional[UUID] = None
    persona_name: Optional[str] = None
    objectives: list[str] = Field(default_factory=list)


class CallCompleteRequest(BaseModel):
    score: Optional[float] = None
    objectives_met: Optional[dict] = None
    duration_seconds: Optional[int] = None


class CallCompleteResponse(BaseModel):
    passed: bool
    score: float
    objectives_met: Optional[dict] = None
    attempts: int


# --- Module Completion ---


class ModuleCompleteResponse(BaseModel):
    module_id: UUID
    module_title: str
    status: str
    next_module_id: Optional[UUID] = None
    is_last_module: bool = False
    course_completed: bool = False
    xp_awarded: int = 0
    xp_total: Optional[int] = None
    achievements_unlocked: list[str] = Field(default_factory=list)


class EnrollmentModuleOutlineItem(BaseModel):
    id: UUID
    title: str = "Module"


class EnrollmentListItemResponse(BaseModel):
    enrollment_id: UUID
    course_id: UUID
    course_title: str
    status: str
    updated_at: datetime
    completed_at: Optional[datetime] = None
    module_count: int = 0
    modules: list[EnrollmentModuleOutlineItem] = Field(default_factory=list)
    first_module_id: Optional[UUID] = None
    completed_modules: int = 0
    progress_percent: float = 0.0


class CourseMapModuleSummary(BaseModel):
    id: UUID
    title: str
    order_index: int
    progress_status: str = "not_started"
    blocks_completed: int = 0
    blocks_total: int = 0


class CourseMapProgressResponse(BaseModel):
    enrollment_id: UUID
    course_id: UUID
    course_title: str
    status: str
    completed_at: Optional[datetime] = None
    modules: list[CourseMapModuleSummary] = Field(default_factory=list)
    completed_modules: int = 0
    total_modules: int = 0
    progress_percent: float = 0.0


# --- Progress Overview ---


class ProgressOverviewResponse(BaseModel):
    enrollment_id: UUID
    course_id: UUID
    course_title: str
    course_description: Optional[str] = None
    status: str
    completed_at: Optional[datetime] = None
    modules: list[ModuleSummary] = Field(default_factory=list)
    completed_modules: int = 0
    total_modules: int = 0
    progress_percent: float = 0.0
    total_time_spent_seconds: int = 0


class CoachingNudgeResponse(BaseModel):
    message: str
    action_label: str
    action_href: str


# ─── AI Coach Schemas (v2 — AI decides everything) ───────────────────
#
# The frontend sends raw module data only.
# The AI model decides: weak_module, disc_type, difficulty, reason.
# No pre-decided fields accepted from the client.


class RepHomeModuleSnapshot(BaseModel):
    """Raw per-module data sent to the AI — all score fields optional."""

    title: str
    progress_status: str
    module_score: Optional[float] = None
    voice_score: Optional[float] = None
    assessment_quiz_score: Optional[float] = None
    mcq_score: Optional[float] = None
    activity_score: Optional[float] = None
    blocks_completed: int = 0
    blocks_total: int = 0


class RepHomeCoachingRequest(BaseModel):
    """Raw performance context — AI decides focus module, DISC type, and difficulty."""

    course_progress_percent: float = 0.0
    practice_sessions_total: int = 0
    gamification_avg_score: Optional[float] = None
    modules_snapshot: list[RepHomeModuleSnapshot] = Field(default_factory=list)


class RepHomeCoachingResponse(BaseModel):
    """Full coaching plan — all fields including disc_type/difficulty are AI-decided."""

    weak_module: str
    disc_type: str  # driver | influencer | steady | conscientious
    difficulty: str  # beginner | intermediate | advanced
    reason: str
    scenario_title: str
    buyer_snapshot: str
    coaching_summary: str
    do_this_next: list[str] = Field(default_factory=list)
    practice_script_starter: str
    success_checks: list[str] = Field(default_factory=list)


# --- Graduation ---


class GraduateResponse(BaseModel):
    success: bool
    message: str
    graduated_at: Optional[datetime] = None


# --- Block Completion ---


class BlockCompleteResponse(BaseModel):
    block_id: UUID
    is_completed: bool = True


# --- Dev Reset ---


class DevResetResponse(BaseModel):
    success: bool
    message: str


# --- Arena (Module 4) ---


class ArenaStartResponse(BaseModel):
    session: dict  # situation_brief, call_setup, time_limit_seconds, stage, stage_title, attempt
    prospect_preview: dict  # name, role, company, headline
    progress: dict  # stages, total_sessions, graduated, current_stage, current_stage_attempt


class ArenaSessionResponse(BaseModel):
    situation_brief: dict
    call_setup: dict
    time_limit_seconds: int
    stage: str
    stage_title: str
    attempt: int
    progress: dict


class TranscriptEntry(BaseModel):
    speaker: str
    text: str
    timestamp: Optional[str] = None


class ArenaCallCompleteRequest(BaseModel):
    rep_transcript: list[dict] = Field(default_factory=list)
    bot_transcript: list[dict] = Field(default_factory=list)
    duration_seconds: int = 0


class ArenaCallCompleteResponse(BaseModel):
    grade: dict  # score, passed, strengths, weaknesses, specific_moments, feedback_for_next_attempt
    mentor_config: dict


class ArenaMentorCompleteRequest(BaseModel):
    mentor_transcript_summary: Optional[str] = None


class ArenaMentorCompleteResponse(BaseModel):
    action: str  # retry | advance | graduated | forced_advance | terminate
    next_session: Optional[dict] = None
    progress: dict
    graduated: bool


class ArenaMentorChatRequest(BaseModel):
    """Single-turn mentor chat question from the learner."""

    question: str = Field(..., min_length=1)


class ArenaMentorChatResponse(BaseModel):
    """Single-turn mentor chat answer from the AI mentor."""

    answer: str


class ModuleAssessmentMentorChatRequest(BaseModel):
    """Mentor debrief / follow-up for a completed Hatch module voice assessment session."""

    session_id: UUID
    question: str = Field(default="", max_length=4000)


class ModuleAssessmentMentorChatResponse(BaseModel):
    """Debrief answer plus the scored call (from this session's conversation)."""

    answer: str
    overall_score: Optional[int] = None


class ReadBlockTutorChatRequest(BaseModel):
    """Single-turn in-lesson Tutor question for a Hatch read block."""

    block_id: UUID
    question: str = Field(..., min_length=1, max_length=4000)
    # Coach lines already heard on this screen — tutor must not repeat them.
    recent_coach_lines: list[str] = Field(default_factory=list, max_length=8)
    # Earlier chat turns on this screen (role + text) for stuck-topic teaching.
    prior_chat: list[dict] = Field(default_factory=list, max_length=12)
    # Learner-visible paginated page — overrides full-block flatten when present.
    screen_title: Optional[str] = Field(default=None, max_length=240)
    screen_text: Optional[str] = Field(default=None, max_length=4000)


class ReadBlockTutorChatResponse(BaseModel):
    """In-lesson Tutor answer — static screen or scoped generation."""

    answer: str
    # "static" = from screen LESSON_BLOCK; "generated" = fresh, scope-guarded
    answer_source: str = "static"
    request_type: Optional[str] = None
    coverage: Optional[str] = None


class QuizExplainRequest(BaseModel):
    """Live why-correct / why-wrong for one in-lesson MCQ pick."""

    question: str = Field(..., min_length=1, max_length=2000)
    options: list[str] = Field(..., min_length=2, max_length=6)
    correct_index: int = Field(..., ge=0, le=5)
    chosen_index: int = Field(..., ge=0, le=5)


class QuizExplainResponse(BaseModel):
    feedback: str
    correct: bool


class QuizSessionScoreRequest(BaseModel):
    score: float = Field(..., ge=0, le=100)
    block_id: Optional[str] = None


class PracticeReactRequest(BaseModel):
    """Live coach reaction for this practice attempt."""

    outcome: str = Field(..., min_length=1, max_length=20)
    attempt: int = Field(1, ge=1, le=8)
    block_id: str = Field("", max_length=80)
    block_type: str = Field("", max_length=80)
    title: str = Field("", max_length=400)
    instruction: str = Field("", max_length=800)
    choice: str = Field("", max_length=500)
    payload: dict = Field(default_factory=dict)


class PracticeReactResponse(BaseModel):
    reaction: str
    guide: str
    outcome: str


class ArenaProgressResponse(BaseModel):
    stages: list[dict]
    total_sessions: int
    graduated: bool
    prospect: Optional[dict] = None
    current_stage: Optional[str] = None
    current_stage_attempt: Optional[int] = None


# --- Capstone (final voice certification) ---


class CapstoneEligibilityResponse(BaseModel):
    eligible: bool
    reason: Optional[str] = None
    passing_score: int = 80
    total_modules: int = 0
    modules_completed_before_final: int = 0
    last_module_title: Optional[str] = None
    digest_preview: Optional[str] = None


class CapstoneVoiceSessionResponse(BaseModel):
    session_id: str
    passing_score: int = 80
    message: str = "Session created — connect voice on the training page."


class ModuleAssessmentVoiceSessionResponse(BaseModel):
    session_id: str
    module_title: str
    passing_score: int = 80


class ModulePracticeVoiceSessionResponse(BaseModel):
    session_id: str
    module_title: str


class ModuleAssessmentStatusResponse(BaseModel):
    completed: bool
    best_score: Optional[int] = None
    session_id: Optional[str] = None


class SoWhatGradeRequest(BaseModel):
    """Feature check or ladder step — graded against Company Information."""

    feature: str = Field(..., min_length=2, max_length=400)
    phase: str = Field(
        "ladder",
        description='"feature" validates the starting feature; "ladder" grades a so-what answer',
    )
    level: int = Field(0, ge=0, le=2, description="0=SURFACE, 1=DEEPER, 2=CORE (ladder only)")
    prompt: str = Field("", max_length=500)
    answer: str = Field("", max_length=1200)
    previous_answers: list[str] = Field(default_factory=list)


class SoWhatGradeResponse(BaseModel):
    passed: bool
    score: int
    feedback: str
    tip: str = ""
    dna_alignment: str = ""
    # Film-room coaching when failed — what a strong answer sounds like + why.
    model_answer: str = ""
    why: str = ""


# --- Lesson sequence (guided / open practice / check) ---


class OpenPracticeVariant(BaseModel):
    scenario: str = Field("", max_length=2000)
    prompt: str = Field(..., min_length=1, max_length=600)
    criteria: List[str] = Field(default_factory=list, max_length=5)
    exemplar: str = Field("", max_length=2000)


class LessonStepAttemptRequest(BaseModel):
    block_id: UUID
    step_id: str = Field(..., min_length=1, max_length=160)
    question_id: Optional[str] = Field(None, max_length=160)
    # guided_practice: choice id · mcq: option index · true_false: bool · ranking: ordered items
    answer: Optional[Union[bool, int, str, List[str]]] = None
    # open_practice free text
    response_text: str = Field("", max_length=4000)
    # core_knowledge interactive_3d engagement (ungraded; feeds personalization)
    interaction: Optional[Literal["hotspot_view", "model_explore"]] = None
    hotspot_id: Optional[str] = Field(None, max_length=60)
    # open_practice retry on a generated variant (same key point, new scenario)
    variant: Optional[OpenPracticeVariant] = None


class LessonStepVariantRequest(BaseModel):
    block_id: UUID
    step_id: str = Field(..., min_length=1, max_length=160)
    question_id: Optional[str] = Field(None, max_length=160)
    attempt: int = Field(1, ge=1, le=5)


class LessonStepVariantResponse(BaseModel):
    step_type: str
    # guided_practice / open_practice step, or one check question, in the stored lesson shape
    item: Dict[str, Any]
    # False when generation failed and the original was reshuffled instead
    fresh: bool = True


class LessonStepAttemptResponse(BaseModel):
    step_type: str
    correct: Optional[bool] = None
    score: Optional[int] = None
    explanation: str = ""
    feedback: str = ""
    tip: str = ""
    exemplar: str = ""
    criteria_met: List[str] = Field(default_factory=list)
    key_point_id: str = ""
    recorded: bool = False


class LessonKeyPointPerformance(BaseModel):
    key_point_id: str
    text: str = ""
    lesson_title: str = ""
    attempts: int = 0
    correct: int = 0
    accuracy: float = 0.0
    weak: bool = False


class LessonPerformanceResponse(BaseModel):
    lessons_total: int = 0
    questions_answered: int = 0
    questions_correct: int = 0
    key_points: List[LessonKeyPointPerformance] = Field(default_factory=list)
    weak_areas: List[LessonKeyPointPerformance] = Field(default_factory=list)


# --- Sandbox spoken script (/mockcourse only) ---


class SandboxSpokenScriptRequest(BaseModel):
    """Rewrite a static sandbox lesson section into a spoken coach script."""

    heading: str = Field("", max_length=300)
    body: str = Field(..., min_length=1, max_length=8000)
    items: list[str] = Field(default_factory=list)
    lesson_title: str = Field("", max_length=300)
    cache_key: str = Field(
        "",
        max_length=200,
        description="Optional client cache key (echoed back; unused server-side)",
    )


class SandboxSpokenScriptResponse(BaseModel):
    """Beats are the canonical coach-texting units; spokenScript is a joined fallback."""

    beats: list[str] = Field(default_factory=list)
    spokenScript: str = ""
    cache_key: str = ""


class SandboxTtsRequest(BaseModel):
    """One coach beat → OpenAI TTS mp3 (sandbox /mockcourse only)."""

    text: str = Field(..., min_length=1, max_length=2000)


class LearnTimeIn(BaseModel):
    seconds: int = Field(..., ge=1, le=90)
    activity_type: str = Field(..., max_length=20)
    module_id: UUID
    block_id: Optional[UUID] = None
    enrollment_id: Optional[UUID] = None


class LearnTtsRequest(BaseModel):
    """One coach beat → OpenAI TTS mp3 (production learn path)."""

    text: str = Field(..., min_length=1, max_length=2000)
