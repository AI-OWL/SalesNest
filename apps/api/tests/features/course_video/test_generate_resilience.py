"""Regression: generate must not hang forever when the SQS worker is offline."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch
from uuid import uuid4

from app.features.course_video.heal_attachments import fail_stale_rendering_jobs
from app.features.course_video.service import ACTIVE_STATUSES, CourseVideoService


def test_active_statuses_cover_pipeline_steps():
    assert "queued" in ACTIVE_STATUSES
    assert "scripting" in ACTIVE_STATUSES
    assert "narrating" in ACTIVE_STATUSES
    assert "uploading" in ACTIVE_STATUSES
    assert "running" not in ACTIVE_STATUSES  # never used by orchestrator


def test_fail_stale_marks_old_queued_jobs():
    job = MagicMock()
    job.status = "queued"
    job.error_detail = None
    job.updated_at = datetime.now(timezone.utc) - timedelta(hours=3)

    db = MagicMock()
    q = MagicMock()
    db.query.return_value = q
    q.filter.return_value = q
    # First query → in-progress stale (empty); second → stuck queued
    q.all.side_effect = [[], [job]]

    n = fail_stale_rendering_jobs(db, older_than_hours=6)
    assert n == 1
    assert job.status == "failed"
    assert "Worker never started" in (job.step_label or "")


def test_enqueue_returns_false_when_sqs_missing(monkeypatch):
    from app.features.course_video import service as svc_mod

    monkeypatch.setattr(svc_mod.settings, "COURSE_VIDEO_SQS_QUEUE_URL", "")
    monkeypatch.setattr(svc_mod.settings, "DEBUG", False)
    monkeypatch.setattr(svc_mod.settings, "FRONTEND_URL", "https://salesnest.org")

    job = MagicMock()
    job.id = uuid4()
    ok = CourseVideoService(MagicMock())._enqueue(job)
    assert ok is False


def test_enqueue_returns_true_when_sqs_send_ok(monkeypatch):
    from app.features.course_video import service as svc_mod

    monkeypatch.setattr(
        svc_mod.settings,
        "COURSE_VIDEO_SQS_QUEUE_URL",
        "https://sqs.us-east-2.amazonaws.com/123/q",
    )
    monkeypatch.setattr(svc_mod.settings, "DEBUG", False)
    monkeypatch.setattr(svc_mod.settings, "FRONTEND_URL", "https://salesnest.org")
    monkeypatch.setattr(svc_mod.settings, "AWS_REGION", "us-east-2")

    fake_client = MagicMock()
    with patch.dict(
        "sys.modules", {"boto3": MagicMock(client=MagicMock(return_value=fake_client))}
    ):
        # Re-import path uses import boto3 inside method
        import boto3  # noqa: F401

        with patch("boto3.client", return_value=fake_client):
            job = MagicMock()
            job.id = uuid4()
            ok = CourseVideoService(MagicMock())._enqueue(job)
    assert ok is True
    fake_client.send_message.assert_called_once()
