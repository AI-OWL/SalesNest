"""Post-generation 3-metric fact gate.

After the writer LLM returns, a small judge scores faithfulness, context recall,
and answer relevance against retrieved Company DNA. Any score below 0.95 rejects
the draft. One regeneration follows with a tighter source window and a stricter
writer prompt, then a graceful fallback.
"""

from __future__ import annotations

import logging
from typing import Any, Awaitable, Callable, Optional, Sequence

from app.llm_guardrails.constants import FACT_CHECK_MAX_RETRIES, FACT_CHECK_PASS_SCORE
from app.llm_guardrails.fact_judge import FactCheckVerdict, score_claims

logger = logging.getLogger(__name__)

RegenerateFn = Callable[[str], Awaitable[Any]]


async def verify_or_retry(
    generated: Any,
    *,
    context_blocks: Sequence[Any],
    regenerate: Optional[RegenerateFn] = None,
    fallback: Any = None,
    min_score: float = FACT_CHECK_PASS_SCORE,
    max_retries: int = FACT_CHECK_MAX_RETRIES,
    label: str = "generation",
    objective: str = "",
) -> Any:
    """Ship `generated` only if all three judge scores are >= min_score.

    On failure: call `regenerate(hint)` once (or max_retries), then `fallback`.
    Callers should treat regenerate as a constrained rewrite (temperature 0,
    tighter retrieved DNA). If the judge is skipped (no context / disabled),
    the original payload ships.
    """
    verdict = await score_claims(
        generated, context_blocks, min_score=min_score, objective=objective
    )
    if verdict.skipped or verdict.passed:
        if not verdict.skipped:
            logger.info(
                "fact-check pass label=%s score=%.3f faith=%.3f recall=%.3f relevance=%.3f",
                label,
                verdict.score,
                verdict.faithfulness,
                verdict.context_recall,
                verdict.answer_relevance,
            )
        return generated

    logger.warning(
        "fact-check fail label=%s score=%.3f faith=%.3f recall=%.3f relevance=%.3f reason=%s",
        label,
        verdict.score,
        verdict.faithfulness,
        verdict.context_recall,
        verdict.answer_relevance,
        (verdict.reason or "")[:180],
    )

    current = generated
    last = verdict
    attempts = max(0, int(max_retries))
    for i in range(attempts):
        if regenerate is None:
            break
        hint = last.retry_hint()
        try:
            current = await regenerate(hint)
        except Exception as exc:
            logger.warning("fact-check retry %s/%s failed to regenerate: %s", i + 1, attempts, exc)
            break
        last = await score_claims(current, context_blocks, min_score=min_score, objective=objective)
        if last.skipped or last.passed:
            logger.info(
                "fact-check recovered on retry %s/%s label=%s score=%.3f",
                i + 1,
                attempts,
                label,
                last.score,
            )
            return current
        logger.warning(
            "fact-check retry %s/%s still failing label=%s score=%.3f",
            i + 1,
            attempts,
            label,
            last.score,
        )

    logger.warning("fact-check fallback label=%s score=%.3f", label, last.score)
    return fallback if fallback is not None else current


def context_from_sources(*blobs: Optional[str]) -> list[str]:
    """Build retrieved-context blocks from company DNA / source documents."""
    out: list[str] = []
    for blob in blobs:
        text = (blob or "").strip()
        if text:
            out.append(text)
    return out
