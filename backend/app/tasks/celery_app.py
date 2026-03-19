"""Celery application bootstrap."""

from app.config import settings

try:
    from celery import Celery
except ModuleNotFoundError:
    celery_app = None
else:
    broker_url = settings.CELERY_BROKER_URL or settings.REDIS_URL
    result_backend = settings.CELERY_RESULT_BACKEND or settings.REDIS_URL

    celery_app = Celery(
        "salesnest",
        broker=broker_url,
        backend=result_backend,
        include=["app.tasks.tasks"],
    )

    celery_app.conf.update(
        task_serializer="json",
        accept_content=["json"],
        result_serializer="json",
        result_expires=settings.CELERY_RESULT_EXPIRES_SEC,
        worker_concurrency=settings.CELERY_WORKER_CONCURRENCY,
        task_time_limit=settings.CELERY_TASK_TIME_LIMIT_SEC,
        task_soft_time_limit=settings.CELERY_TASK_SOFT_TIME_LIMIT_SEC,
        task_track_started=True,
        broker_connection_retry_on_startup=True,
        timezone="UTC",
        enable_utc=True,
    )
