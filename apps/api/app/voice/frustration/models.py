"""Frustration state model for live voice training."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Optional


class FrustrationLevel(int, Enum):
    CALM = 0
    MILDLY_ANNOYED = 1
    IRRITATED = 2
    FRUSTRATED = 3
    HOSTILE = 4
    DISENGAGED = 5


class FrustrationTrigger(str, Enum):
    REPEATED_QUESTION = "repeated_question"
    IGNORED_OBJECTION = "ignored_objection"
    GENERIC_RESPONSE = "generic_response"
    PRICE_PUSH = "price_push"
    INTERRUPTION = "interruption"
    WEAK_VALUE_PROP = "weak_value_prop"
    TIME_WASTE = "time_waste"
    CONDESCENDING_TONE = "condescending_tone"
    FALSE_URGENCY = "false_urgency"
    OVERSELLING = "overselling"
    MISSED_BUYING_SIGNAL = "missed_buying_signal"
    COMMITMENT_DODGE = "commitment_dodge"


class RecoveryAction(str, Enum):
    ACKNOWLEDGED_EMOTION = "acknowledged_emotion"
    ASKED_CLARIFYING_Q = "asked_clarifying_q"
    GAVE_SPECIFIC_ANSWER = "gave_specific_answer"
    USED_PERSONA_NAME = "used_persona_name"
    ADMITTED_MISTAKE = "admitted_mistake"
    LISTENED_FULLY = "listened_fully"
    OFFERED_CHOICE = "offered_choice"


@dataclass
class FrustrationEvent:
    timestamp: float
    trigger: FrustrationTrigger
    level_before: FrustrationLevel
    level_after: FrustrationLevel
    user_quote: str
    description: str


@dataclass
class RecoveryEvent:
    timestamp: float
    action: RecoveryAction
    level_before: FrustrationLevel
    level_after: FrustrationLevel
    user_quote: str
    description: str


@dataclass
class FrustrationState:
    current_level: FrustrationLevel = FrustrationLevel.CALM
    score: float = 0.0

    events: list[FrustrationEvent] = field(default_factory=list)
    recoveries: list[RecoveryEvent] = field(default_factory=list)

    consecutive_generic_responses: int = 0
    ignored_objection_count: int = 0
    repeated_question_count: int = 0
    time_without_progress_seconds: float = 0.0
    last_progress_timestamp: float = field(default_factory=time.time)
    last_time_waste_event_at: float = 0.0

    call_threatened: bool = False
    call_lost: bool = False

    peak_level: FrustrationLevel = FrustrationLevel.CALM
    total_trigger_count: int = 0
    total_recovery_count: int = 0
    successfully_de_escalated: bool = False


FRUSTRATION_BANDS = {
    FrustrationLevel.CALM: (0.0, 19.9),
    FrustrationLevel.MILDLY_ANNOYED: (20.0, 39.9),
    FrustrationLevel.IRRITATED: (40.0, 59.9),
    FrustrationLevel.FRUSTRATED: (60.0, 74.9),
    FrustrationLevel.HOSTILE: (75.0, 89.9),
    FrustrationLevel.DISENGAGED: (90.0, 100.0),
}

TRIGGER_WEIGHTS = {
    FrustrationTrigger.REPEATED_QUESTION: 12.0,
    FrustrationTrigger.IGNORED_OBJECTION: 14.0,
    FrustrationTrigger.GENERIC_RESPONSE: 8.0,
    FrustrationTrigger.PRICE_PUSH: 10.0,
    FrustrationTrigger.INTERRUPTION: 9.0,
    FrustrationTrigger.WEAK_VALUE_PROP: 7.0,
    FrustrationTrigger.TIME_WASTE: 5.0,
    FrustrationTrigger.CONDESCENDING_TONE: 16.0,
    FrustrationTrigger.FALSE_URGENCY: 13.0,
    FrustrationTrigger.OVERSELLING: 8.0,
    FrustrationTrigger.MISSED_BUYING_SIGNAL: 11.0,
    FrustrationTrigger.COMMITMENT_DODGE: 9.0,
}

RECOVERY_WEIGHTS = {
    RecoveryAction.ACKNOWLEDGED_EMOTION: 18.0,
    RecoveryAction.ASKED_CLARIFYING_Q: 10.0,
    RecoveryAction.GAVE_SPECIFIC_ANSWER: 12.0,
    RecoveryAction.USED_PERSONA_NAME: 6.0,
    RecoveryAction.ADMITTED_MISTAKE: 15.0,
    RecoveryAction.LISTENED_FULLY: 8.0,
    RecoveryAction.OFFERED_CHOICE: 11.0,
}
