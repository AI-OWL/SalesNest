"""
Knowledge Base - Structured storage for research findings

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
    SEARCH = "search"
    WEBPAGE = "webpage"
    INFERENCE = "inference"
    USER_PROVIDED = "user"


class KnowledgeEntry(BaseModel):
    category: KnowledgeCategory
    key: str
    value: Any
    confidence: float = Field(default=0.5, ge=0.0, le=1.0)
    source_url: Optional[str] = None
    source_type: SourceType = SourceType.INFERENCE
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    agent: Optional[str] = None
    gate_note: Optional[str] = None

    class Config:
        use_enum_values = True

    def __str__(self) -> str:
        return f"{self.category}:{self.key}={self.value} ({self.confidence:.0%})"


class KnowledgeBase:
    def __init__(self):
        self._entries: Dict[KnowledgeCategory, List[KnowledgeEntry]] = {
            cat: [] for cat in KnowledgeCategory
        }
        self._seen: Set[str] = set()

    def add(self, entry: KnowledgeEntry) -> bool:
        cat = (
            KnowledgeCategory(entry.category) if isinstance(entry.category, str) else entry.category
        )
        existing = self._find_existing(cat, entry.key, entry.value)

        if existing:
            old_conf = existing.confidence
            same_source = (
                existing.source_url and entry.source_url and existing.source_url == entry.source_url
            )
            same_agent = existing.agent and entry.agent and existing.agent == entry.agent
            if same_source or same_agent:
                boost = entry.confidence * 0.05
            else:
                boost = entry.confidence * 0.2
            existing.confidence = min(0.95, existing.confidence + boost)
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
        gate_note: Optional[str] = None,
    ) -> bool:
        entry = KnowledgeEntry(
            category=KnowledgeCategory(category),
            key=key,
            value=value,
            confidence=confidence,
            source_url=source_url,
            source_type=SourceType(source_type),
            agent=agent,
            gate_note=gate_note,
        )
        return self.add(entry)

    def _find_existing(
        self, category: KnowledgeCategory, key: str, value: Any
    ) -> Optional[KnowledgeEntry]:
        for entry in self._entries[category]:
            if entry.key == key and self._values_match(entry.value, value):
                return entry
        return None

    def _values_match(self, v1: Any, v2: Any) -> bool:
        if v1 == v2:
            return True
        if isinstance(v1, str) and isinstance(v2, str):
            return v1.lower().strip() == v2.lower().strip()
        return False

    def get(self, category: str, key: str) -> Optional[KnowledgeEntry]:
        cat = KnowledgeCategory(category)
        entries = [e for e in self._entries[cat] if e.key == key]
        if not entries:
            return None
        # Prefer higher confidence; break ties with most recent timestamp
        return max(entries, key=lambda e: (e.confidence, e.timestamp))

    def get_all(self, category: str) -> List[KnowledgeEntry]:
        return list(self._entries[KnowledgeCategory(category)])

    def get_value(self, category: str, key: str, default: Any = None) -> Any:
        entry = self.get(category, key)
        return entry.value if entry else default

    def merge(self, other: "KnowledgeBase") -> None:
        for cat in KnowledgeCategory:
            for entry in other._entries[cat]:
                self.add(entry)

    def all_entries(self) -> List[KnowledgeEntry]:
        result = []
        for entries in self._entries.values():
            result.extend(entries)
        return result

    def to_summary(self) -> str:
        lines = ["Knowledge Base:"]
        for cat in KnowledgeCategory:
            entries = self._entries[cat]
            if entries:
                lines.append(f"\n## {cat.value.title()}")
                for entry in sorted(entries, key=lambda e: -e.confidence):
                    if entry.gate_note:
                        lines.append(
                            f"  - {entry.key}: {entry.value} "
                            f"[{entry.confidence:.0%}, note: {entry.gate_note}]"
                        )
                    else:
                        lines.append(
                            f"  - {entry.key}: {entry.value} [{entry.confidence:.0%}]"
                        )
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
            entries = [e for e in self._entries[KnowledgeCategory(cat)] if e.key.startswith(prefix)]
            return [e.value for e in sorted(entries, key=lambda e: -e.confidence)]

        # Debug log
        logger.info("=== Knowledge base contents for report generation ===")
        for cat in KnowledgeCategory:
            entries = self._entries[cat]
            if entries:
                logger.info(f"  {cat.value}:")
                for e in entries:
                    val_preview = e.value[:100] if isinstance(e.value, str) else str(e.value)
                    logger.info(f"    - {e.key}: {val_preview}")

        # ── Skills ───────────────────────────────────────────────────────
        skills = (
            get_all_values("professional", "skill")
            + get_all_values("professional", "skills")
            + get_values_by_prefix("professional", "skill_")
        )

        # ── Career history ───────────────────────────────────────────────
        career_history = []
        for entry in self._entries[KnowledgeCategory.PROFESSIONAL]:
            key_lower = entry.key.lower()

            # Keys that represent full career-history records (role + company + dates)
            role_like_keys = {
                "career_history",
                "past_roles",
                "past_role",
                "previous_role",
                "former_role",
                "job_history",
                "work_history",
                "job_title",
                "job_titles",
            }
            # Keys that are primarily company names, not titles
            company_only_keys = {
                "previous_company",
                "former_company",
            }

            is_career = (
                key_lower in role_like_keys
                or key_lower in company_only_keys
                or key_lower.startswith("role_")
                or key_lower.startswith("position_")
                or key_lower.startswith("past_")
                or key_lower.startswith("former_")
                or key_lower.startswith("previous_")
            )

            if not is_career:
                continue

            if isinstance(entry.value, dict):
                career_history.append(entry.value)
            elif isinstance(entry.value, str):
                if key_lower in company_only_keys:
                    # Treat string value as company, no explicit title
                    career_history.append(
                        {
                            "title": None,
                            "company": entry.value,
                            "source_url": entry.source_url,
                        }
                    )
                else:
                    career_history.append(
                        {
                            "title": entry.value,
                            "company": None,
                            "source_url": entry.source_url,
                        }
                    )

        # ── Education ────────────────────────────────────────────────────
        # Simple pass-through, dedup by exact lowercase value only.
        education = []
        seen_edu = set()
        for entry in self._entries[KnowledgeCategory.EDUCATION]:
            val = str(entry.value).strip() if entry.value else ""
            if not val:
                continue
            dedup = val.lower().strip()
            if dedup in seen_edu:
                continue
            seen_edu.add(dedup)

            if isinstance(entry.value, dict):
                education.append(entry.value)
            elif isinstance(entry.value, str):
                education.append(
                    {
                        "description": entry.value,
                        "source_url": entry.source_url,
                    }
                )

        # ── Professional background ──────────────────────────────────────
        professional = {
            "current_role": get_best("professional", "current_role")
            or get_best("professional", "headline"),
            "current_company": get_best("professional", "current_company")
            or get_best("company", "name"),
            "years_experience": get_best("professional", "years_experience")
            or get_best("professional", "years_at_company"),
            "skills": list(set(skills)),
            "career_history": career_history,
            "education": education,
            "certifications": get_all_values("professional", "certification")
            + get_values_by_prefix("professional", "cert_"),
            "confidence": 0.0,
        }

        # ── Personality ──────────────────────────────────────────────────
        disc_entry = (
            self.get("personality", "disc_type")
            or self.get("personality", "disc_assessment")
            or self.get("personality", "predicted_disc_type")
        )
        disc_value = disc_entry.value if disc_entry else None
        disc_confidence = disc_entry.confidence if disc_entry else 0.0

        comm_tips = get_values_by_prefix("personality", "communication_tip") + get_all_values(
            "personality", "communication_tips"
        )

        ice_breakers = (
            get_values_by_prefix("personality", "ice_breaker")
            + get_all_values("personality", "ice_breakers")
            + get_all_values("personality", "conversation_starter")
        )

        interests = (
            get_all_values("interests", "interest")
            + get_all_values("personality", "interests")
            + get_values_by_prefix("interests", "hobby")
        )

        values = get_all_values("personality", "value") + get_all_values("personality", "values")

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

        # ── News ─────────────────────────────────────────────────────────
        news_mentions = []
        for entry in self._entries[KnowledgeCategory.NEWS]:
            news_mentions.append(entry.value if isinstance(entry.value, str) else str(entry.value))

        # ── Pain points ──────────────────────────────────────────────────
        pain_points = []
        for entry in self._entries[KnowledgeCategory.PROFESSIONAL]:
            if "pain" in entry.key.lower():
                pain_points.append(entry.value)
        for entry in self._entries[KnowledgeCategory.PERSONALITY]:
            if "pain" in entry.key.lower():
                pain_points.append(entry.value)

        # ── Topics to avoid ──────────────────────────────────────────────
        avoid_topics = []
        for entry in self._entries[KnowledgeCategory.PERSONALITY]:
            if "avoid" in entry.key.lower():
                avoid_topics.append(entry.value)

        conversation = {
            "recent_news": news_mentions[:10],
            "shared_interests": list(set(interests))[:10],
            "pain_points": list(set(pain_points)),
            "topics_to_avoid": list(set(avoid_topics)),
            "ice_breakers": list(set(ice_breakers))[:5],
        }

        # ── Social profiles ──────────────────────────────────────────────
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

        executive_summary = get_best("personality", "executive_summary")
        recommended_approach = get_best("personality", "recommended_approach")

        # ── Confidence ───────────────────────────────────────────────────
        all_entries = self.all_entries()
        avg_confidence = (
            sum(e.confidence for e in all_entries) / len(all_entries) if all_entries else 0
        )
        report_conf = self.get("personality", "report_confidence")
        if report_conf:
            avg_confidence = (avg_confidence + float(report_conf.value)) / 2

        sources = list(set(e.source_url for e in all_entries if e.source_url))

        # Section-level confidence and data gaps
        section_confidence: Dict[str, float] = {}
        data_gaps: List[str] = []
        for cat in KnowledgeCategory:
            entries = self._entries[cat]
            if not entries:
                section_confidence[cat.value] = 0.0
                data_gaps.append(cat.value)
                continue
            avg_cat_conf = sum(e.confidence for e in entries) / len(entries)
            section_confidence[cat.value] = avg_cat_conf
            if avg_cat_conf < 0.4:
                data_gaps.append(cat.value)

        return {
            "professional_background": professional,
            "personality_profile": personality,
            "conversation_starters": conversation,
            "social_profiles": social,
            "executive_summary": executive_summary,
            "recommended_approach": recommended_approach,
            "communication_tips": comm_tips[:5],
            "confidence_score": round(avg_confidence, 2),
            "data_sources": sources,
            "section_confidence": section_confidence,
            "data_gaps": data_gaps,
        }

    def __len__(self) -> int:
        return sum(len(e) for e in self._entries.values())

    def __repr__(self) -> str:
        counts = {c.value: len(e) for c, e in self._entries.items() if e}
        return f"KnowledgeBase({len(self)} entries: {counts})"
