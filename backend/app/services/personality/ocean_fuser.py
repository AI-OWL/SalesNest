"""
Fuse LLM OCEAN, batch enrichment, VAD-derived vector, and light social behaviour deltas.
Does not replace PersonalityAnalyzer — caller supplies analyzer output when available.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, Optional

from app.models.emotion_profile_types import EmotionProfile
from app.models.social_profile import SocialProfile

logger = logging.getLogger(__name__)

KEYS = ["openness", "conscientiousness", "extraversion", "agreeableness", "neuroticism"]


def _clamp(x: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, x))


def _vad_vector(e: EmotionProfile) -> Dict[str, float]:
    v, aro, dom = e.valence, e.arousal, e.dominance
    anger = e.anger
    fear = e.fear
    sad = e.sadness
    return {
        "openness": 50 + (v * 10) + (aro * 8),
        "conscientiousness": 50 + (dom * 12) - (aro * 5),
        "extraversion": 50 + (aro * 15) + (v * 8),
        "agreeableness": 50 + (v * 12) - (anger * 20),
        "neuroticism": 50 + (1 - v) * 15 + (fear * 20) + (sad * 15),
    }


class OCEANFuser:
    def fuse(
        self,
        *,
        analyzer_big5: Dict[str, float],
        engine_big5: Optional[Dict[str, float]],
        emotion: EmotionProfile,
        social: SocialProfile,
    ) -> Dict[str, float]:
        w_a, w_e, w_v = 0.40, 0.25, 0.25
        eng = engine_big5 or {}
        if not eng:
            w_a += w_e
            w_e = 0.0
        s = w_a + w_e + w_v
        if s > 0:
            w_a, w_e, w_v = w_a / s, w_e / s, w_v / s

        vad = _vad_vector(emotion)

        merged: Dict[str, float] = {}
        for k in KEYS:
            base = w_a * float(analyzer_big5.get(k, 50))
            if w_e > 0:
                base += w_e * float(eng.get(k, analyzer_big5.get(k, 50)))
            base += w_v * float(vad.get(k, 50))
            merged[k] = base

        # Social behaviour deltas (small nudges after blend)
        n_posts = (
            len(social.twitter.tweets) + len(social.facebook.posts) + len(social.instagram.captions)
        )
        posts_per_day = n_posts / 30.0 if n_posts else 0.0
        if posts_per_day > 2:
            merged["extraversion"] = merged.get("extraversion", 50) + 5
            merged["openness"] = merged.get("openness", 50) + 3

        if social.twitter.retweet_ratio > 0.7:
            merged["openness"] = merged.get("openness", 50) - 5

        if (
            isinstance(social.facebook.reactions, dict)
            and social.facebook.reactions.get("angry", 0) > 5
        ):
            merged["agreeableness"] = merged.get("agreeableness", 50) - 8
            merged["neuroticism"] = merged.get("neuroticism", 50) + 5

        blob = " ".join(social.twitter.tweets[:50])
        q = len(re.findall(r"\?", blob))
        hedges = len(re.findall(r"\b(maybe|perhaps|might|kind of|sort of)\b", blob, re.I))
        if q > 5 or hedges > 3:
            merged["neuroticism"] = merged.get("neuroticism", 50) + 4
            merged["conscientiousness"] = merged.get("conscientiousness", 50) - 3

        for k in KEYS:
            merged[k] = round(_clamp(merged[k]), 1)

        return merged
