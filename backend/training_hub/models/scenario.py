from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Optional


class Difficulty(str, Enum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class PersonalityType(str, Enum):
    INFLUENTIAL = "influential"
    STEADY = "steady"
    DOMINANT = "dominant"
    CONSCIENTIOUS = "conscientious"


class FocusArea(str, Enum):
    RESIDENTIAL = "residential"
    COMMERCIAL = "commercial"
    WHOLESALER = "wholesaler"
    INVESTOR = "investor"
    RE_FINANCE = "re_finance"


class Industry(str, Enum):
    REAL_ESTATE = "real_estate"


@dataclass
class EmotionalProfile:
    valence: float
    arousal: float
    dominance: float
    anxiety_level: float
    trust_baseline: float
    urgency: float
    emotional_volatility: float
    primary_emotion: str
    secondary_emotion: str


@dataclass
class VoiceDirectives:
    speech_rate_modifier: float
    pitch_tendency: str
    filler_frequency: str
    interrupts_user: bool
    long_silences: bool
    talks_over_emotions: bool
    preferred_tts_voice: str
    gender: str


@dataclass
class ScenarioObjection:
    trigger_phrase: str
    objection_text: str
    objection_type: str
    difficulty: Difficulty


@dataclass
class PredefinedScenario:
    id: str
    title: str
    industry: Industry
    focus_area: FocusArea
    difficulty: Difficulty
    personality_type: PersonalityType
    persona_name: str
    persona_age: Optional[int]
    persona_gender: str
    card_description: str
    situation_brief: str
    user_role: str
    persona_role: str
    goals: list[str]
    win_conditions: list[str]
    fail_conditions: list[str]
    emotional_profile: EmotionalProfile
    voice_directives: VoiceDirectives
    objections: list[ScenarioObjection]
    opening_line: str
    knowledge_context: str
    topics_to_avoid: list[str]
    coaching_tips: list[str]
    estimated_duration_minutes: int
    tags: list[str]
