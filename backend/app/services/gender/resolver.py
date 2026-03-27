"""
Waterfall: pronouns → gender-guesser → optional Gemini vision → unknown.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import Any, Literal, Optional

from app.config import settings
from app.models.social_profile import SocialProfile

logger = logging.getLogger(__name__)

GenderLiteral = Literal["male", "female", "nonbinary", "unknown"]


@dataclass
class GenderResult:
    gender: GenderLiteral
    confidence: float
    source: str


_PRONOUN_PATTERNS = [
    (re.compile(r"\bshe/her\b", re.I), "female", 0.9),
    (re.compile(r"\bhe/him\b", re.I), "male", 0.9),
    (re.compile(r"\bthey/them\b", re.I), "nonbinary", 0.85),
]


class GenderResolver:
    def resolve(self, social: SocialProfile, lead: Any) -> GenderResult:
        blob = " ".join(
            [
                social.linkedin.about,
                social.facebook.bio,
                " ".join(social.twitter.tweets[:5]),
                social.instagram.bio,
            ]
        )
        for rx, g, conf in _PRONOUN_PATTERNS:
            if rx.search(blob):
                return GenderResult(gender=g, confidence=conf, source="pronouns")

        first = ""
        name = getattr(lead, "first_name", None) or getattr(lead, "full_name", "") or ""
        if isinstance(name, str):
            first = name.split()[0] if name else ""
        if not first and hasattr(lead, "first_name") and lead.first_name:
            first = str(lead.first_name)

        try:
            import gender_guesser.detector as gender_detector  # type: ignore

            d = gender_detector.Detector(case_sensitive=False)
            guess = d.get_gender(first) if first else "unknown"
            mapping = {
                "male": ("male", 0.65),
                "mostly_male": ("male", 0.55),
                "female": ("female", 0.65),
                "mostly_female": ("female", 0.55),
                "andy": ("nonbinary", 0.4),
            }
            if guess in mapping:
                g, c = mapping[guess]
                return GenderResult(gender=g, confidence=c, source="gender-guesser")
        except Exception as e:
            logger.debug("gender.guesser_failed", extra={"error": str(e)})

        if settings.GENDER_VISION_FALLBACK_ENABLED and social.facebook.profile_photo_alt:
            # Placeholder: vision call omitted by default (privacy + cost)
            pass

        return GenderResult(gender="unknown", confidence=0.2, source="default")
