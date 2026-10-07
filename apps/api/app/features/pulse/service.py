"""Pulse feeds. Industry and dealership come from the session, never from the request."""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.features.auth.context import AuthContext
from app.features.deal_feed.service import DealFeedService

from .algorithms import (
    floor_activity_item,
    handling_lift,
    keep_computed_figure,
    momentum_item,
    objection_trends,
    retire_before,
    whats_working_item,
)
from .catalog import CATEGORY_LABELS, source_config
from .errors import PulseError
from .fetch import fetch_industry_articles
from .repository import PulseRepository, window
from .schemas import PulseItemOut, PulseListOut
from .summarize import summarize_article

logger = logging.getLogger(__name__)

_market_inflight: set[str] = set()
_market_guard = threading.Lock()
_store_ran: dict[UUID, datetime] = {}


class PulseService:
    def __init__(self, db: Session):
        self.db = db
        self.repo = PulseRepository(db)

    def industry_feed(self, auth: AuthContext) -> PulseListOut:
        industry = self._industry(auth)
        if not industry or source_config(industry) is None:
            return PulseListOut(configured=False, items=[])
        self._kick_market_if_stale(industry)
        try:
            rows = self.repo.live_market(industry)
        except Exception:
            logger.exception("pulse market read failed")
            self.db.rollback()
            rows = []
        return PulseListOut(configured=True, items=[self._market_out(row) for row in rows])

    def store_feed(self, auth: AuthContext) -> PulseListOut:
        dealership_id = self._dealership(auth)
        if dealership_id is None:
            return PulseListOut(configured=False, items=[])
        try:
            self.refresh_store(dealership_id)
            rows = self.repo.live_store(dealership_id)
        except Exception:
            logger.exception("pulse store read failed")
            self.db.rollback()
            rows = []
        return PulseListOut(configured=True, items=[self._store_out(row) for row in rows])

    def expand_industry(self, auth: AuthContext, item_id: UUID) -> PulseItemOut:
        industry = self._industry(auth)
        row = self.repo.market_item(item_id, industry) if industry else None
        if row is None:
            raise PulseError(404, "That market card is not on this floor.")
        return self._market_out(row)

    def expand_store(self, auth: AuthContext, item_id: UUID) -> PulseItemOut:
        dealership_id = self._dealership(auth)
        row = self.repo.store_item(item_id, dealership_id) if dealership_id else None
        if row is None:
            raise PulseError(404, "That store card is not on this floor.")
        return self._store_out(row)

    def refresh_market(self, industry: str) -> int:
        exact = (industry or "").strip()
        if source_config(exact) is None:
            return 0
        created = 0
        for article in fetch_industry_articles(exact):
            url = (article.get("url") or "").strip()
            if not url or self.repo.market_url_exists(exact, url):
                continue
            raw = self.repo.add_raw(exact, article)
            card = summarize_article(
                article.get("title") or "",
                article.get("excerpt") or "",
                exact,
                article.get("topic") or "",
            )
            if card is None:
                continue
            try:
                with self.db.begin_nested():
                    item = self.repo.add_market(exact, article, card)
                    raw.used_in_item_id = item.id
            except IntegrityError:
                continue
            created += 1
        self.repo.retire_market(
            retire_before(datetime.now(timezone.utc), settings.PULSE_RETENTION_DAYS)
        )
        self.repo.commit()
        return created

    def refresh_store(self, dealership_id: UUID, *, force: bool = False) -> int:
        now = datetime.now(timezone.utc)
        ran = _store_ran.get(dealership_id)
        if (
            ran is not None
            and not force
            and now - ran < timedelta(hours=settings.PULSE_STORE_HOURS)
        ):
            return len(self.repo.live_store(dealership_id))
        existing = self.repo.live_store(dealership_id, limit=1)
        if existing and not force:
            computed = existing[0].computed_at
            if computed is not None:
                stamp = computed if computed.tzinfo else computed.replace(tzinfo=timezone.utc)
                if now - stamp < timedelta(hours=settings.PULSE_STORE_HOURS):
                    _store_ran[dealership_id] = stamp
                    return len(existing)
        this_week = window(now, 7)
        last_week = (this_week[0] - timedelta(days=7), this_week[0])
        this_month = window(now, 30)
        last_month = (this_month[0] - timedelta(days=30), this_month[0])
        items = []
        items.extend(
            objection_trends(
                self.repo.objection_counts(dealership_id, *this_week),
                self.repo.objection_counts(dealership_id, *last_week),
            )
        )
        lift = handling_lift(
            self.repo.handling_values(dealership_id, *this_month),
            self.repo.handling_values(dealership_id, *last_month),
        )
        working = whats_working_item(lift)
        if working:
            items.append(working)
        activity = floor_activity_item(
            self.repo.drop_count(dealership_id, *this_week),
            self.repo.drop_count(dealership_id, *last_week),
        )
        if activity:
            items.append(activity)
        momentum = momentum_item(
            self.repo.cred_sum(dealership_id, *this_week),
            self.repo.cred_sum(dealership_id, *last_week),
        )
        if momentum:
            items.append(momentum)
        polished = [_polish(item) for item in items]
        saved = self.repo.replace_store(dealership_id, polished)
        self.repo.commit()
        _store_ran[dealership_id] = now
        return len(saved)

    def run_due(self) -> None:
        for industry in self.repo.active_industries():
            if source_config(industry) is None:
                continue
            newest = self.repo.newest_market_at(industry)
            if _stale(newest, settings.PULSE_MARKET_HOURS):
                self.refresh_market(industry)
        for dealership_id in self.repo.active_dealership_ids():
            self.refresh_store(dealership_id)
            self._refresh_company_if_stale(dealership_id)
        self.repo.retire_market(
            retire_before(datetime.now(timezone.utc), settings.PULSE_RETENTION_DAYS)
        )
        self.repo.commit()

    def _refresh_company_if_stale(self, org_id: UUID) -> None:
        from .news_service import NewsService

        news = NewsService(self.db)
        if not _stale(news.repo.newest_company_at(org_id), settings.PULSE_MARKET_HOURS):
            return
        try:
            news.refresh_company(org_id)
        except Exception:
            logger.exception("pulse company news refresh failed")
            self.db.rollback()

    def _industry(self, auth: AuthContext) -> str:
        org_id = _org_id(self.db, auth)
        if org_id is None:
            return ""
        return self.repo.industry_for(org_id)

    def _dealership(self, auth: AuthContext) -> Optional[UUID]:
        try:
            scope = DealFeedService(self.db).scope_for(auth)
        except Exception:
            return None
        return scope.write_id

    def _kick_market_if_stale(self, industry: str) -> None:
        if not _stale(self.repo.newest_market_at(industry), settings.PULSE_MARKET_HOURS):
            return
        with _market_guard:
            if industry in _market_inflight:
                return
            _market_inflight.add(industry)

        def _run() -> None:
            try:
                from app.database import get_db_session

                with get_db_session() as db:
                    PulseService(db).refresh_market(industry)
            except Exception:
                logger.exception("pulse market refresh failed")
            finally:
                with _market_guard:
                    _market_inflight.discard(industry)

        threading.Thread(target=_run, name="pulse-market", daemon=True).start()

    def _market_out(self, row) -> PulseItemOut:
        return PulseItemOut(
            id=row.id,
            headline=row.headline,
            summary=row.summary,
            category=row.category,
            category_label=CATEGORY_LABELS.get(row.category, row.category),
            source_url=row.source_url,
            source_name=row.source_name,
            source_label=row.source_name or "Source",
            at=row.published_at or row.retrieved_at,
        )

    def _store_out(self, row) -> PulseItemOut:
        return PulseItemOut(
            id=row.id,
            headline=row.headline,
            summary=row.summary,
            category=row.category,
            category_label=CATEGORY_LABELS.get(row.category, row.category),
            source_url=None,
            source_name=None,
            source_label="Store data",
            at=row.computed_at,
        )


def _org_id(db: Session, auth: AuthContext) -> Optional[UUID]:
    try:
        scope = DealFeedService(db).scope_for(auth)
    except Exception:
        return None
    if scope.write_id is not None:
        return scope.write_id
    if scope.readable_ids:
        return scope.readable_ids[0]
    return None


def _stale(newest: Optional[datetime], hours: float) -> bool:
    if newest is None:
        return True
    stamp = newest if newest.tzinfo else newest.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc) - stamp >= timedelta(hours=hours)


def _polish(item: dict) -> dict:
    figure = item.get("figure")
    if not isinstance(figure, int) or not settings.OPENAI_API_KEY:
        return item
    try:
        polished = _llm_phrase(item["headline"], figure)
    except Exception:
        logger.exception("pulse phrase failed")
        return item
    item = dict(item)
    item["headline"] = keep_computed_figure(item["headline"], polished or "", figure)
    return item


def _llm_phrase(headline: str, figure: int) -> str:
    from openai import OpenAI

    client = OpenAI(api_key=settings.OPENAI_API_KEY, timeout=8.0)
    response = client.chat.completions.create(
        model=settings.DEFAULT_CHAT_MODEL,
        temperature=0.2,
        max_tokens=80,
        messages=[
            {
                "role": "system",
                "content": (
                    "Rewrite this floor note in one short sentence. "
                    f"Keep the number {figure} exactly. Do not change the number or add a new one."
                ),
            },
            {"role": "user", "content": headline[:300]},
        ],
    )
    return (response.choices[0].message.content or "").strip()
