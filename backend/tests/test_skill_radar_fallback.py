from app.features.feedback.feedback_dataclasses import PerformanceMetric
from app.features.feedback.services.report_card_generator import (
    _score_to_grade_static,
    skill_radar_from_performance_metrics,
)


def test_skill_radar_from_metrics_fills_seven_axes() -> None:
    metrics = [
        PerformanceMetric(
            label="Rapport Building",
            score=70,
            grade=_score_to_grade_static(70),
            insight="Solid opener.",
        )
    ]
    radar = skill_radar_from_performance_metrics(
        metrics, default_score=50, default_insight="Fallback."
    )
    assert len(radar) == 7
    assert radar[0].key == "rapport"
    assert radar[0].score == 70
    assert radar[1].score == 50
