"""Record webhook / worker failures with a full stack trace."""

from __future__ import annotations

import logging
import traceback
from uuid import UUID

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.billing import ProcessingError

logger = logging.getLogger(__name__)


def record_processing_error(
    db: Session | None,
    *,
    stage: str,
    exc: BaseException,
    event_id: str | None = None,
    organization_id: UUID | None = None,
    extra: dict | None = None,
) -> None:
    payload = ProcessingError(
        stage=stage,
        error_message=str(exc)[:4000],
        stack_trace="".join(traceback.format_exception(type(exc), exc, exc.__traceback__)),
        event_id=event_id,
        organization_id=organization_id,
        extra=extra or {},
    )
    own_session = db is None
    session = db or SessionLocal()
    try:
        session.add(payload)
        session.commit()
    except Exception:
        logger.exception("failed_to_record_processing_error stage=%s", stage)
        try:
            session.rollback()
        except Exception:
            pass
    finally:
        if own_session:
            session.close()
