"""
Candidate Scorer - Disambiguation layer for name collision prevention.

Addresses FM-2: Name Disambiguation Failure
  - James Green: 3 different people merged → 3/5 claims from wrong people
  - David Kim: "Apex" vs "Apax" — entire career from wrong person
  - Sai Charan Sudireddy: 3 LinkedIn profiles merged
  - Sarah Baker: 5+ people merged

The core problem: agents call add_knowledge() the instant they find data
without checking whether it belongs to the TARGET person or a different
person with the same name. This module scores every fact against the
target identity before allowing it into the knowledge base.

Integration point: _execute_tool() in orchestrator.py, wrapping add_knowledge.
"""

import logging
import re
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from typing import Dict, List, Optional, Set

logger = logging.getLogger(__name__)


@dataclass
class MatchResult:
    """Result of scoring a fact against the target identity"""

    score: float  # 0.0 (definitely wrong person) to 1.0 (definitely right person)
    is_match: bool  # True if score >= MATCH_THRESHOLD
    is_ambiguous: bool  # True if score is in the gray zone
    is_rejected: bool  # True if score < REJECT_THRESHOLD
    adjusted_confidence: float  # Original confidence * score (for ambiguous facts)
    reasons: List[str] = field(default_factory=list)

    MATCH_THRESHOLD = 0.6
    REJECT_THRESHOLD = 0.3


class CandidateScorer:
    """
    Scores incoming facts against the target identity to prevent
    data from wrong people entering the knowledge base.

    Usage:
        scorer = CandidateScorer(
            target_name="James Green",
            anchors={"company": "Acme Corp", "linkedin_url": "https://..."}
        )

        # In _execute_tool, before add_knowledge:
        match = scorer.score_fact(
            company_found="Acme Corp",
            source_url="https://linkedin.com/in/jamesgreen-acme",
        )
        if match.is_rejected:
            return "BLOCKED: wrong person"
    """

    def __init__(
        self,
        target_name: str,
        anchors: Optional[Dict[str, str]] = None,
    ):
        self.target_name = target_name.strip()
        self.target_name_lower = self.target_name.lower()
        self.target_name_parts = self._normalize_name_parts(self.target_name)
        self.anchors = anchors or {}

        # Known-good signals (confirmed to be our target)
        self._confirmed_urls: Set[str] = set()
        self._confirmed_companies: Set[str] = set()

        # Known-bad signals (confirmed to be wrong people)
        self._blocked_urls: Set[str] = set()
        self._blocked_names: Set[str] = set()
        self._blocked_companies: Set[str] = set()

        # Track disambiguation warnings for the report
        self.disambiguation_warnings: List[str] = []

        # Seed confirmed data from anchors
        if self.anchors.get("linkedin_url"):
            self._confirmed_urls.add(self.anchors["linkedin_url"].rstrip("/").lower())
        if self.anchors.get("company"):
            self._confirmed_companies.add(self.anchors["company"].lower())

    def score_fact(
        self,
        name_found: Optional[str] = None,
        company_found: Optional[str] = None,
        title_found: Optional[str] = None,
        source_url: Optional[str] = None,
        original_confidence: float = 0.8,
        is_career_history: bool = False,
    ) -> MatchResult:
        """
        Score whether a discovered fact likely belongs to our target person.

        Call this BEFORE storing anything in the knowledge base.

        Args:
            is_career_history: True when the fact is a past role / career
                transition. When True, company mismatch is NOT penalized
                because a different company is expected for past roles.
                Fixes FM-8: Sirisha at Accenture (2023) → TrueChoicePack (2025)
                was wrongly flagged as two different people.
        """
        score = 0.5  # Start neutral
        reasons = []

        # ── Check against blocked entities ───────────────────────────────
        if source_url and self._is_blocked_url(source_url):
            return MatchResult(
                score=0.0,
                is_match=False,
                is_ambiguous=False,
                is_rejected=True,
                adjusted_confidence=0.0,
                reasons=["Source URL is blocked (known wrong person)"],
            )

        if name_found and name_found.lower() in self._blocked_names:
            return MatchResult(
                score=0.0,
                is_match=False,
                is_ambiguous=False,
                is_rejected=True,
                adjusted_confidence=0.0,
                reasons=[f"Name '{name_found}' is blocked (known wrong person)"],
            )

        # ── Check against confirmed entities ─────────────────────────────
        if source_url and self._is_confirmed_url(source_url):
            score += 0.4
            reasons.append("Source URL is confirmed target")

        if company_found and self._is_confirmed_company(company_found):
            score += 0.25
            reasons.append(f"Company '{company_found}' matches confirmed target")

        # ── Name matching ────────────────────────────────────────────────
        if name_found:
            name_score = self._score_name_match(name_found)
            if name_score >= 0.9:
                # Name matches, but name alone is NOT sufficient when we have
                # anchors — the whole point of disambiguation
                if self.anchors.get("company") or self.anchors.get("linkedin_url"):
                    score += 0.05  # Small boost; anchor must also confirm
                    reasons.append(
                        f"Name matches target ({name_score:.0%}) — awaiting anchor confirmation"
                    )
                else:
                    score += 0.15
                    reasons.append(f"Name closely matches target ({name_score:.0%})")
            elif name_score >= 0.6:
                reasons.append(f"Name partially matches ({name_score:.0%})")
            elif name_score < 0.4:
                score -= 0.3
                reasons.append(f"Name is a poor match ({name_score:.0%})")

        # ── Company matching against anchors ─────────────────────────────
        if company_found and self.anchors.get("company"):
            company_sim = self._string_similarity(
                company_found.lower(), self.anchors["company"].lower()
            )
            if company_sim >= 0.95:
                score += 0.25
                reasons.append(f"Company matches anchor ({company_sim:.0%})")
            elif company_sim >= 0.7:
                # FM-2 specific: catch "Apex" vs "Apax" near-misses
                # These are the MOST dangerous — close enough to fool a human,
                # different enough to be a completely different company.
                if is_career_history:
                    # Near-miss for a past role — still accept as career history
                    reasons.append(
                        f"Company '{company_found}' differs from anchor "
                        f"'{self.anchors['company']}' — accepted as career history"
                    )
                else:
                    score += 0.05
                    reasons.append(
                        f"WARNING: Company '{company_found}' is similar but not identical "
                        f"to anchor '{self.anchors['company']}' ({company_sim:.0%}) — "
                        f"possible typo or different entity"
                    )
            else:
                if is_career_history:
                    # FM-8 FIX: Don't penalize company mismatch for past roles.
                    # Sirisha at Accenture India (2023) → TrueChoicePack (2025)
                    # is a career move, not two different people.
                    reasons.append(
                        f"Company '{company_found}' differs from anchor "
                        f"'{self.anchors['company']}' — accepted as career history"
                    )
                else:
                    score -= 0.15
                    reasons.append(
                        f"Company '{company_found}' doesn't match anchor "
                        f"'{self.anchors['company']}' ({company_sim:.0%})"
                    )

        # ── LinkedIn URL matching ────────────────────────────────────────
        if source_url and self.anchors.get("linkedin_url"):
            if self._urls_match(source_url, self.anchors["linkedin_url"]):
                score += 0.35
                reasons.append("LinkedIn URL matches anchor")

        # ── Clamp score ──────────────────────────────────────────────────
        score = max(0.0, min(1.0, score))

        # ── Determine match status ───────────────────────────────────────
        is_match = score >= MatchResult.MATCH_THRESHOLD
        is_rejected = score < MatchResult.REJECT_THRESHOLD
        is_ambiguous = not is_match and not is_rejected

        adjusted_confidence = (
            original_confidence if is_match else original_confidence * score
        )

        result = MatchResult(
            score=score,
            is_match=is_match,
            is_ambiguous=is_ambiguous,
            is_rejected=is_rejected,
            adjusted_confidence=round(adjusted_confidence, 3),
            reasons=reasons,
        )

        logger.info(
            f"Disambiguation score: name='{name_found}', company='{company_found}', "
            f"url='{source_url}', score={score:.2f}, match={is_match}, "
            f"rejected={is_rejected}, reasons={reasons}"
        )

        return result

    def confirm_identity(
        self,
        source_url: Optional[str] = None,
        company: Optional[str] = None,
    ) -> None:
        """Mark a source or company as confirmed-correct for the target."""
        if source_url:
            self._confirmed_urls.add(source_url.rstrip("/").lower())
            logger.info(f"Confirmed URL for target: {source_url}")
        if company:
            self._confirmed_companies.add(company.lower())
            logger.info(f"Confirmed company for target: {company}")

    def block_identity(
        self,
        source_url: Optional[str] = None,
        name: Optional[str] = None,
        company: Optional[str] = None,
        reason: str = "",
    ) -> None:
        """Mark a source, name, or company as belonging to a WRONG person."""
        if source_url:
            self._blocked_urls.add(source_url.rstrip("/").lower())
        if name:
            self._blocked_names.add(name.lower())
        if company:
            self._blocked_companies.add(company.lower())

        warning = f"Blocked wrong identity: url={source_url}, name={name}, company={company}"
        if reason:
            warning += f" — {reason}"
        self.disambiguation_warnings.append(warning)
        logger.info(warning)

    # ── Private helpers ──────────────────────────────────────────────────

    def _score_name_match(self, found_name: str) -> float:
        """Score how well a found name matches the target."""
        found_lower = found_name.lower().strip()
        target_lower = self.target_name_lower

        # Exact match
        if found_lower == target_lower:
            return 1.0

        found_parts = self._normalize_name_parts(found_name)
        target_parts = self.target_name_parts

        # All target parts appear in found name (e.g., "Venkata Ram Terli" for "Ram Terli")
        if target_parts and all(tp in found_parts for tp in target_parts):
            extra_parts = len(found_parts) - len(target_parts)
            if extra_parts <= 1:
                return 0.85  # Likely same person with middle name
            else:
                return 0.6  # More uncertain

        # All found parts appear in target (subset)
        if found_parts and all(fp in target_parts for fp in found_parts):
            return 0.8

        # Fuzzy match on full string
        return SequenceMatcher(None, found_lower, target_lower).ratio()

    def _normalize_name_parts(self, name: str) -> Set[str]:
        """Break name into normalized parts for comparison"""
        parts = name.lower().strip().split()
        noise = {"mr", "ms", "mrs", "dr", "jr", "sr", "ii", "iii", "phd", "md"}
        return {p.strip(".,") for p in parts if p.strip(".,") not in noise}

    def _string_similarity(self, a: str, b: str) -> float:
        return SequenceMatcher(None, a, b).ratio()

    def _urls_match(self, url1: str, url2: str) -> bool:
        def normalize(u: str) -> str:
            u = u.lower().rstrip("/")
            u = re.sub(r"^https?://(www\.)?", "", u)
            return u

        return normalize(url1) == normalize(url2)

    def _is_blocked_url(self, url: str) -> bool:
        return url.rstrip("/").lower() in self._blocked_urls

    def _is_confirmed_url(self, url: str) -> bool:
        return url.rstrip("/").lower() in self._confirmed_urls

    def _is_confirmed_company(self, company: str) -> bool:
        return company.lower() in self._confirmed_companies