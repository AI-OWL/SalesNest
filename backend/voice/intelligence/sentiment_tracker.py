"""
Sentiment Tracker — Lightweight per-turn sentiment classification.
Maintains rolling sentiment across the conversation.
"""

import re
from typing import List

POSITIVE_WORDS = {
    "great",
    "excellent",
    "perfect",
    "love",
    "amazing",
    "wonderful",
    "fantastic",
    "awesome",
    "brilliant",
    "helpful",
    "yes",
    "absolutely",
    "sure",
    "definitely",
    "good",
    "nice",
    "thanks",
    "thank you",
    "appreciate",
    "enjoy",
    "happy",
    "pleased",
    "glad",
    "excited",
    "interested",
    "curious",
    "sounds good",
    "makes sense",
    "exactly",
    "right",
    "agree",
}

NEGATIVE_WORDS = {
    "no",
    "not",
    "never",
    "bad",
    "terrible",
    "awful",
    "hate",
    "worst",
    "useless",
    "wrong",
    "stupid",
    "ridiculous",
    "frustrated",
    "angry",
    "annoyed",
    "upset",
    "disappointed",
    "broken",
    "doesn't work",
    "waste",
    "useless",
    "give up",
    "tired",
    "exhausted",
    "confused",
    "lost",
    "help",
    "problem",
    "issue",
    "error",
    "fail",
    "failed",
    "mistake",
}

FRUSTRATION_SIGNALS = {
    "ridiculous",
    "waste",
    "useless",
    "terrible",
    "awful",
    "stupid",
    "frustrated",
    "angry",
    "upset",
    "doesn't work",
    "broken",
    "forget it",
    "i give up",
    "what the hell",
    "are you serious",
}


class SentimentTracker:
    """
    Rolling sentiment state machine.
    Returns: "neutral" | "positive" | "frustrated" | "confused"
    """

    def __init__(self) -> None:
        self._recent: List[str] = []  # last 5 sentiments
        self.current: str = "neutral"

    def update(self, transcript: str) -> str:
        """Classify transcript and update rolling sentiment."""
        turn_sentiment = self._classify_turn(transcript)
        self._recent.append(turn_sentiment)
        if len(self._recent) > 5:
            self._recent.pop(0)

        # Dominant sentiment in window
        counts = {"neutral": 0, "positive": 0, "frustrated": 0, "confused": 0}
        for s in self._recent:
            counts[s] = counts.get(s, 0) + 1

        # Frustration wins if it appears even once
        if counts.get("frustrated", 0) >= 1:
            self.current = "frustrated"
        elif counts.get("confused", 0) >= 2:
            self.current = "confused"
        elif counts.get("positive", 0) > counts.get("neutral", 0):
            self.current = "positive"
        else:
            self.current = "neutral"

        return self.current

    def _classify_turn(self, text: str) -> str:
        lower = text.lower()
        if any(sig in lower for sig in FRUSTRATION_SIGNALS):
            return "frustrated"
        if any(
            w in lower
            for w in [
                "confused",
                "don't understand",
                "what do you mean",
                "makes no sense",
                "i'm lost",
                "help me understand",
            ]
        ):
            return "confused"
        pos = sum(1 for w in POSITIVE_WORDS if w in lower)
        neg = sum(1 for w in NEGATIVE_WORDS if w in lower)
        if pos > neg:
            return "positive"
        if neg > pos:
            return "frustrated"
        return "neutral"
