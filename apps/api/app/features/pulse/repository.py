"""Pulse reads and writes. Queries always take an industry or a dealership the service already resolved."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.company_dna import CompanyDna
from app.models.deal_feed import CredLedgerEntry, FeedPost
from app.models.delivery_coaching import SkillEvent
from app.models.profiles import Profile
from app.models.pulse import MarketPulseItem, PulseRawIngestion, StorePulseItem
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession


class PulseRepository:
    def __init__(self, db: Session):
        self.db = db

    def commit(self) -> None:
        self.db.commit()

    def industry_for(self, organization_id: UUID) -> str:
        row = self.db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        if row is None or not row.industry:
            return ""
        return row.industry.strip()

    def active_industries(self) -> list[str]:
        rows = self.db.query(CompanyDna.industry).distinct().all()
        found = []
        seen = set()
        for (value,) in rows:
            text = (value or "").strip()
            if text and text not in seen:
                seen.add(text)
                found.append(text)
        return found

    def active_dealership_ids(self) -> list[UUID]:
        rows = (
            self.db.query(Profile.organization_id)
            .filter(Profile.organization_id.isnot(None))
            .distinct()
            .all()
        )
        return [row[0] for row in rows if row[0] is not None]

    def live_market(self, industry: str, *, limit: int = 8) -> list[MarketPulseItem]:
        return (
            self.db.query(MarketPulseItem)
            .filter(MarketPulseItem.industry == industry, MarketPulseItem.removed_at.is_(None))
            .order_by(MarketPulseItem.published_at.desc().nulls_last(), MarketPulseItem.retrieved_at.desc())
            .limit(limit)
            .all()
        )

    def market_item(self, item_id: UUID, industry: str) -> Optional[MarketPulseItem]:
        return (
            self.db.query(MarketPulseItem)
            .filter(
                MarketPulseItem.id == item_id,
                MarketPulseItem.industry == industry,
                MarketPulseItem.removed_at.is_(None),
            )
            .first()
        )

    def newest_market_at(self, industry: str) -> Optional[datetime]:
        return (
            self.db.query(func.max(MarketPulseItem.retrieved_at))
            .filter(MarketPulseItem.industry == industry, MarketPulseItem.removed_at.is_(None))
            .scalar()
        )

    def market_url_exists(self, industry: str, url: str) -> bool:
        row = (
            self.db.query(MarketPulseItem.id)
            .filter(
                MarketPulseItem.industry == industry,
                MarketPulseItem.source_url == url,
                MarketPulseItem.removed_at.is_(None),
            )
            .first()
        )
        return row is not None

    def add_raw(self, industry: str, article: dict) -> PulseRawIngestion:
        row = PulseRawIngestion(
            industry=industry,
            source_name=article.get("source_name"),
            raw_title=article.get("title") or "",
            raw_excerpt=article.get("excerpt") or "",
            raw_url=article.get("url") or "",
        )
        self.db.add(row)
        self.db.flush()
        return row

    def add_market(self, industry: str, article: dict, card: dict) -> MarketPulseItem:
        url = (article.get("url") or "").strip()
        if not url:
            raise ValueError("source url required")
        row = MarketPulseItem(
            industry=industry,
            headline=card["headline"],
            summary=card["summary"],
            category=card["category"],
            source_url=url,
            source_name=article.get("source_name"),
            published_at=article.get("published_at"),
            relevance_score=float(card["relevance_score"]),
        )
        self.db.add(row)
        self.db.flush()
        return row

    def retire_market(self, before: datetime) -> int:
        rows = (
            self.db.query(MarketPulseItem)
            .filter(MarketPulseItem.removed_at.is_(None), MarketPulseItem.created_at < before)
            .all()
        )
        now = datetime.now(timezone.utc)
        for row in rows:
            row.removed_at = now
        return len(rows)

    def live_store(self, dealership_id: UUID, *, limit: int = 8) -> list[StorePulseItem]:
        return (
            self.db.query(StorePulseItem)
            .filter(StorePulseItem.dealership_id == dealership_id, StorePulseItem.removed_at.is_(None))
            .order_by(StorePulseItem.computed_at.desc())
            .limit(limit)
            .all()
        )

    def store_item(self, item_id: UUID, dealership_id: UUID) -> Optional[StorePulseItem]:
        return (
            self.db.query(StorePulseItem)
            .filter(
                StorePulseItem.id == item_id,
                StorePulseItem.dealership_id == dealership_id,
                StorePulseItem.removed_at.is_(None),
            )
            .first()
        )

    def replace_store(self, dealership_id: UUID, items: list[dict]) -> list[StorePulseItem]:
        now = datetime.now(timezone.utc)
        current = (
            self.db.query(StorePulseItem)
            .filter(StorePulseItem.dealership_id == dealership_id, StorePulseItem.removed_at.is_(None))
            .all()
        )
        for row in current:
            row.removed_at = now
        saved = []
        for item in items:
            row = StorePulseItem(
                dealership_id=dealership_id,
                headline=item["headline"],
                summary=item["summary"],
                category=item["category"],
                source_type=item["source_type"],
                source_ref_id=item.get("source_ref_id"),
                computed_at=now,
            )
            self.db.add(row)
            saved.append(row)
        self.db.flush()
        return saved

    def objection_counts(self, dealership_id: UUID, start: datetime, end: datetime) -> dict[str, int]:
        rows = (
            self.db.query(SkillEvent.event_type, func.count(SkillEvent.id))
            .filter(
                SkillEvent.organization_id == dealership_id,
                SkillEvent.created_at >= start,
                SkillEvent.created_at < end,
                SkillEvent.event_type.ilike("%objection%"),
            )
            .group_by(SkillEvent.event_type)
            .all()
        )
        return {str(name): int(count) for name, count in rows}

    def handling_values(self, dealership_id: UUID, start: datetime, end: datetime) -> list[float]:
        rows = (
            self.db.query(SessionScore.objection_handling_score)
            .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
            .join(Profile, Profile.id == TrainingSession.user_id)
            .filter(
                Profile.organization_id == dealership_id,
                TrainingSession.completed_at.isnot(None),
                TrainingSession.completed_at >= start,
                TrainingSession.completed_at < end,
                SessionScore.objection_handling_score.isnot(None),
            )
            .all()
        )
        return [float(row[0]) for row in rows]

    def drop_count(self, dealership_id: UUID, start: datetime, end: datetime) -> int:
        return int(
            self.db.query(func.count(FeedPost.id))
            .filter(
                FeedPost.dealership_id == dealership_id,
                FeedPost.safety_status == "approved",
                FeedPost.created_at >= start,
                FeedPost.created_at < end,
            )
            .scalar()
            or 0
        )

    def cred_sum(self, dealership_id: UUID, start: datetime, end: datetime) -> int:
        return int(
            self.db.query(func.coalesce(func.sum(CredLedgerEntry.delta), 0))
            .filter(
                CredLedgerEntry.dealership_id == dealership_id,
                CredLedgerEntry.created_at >= start,
                CredLedgerEntry.created_at < end,
            )
            .scalar()
            or 0
        )

    def recent_market_for_nudge(self, industry: str, since: datetime) -> list[MarketPulseItem]:
        return (
            self.db.query(MarketPulseItem)
            .filter(
                MarketPulseItem.industry == industry,
                MarketPulseItem.removed_at.is_(None),
                MarketPulseItem.retrieved_at >= since,
            )
            .order_by(MarketPulseItem.relevance_score.desc())
            .limit(12)
            .all()
        )


def window(now: datetime, days: int) -> tuple[datetime, datetime]:
    moment = now if now.tzinfo else now.replace(tzinfo=timezone.utc)
    return moment - timedelta(days=days), moment
