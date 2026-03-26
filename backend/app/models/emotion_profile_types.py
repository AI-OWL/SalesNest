"""Emotion profile dataclasses (not ORM)."""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List


@dataclass
class EmotionBucket:
    label: str
    sentiment_positive: float
    sentiment_negative: float
    sentiment_neutral: float
    joy: float
    sadness: float
    anger: float
    fear: float
    surprise: float
    disgust: float
    neutral: float


@dataclass
class EmotionProfile:
    lead_id: str
    valence: float
    arousal: float
    dominance: float
    joy: float
    sadness: float
    anger: float
    fear: float
    surprise: float
    disgust: float
    neutral: float
    sentiment_positive: float
    sentiment_negative: float
    sentiment_neutral: float
    dominant_emotion: str
    emotion_trajectory: List[EmotionBucket] = field(default_factory=list)
    computed_at: datetime = field(default_factory=datetime.utcnow)

    def to_jsonable(self) -> Dict[str, Any]:
        return {
            "lead_id": self.lead_id,
            "valence": self.valence,
            "arousal": self.arousal,
            "dominance": self.dominance,
            "joy": self.joy,
            "sadness": self.sadness,
            "anger": self.anger,
            "fear": self.fear,
            "surprise": self.surprise,
            "disgust": self.disgust,
            "neutral": self.neutral,
            "sentiment_positive": self.sentiment_positive,
            "sentiment_negative": self.sentiment_negative,
            "sentiment_neutral": self.sentiment_neutral,
            "dominant_emotion": self.dominant_emotion,
            "emotion_trajectory": [
                {
                    "label": b.label,
                    "sentiment_positive": b.sentiment_positive,
                    "sentiment_negative": b.sentiment_negative,
                    "sentiment_neutral": b.sentiment_neutral,
                    "joy": b.joy,
                    "sadness": b.sadness,
                    "anger": b.anger,
                    "fear": b.fear,
                    "surprise": b.surprise,
                    "disgust": b.disgust,
                    "neutral": b.neutral,
                }
                for b in self.emotion_trajectory
            ],
            "computed_at": self.computed_at.isoformat(),
        }
