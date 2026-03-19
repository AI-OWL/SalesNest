import re
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urlparse

from .identity_card import IdentityCard, _normalize_linkedin_profile_url


@dataclass
class GateResult:
    action: str  # "allow" | "block" | "downgrade"
    reason: str
    confidence_penalty: float = 0.0


NEUTRAL_DOMAINS = {
    # Social
    "linkedin.com",
    "twitter.com",
    "x.com",
    "facebook.com",
    "github.com",
    "github.io",
    "medium.com",
    "substack.com",
    "youtube.com",
    "reddit.com",
    "quora.com",
    "wikipedia.org",
    # News / media
    "reuters.com",
    "bloomberg.com",
    "techcrunch.com",
    "forbes.com",
    "wsj.com",
    "nytimes.com",
    "bbc.com",
    "cnn.com",
    "businessinsider.com",
    "cnbc.com",
    "theverge.com",
    "venturebeat.com",
    "wired.com",
    "arstechnica.com",
    # Business info
    "crunchbase.com",
    "glassdoor.com",
    "indeed.com",
    "sec.gov",
    "pitchbook.com",
}

AGGREGATOR_DOMAINS = {
    "zoominfo.com",
    "rocketreach.co",
    "apollo.io",
    "lusha.com",
    "signalhire.com",
    "contactout.com",
    "leadiq.com",
    "clearbit.com",
    "hunter.io",
    "snov.io",
    "getprospect.com",
    "skrapp.io",
}


def _domain_matches(host: Optional[str], domain: str) -> bool:
    """Match `domain` against `host`, allowing subdomains.

    Returns True when host == domain OR host is a subdomain like
    `a.b.domain.com` for domain `domain.com`.
    """
    if not host:
        return False
    host_norm = host.lower().lstrip(".")
    domain_norm = domain.lower().lstrip(".")
    return host_norm == domain_norm or host_norm.endswith("." + domain_norm)


def _domain_in_set(host: Optional[str], domains: set[str]) -> bool:
    return any(_domain_matches(host, d) for d in domains)


def _get_domain(source_url: Optional[str]) -> Optional[str]:
    """Extract bare domain from a source URL."""
    if not source_url:
        return None
    parsed = urlparse(source_url.strip())
    host = parsed.hostname or ""
    if host.startswith("www."):
        host = host[4:]
    return host or None


def check_identity(
    card: IdentityCard,
    category: str,
    key: str,
    value: object,
    confidence: float,
    source_url: Optional[str],
    agent_name: str,
) -> GateResult:
    """
    Identity verification gate applied on every add_knowledge() call.

    Design principle:
    - Block ONLY when we can prove the fact is about a different person.
    - Otherwise, allow or downgrade confidence so synthesis can decide.
    """
    cat = (category or "").lower()
    key_lower = (key or "").lower()
    # `value` comes from model tool calls and isn't guaranteed to be a string.
    # Coerce early so downstream `.lower()`/tokenization/company-matching is safe.
    value_str = "" if value is None else str(value)
    value_lower = value_str.lower()

    # Check 1 — Pass-through categories. Company/other are not person-specific.
    if cat in {"company", "other"}:
        return GateResult(action="allow", reason="Non-personal category")

    source_domain = _get_domain(source_url) if source_url else None

    # Check 2 — LinkedIn profile mismatch (HARD BLOCK) or confirmed match (ALLOW).
    if source_url:
        normalized_linkedin = _normalize_linkedin_profile_url(source_url)
        if normalized_linkedin:
            if card.linkedin_handle and normalized_linkedin != card.linkedin_handle:
                linkedin_accessible = getattr(card, "linkedin_accessible", True)
                if linkedin_accessible:
                    return GateResult(
                        action="block",
                        reason=(
                            "LinkedIn profile mismatch: source URL is a different "
                            "linkedin.com/in profile than the IdentityCard anchor"
                        ),
                    )

                # Confirmed LinkedIn was blocked/inaccessible, so we relax the
                # LinkedIn-vs-LinkedIn hard block to a small downgrade when the
                # evidence matches CRM anchors.
                company_anchor_match = card.company_matches(value_str)
                job_title_anchor_match = (
                    bool(card.job_title) and card.job_title.lower() in value_lower
                )

                if company_anchor_match or job_title_anchor_match:
                    return GateResult(
                        action="downgrade",
                        reason=(
                            "Confirmed LinkedIn blocked; relaxing LinkedIn-only gate "
                            "because the fact appears anchored to lead company/title"
                        ),
                        confidence_penalty=0.15,
                    )

                return GateResult(
                    action="block",
                    reason=(
                        "LinkedIn profile mismatch and no anchor evidence available "
                        "(confirmed LinkedIn was blocked)"
                    ),
                )
            if card.linkedin_handle and normalized_linkedin == card.linkedin_handle:
                return GateResult(
                    action="allow",
                    reason="Matched confirmed LinkedIn profile",
                )

    identity_critical_keys = {"current_role", "current_company"}

    # Check 3 — Wrong company's website for identity-critical facts (HARD BLOCK).
    if (
        source_domain
        and card.company_domain
        and not _domain_in_set(source_domain, NEUTRAL_DOMAINS)
        and not _domain_in_set(source_domain, AGGREGATOR_DOMAINS)
        and not card.domain_matches(source_url or "")
        and key_lower in identity_critical_keys
    ):
        return GateResult(
            action="block",
            reason=(
                "Identity-critical fact sourced from domain that does not match the "
                "lead's company domain and is not a neutral or aggregator domain"
            ),
        )

    # Check 4 — Domain mismatch for NON-identity-critical facts (SOFT DOWNGRADE).
    if (
        source_domain
        and card.company_domain
        and not _domain_in_set(source_domain, NEUTRAL_DOMAINS)
        and not _domain_in_set(source_domain, AGGREGATOR_DOMAINS)
        and not card.domain_matches(source_url or "")
        and key_lower not in identity_critical_keys
    ):
        return GateResult(
            action="downgrade",
            reason=(
                "Domain mismatch for non-identity-critical fact; allowing with small "
                "confidence penalty"
            ),
            confidence_penalty=0.1,
        )

    # Check — Neutral domain content plausibility (SOFT DOWNGRADE).
    # Prevents same-name collisions when the lead's company isn't referenced
    # in social/blog/professional profile text coming from neutral domains.
    if (
        source_domain
        and _domain_in_set(source_domain, NEUTRAL_DOMAINS)
        and card.company_name
        and cat in {"personality", "interests", "professional"}
        # `current_role` is typically stored as a job title only (no company text),
        # while the lead's company is stored separately in `current_company`.
        and key_lower not in {"skill", "interest", "current_role"}
    ):
        # Fast path: company mention anywhere in the stored value text.
        mentions_company = card.company_matches(value_str)

        # If the value is a long snippet, also check smaller segments where a
        # company name is more likely to appear as a coherent phrase.
        if not mentions_company and value_str:
            for chunk in re.split(r"[-–—|/,:;()\[\]\n]+", value_str):
                if len(chunk) < 3:
                    continue
                if card.company_matches(chunk):
                    mentions_company = True
                    break

        if not mentions_company:
            return GateResult(
                action="downgrade",
                reason="neutral source, company not mentioned in content",
                confidence_penalty=0.15,
            )

    # Check 5 — Aggregator source (SOFT DOWNGRADE).
    if source_domain and _domain_in_set(source_domain, AGGREGATOR_DOMAINS):
        return GateResult(
            action="downgrade",
            reason="Aggregator domain source (mixed profiles risk)",
            confidence_penalty=0.1,
        )

    # Check 6 — No source URL (SOFT DOWNGRADE), except for personality inferences.
    if not source_url and cat != "personality":
        return GateResult(
            action="downgrade",
            reason="No source_url provided for non-personality fact",
            confidence_penalty=0.1,
        )

    # Check 7 — Company name mismatch for current_company (SOFT DOWNGRADE).
    if card.company_name and key_lower == "current_company":
        if not card.company_matches(value_str):
            return GateResult(
                action="downgrade",
                reason="Value company does not match IdentityCard company/past_companies",
                confidence_penalty=0.15,
            )

    # Check 8 — Default allow.
    return GateResult(action="allow", reason="No identity conflicts detected")
