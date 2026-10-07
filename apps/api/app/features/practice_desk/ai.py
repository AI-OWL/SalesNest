"""Every model call the desk makes. One job each, validated output, one log line per call."""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from typing import Literal, Optional, Type, TypeVar
from urllib.parse import urlparse

from pydantic import BaseModel, ValidationError

from app.core.config import settings
from app.features.hatch_ai.llm import openai_chat_json
from app.features.provenance.grounding import claim_problems
from app.prompts.loader import render_prompt

from .catalog import LISTING_HOST_HINTS
from .extraction import fallback_candidates

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)


class ClassifyOut(BaseModel):
    is_listing_link: bool
    source_kind: Literal["listing_aggregator", "brokerage", "mls", "other"]
    reason: str


class ExtractedFactOut(BaseModel):
    field_group: str
    field_key: str
    value: str
    evidence: str


class ExtractOut(BaseModel):
    facts: list[ExtractedFactOut]


class TitleOut(BaseModel):
    title: str


@dataclass(frozen=True)
class Classification:
    is_listing_link: bool
    source_kind: str
    reason: str
    decided_by: str


def _model_available() -> bool:
    return bool((settings.OPENAI_API_KEY or "").strip())


async def call_llm(
    purpose: str,
    system: str,
    user: str,
    schema: Type[T],
    *,
    temperature: float = 0.1,
    timeout: float = 30.0,
) -> Optional[T]:
    """Run one scoped prompt. Returns None when the model is off, fails, or breaks the schema."""
    if not _model_available():
        logger.info("practice_desk.llm purpose=%s outcome=skipped reason=no_key", purpose)
        return None
    started = time.monotonic()
    try:
        payload = await openai_chat_json(
            system,
            user,
            temperature=temperature,
            timeout=timeout,
            schema_model=schema,
            schema_name=f"practice_desk_{purpose}",
        )
        parsed = schema.model_validate(payload)
    except ValidationError:
        logger.warning(
            "practice_desk.llm purpose=%s outcome=invalid_output ms=%d",
            purpose,
            int((time.monotonic() - started) * 1000),
        )
        return None
    except Exception:
        logger.exception(
            "practice_desk.llm purpose=%s outcome=error ms=%d",
            purpose,
            int((time.monotonic() - started) * 1000),
        )
        return None
    logger.info(
        "practice_desk.llm purpose=%s outcome=ok ms=%d model=%s",
        purpose,
        int((time.monotonic() - started) * 1000),
        settings.ENRICHMENT_MODEL,
    )
    return parsed


def host_hint(url: str) -> bool:
    try:
        host = (urlparse(url).hostname or "").lower()
    except ValueError:
        return False
    return any(marker in host for marker in LISTING_HOST_HINTS)


async def classify_input_source(url: str, page_text: str) -> Classification:
    """Is this fetched page a single listing page? Status is never read from the answer."""
    hinted = host_hint(url)
    out = await call_llm(
        "classify_input_source",
        render_prompt("practice_desk/classify.j2"),
        f"URL: {url}\nKnown listing host: {'yes' if hinted else 'no'}\n\nPage text:\n{page_text[:6000]}",
        ClassifyOut,
        temperature=0.0,
    )
    if out is not None:
        return Classification(out.is_listing_link, out.source_kind, out.reason[:240], "model")
    if hinted:
        return Classification(
            True, "listing_aggregator", "The link is on a known listing site.", "host_rule"
        )
    return Classification(False, "other", "The link is not on a known listing site.", "host_rule")


async def extract_listing_facts(text: str, hint: str | None) -> list[dict]:
    """Raw candidates from the model, or the regex fallback. Grounding runs after this either way."""
    out = await call_llm(
        "extract_listing_facts",
        render_prompt("practice_desk/extract.j2", {"hint": hint}),
        f"Source text:\n{text[:12000]}",
        ExtractOut,
        temperature=0.0,
        timeout=45.0,
    )
    if out is None:
        return fallback_candidates(text)
    return [fact.model_dump() for fact in out.facts]


async def generate_session_title(facts_summary: str) -> str | None:
    """Cosmetic title. Rejected if it carries a number the facts do not."""
    if not facts_summary.strip():
        return None
    out = await call_llm(
        "auto_title_session",
        render_prompt("practice_desk/title.j2"),
        f"Facts:\n{facts_summary[:1500]}",
        TitleOut,
        temperature=0.3,
        timeout=15.0,
    )
    if out is None:
        return None
    title = out.title.strip().strip("\"'").rstrip(".").strip()
    if not title or len(title) > 40 or claim_problems(title, [facts_summary]):
        logger.info("practice_desk.llm purpose=auto_title_session outcome=rejected")
        return None
    return title
