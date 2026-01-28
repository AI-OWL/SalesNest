"""
Skill Heatmap Calculation Engine

Implements normalization, weighted aggregation, decay weights, and trend calculations
"""

import math
from collections import defaultdict
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Dict, List, Optional, Tuple

from sqlalchemy import and_, desc, func
from sqlalchemy.orm import Session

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


class HeatmapEngine:
    """Engine for calculating skill scores with decay weights and trends"""

    # Default weights (admin-configurable)
    TRAINING_WEIGHT = 0.5
    AI_WEIGHT = 0.3
    FEEDBACK_WEIGHT = 0.2

    # Decay half-life (days)
    DECAY_HALF_LIFE_DAYS = 14
    DECAY_LAMBDA = math.log(2) / DECAY_HALF_LIFE_DAYS

    # AI sub-signal weights
    AI_SENTIMENT_WEIGHT = 0.4
    AI_PACING_WEIGHT = 0.25
    AI_CLARITY_WEIGHT = 0.2
    AI_EMPATHY_WEIGHT = 0.15

    @staticmethod
    def normalize_training_score(score_raw: float) -> float:
        """
        Normalize training score (0-1) to 0-100 scale.

        Args:
            score_raw: Raw score from 0 to 1

        Returns:
            Normalized score 0-100
        """
        return float(score_raw * 100)

    @staticmethod
    def normalize_ai_analysis(
        sentiment: float,
        pacing_score: float,
        clarity_score: float,
        empathy_score: float,
    ) -> float:
        """
        Normalize AI analysis to 0-100 scale.

        Args:
            sentiment: -1 to 1
            pacing_score: 0 to 1
            clarity_score: 0 to 1
            empathy_score: 0 to 1

        Returns:
            Normalized score 0-100
        """
        # Normalize sentiment from [-1, 1] to [0, 1]
        sentiment_norm = (sentiment + 1) / 2

        # Weighted combination
        ai_norm = (
            HeatmapEngine.AI_SENTIMENT_WEIGHT * sentiment_norm
            + HeatmapEngine.AI_PACING_WEIGHT * pacing_score
            + HeatmapEngine.AI_CLARITY_WEIGHT * clarity_score
            + HeatmapEngine.AI_EMPATHY_WEIGHT * empathy_score
        )

        return float(ai_norm * 100)

    @staticmethod
    def normalize_feedback_score(rating: int) -> float:
        """
        Normalize manager feedback rating (1-5) to 0-100 scale.

        Args:
            rating: Rating from 1 to 5

        Returns:
            Normalized score 0-100 (20 * rating)
        """
        return float(rating * 20)

    @staticmethod
    def calculate_decay_weight(days_ago: float) -> float:
        """
        Calculate exponential decay weight.

        Args:
            days_ago: Number of days since the event

        Returns:
            Weight from 0 to 1
        """
        return math.exp(-HeatmapEngine.DECAY_LAMBDA * days_ago)

    @staticmethod
    def calculate_weighted_average(values: List[float], weights: List[float]) -> float:
        """
        Calculate weighted average.

        Args:
            values: List of values
            weights: List of corresponding weights

        Returns:
            Weighted average
        """
        if not values or not weights or len(values) != len(weights):
            return 0.0

        total_weight = sum(weights)
        if total_weight == 0:
            return 0.0

        weighted_sum = sum(v * w for v, w in zip(values, weights))
        return float(weighted_sum / total_weight)

    @staticmethod
    def calculate_final_skill_score(
        training_score: float,
        ai_score: float,
        feedback_score: float,
        training_weight: float = None,
        ai_weight: float = None,
        feedback_weight: float = None,
    ) -> float:
        """
        Calculate final skill score from weighted components.

        Args:
            training_score: Normalized training score (0-100)
            ai_score: Normalized AI score (0-100)
            feedback_score: Normalized feedback score (0-100)
            training_weight: Weight for training (default: 0.5)
            ai_weight: Weight for AI (default: 0.3)
            feedback_weight: Weight for feedback (default: 0.2)

        Returns:
            Final skill score 0-100 (clamped)
        """
        if training_weight is None:
            training_weight = HeatmapEngine.TRAINING_WEIGHT
        if ai_weight is None:
            ai_weight = HeatmapEngine.AI_WEIGHT
        if feedback_weight is None:
            feedback_weight = HeatmapEngine.FEEDBACK_WEIGHT

        final_score = (
            training_weight * training_score
            + ai_weight * ai_score
            + feedback_weight * feedback_score
        )

        # Clamp to 0-100
        return max(0.0, min(100.0, final_score))

    @staticmethod
    def calculate_trend_slope(scores: List[Tuple[datetime, float]]) -> Optional[float]:
        """
        Calculate linear regression slope for trend.

        Args:
            scores: List of (date, score) tuples

        Returns:
            Slope (positive = improving, negative = declining)
        """
        if len(scores) < 2:
            return None

        # Convert dates to numeric (days since first date)
        first_date = scores[0][0]
        x_values = [(s[0] - first_date).total_seconds() / 86400 for s in scores]
        y_values = [s[1] for s in scores]

        n = len(scores)
        sum_x = sum(x_values)
        sum_y = sum(y_values)
        sum_xy = sum(x * y for x, y in zip(x_values, y_values))
        sum_x2 = sum(x * x for x in x_values)

        denominator = n * sum_x2 - sum_x * sum_x
        if denominator == 0:
            return None

        slope = (n * sum_xy - sum_x * sum_y) / denominator
        return float(slope)

    def compute_skill_score_for_period(
        self,
        db: Session,
        rep_id: str,
        skill_id: str,
        period_start: datetime,
        period_type: str = "weekly",
    ) -> Dict:
        """
        Compute skill score for a specific rep/skill/period.

        Returns:
            Dict with score, contributors, sample_size, trend_slope, delta
        """
        period_end = period_start + timedelta(days=7 if period_type == "weekly" else 1)

        # Get all sessions in period
        sessions = (
            db.query(TrainingSession)
            .filter(
                and_(
                    TrainingSession.user_id == rep_id,
                    TrainingSession.status == "completed",
                    TrainingSession.completed_at >= period_start,
                    TrainingSession.completed_at < period_end,
                )
            )
            .all()
        )

        training_scores = []
        training_weights = []
        ai_scores = []
        ai_weights = []
        feedback_scores = []
        feedback_weights = []

        now = datetime.utcnow()

        for session in sessions:
            days_ago = (now - session.completed_at).total_seconds() / 86400
            weight = self.calculate_decay_weight(days_ago)

            # Training score from session_scores
            score = (
                db.query(SessionScore)
                .filter(SessionScore.session_id == session.id)
                .first()
            )

            if score and score.overall_score is not None:
                training_norm = self.normalize_training_score(
                    float(score.overall_score) / 100
                )
                training_scores.append(training_norm)
                training_weights.append(weight)

            # AI analysis
            ai_analysis = (
                db.query(AIAnalysis)
                .filter(
                    and_(
                        AIAnalysis.session_id == session.id,
                        AIAnalysis.skill_id == skill_id,
                    )
                )
                .first()
            )

            if ai_analysis:
                ai_norm = self.normalize_ai_analysis(
                    float(ai_analysis.sentiment),
                    float(ai_analysis.pacing_score),
                    float(ai_analysis.clarity_score),
                    float(ai_analysis.empathy_score),
                )
                ai_scores.append(ai_norm)
                ai_weights.append(weight)

            # Manager feedback
            feedback = (
                db.query(ManagerFeedback)
                .filter(
                    and_(
                        ManagerFeedback.session_id == session.id,
                        ManagerFeedback.skill_id == skill_id,
                    )
                )
                .first()
            )

            if feedback:
                feedback_norm = self.normalize_feedback_score(feedback.rating)
                feedback_scores.append(feedback_norm)
                feedback_weights.append(weight)

        # Calculate weighted averages
        training_avg = (
            self.calculate_weighted_average(training_scores, training_weights)
            if training_scores
            else 0.0
        )
        ai_avg = (
            self.calculate_weighted_average(ai_scores, ai_weights) if ai_scores else 0.0
        )
        feedback_avg = (
            self.calculate_weighted_average(feedback_scores, feedback_weights)
            if feedback_scores
            else 0.0
        )

        # Final score
        final_score = self.calculate_final_skill_score(
            training_avg, ai_avg, feedback_avg
        )

        # Sample size
        sample_size = len(sessions)

        # Get previous period for delta
        prev_period_start = period_start - timedelta(
            days=7 if period_type == "weekly" else 1
        )
        prev_score_obj = (
            db.query(SkillScore)
            .filter(
                and_(
                    SkillScore.rep_id == rep_id,
                    SkillScore.skill_id == skill_id,
                    SkillScore.period_start == prev_period_start,
                    SkillScore.period_type == period_type,
                )
            )
            .first()
        )

        delta = None
        if prev_score_obj:
            delta = float(final_score - prev_score_obj.score_normalized)

        # Get historical scores for trend
        historical_scores = (
            db.query(SkillScore)
            .filter(
                and_(
                    SkillScore.rep_id == rep_id,
                    SkillScore.skill_id == skill_id,
                    SkillScore.period_type == period_type,
                    SkillScore.period_start >= period_start - timedelta(days=30),
                )
            )
            .order_by(SkillScore.period_start)
            .all()
        )

        trend_slope = None
        if len(historical_scores) >= 2:
            trend_data = [
                (s.period_start, float(s.score_normalized)) for s in historical_scores
            ]
            trend_slope = self.calculate_trend_slope(trend_data)

        return {
            "score_normalized": final_score,
            "contributors": {
                "training": round(training_avg, 2),
                "ai": round(ai_avg, 2),
                "feedback": round(feedback_avg, 2),
            },
            "sample_size": sample_size,
            "trend_slope": trend_slope,
            "delta": delta,
        }
