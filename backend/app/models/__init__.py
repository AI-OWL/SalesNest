"""
Database Models - SQLAlchemy models mapping to Supabase tables
"""

from app.database import Base

from .audit_logs import AuditLog
from .crm_connections import CRMConnection
from .gamification import Achievement, UserAchievement, UserGamification, XpEvent
from .leads import Lead
from .organization_onboarding import OrganizationOnboarding

# Import ALL models so SQLAlchemy registers tables
from .organizations import Organization
from .personality_profiles import PersonalityProfile
from .personas import Persona
from .profiles import Profile
from .rbac_role_permissions import RBACRolePermission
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
    "AuditLog",
    "UserGamification",
    "XpEvent",
    "Achievement",
    "UserAchievement",
    "Skill",
    "SkillScore",
    "AIAnalysis",
    "ManagerFeedback",
    "PersonalityProfile",
    "RBACRolePermission",
]
