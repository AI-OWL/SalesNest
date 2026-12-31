"""Scope, domain, citation, and assignment helpers."""

from __future__ import annotations

import re
from typing import Iterable, List, Sequence, Set
from urllib.parse import urlparse
from uuid import UUID

INVENTED_CLAIM_RE = re.compile(
    r"\b(\d+(\.\d+)?\s*%\s*APR|guaranteed approval|unverified incentive)\b",
    re.I,
)


def hostname(url: str) -> str:
    try:
        host = urlparse(url).hostname or ""
        return host.lower().removeprefix("www.")
    except Exception:
        return ""


def domain_allowed(url: str, allowed: Sequence[str], blocked: Sequence[str]) -> bool:
    host = hostname(url)
    if not host:
        return False
    blocked_set = {item.lower().lstrip(".") for item in blocked if item}
    allowed_set = {item.lower().lstrip(".") for item in allowed if item}
    if any(host == item or host.endswith(f".{item}") for item in blocked_set):
        return False
    if allowed_set and not any(host == item or host.endswith(f".{item}") for item in allowed_set):
        return False
    return True


def citation_coverage(modules: Sequence[dict], require_citations: bool) -> float:
    if not modules:
        return 0.0
    cited = 0
    for module in modules:
        citations = module.get("citations") or module.get("citations_json") or []
        points = module.get("key_talking_points") or []
        if citations:
            cited += 1
        elif not require_citations and points:
            cited += 1
    return round(100.0 * cited / max(1, len(modules)), 2)


def contains_out_of_scope(text: str, rules: Iterable[str]) -> List[str]:
    blob = (text or "").lower()
    hits: List[str] = []
    for rule in rules:
        token = (rule or "").strip().lower()
        if token and token in blob:
            hits.append(rule)
    if INVENTED_CLAIM_RE.search(text or ""):
        hits.append("Invented APR or unverified incentive")
    return hits


def rrf_fuse(rank_lists: Sequence[Sequence[str]], *, k: int = 60) -> List[str]:
    scores: dict[str, float] = {}
    for ranks in rank_lists:
        for index, item_id in enumerate(ranks, start=1):
            scores[item_id] = scores.get(item_id, 0.0) + 1.0 / (k + index)
    return [
        item_id for item_id, _ in sorted(scores.items(), key=lambda pair: pair[1], reverse=True)
    ]


def dedupe_learners(
    team_member_ids: Sequence[Sequence[UUID]], user_ids: Sequence[UUID]
) -> List[UUID]:
    seen: Set[UUID] = set()
    ordered: List[UUID] = []
    for group in team_member_ids:
        for user_id in group:
            if user_id not in seen:
                seen.add(user_id)
                ordered.append(user_id)
    for user_id in user_ids:
        if user_id not in seen:
            seen.add(user_id)
            ordered.append(user_id)
    return ordered


def can_publish(modules: Sequence[dict]) -> bool:
    if not modules:
        return False
    return all((module.get("approval_status") == "approved") for module in modules)


def closed_book_blocked(grounding_mode: str, indexed_chunk_count: int) -> bool:
    return grounding_mode == "closed_book" and indexed_chunk_count <= 0
