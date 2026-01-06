"""
Database Models - SQLAlchemy models mapping to Supabase tables
"""

from sqlalchemy.ext.declarative import declarative_base

Base = declarative_base()

from .crm_connections import CRMConnection
from .gamification import Achievement, UserAchievement, UserGamification, XpEvent
from .leads import Lead

# Import models after Base is defined
from .organizations import Organization
from .personas import Persona
from .personality_profiles import PersonalityProfile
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
]
