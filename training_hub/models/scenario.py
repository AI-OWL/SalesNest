from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Optional


class Difficulty(str, Enum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


class PersonalityType(str, Enum):
    INFLUENTIAL = "influential"  # DISC: I — warm, social, optimistic, needs validation
    STEADY = "steady"  # DISC: S — calm, risk-averse, loyal, needs reassurance
    DOMINANT = "dominant"  # DISC: D — direct, impatient, results-only, challenges everything
    CONSCIENTIOUS = "conscientious"  # DISC: C — analytical, detail-obsessed, needs proof, slow to trust


class FocusArea(str, Enum):
    RESIDENTIAL = "residential"
    COMMERCIAL = "commercial"
    WHOLESALER = "wholesaler"
    INVESTOR = "investor"
    RE_FINANCE = "re_finance"


class Industry(str, Enum):
    REAL_ESTATE = "real_estate"
    # Future: SAAS_B2B, INSURANCE, FINANCE, HEALTHCARE, RETAIL, RECRUITING


@dataclass
class EmotionalProfile:
    """
    Controls how the voice agent sounds and behaves during the session.
    All values 0.0–1.0 unless noted.
    """

    valence: float  # 0 = negative/stressed, 1 = positive/happy
    arousal: float  # 0 = calm/slow, 1 = excited/fast
    dominance: float  # 0 = uncertain/submissive, 1 = confident/assertive
    anxiety_level: float  # 0 = relaxed, 1 = highly anxious
    trust_baseline: float  # 0 = deeply suspicious, 1 = immediately trusting
    urgency: float  # 0 = no rush at all, 1 = extreme time pressure
    emotional_volatility: float  # 0 = flat/steady, 1 = swings quickly
    primary_emotion: str  # e.g. "nervous_excitement", "grief", "impatience", "skepticism"
    secondary_emotion: str  # e.g. "hope", "frustration", "curiosity"


@dataclass
class VoiceDirectives:
    """
    Exact voice behaviour instructions passed to OCEANVoiceMapper and EmotionVoiceLayer.
    """

    speech_rate_modifier: float  # multiplier on base rate. 0.8 = slower, 1.3 = faster
    pitch_tendency: str  # "low", "mid", "high"
    filler_frequency: str  # "none", "low", "medium", "high"
    interrupts_user: bool  # True = persona cuts in when impatient
    long_silences: bool  # True = persona pauses before answering (thinking type)
    talks_over_emotions: bool  # True = emotions leak into speech (sighs, voice breaks)
    preferred_tts_voice: str  # e.g. "nova", "onyx", "shimmer", "coral", "echo", "alloy"
    gender: str  # "male", "female"


@dataclass
class ScenarioObjection:
    """A specific objection the persona will raise during the session."""

    trigger_phrase: str  # what the user must say/avoid to trigger this
    objection_text: str  # what the persona says
    objection_type: str  # "price", "trust", "timing", "need", "authority", "process"
    difficulty: Difficulty


@dataclass
class PredefinedScenario:
    id: str  # slug, e.g. "contract-clause-seller"
    title: str
    industry: Industry
    focus_area: FocusArea
    difficulty: Difficulty
    personality_type: PersonalityType
    persona_name: str  # display name shown on card
    persona_age: Optional[int]
    persona_gender: str  # "male" | "female"
    card_description: str  # 1-2 sentence teaser shown on the card
    situation_brief: str  # Full scenario setup paragraph — not shown on card
    user_role: str  # Who the user is playing e.g. "you are the listing agent"
    persona_role: str  # Who the AI is playing e.g. "seller who wants top dollar fast"
    goals: list[str]  # What the user should achieve in this session
    win_conditions: list[str]  # Observable signals that user succeeded
    fail_conditions: list[str]  # Observable signals the call is going badly
    emotional_profile: EmotionalProfile
    voice_directives: VoiceDirectives
    objections: list[ScenarioObjection]
    opening_line: str  # The FIRST thing the AI persona says when session starts
    knowledge_context: str  # Background facts the persona knows (never reveals unless asked right)
    topics_to_avoid: list[str]  # Things that make persona shut down or get hostile
    coaching_tips: list[str]  # Shown in post-session debrief
    estimated_duration_minutes: int
    tags: list[str]  # e.g. ["objection-handling", "price", "emotional"]

