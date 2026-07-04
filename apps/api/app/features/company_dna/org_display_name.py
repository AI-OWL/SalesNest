"""Canonical human-readable organization label for any client workspace."""

from __future__ import annotations

import re
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.company_dna import CompanyDna
from app.models.organizations import Organization
from app.models.profiles import Profile

_PLACEHOLDER_ORG_NAMES = frozenset(
    {
        "onboarding placeholder",
        "my company",
        "company",
        "your company",
        "your workspace",
        "client",
    }
)


def _clean(name: Any) -> str:
    return str(name or "").strip()


def _is_low_value_name(name: str) -> bool:
    n = _clean(name)
    if not n:
        return True
    return n.lower() in _PLACEHOLDER_ORG_NAMES


def _looks_like_slug(name: str) -> bool:
    n = _clean(name)
    if not n or " " in n:
        return False
    return bool(re.fullmatch(r"[a-z0-9][a-z0-9_-]*", n, flags=re.IGNORECASE)) and (
        "-" in n or "_" in n
    )


def _name_rank(name: str) -> int:
    n = _clean(name)
    if _is_low_value_name(n):
        return -1
    score = min(len(n), 80)
    if " " in n:
        score += 60
    if re.search(r"[A-Z]", n[1:]):
        score += 25
    if _looks_like_slug(n):
        score -= 40
    return score


def _pick_best_name(candidates: list[str]) -> str:
    best = ""
    best_score = -1
    seen: set[str] = set()
    for raw in candidates:
        n = _clean(raw)
        if not n:
            continue
        key = n.lower()
        if key in seen:
            continue
        seen.add(key)
        score = _name_rank(n)
        if score > best_score:
            best_score = score
            best = n
    return best


def _names_from_onboarding_data(od: Any) -> list[str]:
    if not isinstance(od, dict):
        return []
    out: list[str] = []
    display = _clean(od.get("organization_display_name"))
    if display:
        out.append(display)
    for bucket_key in ("company_identity", "team_onboarding_draft"):
        bucket = od.get(bucket_key)
        if isinstance(bucket, dict):
            ci = bucket.get("company_identity")
            if isinstance(ci, dict):
                name = _clean(ci.get("organization_name"))
                if name:
                    out.append(name)
            else:
                name = _clean(bucket.get("organization_name"))
                if name:
                    out.append(name)
    return out


def resolve_organization_display_name(
    db: Session,
    organization_id: UUID,
    *,
    dna: Optional[CompanyDna] = None,
    org: Optional[Organization] = None,
) -> str:
    """
    One label for headers, DNA cards, and dashboards — prefers admin-facing names
    over internal slugs (e.g. kia-coughlincars vs Coughlin Kia Pataskala).
    """
    if org is None:
        org = db.query(Organization).filter(Organization.id == organization_id).first()
    if dna is None:
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()

    profiles = (
        db.query(Profile)
        .filter(Profile.organization_id == organization_id)
        .order_by(Profile.updated_at.desc())
        .all()
    )

    candidates: list[str] = []
    for profile in profiles:
        candidates.extend(_names_from_onboarding_data(profile.onboarding_data))

    if dna and dna.company_name:
        candidates.append(_clean(dna.company_name))

    if org and org.name:
        candidates.append(_clean(org.name))

    picked = _pick_best_name(candidates)
    return picked or "Your company"
