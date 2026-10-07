"""Market news lenses for the Flock. Organizations come from the session's dealer scope, never the request."""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timedelta, timezone
from typing import Callable, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.config import settings
from app.features.deal_feed.algorithms import decode_cursor, encode_cursor
from app.features.deal_feed.service import DealFeedService

from .algorithms import retire_before
from .catalog import source_config
from .errors import PulseError
from .fetch import fetch_query_articles
from .news import (
    ARTICLES_PER_QUERY,
    MAX_COMPANY_ORGS,
    PAGE_LENSES,
    STORE_HISTORY_DAYS,
    NewsRow,
    clean_headline,
    company_news_queries,
    lens_label,
    merge_pages,
    names_subject,
    news_summary,
    page_limit,
    safe_source_url,
    sort_time,
)
from .news_refs import (
    REF_COLUMNS,
    company_news_row,
    market_news_row,
    resolve_news_row,
    store_news_row,
)
from .repository import NewsRepository
from .schemas import NewsItemOut, NewsPageOut

logger = logging.getLogger(__name__)

Kicker = Callable[[str, Callable[[Session], None]], None]

_inflight: set[str] = set()
_last_kick: dict[str, datetime] = {}
_guard = threading.Lock()
KICK_COOLDOWN = timedelta(minutes=30)


def background_kick(key: str, job: Callable[[Session], None]) -> None:
    """At most one refresh per key at a time, off the request thread. Page loads never wait on RSS."""
    now = datetime.now(timezone.utc)
    with _guard:
        last = _last_kick.get(key)
        if key in _inflight or (last is not None and now - last < KICK_COOLDOWN):
            return
        _inflight.add(key)
        _last_kick[key] = now

    def _run() -> None:
        try:
            from app.database import get_db_session

            with get_db_session() as db:
                job(db)
        except Exception:
            logger.exception("pulse news refresh failed for %s", key)
        finally:
            with _guard:
                _inflight.discard(key)

    threading.Thread(target=_run, name=f"pulse-news-{key[:24]}", daemon=True).start()


class NewsService:
    def __init__(self, db: Session, *, kick: Optional[Kicker] = None):
        self.db = db
        self.repo = NewsRepository(db)
        self.kick = kick or background_kick

    # --- reads ---------------------------------------------------------------------------

    def page(self, auth, lens: str, cursor: Optional[str], limit: Optional[int]) -> NewsPageOut:
        if lens not in PAGE_LENSES:
            raise PulseError(400, "Pick industry, company, store, or all.")
        size = page_limit(limit)
        try:
            after = decode_cursor(cursor)
        except ValueError as exc:
            raise PulseError(400, "That page link is out of date.") from exc
        after_key = after if after[0] is not None and after[1] is not None else None
        readable = self._readable(auth)
        if not readable:
            return NewsPageOut(lens=lens, configured=False, items=[])
        primary = readable[0]
        profile = self.repo.company_profile(primary)
        industry = profile["industry"]
        orgs = readable[:MAX_COMPANY_ORGS]
        self._refresh_if_stale(lens, industry, orgs, primary)

        fetch = size + 1
        sources: list[list[NewsRow]] = []
        if lens in ("all", "industry") and source_config(industry):
            sources.append(
                [market_news_row(r) for r in self.repo.market_rows(industry, after_key, fetch)]
            )
        if lens in ("all", "company"):
            sources.append(
                [
                    company_news_row(r)
                    for r in self.repo.company_rows(orgs, ("brand", "competitor"), after_key, fetch)
                ]
            )
        if lens in ("all", "store"):
            since = datetime.now(timezone.utc) - timedelta(days=STORE_HISTORY_DAYS)
            sources.append(
                [store_news_row(r) for r in self.repo.store_rows(readable, since, after_key, fetch)]
            )
            sources.append(
                [
                    company_news_row(r)
                    for r in self.repo.company_rows(
                        orgs, self._store_lenses(lens, profile), after_key, fetch
                    )
                ]
            )
        rows, has_more = merge_pages(sources, size)
        return NewsPageOut(
            lens=lens,
            configured=self._configured(lens, industry),
            subject=self._subject(lens, profile),
            items=self._present(rows, readable),
            next_cursor=encode_cursor(rows[-1].at, rows[-1].id) if has_more and rows else None,
            has_more=has_more,
        )

    def item(self, auth, kind: str, item_id: UUID) -> NewsItemOut:
        readable = self._readable(auth)
        row = resolve_news_row(self.repo, kind, item_id, readable=readable)
        if row is None:
            raise PulseError(404, "That news item is not on your floors.")
        return self._present([row], readable)[0]

    def item_with_industry(self, auth, kind: str, item_id: UUID) -> tuple[NewsItemOut, str]:
        item = self.item(auth, kind, item_id)
        readable = self._readable(auth)
        industry = self.repo.company_profile(readable[0])["industry"] if readable else ""
        return item, industry or ""

    # --- refresh -------------------------------------------------------------------------

    def refresh_company(self, org_id: UUID) -> int:
        profile = self.repo.company_profile(org_id)
        now = datetime.now(timezone.utc)
        created = 0
        for search in company_news_queries(
            org_name=profile["org_name"],
            brand=profile["brand"],
            city=profile["city"],
            company_name=profile["company_name"],
            competitors=profile["competitors"],
        ):
            for article in fetch_query_articles(search.query, limit=ARTICLES_PER_QUERY):
                url = safe_source_url(article.get("url"))
                headline = clean_headline(article.get("title") or "", article.get("source_name"))
                if (
                    not url
                    or not headline
                    or not names_subject(
                        search.subject, article.get("title") or "", article.get("excerpt") or ""
                    )
                ):
                    continue
                published = article.get("published_at")
                created += self.repo.add_company_news(
                    org_id,
                    {
                        "lens": search.lens,
                        "subject": search.subject,
                        "headline": headline,
                        "summary": news_summary(article.get("excerpt") or "", headline),
                        "source_url": url,
                        "source_name": article.get("source_name"),
                        "published_at": published,
                        "sort_at": sort_time(published, now, now),
                        "retrieved_at": now,
                    },
                )
        self.repo.retire_company_news(retire_before(now, settings.PULSE_RETENTION_DAYS))
        self.repo.commit()
        return created

    def _refresh_if_stale(self, lens: str, industry: str, orgs: list[UUID], primary: UUID) -> None:
        from .service import PulseService, _stale

        fresh_hours = settings.PULSE_NEWS_MINUTES / 60
        if lens in ("all", "industry") and industry and source_config(industry):
            if _stale(self.repo.newest_market_at(industry), fresh_hours):
                self.kick(
                    f"market:{industry}", lambda db: PulseService(db).refresh_market(industry)
                )
        if lens in ("all", "company", "store"):
            for org_id in orgs:
                if _stale(self.repo.newest_company_at(org_id), fresh_hours):
                    self.kick(
                        f"company:{org_id}",
                        lambda db, org_id=org_id: NewsService(db).refresh_company(org_id),
                    )
        if lens in ("all", "store"):
            self.kick(f"store:{primary}", lambda db: PulseService(db).refresh_store(primary))

    # --- shaping -------------------------------------------------------------------------

    def _readable(self, auth) -> list[UUID]:
        try:
            scope = DealFeedService(self.db).scope_for(auth)
        except Exception:
            return []
        ids = list(scope.readable_ids)
        if scope.write_id is not None and scope.write_id in ids:
            ids.remove(scope.write_id)
            ids.insert(0, scope.write_id)
        return ids

    @staticmethod
    def _store_lenses(lens: str, profile: dict) -> tuple[str, ...]:
        """A company that is its own brand (SalesNest) has no separate store search, so its own news
        is its store news. In "all" the brand rows already come from the company source."""
        if lens != "store":
            return ("local",)
        searches = company_news_queries(
            org_name=profile["org_name"],
            brand=profile["brand"],
            city=profile["city"],
            company_name=profile["company_name"],
            competitors=[],
        )
        return (
            ("local",) if any(search.lens == "local" for search in searches) else ("local", "brand")
        )

    @staticmethod
    def _configured(lens: str, industry: str) -> bool:
        if lens == "industry":
            return bool(source_config(industry))
        return True

    @staticmethod
    def _subject(lens: str, profile: dict) -> str:
        if lens == "industry":
            return profile["industry"]
        if lens == "company":
            return profile["brand"] or profile["company_name"] or profile["org_name"] or ""
        if lens == "store":
            return profile["org_name"] or ""
        return ""

    def _present(self, rows: list[NewsRow], readable: list[UUID]) -> list[NewsItemOut]:
        counts: dict[UUID, int] = {}
        for kind, column in REF_COLUMNS.items():
            ids = [row.id for row in rows if row.kind == kind]
            if ids:
                counts.update(self.repo.drop_counts(column, ids, readable))
        return [
            NewsItemOut(
                id=row.id,
                kind=row.kind,
                lens=row.lens,
                lens_label=lens_label(row.lens),
                subject=row.subject,
                headline=row.headline,
                summary=row.summary,
                category_label=row.category_label,
                source_name=row.source_name,
                source_url=row.source_url,
                at=row.at,
                drop_count=counts.get(row.id, 0),
            )
            for row in rows
        ]
