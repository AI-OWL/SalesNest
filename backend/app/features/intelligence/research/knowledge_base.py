"""
Knowledge Base - Structured storage for research findings

Major improvement over PeopleFinderAI's flat string array:
- Typed entries with Pydantic models
- Confidence scoring per entry
- Source tracking (URL + type)
- Automatic merging and deduplication
- Export to scouting report format
"""

import logging
from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional, Set

from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)


class KnowledgeCategory(str, Enum):
    """Categories for organizing knowledge"""

    PROFESSIONAL = "professional"
    EDUCATION = "education"
    SOCIAL = "social"
    CONTACT = "contact"
    NEWS = "news"
    PERSONALITY = "personality"
    INTERESTS = "interests"
    COMPANY = "company"
    OTHER = "other"


class SourceType(str, Enum):
    """How information was obtained"""

    SEARCH = "search"
    WEBPAGE = "webpage"
    INFERENCE = "inference"
    USER_PROVIDED = "user"


class KnowledgeEntry(BaseModel):
    """A single piece of knowledge about the lead"""

    category: KnowledgeCategory
    key: str
    value: Any
    confidence: float = Field(default=0.5, ge=0.0, le=1.0)
    source_url: Optional[str] = None
    source_type: SourceType = SourceType.INFERENCE
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    agent: Optional[str] = None

    class Config:
        use_enum_values = True

    def __str__(self) -> str:
        return f"{self.category}:{self.key}={self.value} ({self.confidence:.0%})"


class KnowledgeBase:
    """
    Structured knowledge storage for lead research.

    Features:
    - Organizes by category
    - Handles deduplication
    - Boosts confidence when same fact found multiple times
    - Exports to scouting report format
    """

    def __init__(self):
        self._entries: Dict[KnowledgeCategory, List[KnowledgeEntry]] = {
            cat: [] for cat in KnowledgeCategory
        }
        self._seen: Set[str] = set()

    @staticmethod
    def _is_identity_sensitive(category: KnowledgeCategory, key: str) -> bool:
        """
        Identity-sensitive facts should not be treated as confirmed unless sourced.

        We keep this conservative: better to down-rank than to let an unsourced identity
        detail leak into the final report.
        """
        key_l = (key or "").lower()
        if category in (
            KnowledgeCategory.CONTACT,
            KnowledgeCategory.SOCIAL,
            KnowledgeCategory.EDUCATION,
        ):
            return True
        if category == KnowledgeCategory.PROFESSIONAL and any(
            s in key_l
            for s in ("company", "employer", "role", "title", "linkedin", "email", "location")
        ):
            return True
        return False

    @staticmethod
    def _tag_value(value: Any, tag: str) -> Any:
        """Prefix string values with a safety tag; stringify non-strings."""
        if value is None:
            return f"{tag} None"
        if isinstance(value, str):
            v = value.strip()
            return v if v.startswith(tag) else f"{tag} {v}"
        return f"{tag} {value}"

    def add(self, entry: KnowledgeEntry) -> bool:
        """Add a knowledge entry, handling deduplication and confidence boosting"""
        cat = (
            KnowledgeCategory(entry.category) if isinstance(entry.category, str) else entry.category
        )

        # ------------------------------------------------------------------
        # Anti-hallucination guard:
        # If an identity-sensitive fact has no source_url, tag + down-rank it.
        # This prevents synthesis from treating unsourced identity claims as truth.
        # ------------------------------------------------------------------
        if self._is_identity_sensitive(cat, entry.key) and not entry.source_url:
            entry.value = self._tag_value(entry.value, "[UNSOURCED]")
            entry.confidence = min(entry.confidence, 0.55)
            entry.source_type = SourceType.INFERENCE

        existing = self._find_existing(cat, entry.key, entry.value)

        if existing:
            old_conf = existing.confidence
            existing.confidence = min(0.99, existing.confidence + entry.confidence * 0.3)
            logger.debug(f"Boosted {entry.key}: {old_conf:.0%} -> {existing.confidence:.0%}")
            return True

        self._entries[cat].append(entry)
        self._seen.add(f"{cat}:{entry.key}")
        logger.debug(f"Added: {entry}")
        return True

    def add_simple(
        self,
        category: str,
        key: str,
        value: Any,
        confidence: float = 0.5,
        source_url: Optional[str] = None,
        source_type: str = "inference",
        agent: Optional[str] = None,
    ) -> bool:
        """Convenience method to add entry without creating KnowledgeEntry manually"""
        entry = KnowledgeEntry(
            category=KnowledgeCategory(category),
            key=key,
            value=value,
            confidence=confidence,
            source_url=source_url,
            source_type=SourceType(source_type),
            agent=agent,
        )
        return self.add(entry)

    def _find_existing(
        self, category: KnowledgeCategory, key: str, value: Any
    ) -> Optional[KnowledgeEntry]:
        """Find existing entry with same key and similar value"""
        for entry in self._entries[category]:
            if entry.key == key and self._values_match(entry.value, value):
                return entry
        return None

    def _values_match(self, v1: Any, v2: Any) -> bool:
        """Check if values are similar enough to merge"""
        if v1 == v2:
            return True
        if isinstance(v1, str) and isinstance(v2, str):
            return v1.lower().strip() == v2.lower().strip()
        return False

    def get(self, category: str, key: str) -> Optional[KnowledgeEntry]:
        """Get highest-confidence entry for category+key"""
        cat = KnowledgeCategory(category)
        entries = [e for e in self._entries[cat] if e.key == key]
        return max(entries, key=lambda e: e.confidence) if entries else None

    def get_all(self, category: str) -> List[KnowledgeEntry]:
        """Get all entries for a category"""
        return list(self._entries[KnowledgeCategory(category)])

    def get_value(self, category: str, key: str, default: Any = None) -> Any:
        """Get just the value (convenience method)"""
        entry = self.get(category, key)
        return entry.value if entry else default

    def merge(self, other: "KnowledgeBase") -> None:
        """Merge another knowledge base into this one"""
        for cat in KnowledgeCategory:
            for entry in other._entries[cat]:
                self.add(entry)

    def all_entries(self) -> List[KnowledgeEntry]:
        """Get all entries as flat list"""
        result = []
        for entries in self._entries.values():
            result.extend(entries)
        return result

    def to_summary(self) -> str:
        """Generate text summary for use in prompts"""
        lines = ["Knowledge Base:"]
        for cat in KnowledgeCategory:
            entries = self._entries[cat]
            if entries:
                lines.append(f"\n## {cat.value.title()}")
                for entry in sorted(entries, key=lambda e: -e.confidence):
                    lines.append(f"  - {entry.key}: {entry.value} [{entry.confidence:.0%}]")
        return "\n".join(lines)

    def to_structured_report(self) -> Dict[str, Any]:
        """Convert to structured scouting report format"""

        def get_best(cat: str, key: str) -> Any:
            entry = self.get(cat, key)
            return entry.value if entry else None

        def get_all_values(cat: str, key: str) -> List[Any]:
            entries = [e for e in self._entries[KnowledgeCategory(cat)] if e.key == key]
            return [e.value for e in sorted(entries, key=lambda e: -e.confidence)]

        def get_values_by_prefix(cat: str, prefix: str) -> List[Any]:
            """Get values for keys starting with prefix (e.g., 'ice_breaker_1', 'ice_breaker_2')"""
            entries = [e for e in self._entries[KnowledgeCategory(cat)] if e.key.startswith(prefix)]
            return [e.value for e in sorted(entries, key=lambda e: -e.confidence)]

        def get_all_from_category(cat: str) -> List[Dict[str, Any]]:
            """Get all entries from a category as dicts"""
            return [
                {
                    "key": e.key,
                    "value": e.value,
                    "confidence": e.confidence,
                    "source_url": e.source_url,
                }
                for e in self._entries[KnowledgeCategory(cat)]
            ]

        # Debug: log what we have
        logger.info(f"=== Knowledge base contents for report generation ===")
        for cat in KnowledgeCategory:
            entries = self._entries[cat]
            if entries:
                logger.info(f"  {cat.value}:")
                for e in entries:
                    val_preview = e.value[:100] if isinstance(e.value, str) else str(e.value)
                    logger.info(f"    - {e.key}: {val_preview}")

        # Gather skills from multiple possible keys
        skills = (
            get_all_values("professional", "skill")
            + get_all_values("professional", "skills")
            + get_values_by_prefix("professional", "skill_")
        )

        # Build career history from various role entries
        career_history = []
        for entry in self._entries[KnowledgeCategory.PROFESSIONAL]:
            if entry.key in (
                "career_history",
                "past_roles",
                "past_role",
                "job_title",
                "job_titles",
            ):
                # If value is a dict, use it; if string, wrap it
                if isinstance(entry.value, dict):
                    career_history.append(entry.value)
                elif isinstance(entry.value, str):
                    career_history.append(
                        {
                            "title": entry.value,
                            "company": None,
                            "source_url": entry.source_url,
                        }
                    )
            elif entry.key.startswith("role_") or entry.key.startswith("position_"):
                career_history.append(
                    {
                        "title": entry.value,
                        "company": None,
                        "source_url": entry.source_url,
                    }
                )

        # Build education from education category
        education = []
        for entry in self._entries[KnowledgeCategory.EDUCATION]:
            if isinstance(entry.value, dict):
                education.append(entry.value)
            elif isinstance(entry.value, str):
                education.append(
                    {
                        "school": (
                            entry.value
                            if "university" in entry.value.lower()
                            or "college" in entry.value.lower()
                            else None
                        ),
                        "degree": (entry.value if "degree" in entry.key.lower() else None),
                        "field": (
                            entry.value
                            if "field" in entry.key.lower() or "major" in entry.key.lower()
                            else None
                        ),
                        "description": entry.value,
                        "source_url": entry.source_url,
                    }
                )

        # Professional background
        professional = {
            "current_role": get_best("professional", "current_role")
            or get_best("professional", "headline"),
            "current_company": get_best("professional", "current_company")
            or get_best("company", "name"),
            "years_experience": get_best("professional", "years_experience")
            or get_best("professional", "years_at_company"),
            "skills": list(set(skills)),  # Dedupe
            "career_history": career_history,
            "education": education,
            "certifications": get_all_values("professional", "certification")
            + get_values_by_prefix("professional", "cert_"),
            "confidence": 0.0,  # Will be calculated
        }

        # Personality profile - check multiple key variations
        disc_entry = (
            self.get("personality", "disc_type")
            or self.get("personality", "disc_assessment")
            or self.get("personality", "predicted_disc_type")
        )
        disc_value = disc_entry.value if disc_entry else None
        disc_confidence = disc_entry.confidence if disc_entry else 0.0

        # Gather communication tips
        comm_tips = get_values_by_prefix("personality", "communication_tip") + get_all_values(
            "personality", "communication_tips"
        )

        # Gather ice breakers
        ice_breakers = (
            get_values_by_prefix("personality", "ice_breaker")
            + get_all_values("personality", "ice_breakers")
            + get_all_values("personality", "conversation_starter")
        )

        # Gather interests from multiple sources
        interests = (
            get_all_values("interests", "interest")
            + get_all_values("personality", "interests")
            + get_values_by_prefix("interests", "hobby")
        )

        # Gather values
        values = get_all_values("personality", "value") + get_all_values("personality", "values")

        # Gather evidence for personality assessment
        evidence = (
            get_all_values("personality", "evidence")
            + get_all_values("personality", "disc_evidence")
            + get_values_by_prefix("personality", "evidence_")
        )

        personality = {
            "predicted_disc_type": disc_value,
            "disc_confidence": disc_confidence,
            "communication_style": get_best("personality", "communication_style"),
            "decision_making_style": get_best("personality", "decision_making_style")
            or get_best("personality", "decision_style"),
            "values": list(set(values)),
            "interests": list(set(interests)),
            "evidence": evidence,
        }

        # Gather news mentions
        news_mentions = []
        for entry in self._entries[KnowledgeCategory.NEWS]:
            news_mentions.append(entry.value if isinstance(entry.value, str) else str(entry.value))

        # Gather pain points - check all entries with pain-related keys
        pain_points = []
        for entry in self._entries[KnowledgeCategory.PROFESSIONAL]:
            if "pain" in entry.key.lower():
                pain_points.append(entry.value)
        # Also check personality category
        for entry in self._entries[KnowledgeCategory.PERSONALITY]:
            if "pain" in entry.key.lower():
                pain_points.append(entry.value)

        # Topics to avoid - check all entries with avoid-related keys
        avoid_topics = []
        for entry in self._entries[KnowledgeCategory.PERSONALITY]:
            if "avoid" in entry.key.lower():
                avoid_topics.append(entry.value)

        # Conversation starters
        conversation = {
            "recent_news": news_mentions[:10],  # Limit to 10
            "shared_interests": list(set(interests))[:10],
            "pain_points": list(set(pain_points)),
            "topics_to_avoid": list(set(avoid_topics)),
            "ice_breakers": list(set(ice_breakers))[:5],  # Top 5
        }

        # Social profiles - look in SOCIAL category
        social = {}
        for entry in self._entries[KnowledgeCategory.SOCIAL]:
            key = entry.key.lower()
            if "linkedin" in key:
                social["linkedin"] = entry.value
            elif "twitter" in key or "x_" in key:
                social["twitter"] = entry.value
            elif "github" in key:
                social["github"] = entry.value
            elif "blog" in key:
                social["blog"] = entry.value
            elif "_url" in key or "_profile" in key:
                platform = key.replace("_url", "").replace("_profile", "")
                social[platform] = entry.value

        # Get executive summary and recommended approach from synthesis agent
        executive_summary = get_best("personality", "executive_summary")
        recommended_approach = get_best("personality", "recommended_approach")

        # Calculate confidence
        all_entries = self.all_entries()
        avg_confidence = (
            sum(e.confidence for e in all_entries) / len(all_entries) if all_entries else 0
        )

        # Also check for explicit report confidence
        report_conf = self.get("personality", "report_confidence")
        if report_conf:
            avg_confidence = (avg_confidence + float(report_conf.value)) / 2

        # Collect sources - filter out None values
        sources = list(set(e.source_url for e in all_entries if e.source_url))

        return {
            "professional_background": professional,
            "personality_profile": personality,
            "conversation_starters": conversation,
            "social_profiles": social,
            "executive_summary": executive_summary,
            "recommended_approach": recommended_approach,
            "communication_tips": comm_tips[:5],  # Top 5 tips
            "confidence_score": round(avg_confidence, 2),
            "data_sources": sources,
        }

    def __len__(self) -> int:
        return sum(len(e) for e in self._entries.values())

    def __repr__(self) -> str:
        counts = {c.value: len(e) for c, e in self._entries.items() if e}
        return f"KnowledgeBase({len(self)} entries: {counts})"
