from __future__ import annotations

from dataclasses import dataclass, field
from typing import List, Optional, Set
from urllib.parse import urlparse

# Personal email domains that should NOT be used for company matching
PERSONAL_EMAIL_DOMAINS: Set[str] = {
    "gmail.com",
    "yahoo.com",
    "yahoo.co.uk",
    "hotmail.com",
    "outlook.com",
    "outlook.co.uk",
    "live.com",
    "live.co.uk",
    "msn.com",
    "aol.com",
    "icloud.com",
    "me.com",
    "protonmail.com",
    "proton.me",
    "hey.com",
    "fastmail.com",
    "tutanota.com",
    "zoho.com",
    "ymail.com",
}


def _normalize_whitespace(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    return " ".join(value.split()).strip()


def _normalize_linkedin_profile_url(url: Optional[str]) -> Optional[str]:
    """
    Normalize a LinkedIn profile URL to the canonical form:
    'linkedin.com/in/<handle>'

    Returns None if the URL is not a profile URL.
    """
    if not url:
        return None

    u = url.strip().lower()
    # Drop scheme
    if u.startswith("http://"):
        u = u[len("http://") :]
    elif u.startswith("https://"):
        u = u[len("https://") :]

    # Drop common prefixes
    if u.startswith("www."):
        u = u[len("www.") :]

    # Strip query params / fragment and trailing slash
    u = u.split("?", 1)[0].split("#", 1)[0].rstrip("/")

    # Expect: "<host>/<path...>" (works even when scheme is absent)
    if "/" not in u:
        return None
    host, path = u.split("/", 1)
    host = host.rstrip(".")
    path = "/" + path

    # Accept any <subdomain>.linkedin.com and canonicalize to linkedin.com
    if not (host == "linkedin.com" or host.endswith(".linkedin.com")):
        return None

    # Profile URLs of interest: `/in/<handle>`
    if not path.startswith("/in/"):
        return None

    parts = path.strip("/").split("/")
    if len(parts) < 2:
        return None
    handle = parts[1]
    if not handle:
        return None

    return f"linkedin.com/in/{handle}"


def _extract_domain(value: Optional[str]) -> Optional[str]:
    if not value:
        return None

    value = value.strip()
    # If it's already a bare domain, just normalize casing / www.
    if "://" not in value:
        host = value.lower()
        if host.startswith("www."):
            host = host[4:]
        return host or None

    parsed = urlparse(value)
    host = (parsed.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    return host or None


def _extract_email_domain(email: Optional[str]) -> Optional[str]:
    if not email or "@" not in email:
        return None
    domain = email.rsplit("@", 1)[1].strip().lower()
    return domain or None


def _normalize_company_name(name: Optional[str]) -> Optional[str]:
    if not name:
        return None

    suffixes = {
        "inc",
        "inc.",
        "llc",
        "l.l.c.",
        "corp",
        "corp.",
        "corporation",
        "ltd",
        "ltd.",
        "technologies",
        "technology",
        "solutions",
        "company",
        "co",
        "co.",
        "group",
        "holdings",
        "partners",
        "services",
        "consulting",
        "systems",
        "software",
        "labs",
        "tech",
    }

    cleaned = _normalize_whitespace(name)
    if not cleaned:
        return None

    parts = cleaned.split()
    # Strip suffixes from the end
    while parts and parts[-1].rstrip(",.").lower() in suffixes:
        parts.pop()

    return " ".join(parts).lower() if parts else cleaned.lower()


@dataclass
class IdentityCard:
    """
    Identity "passport" for the lead.

    Built once from CRM data at the start of research and then used to:
    - Anchor agent prompts
    - Gate add_knowledge facts
    - Decide research path (A/B) based on LinkedIn availability
    """

    name: str
    name_lower: str

    linkedin_handle: Optional[str] = None

    email: Optional[str] = None
    email_domain: Optional[str] = None
    is_personal_email: bool = False

    company_name: Optional[str] = None
    company_name_lower: Optional[str] = None

    company_domain: Optional[str] = None

    job_title: Optional[str] = None
    past_companies: List[str] = field(default_factory=list)

    name_variants: Set[str] = field(default_factory=set)
    research_path: str = "B"  # "A" if LinkedIn confirmed, else "B"
    # Tracks whether the confirmed LinkedIn profile was actually reachable.
    # When False, we relax LinkedIn-vs-LinkedIn hard blocks to still allow
    # enrichment from other sources and matching LinkedIn candidates.
    linkedin_accessible: bool = True

    def company_matches(self, candidate: str) -> bool:
        """
        Fuzzy company matching against current and past companies.
        Case-insensitive, ignores common suffixes, and allows substring matches.
        """
        if not candidate:
            return False

        norm_candidate = _normalize_company_name(candidate)
        if not norm_candidate:
            return False

        # Current company
        if self.company_name_lower and norm_candidate in self.company_name_lower:
            return True
        if self.company_name_lower and self.company_name_lower in norm_candidate:
            return True

        # Past companies
        for pc in self.past_companies:
            norm_pc = _normalize_company_name(pc)
            if not norm_pc:
                continue
            if norm_candidate in norm_pc or norm_pc in norm_candidate:
                return True

        return False

    def domain_matches(self, url: str) -> bool:
        """Check whether the URL's domain matches the company_domain."""
        if not self.company_domain:
            return False
        source_domain = _extract_domain(url)
        if not source_domain:
            return False
        # Accept legitimate subdomains (e.g., `careers.company.com`).
        domain = self.company_domain.lower().lstrip(".")
        host = source_domain.lower().lstrip(".")
        return host == domain or host.endswith("." + domain)

    def promote_to_path_a(self, linkedin_handle: str) -> None:
        """Promote this identity to Path A when a verified LinkedIn is found."""
        normalized = _normalize_linkedin_profile_url(linkedin_handle) or linkedin_handle.strip()
        self.linkedin_handle = normalized
        self.research_path = "A"

    def downgrade_to_path_b(self) -> None:
        """
        Downgrade from Path A to Path B when LinkedIn scraping fails.
        We keep linkedin_handle as a hint but no longer treat it as a hard anchor.
        """
        self.research_path = "B"

    def add_past_company(self, company: str) -> None:
        company = _normalize_whitespace(company)
        if not company:
            return
        if company not in self.past_companies:
            self.past_companies.append(company)

    def to_prompt_block(self) -> str:
        """Render this identity card as a clearly delimited text block for prompts."""
        lines = ["===== IDENTITY CARD (GROUND TRUTH) ====="]
        lines.append(f"Name: {self.name}")

        if self.company_name:
            lines.append(f"Company: {self.company_name}")
        if self.company_domain:
            lines.append(f"Company domain: {self.company_domain}")
        if self.email:
            lines.append(f"Email: {self.email}")
        if self.email_domain:
            lines.append(f"Email domain: {self.email_domain}")
        if self.job_title:
            lines.append(f"Job title: {self.job_title}")
        if self.linkedin_handle:
            # Agents downstream are expected to call `view_page()` which uses `httpx`
            # and therefore requires a fully-qualified URL.
            linkedin_value = self.linkedin_handle
            if not linkedin_value.startswith(("http://", "https://")):
                if linkedin_value.startswith("linkedin.com/"):
                    linkedin_value = "https://www." + linkedin_value
                else:
                    linkedin_value = "https://" + linkedin_value
            lines.append(f"LinkedIn: {linkedin_value}")
        if self.past_companies:
            lines.append(f"Past companies: {', '.join(self.past_companies)}")

        lines.append(f"Research path: {self.research_path}")

        if self.research_path == "A":
            lines.append(
                "Path A means: Confirmed LinkedIn profile is available. "
                "Use it as a strong identity anchor, but still search broadly. "
                "Store all facts you find with honest confidence scores."
            )
        else:
            lines.append(
                "Path B means: No confirmed LinkedIn yet. LinkedIn discovery agent "
                "will run first. After that, research normally. Store all facts you "
                "find with honest confidence scores."
            )

        lines.append("===== END IDENTITY CARD =====")
        return "\n".join(lines)


def build_identity_card(
    name: str,
    company: Optional[str],
    email: Optional[str],
    linkedin_url: Optional[str],
    job_title: Optional[str],
    website: Optional[str],
) -> IdentityCard:
    """
    Factory to build an IdentityCard from CRM-style lead fields.
    """
    cleaned_name = _normalize_whitespace(name) or name.strip()
    name_lower = cleaned_name.lower()

    linkedin_handle = _normalize_linkedin_profile_url(linkedin_url) if linkedin_url else None

    # Email + domain
    email = _normalize_whitespace(email) if email else None
    raw_email_domain = _extract_email_domain(email) if email else None

    is_personal_email = raw_email_domain in PERSONAL_EMAIL_DOMAINS if raw_email_domain else False
    email_domain = None if is_personal_email else raw_email_domain

    # Company name normalization
    company_clean = _normalize_whitespace(company) if company else None
    company_name_lower = _normalize_company_name(company_clean) if company_clean else None

    # Company domain priority: website field, then corporate email domain
    website_domain = _extract_domain(website) if website else None
    company_domain = website_domain or email_domain

    # Name variants
    variants: Set[str] = {name_lower}
    parts = cleaned_name.split()
    if len(parts) >= 2:
        first = parts[0].lower()
        last = parts[-1].lower()
        variants.add(f"{first} {last}")
        variants.add(f"{last}, {first}")

    research_path = "A" if linkedin_handle else "B"

    return IdentityCard(
        name=cleaned_name,
        name_lower=name_lower,
        linkedin_handle=linkedin_handle,
        linkedin_accessible=True,
        email=email,
        email_domain=email_domain,
        is_personal_email=is_personal_email,
        company_name=company_clean,
        company_name_lower=company_name_lower,
        company_domain=company_domain,
        job_title=job_title,
        past_companies=[],
        name_variants=variants,
        research_path=research_path,
    )
