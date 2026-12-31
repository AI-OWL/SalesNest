"""
Database Models - SQLAlchemy models mapping to Supabase tables
"""

from app.database import Base

from .adaptive_review import (
    ArAttempt,
    ArConcept,
    ArConceptPrerequisite,
    ArItemConcept,
    ArKnowledgeItem,
    ArLlmCache,
    ArLlmUsageLog,
    ArNotificationPreferences,
    ArNotificationQueue,
    ArQuestion,
    ArReviewSession,
    ArUserConceptMastery,
    ArUserItemState,
)
from .analytics import BlockEngagement, LearningEvent, LearningSession, QuizAnswerAnalysis
from .analytics_rollups import AnalyticsRepDaily, AnalyticsVoiceSession
from .audit_logs import AuditLog
from .billing import (
    BillingAccount,
    BillingAccountLocation,
    BillingPeriodRollup,
    Invoice,
    MeetingAnalysis,
    PinnedUnitCost,
    PlanEntitlement,
    ProcessedEvent,
    ProcessingError,
    UsageEvent,
)
from .call_capture import (
    CallCaptureConnection,
    CallCaptureOAuthState,
    CapturedCall,
    CapturedCallTranscript,
    UnifiedSession,
)
from .company_dna import CompanyDna
from .course_builder import (
    ConnectorAccount,
    CourseAssignment,
    CourseBuilderCourse,
    CourseBuilderModule,
    CourseSource,
    DocumentChunk,
)
from .course_engine import CourseFlashcardSrs, CourseLessonProgress, CourseSpacedReinforcement
from .crm_connections import CRMConnection
from .dashboard_chart_preferences import DashboardChartPreference
from .deal_feed import (
    CredLedgerEntry,
    CredRule,
    EntityFollow,
    FeedComment,
    FeedFollow,
    FeedNotification,
    FeedPost,
    FeedReaction,
    FeedReport,
    FeedSafetyLog,
    FeedShare,
    FeedTag,
    PostEntityTag,
    PostHashtag,
    PostMedia,
    Recognition,
    UserTenantRole,
)
from .delivery_coaching import CoachingMessageShown, RepStyleProfile, SkillEvent
from .emotion_profile_db import EmotionProfileRecord
from .gamification import Achievement, UserAchievement, UserGamification, XpEvent
from .hatch_call_attempts import HatchCallAttempt
from .hatch_config import HatchConfig
from .hatch_course_conversations import HatchCourseConversation
from .hatch_courses import HatchCourse
from .hatch_enrollments import HatchEnrollment
from .hatch_lesson_step_attempts import HatchLessonStepAttempt
from .hatch_library_course_generation_job import HatchLibraryCourseGenerationJob
from .hatch_module_content_blocks import HatchModuleContentBlock
from .hatch_module_generation_job import HatchModuleGenerationJob
from .hatch_module_progress import HatchModuleProgress
from .hatch_module_snapshots import HatchModuleSnapshot
from .hatch_modules import HatchModule
from .hatch_placement_attempts import HatchPlacementAttempt
from .hatch_placement_config import HatchPlacementConfig
from .hatch_quiz_attempt_items import HatchQuizAttemptItem
from .hatch_quiz_attempts import HatchQuizAttempt
from .hatch_time_events import HatchTimeEvent
from .hatch_visual_assets import HatchVisualAsset
from .integrations import (
    Integration,
    IntegrationCatalog,
    IntegrationOAuthState,
    IntegrationWebhookEvent,
    McpApiKey,
)
from .landing_voice_leads import LandingVoiceLead
from .leads import Lead
from .open_house import (
    Listing,
    ListingBrief,
    ListingFact,
    ListingStatusEvent,
    OpenHouseNextStep,
    OpenHouseScenario,
    RealVisitorNote,
)
from .organization_onboarding import OrganizationOnboarding

# Import ALL models so SQLAlchemy registers tables
from .organizations import Organization
from .owner_portfolio import OwnerAnnouncement, OwnerStoreKpi
from .personality_profiles import PersonalityProfile
from .personas import Persona
from .playground_scenario_assignments import PlaygroundScenarioAssignment
from .playground_scenarios import PlaygroundScenario
from .practice_desk import (
    PracticeDeskAssignment,
    PracticeDeskAssignmentCompletion,
    PracticeDeskFile,
    PracticeDeskFolder,
    PracticeDeskMessage,
    PracticeDeskSession,
    PracticeDeskShare,
    RepGroup,
    RepGroupMember,
)
from .profiles import Profile
from .pulse import CompanyNewsItem, MarketPulseItem, PulseRawIngestion, StorePulseItem
from .rbac_role_permissions import RbacRolePermission
from .rep_flags import RepFlag
from .rep_monthly_goal import RepMonthlyGoal
from .rep_personal_setup import RepPersonalSetup
from .research_cache import ResearchCache
from .scouting_reports import ScoutingReport
from .session_feedback import SessionFeedback
from .session_report_cards import SessionReportCard
from .session_scores import SessionScore
from .session_transcripts import SessionTranscript
from .skills import AIAnalysis, ManagerFeedback, Skill, SkillScore
from .social_snapshot import SocialProfileSnapshot
from .subscriptions import Subscription
from .support_agent import SupportConversation, SupportMessage, SupportTicket
from .team_invitations import TeamInvitation
from .team_invite_links import TeamInviteLink
from .teams import (
    AppNotification,
    IdempotencyKey,
    Team,
    TeamAssignment,
    TeamAssignmentCompletion,
    TeamEvent,
    TeamMember,
)
from .training_sessions import TrainingSession
from .work_board import WorkBoardDigestLog, WorkBoardItem
from .workspace import (
    AgentMemoryEntry,
    OrgMcpToolRegistry,
    WorkspaceConnection,
    WorkspaceDocumentChunk,
    WorkspaceIngestEvent,
    WorkspaceOAuthState,
    WorkspaceSyncRun,
    WorkspaceUserConnection,
)
from .workspace_coaching import WorkspaceCoachingAlert, WorkspaceIdentityLink

__all__ = [
    "ArAttempt",
    "ArConcept",
    "ArConceptPrerequisite",
    "ArItemConcept",
    "ArKnowledgeItem",
    "ArLlmCache",
    "ArLlmUsageLog",
    "ArNotificationPreferences",
    "ArNotificationQueue",
    "ArQuestion",
    "ArReviewSession",
    "ArUserConceptMastery",
    "ArUserItemState",
    "RepMonthlyGoal",
    "WorkBoardItem",
    "WorkBoardDigestLog",
    "AuditLog",
    "BillingAccount",
    "BillingAccountLocation",
    "BillingPeriodRollup",
    "Invoice",
    "MeetingAnalysis",
    "PinnedUnitCost",
    "PlanEntitlement",
    "ProcessedEvent",
    "ProcessingError",
    "UsageEvent",
    "Base",
    "BlockEngagement",
    "CallCaptureConnection",
    "CallCaptureOAuthState",
    "CapturedCall",
    "CapturedCallTranscript",
    "UnifiedSession",
    "LearningEvent",
    "LearningSession",
    "Organization",
    "OrganizationOnboarding",
    "Profile",
    "Persona",
    "TrainingSession",
    "SessionFeedback",
    "SessionReportCard",
    "SessionTranscript",
    "SessionScore",
    "SocialProfileSnapshot",
    "EmotionProfileRecord",
    "LandingVoiceLead",
    "Lead",
    "ScoutingReport",
    "ResearchCache",
    "CRMConnection",
    "DashboardChartPreference",
    "WorkspaceConnection",
    "WorkspaceUserConnection",
    "WorkspaceOAuthState",
    "WorkspaceIngestEvent",
    "WorkspaceDocumentChunk",
    "OrgMcpToolRegistry",
    "AgentMemoryEntry",
    "WorkspaceCoachingAlert",
    "WorkspaceIdentityLink",
    "Integration",
    "IntegrationCatalog",
    "IntegrationOAuthState",
    "IntegrationWebhookEvent",
    "McpApiKey",
    "UserGamification",
    "XpEvent",
    "Achievement",
    "UserAchievement",
    "Skill",
    "SkillScore",
    "AIAnalysis",
    "ManagerFeedback",
    "PersonalityProfile",
    "PlaygroundScenario",
    "PlaygroundScenarioAssignment",
    "CompanyDna",
    "CompanyNewsItem",
    "MarketPulseItem",
    "StorePulseItem",
    "PulseRawIngestion",
    "HatchConfig",
    "HatchCourse",
    "HatchLibraryCourseGenerationJob",
    "HatchModuleGenerationJob",
    "HatchCourseConversation",
    "HatchModule",
    "HatchModuleContentBlock",
    "HatchModuleSnapshot",
    "HatchEnrollment",
    "HatchModuleProgress",
    "HatchLessonStepAttempt",
    "HatchVisualAsset",
    "HatchQuizAttempt",
    "HatchQuizAttemptItem",
    "HatchTimeEvent",
    "ConnectorAccount",
    "CourseAssignment",
    "CourseBuilderCourse",
    "CourseBuilderModule",
    "CourseSource",
    "DocumentChunk",
    "HatchCallAttempt",
    "HatchPlacementConfig",
    "HatchPlacementAttempt",
    "QuizAnswerAnalysis",
    "TeamInvitation",
    "TeamInviteLink",
    "Team",
    "TeamMember",
    "TeamAssignment",
    "TeamAssignmentCompletion",
    "TeamEvent",
    "AppNotification",
    "IdempotencyKey",
    "RbacRolePermission",
    "CredLedgerEntry",
    "CredRule",
    "EntityFollow",
    "FeedShare",
    "PostEntityTag",
    "PostHashtag",
    "FeedNotification",
    "FeedReport",
    "FeedComment",
    "FeedFollow",
    "FeedPost",
    "FeedReaction",
    "FeedSafetyLog",
    "FeedTag",
    "PostMedia",
    "Recognition",
    "UserTenantRole",
    "CoachingMessageShown",
    "RepStyleProfile",
    "SkillEvent",
    "Listing",
    "ListingBrief",
    "ListingFact",
    "ListingStatusEvent",
    "OpenHouseNextStep",
    "OpenHouseScenario",
    "RealVisitorNote",
    "PracticeDeskAssignment",
    "PracticeDeskAssignmentCompletion",
    "PracticeDeskFile",
    "PracticeDeskFolder",
    "PracticeDeskMessage",
    "PracticeDeskSession",
    "PracticeDeskShare",
    "RepGroup",
    "RepGroupMember",
    "RepFlag",
    "RepPersonalSetup",
    "Subscription",
    "SupportConversation",
    "SupportMessage",
    "SupportTicket",
]
