"""Unit tests for voice-practice streak counting (UTC calendar days)."""

from datetime import date, timedelta

from app.features.gamification.engine import voice_practice_streak_from_dates


def test_empty_practice_dates_zero():
    assert voice_practice_streak_from_dates(set(), date(2026, 4, 5)) == 0


def test_gap_resets_streak():
    today = date(2026, 4, 5)  # Friday
    # Last practice Wednesday, skipped Thursday
    practice = {today - timedelta(days=2)}
    assert voice_practice_streak_from_dates(practice, today) == 0


def test_consecutive_through_yesterday_counts():
    today = date(2026, 4, 5)
    practice = {today - timedelta(days=1), today - timedelta(days=2), today - timedelta(days=3)}
    assert voice_practice_streak_from_dates(practice, today) == 3


def test_today_extends_streak():
    today = date(2026, 4, 5)
    practice = {today, today - timedelta(days=1)}
    assert voice_practice_streak_from_dates(practice, today) == 2
