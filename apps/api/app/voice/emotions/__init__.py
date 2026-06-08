"""Universal customer emotion registry and runtime state machine for voice practice."""

from app.voice.emotions.emotion_registry import EMOTION_REGISTRY, EmotionProfile
from app.voice.emotions.emotion_state_machine import EmotionStateMachine

__all__ = ["EMOTION_REGISTRY", "EmotionProfile", "EmotionStateMachine"]
