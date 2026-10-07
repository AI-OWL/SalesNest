"""News item lookup shared by the news lenses and by Drops that share an item.

Imports nothing from deal_feed, so the deal feed can use it without a cycle.
"""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from .catalog import CATEGORY_LABELS
from .news import MAX_COMPANY_ORGS, NewsRow, safe_source_url
from .repository import NewsRepository

REF_COLUMNS = {"market": "market_news_id", "company": "company_news_id", "store": "store_pulse_id"}


def market_news_row(row) -> NewsRow:
    return NewsRow(
        kind="market",
        id=row.id,
        lens="industry",
        subject=row.industry,
        headline=row.headline,
        summary=row.summary,
        category_label=CATEGORY_LABELS.get(row.category),
        source_name=row.source_name,
        source_url=safe_source_url(row.source_url),
        at=row.published_at or row.retrieved_at,
    )


def company_news_row(row) -> NewsRow:
    return NewsRow(
        kind="company",
        id=row.id,
        lens=row.lens,
        subject=row.subject,
        headline=row.headline,
        summary=row.summary or "",
        category_label=None,
        source_name=row.source_name,
        source_url=safe_source_url(row.source_url),
        at=row.sort_at,
    )


def store_news_row(row) -> NewsRow:
    return NewsRow(
        kind="store",
        id=row.id,
        lens="store",
        subject="Store data",
        headline=row.headline,
        summary=row.summary,
        category_label=CATEGORY_LABELS.get(row.category),
        source_name=None,
        source_url=None,
        at=row.computed_at,
    )


def resolve_news_row(
    repo: NewsRepository,
    kind: str,
    item_id: UUID,
    *,
    readable: list[UUID],
    store_dealership: Optional[UUID] = None,
) -> Optional[NewsRow]:
    """The one visibility rule for reading and sharing an item.
    market: the industry of a dealer the caller reads. company: an organization the caller reads.
    store: a dealer the caller reads, and when sharing, only the dealer the numbers belong to."""
    if not readable:
        return None
    if kind == "market":
        industries = {
            repo.company_profile(org_id)["industry"] for org_id in readable[:MAX_COMPANY_ORGS]
        }
        for industry in industries:
            row = repo.market_item(item_id, industry)
            if row is not None:
                return market_news_row(row)
        return None
    if kind == "company":
        row = repo.company_item(item_id, readable)
        return company_news_row(row) if row is not None else None
    if kind == "store":
        allowed = [store_dealership] if store_dealership is not None else readable
        if store_dealership is not None and store_dealership not in readable:
            return None
        row = repo.store_item(item_id, allowed)
        return store_news_row(row) if row is not None else None
    return None
