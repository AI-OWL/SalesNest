"""
Database Models - SQLAlchemy models mapping to Supabase tables
"""
from sqlalchemy.ext.declarative import declarative_base

Base = declarative_base()

# Import models after Base is defined
from .organizations import Organization
from .profiles import Profile
from .personas import Persona
from .training_sessions import TrainingSession
from .session_transcripts import SessionTranscript
from .session_scores import SessionScore
from .leads import Lead
from .scouting_reports import ScoutingReport
from .research_cache import ResearchCache
from .crm_connections import CRMConnection
from .gamification import UserGamification, XpEvent, Achievement, UserAchievement
from .skills import Skill, SkillScore, AIAnalysis, ManagerFeedback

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
]
