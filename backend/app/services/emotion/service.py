"""Persist / load emotion profiles and social snapshots."""

from __future__ import annotations

import logging
from dataclasses import asdict
from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.database import get_db_session
from app.models.emotion_profile_db import EmotionProfileRecord
from app.models.emotion_profile_types import EmotionBucket, EmotionProfile
from app.models.social_snapshot import SocialProfileSnapshot

logger = logging.getLogger(__name__)


def _row_to_profile(row: EmotionProfileRecord) -> EmotionProfile:
    traj_raw = row.emotion_trajectory or []
    traj: List[EmotionBucket] = []
    if isinstance(traj_raw, list):
        for item in traj_raw:
            if not isinstance(item, dict):
                continue
            traj.append(
                EmotionBucket(
                    label=item.get("label", ""),
                    sentiment_positive=float(item.get("sentiment_positive", 0)),
                    sentiment_negative=float(item.get("sentiment_negative", 0)),
                    sentiment_neutral=float(item.get("sentiment_neutral", 0)),
                    joy=float(item.get("joy", 0)),
                    sadness=float(item.get("sadness", 0)),
                    anger=float(item.get("anger", 0)),
                    fear=float(item.get("fear", 0)),
                    surprise=float(item.get("surprise", 0)),
                    disgust=float(item.get("disgust", 0)),
                    neutral=float(item.get("neutral", 0)),
                )
            )
    return EmotionProfile(
        lead_id=str(row.lead_id),
        valence=float(row.valence or 0.5),
        arousal=float(row.arousal or 0.5),
        dominance=float(row.dominance or 0.5),
        joy=float(row.joy or 0),
        sadness=float(row.sadness or 0),
        anger=float(row.anger or 0),
        fear=float(row.fear or 0),
        surprise=float(row.surprise or 0),
        disgust=float(row.disgust or 0),
        neutral=float(row.neutral or 0),
        sentiment_positive=float(row.sentiment_positive or 0),
        sentiment_negative=float(row.sentiment_negative or 0),
        sentiment_neutral=float(row.sentiment_neutral or 0),
        dominant_emotion=str(row.dominant_emotion or "neutral"),
        emotion_trajectory=traj,
        computed_at=row.computed_at or datetime.utcnow(),
    )


class EmotionProfileService:
    @staticmethod
    def save_snapshot(lead_id: UUID, snapshot_json: Dict[str, Any]) -> None:
        try:
            with get_db_session() as db:
                db.add(
                    SocialProfileSnapshot(
                        lead_id=lead_id,
                        snapshot_json=snapshot_json,
                        scraped_at=datetime.utcnow(),
                    )
                )
                db.commit()
        except Exception as e:
            logger.error("emotion.save_snapshot_failed", extra={"error": str(e)})

    @staticmethod
    def upsert_emotion_profile(lead_id: UUID, ep: EmotionProfile) -> UUID:
        with get_db_session() as db:
            row = (
                db.query(EmotionProfileRecord)
                .filter(EmotionProfileRecord.lead_id == lead_id)
                .first()
            )
            traj = [asdict(b) for b in ep.emotion_trajectory] if ep.emotion_trajectory else []
            payload = dict(
                valence=ep.valence,
                arousal=ep.arousal,
                dominance=ep.dominance,
                joy=ep.joy,
                sadness=ep.sadness,
                anger=ep.anger,
                fear=ep.fear,
                surprise=ep.surprise,
                disgust=ep.disgust,
                neutral=ep.neutral,
                sentiment_positive=ep.sentiment_positive,
                sentiment_negative=ep.sentiment_negative,
                sentiment_neutral=ep.sentiment_neutral,
                dominant_emotion=ep.dominant_emotion,
                emotion_trajectory=traj,
                computed_at=datetime.utcnow(),
            )
            if row:
                for k, v in payload.items():
                    setattr(row, k, v)
                db.commit()
                db.refresh(row)
                return row.id
            row = EmotionProfileRecord(lead_id=lead_id, **payload)
            db.add(row)
            db.commit()
            db.refresh(row)
            return row.id

    @staticmethod
    async def get_for_lead(lead_id: UUID) -> Optional[EmotionProfile]:
        try:
            with get_db_session() as db:
                row = (
                    db.query(EmotionProfileRecord)
                    .filter(EmotionProfileRecord.lead_id == lead_id)
                    .first()
                )
                if not row:
                    return None
                return _row_to_profile(row)
        except Exception as e:
            logger.warning("emotion.get_for_lead_failed", extra={"error": str(e)})
            return None

    @staticmethod
    def get_latest_snapshot_age_hours(lead_id: UUID) -> Optional[float]:
        try:
            with get_db_session() as db:
                snap = (
                    db.query(SocialProfileSnapshot)
                    .filter(SocialProfileSnapshot.lead_id == lead_id)
                    .order_by(SocialProfileSnapshot.scraped_at.desc())
                    .first()
                )
                if not snap or not snap.scraped_at:
                    return None
                delta = datetime.utcnow() - snap.scraped_at.replace(tzinfo=None)
                return delta.total_seconds() / 3600.0
        except Exception:
            return None
