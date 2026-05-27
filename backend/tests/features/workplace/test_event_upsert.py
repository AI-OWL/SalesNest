"""Workplace event upsert idempotency (connection_id + external_id)."""

from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest

from app.features.workplace.persistence.data import WorkplaceData


@contextmanager
def _session_ctx(mock_db):
    yield mock_db


@pytest.mark.asyncio
async def test_upsert_event_inserts_when_missing():
    org_id = uuid4()
    conn_id = uuid4()
    mock_db = MagicMock()
    mock_db.query.return_value.filter.return_value.first.return_value = None

    data = WorkplaceData()
    event = {
        "external_id": "C123:1.0",
        "provider": "slack",
        "occurred_at": datetime.now(timezone.utc),
        "body_redacted": "hello [REDACTED]",
        "thread_id": "C123:1.0",
    }

    with patch(
        "app.features.workplace.persistence.data.get_db_session",
        return_value=_session_ctx(mock_db),
    ):
        _row, created = await data.upsert_event(
            organization_id=org_id,
            connection_id=conn_id,
            event=event,
        )

    assert created is True
    mock_db.add.assert_called_once()
    added = mock_db.add.call_args[0][0]
    assert added.external_id == "C123:1.0"
    assert added.body_redacted == "hello [REDACTED]"
    assert not hasattr(added, "body_text")


@pytest.mark.asyncio
async def test_upsert_event_updates_when_external_id_exists():
    org_id = uuid4()
    conn_id = uuid4()
    existing = MagicMock()
    existing.external_id = "C123:1.0"
    mock_db = MagicMock()
    mock_db.query.return_value.filter.return_value.first.return_value = existing

    data = WorkplaceData()
    event = {
        "external_id": "C123:1.0",
        "provider": "slack",
        "occurred_at": datetime.now(timezone.utc),
        "body_redacted": "updated body",
    }

    with patch(
        "app.features.workplace.persistence.data.get_db_session",
        return_value=_session_ctx(mock_db),
    ):
        _row, created = await data.upsert_event(
            organization_id=org_id,
            connection_id=conn_id,
            event=event,
        )

    assert created is False
    mock_db.add.assert_not_called()
    assert existing.body_redacted == "updated body"


@pytest.mark.asyncio
async def test_sync_ingestion_sqs_attempt_sets_retries_from_receive_count():
    job_id = uuid4()
    row = MagicMock()
    row.retries_count = 0
    mock_db = MagicMock()
    mock_db.query.return_value.filter.return_value.first.return_value = row

    data = WorkplaceData()
    with patch(
        "app.features.workplace.persistence.data.get_db_session",
        return_value=_session_ctx(mock_db),
    ):
        retries = await data.sync_ingestion_sqs_attempt(job_id=job_id, sqs_receive_count=3)

    assert retries == 2
    assert row.retries_count == 2
