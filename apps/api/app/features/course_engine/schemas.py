"""Pydantic contracts for Course -> Modules -> Lessons -> Interactive Blocks."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

BlueprintStatus = Literal["draft", "verified", "upcoming_unverified"]
RepMode = Literal["new_hire", "existing_rep"]
FlashcardCategory = Literal["spec", "trap", "policy", "competitor"]
PracticeChannel = Literal["walk_in", "phone", "sms", "voice_roleplay"]
PhotoAngle = Literal["exterior", "interior", "detail", "engine"]
SrsRating = Literal["again", "hard", "good", "easy"]

RUBRIC_WEIGHTS = {
    "factAccuracy": 30,
    "benefitMapping": 25,
    "suitability": 20,
    "clarity": 15,
    "objectionHandling": 10,
}


class GroundingSource(BaseModel):
    id: str
    kind: Literal["policy", "internal_doc", "web_spec", "photo", "disclosure"]
    title: str
    excerpt: str = ""
    policyId: Optional[str] = None
    effectiveDate: Optional[str] = None
    sourceUrl: Optional[str] = None
    verifiedAt: Optional[str] = None
    status: Optional[str] = None


class PhotoHotspot(BaseModel):
    id: str
    xPct: float = Field(..., ge=0, le=100)
    yPct: float = Field(..., ge=0, le=100)
    label: str
    benefit: str
    policyRef: Optional[str] = None
    angle: Optional[PhotoAngle] = None


class VisualExplorer(BaseModel):
    exteriorUrl: Optional[str] = None
    interiorUrl: Optional[str] = None
    detailUrl: Optional[str] = None
    engineUrl: Optional[str] = None
    sourceUrl: Optional[str] = None
    verifiedAt: Optional[str] = None
    caption: Optional[str] = None
    hotspots: List[PhotoHotspot] = Field(default_factory=list)
    vinFallback: str = (
        "Photo unavailable — verify on physical unit / Monroney label. "
        "Confirm VIN and window sticker before quoting."
    )


class PodcastBrief(BaseModel):
    title: str
    audioUrl: Optional[str] = None
    scriptSegments: List[str] = Field(default_factory=list)


class FlashcardSrs(BaseModel):
    reps: int = 0
    intervalDays: int = 0
    easeFactor: float = 2.5
    dueAt: str


class FlashcardItem(BaseModel):
    id: str
    front: str
    back: str
    category: FlashcardCategory
    policyRef: Optional[str] = None
    srs: FlashcardSrs


class TestItem(BaseModel):
    id: str
    prompt: str
    choices: List[str] = Field(..., min_length=2)
    correctIndex: int = Field(..., ge=0)
    explanation: str
    policyRef: Optional[str] = None


class LessonTest(BaseModel):
    passScore: int = 80
    questions: List[TestItem] = Field(default_factory=list)


class RubricWeights(BaseModel):
    factAccuracy: int = 30
    benefitMapping: int = 25
    suitability: int = 20
    clarity: int = 15
    objectionHandling: int = 10

    @model_validator(mode="after")
    def weights_sum_100(self) -> "RubricWeights":
        total = (
            self.factAccuracy
            + self.benefitMapping
            + self.suitability
            + self.clarity
            + self.objectionHandling
        )
        if total != 100:
            raise ValueError(f"rubricWeights must sum to 100, got {total}")
        return self


class PracticeConfig(BaseModel):
    channel: PracticeChannel
    persona: str
    openingLine: str
    guardrails: List[str] = Field(default_factory=list)
    criticalFailRules: List[str] = Field(default_factory=list)
    rubricWeights: RubricWeights = Field(default_factory=RubricWeights)
    policyRefs: List[str] = Field(default_factory=list)


class LearnBlock(BaseModel):
    headline: str
    body: str
    keyPoints: List[str] = Field(default_factory=list)
    guidedHints: List[str] = Field(default_factory=list)
    citations: List[str] = Field(default_factory=list)


class ExplainerItem(BaseModel):
    topic: str
    title: str
    techTerm: str
    plainTalk: str
    customerLine: str


class WatchLink(BaseModel):
    title: str
    url: str
    videoId: str
    source: str
    why: str
    topics: List[str] = Field(default_factory=list)


class FaqItem(BaseModel):
    kind: Literal["faq", "objection"] = "faq"
    question: str
    answer: str
    sayThis: Optional[str] = None


class CourseLesson(BaseModel):
    id: str
    title: str
    durationMinutes: int = Field(..., ge=3, le=45)
    repModes: List[RepMode] = Field(default_factory=lambda: ["new_hire", "existing_rep"])
    learn: LearnBlock
    visualExplorer: Optional[VisualExplorer] = None
    podcastBrief: PodcastBrief
    flashcards: List[FlashcardItem] = Field(default_factory=list)
    test: LessonTest
    practice: PracticeConfig
    explainers: List[ExplainerItem] = Field(default_factory=list)
    watchLinks: List[WatchLink] = Field(default_factory=list)
    faqs: List[FaqItem] = Field(default_factory=list)


class CourseModule(BaseModel):
    id: str
    code: str
    title: str
    objective: str
    skillTags: List[str] = Field(default_factory=list)
    lessons: List[CourseLesson]

    @field_validator("lessons")
    @classmethod
    def at_least_two_lessons(cls, value: List[CourseLesson]) -> List[CourseLesson]:
        if len(value) < 1:
            raise ValueError("each module must contain at least 1 lesson")
        return value


class SpacedReinforcementItem(BaseModel):
    id: str
    lessonId: str
    flashcardIds: List[str] = Field(default_factory=list)
    offsetDays: int
    dueAt: str
    kind: Literal["plus_1_2d", "plus_7d", "plus_14_21d"]


class CourseBlueprint(BaseModel):
    id: str
    tenantId: str
    vehicleQuery: str
    modelYear: Optional[int] = None
    make: Optional[str] = None
    model: Optional[str] = None
    status: BlueprintStatus
    policyVaultVersion: str
    groundingSources: List[GroundingSource] = Field(default_factory=list)
    modules: List[CourseModule]
    spacedReinforcement: List[SpacedReinforcementItem] = Field(default_factory=list)
    disclosure: Optional[str] = None
    trims: List[Dict[str, Any]] = Field(default_factory=list)
    yearCompare: Optional[Dict[str, Any]] = None
    watchLinks: List[WatchLink] = Field(default_factory=list)

    @field_validator("modules")
    @classmethod
    def at_least_one_module(cls, value: List[CourseModule]) -> List[CourseModule]:
        if not value:
            raise ValueError("blueprint must contain modules")
        return value


class GenerateCourseRequest(BaseModel):
    vehicleQuery: str = Field(..., min_length=2, max_length=240)
    courseId: Optional[str] = None
    pastedText: Optional[str] = None
    courseTitle: Optional[str] = None


AudienceLevel = Literal["beginner", "intermediate", "advanced"]
SourceMode = Literal["closed_book", "hybrid", "open_web"]
RecencyMode = Literal["evergreen", "current_year"]
VisualStyle = Literal["clean_technical", "minimal_editorial", "corporate_branded", "illustrated"]
AssessmentMode = Literal["quiz", "none"]


class CourseMediaToggles(BaseModel):
    diagrams: bool = True
    images: bool = True
    interactive_quizzes: bool = True
    code_blocks: bool = False


class CourseConfig(BaseModel):
    title: str = Field(..., min_length=2, max_length=255)
    goal: str = Field(..., min_length=8, max_length=500)
    audience: AudienceLevel = "intermediate"
    audience_custom: Optional[str] = Field(default=None, max_length=120)
    prerequisites: List[str] = Field(default_factory=list)
    must_include: List[str] = Field(default_factory=list)
    out_of_scope: List[str] = Field(default_factory=list)
    duration_minutes: int = Field(default=60, ge=15, le=180)
    module_count: int = Field(default=5, ge=1, le=20)
    source_mode: SourceMode = "hybrid"
    source_urls: List[str] = Field(default_factory=list)
    source_docs: List[str] = Field(default_factory=list)
    allowed_domains: List[str] = Field(default_factory=list)
    blocked_domains: List[str] = Field(default_factory=list)
    recency: RecencyMode = "current_year"
    require_citations: bool = True
    visual_style: VisualStyle = "clean_technical"
    media: CourseMediaToggles = Field(default_factory=CourseMediaToggles)
    brand_name: Optional[str] = Field(default=None, max_length=120)
    brand_notes: Optional[str] = Field(default=None, max_length=400)
    assessment: AssessmentMode = "quiz"
    require_syllabus_approval: bool = True
    vehicle_query: Optional[str] = Field(default=None, max_length=240)
    demo: bool = False


class SyllabusModule(BaseModel):
    id: str
    title: str
    summary: str
    learning_objectives: List[str] = Field(default_factory=list)
    planned_media: List[str] = Field(default_factory=list)


class SyllabusOutline(BaseModel):
    title: str
    goal: str
    modules: List[SyllabusModule]


class GenerateSyllabusRequest(CourseConfig):
    pass


class ApproveSyllabusRequest(BaseModel):
    modules: List[SyllabusModule]


class GenerationSource(BaseModel):
    url: str
    domain: str
    title: str = ""


class GenerationEvent(BaseModel):
    type: str
    stage: str
    status: Literal["running", "complete", "error"] = "running"
    message: str
    source_count: int = 0
    sources: List[GenerationSource] = Field(default_factory=list)
    module_id: Optional[str] = None
    module_title: Optional[str] = None
    job_id: Optional[str] = None
    course_id: Optional[str] = None


class FlashcardRateRequest(BaseModel):
    rating: SrsRating
    flashcardId: str
    courseId: str


class PracticeEvaluateRequest(BaseModel):
    courseId: str
    lessonId: str
    transcript: str
    repMode: RepMode = "new_hire"


class PracticeCoachRequest(BaseModel):
    courseId: str
    lessonId: str


class RoleplayMessage(BaseModel):
    role: Literal["customer", "rep"]
    content: str = Field(..., min_length=1, max_length=2000)


class PracticeTurnRequest(BaseModel):
    courseId: str
    lessonId: str
    messages: List[RoleplayMessage] = Field(default_factory=list)


class PracticeEvaluateResult(BaseModel):
    needsRetry: bool
    scores: Dict[str, int]
    weightedScore: int
    violations: List[Dict[str, Any]] = Field(default_factory=list)
    feedback: str


class PlayerScoreRequest(BaseModel):
    moduleIndex: int = Field(..., ge=1, le=40)
    kind: Literal["quiz", "apply", "kc", "roleplay"]
    score: int = Field(..., ge=0, le=100)
    passed: bool = False


class ModuleVoiceSessionRequest(BaseModel):
    returnTo: Optional[str] = None
    title: str = ""
    openingLine: str = ""
    goal: str = ""


class TutorTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=2000)


class CourseTutorRequest(BaseModel):
    moduleIndex: int = Field(..., ge=1, le=40)
    stepIndex: int = Field(..., ge=0, le=4)
    question: str = Field(default="", max_length=500)
    history: List[TutorTurn] = Field(default_factory=list, max_length=12)
    lessonFacts: List[str] = Field(default_factory=list, max_length=40)


class CourseTutorResponse(BaseModel):
    source: str
    answer: str
    followUps: List[str]
    grounded: bool = True


ContentMode = Literal["write", "upload", "generate"]


class BlueprintModuleWrite(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    objective: str = Field(default="", max_length=500)


class BlueprintLessonWrite(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    body: str = Field(default="", max_length=8000)
    headline: str = Field(default="", max_length=240)
    keyPoints: List[str] = Field(default_factory=list)
    mode: Optional[ContentMode] = None
    prompt: str = Field(default="", max_length=4000)
    sourceText: str = Field(default="", max_length=20000)


class BlueprintContentRequest(BaseModel):
    mode: ContentMode
    title: str = Field(..., min_length=2, max_length=160)
    objective: str = Field(default="", max_length=500)
    prompt: str = Field(default="", max_length=4000)
    sourceText: str = Field(default="", max_length=20000)
    lessonTitle: str = Field(default="", max_length=160)
