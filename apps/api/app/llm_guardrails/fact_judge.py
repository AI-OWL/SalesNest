"""LLM-as-a-Judge: faithfulness, context recall, and answer relevance vs Company DNA.

The judge extracts every factual claim in the draft and marks whether retrieved
source chunks directly entail it. Faithfulness is the share of entailed claims.
If any of the three scores is below 0.95, the draft is rejected.
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass, field
from typing import Any, Sequence

from app.llm_guardrails.constants import (
    FACT_CHECK_MIN_CONTEXT_CHARS,
    FACT_CHECK_MODEL,
    FACT_CHECK_PASS_SCORE,
    FACT_CHECK_RETRY_CONTEXT_CHARS,
    FACT_CHECK_TIMEOUT_SECONDS,
)
from app.llm_guardrails.shapes.judge_shape import FactJudgeScore

logger = logging.getLogger(__name__)

_WORD = re.compile(r"[a-z0-9]+", re.I)
_STOP = frozenset(
    "a an the and or of to in for on with at by from as is are was were be been "
    "this that these those it its their our your you we they i".split()
)

_JUDGE_SYSTEM = """You are a strict fact-checking judge for an enterprise sales-training product.
Score GENERATED only against CONTEXT (retrieved Company DNA / source chunks) and TARGET OBJECTIVE.
Ignore style. Ignore teaching tone.

1. Faithfulness / groundedness:
   Extract EVERY factual statement in GENERATED (names, numbers, products, processes, outcomes).
   Skip pure coaching advice with no checkable facts.
   For each claim, entailed_by_source is true ONLY if CONTEXT directly supports it
   (paraphrase is OK; invention, leaps, or contradictions are not).
   Faithfulness = share of claims that are entailed. If there are no factual claims, 1.0.
   If a number, proper name, or product claim is not in CONTEXT, faithfulness must be below 0.95.

2. Context recall:
   Did GENERATED use the necessary CONTEXT (products, ICP, objections, numbers, differentiators)
   instead of ignoring it for generic filler? List unused_context when recall is low.

3. Answer relevance:
   Does GENERATED address TARGET OBJECTIVE / skill gap without off-topic filler?
   List off_topic bits that do not serve the objective.

Score each metric from 0.0 to 1.0. Be conservative. Return JSON only."""


@dataclass
class FactCheckVerdict:
    """One judge pass. `score` is min(faithfulness, context_recall, answer_relevance)."""

    faithfulness: float
    context_recall: float
    answer_relevance: float
    score: float
    passed: bool
    unsupported_claims: list[str] = field(default_factory=list)
    unused_context: list[str] = field(default_factory=list)
    off_topic: list[str] = field(default_factory=list)
    reason: str = ""
    skipped: bool = False

    @property
    def entailment(self) -> float:
        """Alias: claim-level entailment is the same as faithfulness."""
        return self.faithfulness

    def retry_hint(self) -> str:
        claims = self.unsupported_claims[:8]
        skipped = self.unused_context[:6]
        filler = self.off_topic[:6]
        claim_bullets = "\n".join(f"- {c}" for c in claims) or "- (none listed)"
        skip_bullets = "\n".join(f"- {c}" for c in skipped) or "- (none listed)"
        filler_bullets = "\n".join(f"- {c}" for c in filler) or "- (none listed)"
        return (
            "FACT CHECK FAILED. Rewrite using ONLY facts from the provided source context. "
            "This is a constrained regeneration: stay on the skill gap, drop filler, "
            "and ground every claim in the DNA excerpts.\n"
            f"Faithfulness={self.faithfulness:.2f} ContextRecall={self.context_recall:.2f} "
            f"AnswerRelevance={self.answer_relevance:.2f} "
            f"(each must be >= {FACT_CHECK_PASS_SCORE:.2f}).\n"
            f"Unsupported claims (not entailed by source):\n{claim_bullets}\n"
            f"Necessary DNA you skipped:\n{skip_bullets}\n"
            f"Off-topic filler to drop:\n{filler_bullets}\n"
            "Do not invent names, numbers, products, or outcomes."
        )


def flatten_generated(generated: Any, *, limit: int = 6000) -> str:
    """Turn any payload into plain claims text the judge can read."""
    if generated is None:
        return ""
    if isinstance(generated, str):
        return generated.strip()[:limit]
    if isinstance(generated, (int, float, bool)):
        return str(generated)
    payload = _jsonable(generated)
    try:
        text = json.dumps(payload, ensure_ascii=False, default=str)
    except TypeError:
        text = str(generated)
    return text[:limit]


def _jsonable(value: Any) -> Any:
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, dict):
        return {str(k): _jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_jsonable(v) for v in value]
    if hasattr(value, "value") and hasattr(value, "confidence"):
        return {"value": _jsonable(getattr(value, "value")), "confidence": getattr(value, "confidence")}
    try:
        from dataclasses import asdict, is_dataclass

        if is_dataclass(value) and not isinstance(value, type):
            return asdict(value)
    except Exception:
        pass
    return str(value)


def _block_text(block: Any, index: int) -> tuple[str, str]:
    if isinstance(block, str):
        return str(index), block.strip()
    if isinstance(block, dict):
        body = str(block.get("text") or block.get("content") or "").strip()
        label = str(block.get("id") or block.get("number") or index)
        return label, body
    body = str(getattr(block, "text", "") or getattr(block, "content_text", "") or "").strip()
    if not body:
        body = str(block).strip()
    label = str(getattr(block, "number", None) or getattr(block, "id", None) or index)
    return label, body


def normalize_context_blocks(blocks: Sequence[Any], *, limit: int = 12_000) -> str:
    """Join retrieved chunks into one numbered context blob."""
    parts: list[str] = []
    used = 0
    for i, block in enumerate(blocks, start=1):
        label, body = _block_text(block, i)
        if not body:
            continue
        piece = f"[{label}] {body}"
        if used + len(piece) > limit:
            break
        parts.append(piece)
        used += len(piece)
    return "\n\n".join(parts)


def tighten_text(text: str, *, max_chars: int = FACT_CHECK_RETRY_CONTEXT_CHARS) -> str:
    """Keep the leading retrieved window for a constrained regeneration."""
    body = (text or "").strip()
    if not body or len(body) <= max_chars:
        return body
    cut = body[:max_chars]
    last_break = max(cut.rfind("\n\n"), cut.rfind(". "))
    if last_break > max_chars // 2:
        cut = cut[: last_break + 1]
    return cut.strip()


def tighten_context_blocks(
    blocks: Sequence[Any],
    *,
    max_chars: int = FACT_CHECK_RETRY_CONTEXT_CHARS,
) -> list[str]:
    """Shrink retrieved DNA to the leading, most relevant window."""
    out: list[str] = []
    used = 0
    for i, block in enumerate(blocks, start=1):
        _, body = _block_text(block, i)
        if not body:
            continue
        if used + len(body) > max_chars and out:
            remaining = max_chars - used
            if remaining > 80:
                out.append(tighten_text(body, max_chars=remaining))
            break
        piece = body if used + len(body) <= max_chars else tighten_text(body, max_chars=max_chars - used)
        if not piece:
            break
        out.append(piece)
        used += len(piece)
        if used >= max_chars:
            break
    return out


def lexical_support_score(generated: str, context: str) -> float:
    """Share of generated content words that appear in context (groundedness backup)."""
    gen = {w for w in _WORD.findall((generated or "").lower()) if w not in _STOP and len(w) > 2}
    ctx = {w for w in _WORD.findall((context or "").lower()) if w not in _STOP and len(w) > 2}
    if not gen:
        return 1.0
    if not ctx:
        return 0.0
    return round(len(gen & ctx) / len(gen), 4)


def lexical_recall_score(generated: str, context: str) -> float:
    """Share of context content words that appear in generated (did we use the DNA?)."""
    gen = {w for w in _WORD.findall((generated or "").lower()) if w not in _STOP and len(w) > 2}
    ctx = {w for w in _WORD.findall((context or "").lower()) if w not in _STOP and len(w) > 2}
    if not ctx:
        return 1.0
    if not gen:
        return 0.0
    return round(len(gen & ctx) / len(ctx), 4)


def lexical_relevance_score(generated: str, objective: str) -> float:
    """Share of objective content words that appear in generated."""
    obj = {w for w in _WORD.findall((objective or "").lower()) if w not in _STOP and len(w) > 2}
    if not obj:
        return 1.0
    gen = {w for w in _WORD.findall((generated or "").lower()) if w not in _STOP and len(w) > 2}
    if not gen:
        return 0.0
    return round(len(gen & obj) / len(obj), 4)


def _clamp(value: float) -> float:
    return max(0.0, min(1.0, float(value)))


def _faithfulness_from_claims(scored: FactJudgeScore) -> float:
    claims = list(scored.claims or [])
    if not claims:
        return _clamp(scored.faithfulness)
    entailed = sum(1 for c in claims if c.entailed_by_source)
    return round(entailed / len(claims), 4)


def _verdict_from_scores(
    faithfulness: float,
    context_recall: float,
    answer_relevance: float,
    *,
    unsupported: list[str] | None = None,
    unused_context: list[str] | None = None,
    off_topic: list[str] | None = None,
    reason: str = "",
    skipped: bool = False,
    min_score: float = FACT_CHECK_PASS_SCORE,
) -> FactCheckVerdict:
    f = _clamp(faithfulness)
    r = _clamp(context_recall)
    a = _clamp(answer_relevance)
    score = min(f, r, a)
    return FactCheckVerdict(
        faithfulness=f,
        context_recall=r,
        answer_relevance=a,
        score=score,
        passed=score >= min_score,
        unsupported_claims=[str(x).strip() for x in (unsupported or []) if str(x).strip()],
        unused_context=[str(x).strip() for x in (unused_context or []) if str(x).strip()],
        off_topic=[str(x).strip() for x in (off_topic or []) if str(x).strip()],
        reason=reason,
        skipped=skipped,
    )


async def score_claims(
    generated: Any,
    context_blocks: Sequence[Any],
    *,
    min_score: float = FACT_CHECK_PASS_SCORE,
    objective: str = "",
) -> FactCheckVerdict:
    """Run the gpt-4o-mini 3-metric judge. Lexical overlap is the backup if the LLM cannot run."""
    from app.config import settings

    claims_text = flatten_generated(generated)
    context = normalize_context_blocks(context_blocks)
    if not claims_text.strip():
        return _verdict_from_scores(
            1.0, 1.0, 1.0, reason="empty generation", skipped=True, min_score=min_score
        )
    if len(context) < FACT_CHECK_MIN_CONTEXT_CHARS:
        return _verdict_from_scores(
            1.0, 1.0, 1.0, reason="not enough retrieved context to judge", skipped=True, min_score=min_score
        )
    if not getattr(settings, "FACT_CHECK_ENABLED", True):
        return _verdict_from_scores(
            1.0, 1.0, 1.0, reason="fact check disabled", skipped=True, min_score=min_score
        )

    model = getattr(settings, "FACT_CHECK_MODEL", None) or FACT_CHECK_MODEL
    objective_text = (objective or "").strip() or "(no specific skill gap provided — score answer_relevance 1.0 unless the draft is incoherent filler)"
    user = (
        f"TARGET OBJECTIVE / SKILL GAP:\n{objective_text}\n\n"
        f"CONTEXT (retrieved Company DNA / source chunks):\n{context}\n\n"
        f"GENERATED:\n{claims_text}"
    )

    try:
        from app.features.hatch_ai.llm import openai_chat_json

        parsed = await openai_chat_json(
            _JUDGE_SYSTEM,
            user,
            model=model,
            temperature=0.0,
            timeout=FACT_CHECK_TIMEOUT_SECONDS,
            schema_model=FactJudgeScore,
            schema_name="fact_judge_score",
        )
        scored = FactJudgeScore.model_validate(parsed)
        faithfulness = _faithfulness_from_claims(scored)
        unsupported = [
            c.statement.strip()
            for c in (scored.claims or [])
            if not c.entailed_by_source and (c.statement or "").strip()
        ]
        return _verdict_from_scores(
            faithfulness,
            scored.context_recall,
            scored.answer_relevance,
            unsupported=unsupported,
            unused_context=list(scored.unused_context or []),
            off_topic=list(scored.off_topic or []),
            reason=scored.reason,
            min_score=min_score,
        )
    except Exception as exc:
        faith = lexical_support_score(claims_text, context)
        recall = lexical_recall_score(claims_text, context)
        relevance = lexical_relevance_score(claims_text, objective)
        logger.warning(
            "fact judge unavailable (%s); lexical faith=%.3f recall=%.3f relevance=%.3f",
            exc,
            faith,
            recall,
            relevance,
        )
        return _verdict_from_scores(
            faith,
            recall,
            relevance,
            reason=f"judge unavailable, lexical fallback ({type(exc).__name__})",
            min_score=min_score,
        )
