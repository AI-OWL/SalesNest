"""Fail-safe recorder for DNA-related OpenAI token usage."""

from __future__ import annotations

import logging
from typing import Any, Optional
from uuid import UUID

logger = logging.getLogger(__name__)


def record_dna_llm_usage(
    organization_id: UUID,
    source: str,
    usage: Any,
    model: Optional[str] = None,
) -> None:
    """
    Persist one dna_llm_usage_events row in its own DB session.

    Never raises: metering must not break admin DNA edits or CRM enrichment.
    """
    try:
        from app.database import get_db_session
        from app.models.dna_llm_usage_events import DnaLlmUsageEvent

        prompt = int(getattr(usage, "prompt_tokens", 0) or 0)
        completion = int(getattr(usage, "completion_tokens", 0) or 0)
        model_name = (model or "").strip()[:64] or None
        src = (source or "").strip()[:32] or "unknown"

        with get_db_session() as db:
            db.add(
                DnaLlmUsageEvent(
                    organization_id=organization_id,
                    source=src,
                    input_tokens=max(0, prompt),
                    output_tokens=max(0, completion),
                    model=model_name,
                )
            )
            db.flush()
    except Exception:
        logger.warning(
            "dna_llm_usage.record_failed org=%s source=%s",
            organization_id,
            source,
            exc_info=True,
        )
