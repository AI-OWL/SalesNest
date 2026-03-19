"""
Celery task placeholders for async workloads.
"""

from __future__ import annotations

from app.tasks.celery_app import celery_app


def _queued(*, task_name: str, **payload) -> dict:
    return {"queued": celery_app is not None, "task": task_name, **payload}


def run_research_pipeline(research_id: str) -> dict:
    return _queued(task_name="run_research_pipeline", research_id=research_id)


def award_points(user_id: str, event_type: str, metadata: dict | None = None) -> dict:
    return _queued(
        task_name="award_points",
        user_id=user_id,
        event_type=event_type,
        metadata=metadata or {},
    )


def update_leaderboard_redis(user_id: str, new_points: int) -> dict:
    return _queued(task_name="update_leaderboard_redis", user_id=user_id, new_points=new_points)


def send_streak_risk_notifications() -> dict:
    return _queued(task_name="send_streak_risk_notifications")


def reset_weekly_leaderboard() -> dict:
    return _queued(task_name="reset_weekly_leaderboard")


def generate_daily_challenges() -> dict:
    return _queued(task_name="generate_daily_challenges")


def compress_conversation_history(session_id: str) -> dict:
    return _queued(task_name="compress_conversation_history", session_id=session_id)


if celery_app is not None:
    run_research_pipeline = celery_app.task(bind=False, max_retries=3, default_retry_delay=60)(
        run_research_pipeline
    )
    award_points = celery_app.task(award_points)
    update_leaderboard_redis = celery_app.task(update_leaderboard_redis)
    send_streak_risk_notifications = celery_app.task(send_streak_risk_notifications)
    reset_weekly_leaderboard = celery_app.task(reset_weekly_leaderboard)
    generate_daily_challenges = celery_app.task(generate_daily_challenges)
    compress_conversation_history = celery_app.task(compress_conversation_history)
