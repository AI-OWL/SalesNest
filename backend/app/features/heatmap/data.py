"""
Skill Heatmap Data Layer (Database Operations)
"""

import uuid
from datetime import datetime, timedelta
from decimal import Decimal
from statistics import mean, stdev
from typing import Dict, List, Optional

from sqlalchemy import and_, desc, func, or_
from sqlalchemy.orm import Session, load_only

from app.database import get_db_session
from app.models import (
    AIAnalysis,
    ManagerFeedback,
    Profile,
    SessionScore,
    Skill,
    SkillScore,
    TrainingSession,
)


class HeatmapData:
    """Data access layer for skill heatmaps"""

    def get_team_heatmap(
        self,
        db: Session,
        team_id: Optional[str] = None,
        role_id: Optional[str] = None,
        start_date: Optional[datetime] = None,
        end_date: Optional[datetime] = None,
    ) -> List[Dict]:
        """
        Get team heatmap data.

        Returns:
            List of cell data: {rep_id, rep_name, skill_id, skill_name, score, delta, sample_size}
        """
        # Default to last 30 days
        if not end_date:
            end_date = datetime.utcnow()
        if not start_date:
            start_date = end_date - timedelta(days=30)

        # Get period start (weekly)
        period_start = start_date.replace(hour=0, minute=0, second=0, microsecond=0)
        # Round down to Monday
        days_since_monday = period_start.weekday()
        period_start = period_start - timedelta(days=days_since_monday)

        # Query reps (only load needed columns to avoid email column issue)
        query = db.query(Profile).options(
            load_only(
                Profile.id, Profile.full_name, Profile.organization_id, Profile.role
            )
        )
        if team_id:
            query = query.filter(Profile.organization_id == team_id)
        if role_id:
            query = query.filter(Profile.role == role_id)
        reps = query.all()

        # Get all skills
        skills = db.query(Skill).filter(Skill.is_active == "true").all()

        # Get skill scores for period
        cells = []
        for rep in reps:
            for skill in skills:
                score_obj = (
                    db.query(SkillScore)
                    .filter(
                        and_(
                            SkillScore.rep_id == rep.id,
                            SkillScore.skill_id == skill.id,
                            SkillScore.period_start == period_start,
                            SkillScore.period_type == "weekly",
                        )
                    )
                    .first()
                )

                if score_obj:
                    # Get previous period for delta
                    prev_period = period_start - timedelta(days=7)
                    prev_score = (
                        db.query(SkillScore)
                        .filter(
                            and_(
                                SkillScore.rep_id == rep.id,
                                SkillScore.skill_id == skill.id,
                                SkillScore.period_start == prev_period,
                                SkillScore.period_type == "weekly",
                            )
                        )
                        .first()
                    )

                    delta = None
                    if prev_score:
                        delta = float(
                            score_obj.score_normalized - prev_score.score_normalized
                        )

                    cells.append(
                        {
                            "rep_id": str(rep.id),
                            "rep_name": rep.full_name or "Unknown",
                            "skill_id": str(skill.id),
                            "skill_name": skill.name,
                            "score": float(score_obj.score_normalized),
                            "delta": delta,
                            "sample_size": score_obj.sample_size,
                        }
                    )

        return cells

    def get_rep_heatmap(
        self,
        db: Session,
        rep_id: str,
        start_date: Optional[datetime] = None,
        end_date: Optional[datetime] = None,
    ) -> Dict:
        """
        Get rep heatmap data.

        Returns:
            Dict with rep info and cells
        """
        # Default to last 30 days
        if not end_date:
            end_date = datetime.utcnow()
        if not start_date:
            start_date = end_date - timedelta(days=30)

        # Convert rep_id to UUID if it's a string
        try:
            rep_uuid = uuid.UUID(rep_id) if isinstance(rep_id, str) else rep_id
        except (ValueError, AttributeError):
            return None

        rep = (
            db.query(Profile)
            .options(
                load_only(
                    Profile.id, Profile.full_name, Profile.organization_id, Profile.role
                )
            )
            .filter(Profile.id == rep_uuid)
            .first()
        )
        if not rep:
            return None

        period_start = start_date.replace(hour=0, minute=0, second=0, microsecond=0)
        days_since_monday = period_start.weekday()
        period_start = period_start - timedelta(days=days_since_monday)

        skills = db.query(Skill).filter(Skill.is_active == "true").all()

        cells = []
        for skill in skills:
            score_obj = (
                db.query(SkillScore)
                .filter(
                    and_(
                        SkillScore.rep_id == rep_uuid,
                        SkillScore.skill_id == skill.id,
                        SkillScore.period_start == period_start,
                        SkillScore.period_type == "weekly",
                    )
                )
                .first()
            )

            if score_obj:
                contributors = score_obj.contributors or {}
                cells.append(
                    {
                        "skill_id": str(skill.id),
                        "skill_name": skill.name,
                        "score": float(score_obj.score_normalized),
                        "delta": float(score_obj.delta) if score_obj.delta else None,
                        "trend_slope": (
                            float(score_obj.trend_slope)
                            if score_obj.trend_slope
                            else None
                        ),
                        "contributors": {
                            "training": contributors.get("training", 0.0),
                            "ai": contributors.get("ai", 0.0),
                            "feedback": contributors.get("feedback", 0.0),
                        },
                    }
                )

        return {
            "rep_id": str(rep.id),
            "rep_name": rep.full_name or "Unknown",
            "cells": cells,
            "period_start": period_start,
            "period_end": end_date,
        }

    def get_cell_detail(
        self,
        db: Session,
        rep_id: str,
        skill_id: str,
        start_date: Optional[datetime] = None,
        end_date: Optional[datetime] = None,
    ) -> Dict:
        """
        Get detailed cell data for drill-down.

        Returns:
            Dict with timeseries, distribution, contributors, top sessions
        """
        if not end_date:
            end_date = datetime.utcnow()
        if not start_date:
            start_date = end_date - timedelta(days=30)

        # Convert IDs to UUIDs if they're strings
        try:
            rep_uuid = uuid.UUID(rep_id) if isinstance(rep_id, str) else rep_id
            skill_uuid = uuid.UUID(skill_id) if isinstance(skill_id, str) else skill_id
        except (ValueError, AttributeError):
            return None

        rep = (
            db.query(Profile)
            .options(
                load_only(
                    Profile.id, Profile.full_name, Profile.organization_id, Profile.role
                )
            )
            .filter(Profile.id == rep_uuid)
            .first()
        )
        skill = db.query(Skill).filter(Skill.id == skill_uuid).first()

        if not rep or not skill:
            return None

        # Get timeseries (daily scores)
        daily_scores = (
            db.query(SkillScore)
            .filter(
                and_(
                    SkillScore.rep_id == rep_uuid,
                    SkillScore.skill_id == skill_uuid,
                    SkillScore.period_type == "daily",
                    SkillScore.period_start >= start_date,
                    SkillScore.period_start <= end_date,
                )
            )
            .order_by(SkillScore.period_start)
            .all()
        )

        timeseries = [
            {"date": s.period_start, "score": float(s.score_normalized)}
            for s in daily_scores
        ]

        # Distribution stats
        scores = [float(s.score_normalized) for s in daily_scores]
        if scores:
            sorted_scores = sorted(scores)
            n = len(sorted_scores)
            distribution = {
                "p10": sorted_scores[int(n * 0.1)] if n > 0 else 0.0,
                "p50": sorted_scores[int(n * 0.5)] if n > 0 else 0.0,
                "p90": sorted_scores[int(n * 0.9)] if n > 0 else 0.0,
                "mean": mean(scores),
                "std": stdev(scores) if len(scores) > 1 else 0.0,
            }
        else:
            distribution = {"p10": 0.0, "p50": 0.0, "p90": 0.0, "mean": 0.0, "std": 0.0}

        # Current score
        current_score_obj = (
            db.query(SkillScore)
            .filter(
                and_(
                    SkillScore.rep_id == rep_uuid,
                    SkillScore.skill_id == skill_uuid,
                    SkillScore.period_type == "weekly",
                )
            )
            .order_by(desc(SkillScore.period_start))
            .first()
        )

        if not current_score_obj:
            return None

        contributors = current_score_obj.contributors or {}

        # Top sessions
        sessions = (
            db.query(TrainingSession)
            .filter(
                and_(
                    TrainingSession.user_id == rep_uuid,
                    TrainingSession.status == "completed",
                    TrainingSession.completed_at >= start_date,
                    TrainingSession.completed_at <= end_date,
                )
            )
            .order_by(desc(TrainingSession.completed_at))
            .limit(10)
            .all()
        )

        top_sessions = []
        for session in sessions:
            # Get scores
            score = (
                db.query(SessionScore)
                .filter(SessionScore.session_id == session.id)
                .first()
            )

            training_norm = 0.0
            if score and score.overall_score:
                training_norm = float(score.overall_score)

            # Get AI analysis
            ai = (
                db.query(AIAnalysis)
                .filter(
                    and_(
                        AIAnalysis.session_id == session.id,
                        AIAnalysis.skill_id == skill_uuid,
                    )
                )
                .first()
            )

            ai_norm = 0.0
            if ai:
                from .engine import HeatmapEngine

                ai_norm = HeatmapEngine.normalize_ai_analysis(
                    float(ai.sentiment),
                    float(ai.pacing_score),
                    float(ai.clarity_score),
                    float(ai.empathy_score),
                )

            # Get feedback
            feedback = (
                db.query(ManagerFeedback)
                .filter(
                    and_(
                        ManagerFeedback.session_id == session.id,
                        ManagerFeedback.skill_id == skill_uuid,
                    )
                )
                .first()
            )

            feedback_norm = None
            if feedback:
                from .engine import HeatmapEngine

                feedback_norm = HeatmapEngine.normalize_feedback_score(feedback.rating)

            top_sessions.append(
                {
                    "session_id": str(session.id),
                    "date": session.completed_at,
                    "module_name": None,  # Could be from session_metadata
                    "training_norm": training_norm,
                    "ai_norm": ai_norm,
                    "feedback_norm": feedback_norm,
                }
            )

        return {
            "rep_id": str(rep.id),
            "rep_name": rep.full_name or "Unknown",
            "skill_id": str(skill.id),
            "skill_name": skill.name,
            "current_score": float(current_score_obj.score_normalized),
            "delta": (
                float(current_score_obj.delta) if current_score_obj.delta else None
            ),
            "trend_slope": (
                float(current_score_obj.trend_slope)
                if current_score_obj.trend_slope
                else None
            ),
            "sample_size": current_score_obj.sample_size,
            "timeseries": timeseries,
            "distribution": distribution,
            "contributors": {
                "training": contributors.get("training", 0.0),
                "ai": contributors.get("ai", 0.0),
                "feedback": contributors.get("feedback", 0.0),
            },
            "top_sessions": top_sessions,
        }
