"""
Database Models - SQLAlchemy models mapping to Supabase tables
"""

from app.database import Base

from .company_dna import CompanyDna
from .crm_connections import CRMConnection
from .gamification import Achievement, UserAchievement, UserGamification, XpEvent
from .hatch_call_attempts import HatchCallAttempt
from .hatch_config import HatchConfig
from .hatch_course_conversations import HatchCourseConversation
from .hatch_courses import HatchCourse
from .hatch_enrollments import HatchEnrollment
from .hatch_module_content_blocks import HatchModuleContentBlock
from .hatch_module_progress import HatchModuleProgress
from .hatch_modules import HatchModule
from .hatch_placement_attempts import HatchPlacementAttempt
from .hatch_placement_config import HatchPlacementConfig
from .hatch_quiz_attempts import HatchQuizAttempt
from .leads import Lead
from .organization_onboarding import OrganizationOnboarding

# Import ALL models so SQLAlchemy registers tables
from .organizations import Organization
from .rep_personal_setup import RepPersonalSetup
from .subscriptions import Subscription
from .team_invite_links import TeamInviteLink
from .team_invitations import TeamInvitation
from .personality_profiles import PersonalityProfile
from .personas import Persona
from .profiles import Profile
from .research_cache import ResearchCache
from .scouting_reports import ScoutingReport
from .session_scores import SessionScore
from .session_transcripts import SessionTranscript
from .skills import AIAnalysis, ManagerFeedback, Skill, SkillScore
from .training_sessions import TrainingSession

__all__ = [
    "Base",
    "Organization",
    "OrganizationOnboarding",
    "Profile",
    "Persona",
    "TrainingSession",
    "SessionTranscript",
    "SessionScore",
    "Lead",
    "ScoutingReport",
    "ResearchCache",
    "CRMConnection",
    "UserGamification",
    "XpEvent",
    "Achievement",
    "UserAchievement",
    "Skill",
    "SkillScore",
    "AIAnalysis",
    "ManagerFeedback",
    "PersonalityProfile",
    "CompanyDna",
    "HatchConfig",
    "HatchCourse",
    "HatchCourseConversation",
    "HatchModule",
    "HatchModuleContentBlock",
    "HatchEnrollment",
    "HatchModuleProgress",
    "HatchQuizAttempt",
    "HatchCallAttempt",
    "HatchPlacementConfig",
    "HatchPlacementAttempt",
    "TeamInvitation",
    "TeamInviteLink",
    "RepPersonalSetup",
    "Subscription",
]
