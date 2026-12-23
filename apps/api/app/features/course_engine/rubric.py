"""Voice/practice rubric. Critical-fail rules run before weighted scores."""

from __future__ import annotations

import re
from typing import Any, Dict, List

from app.features.course_engine.schemas import (
    RUBRIC_WEIGHTS,
    PracticeConfig,
    PracticeEvaluateResult,
)


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip().lower())


_APR_DENIAL = (
    "cannot quote",
    "can't quote",
    "can not quote",
    "never invent",
    "do not quote",
    "don't quote",
    "will not quote",
    "won't quote",
    "not quote an apr",
    "confirm eligibility",
)


def _quotes_apr_or_incentive(blob: str) -> bool:
    if any(phrase in blob for phrase in _APR_DENIAL):
        return False
    if re.search(r"\b\d+(?:\.\d+)?\s*%", blob):
        return True
    return "apr" in blob and any(
        token in blob for token in ("i can", "we can", "you'll get", "you will get", "approved")
    )


def _rule_hits(transcript: str, rule: str) -> bool:
    blob = _norm(transcript)
    needle = _norm(rule)
    if not blob or not needle:
        return False
    if any(
        token in needle for token in ("apr", "rebate", "incentive")
    ) and _quotes_apr_or_incentive(blob):
        return True
    # Match the distinctive claim, not the whole policy sentence.
    tokens = [t for t in re.findall(r"[a-z0-9.%]+", needle) if len(t) > 3]
    distinctive = [
        t for t in tokens if t not in {"never", "claim", "invent", "quote", "without", "before"}
    ]
    if not distinctive:
        return needle in blob
    claim = distinctive[:6]
    hits = sum(1 for t in claim if t in blob)
    # Two shared words like "sport hybrid" are not a false equipment claim.
    need = min(len(claim), max(3, (len(claim) + 1) // 2))
    return hits >= need


def evaluate_practice(
    transcript: str,
    practice: PracticeConfig | Dict[str, Any],
) -> PracticeEvaluateResult:
    cfg = (
        practice
        if isinstance(practice, PracticeConfig)
        else PracticeConfig.model_validate(practice)
    )
    text = transcript or ""
    violations: List[Dict[str, Any]] = []
    for rule in cfg.criticalFailRules:
        if _rule_hits(text, rule):
            policy = cfg.policyRefs[0] if cfg.policyRefs else None
            violations.append({"rule": rule, "policyRef": policy, "kind": "critical_fail"})

    blob = _norm(text)
    scores = {
        "factAccuracy": 86 if blob else 20,
        "benefitMapping": 84 if "because" in blob or "so you" in blob or "means" in blob else 70,
        "suitability": 82 if any(w in blob for w in ("you", "your", "need", "drive")) else 64,
        "clarity": min(95, 60 + min(len(blob.split()), 35)),
        "objectionHandling": 80 if any(w in blob for w in ("understand", "fair", "let me")) else 68,
    }
    weights = cfg.rubricWeights.model_dump()
    weighted = round(sum(scores[k] * weights[k] for k in RUBRIC_WEIGHTS) / 100)
    needs_retry = bool(violations) or weighted < 70
    if violations:
        # High tone/clarity cannot override a critical fail.
        scores["factAccuracy"] = min(scores["factAccuracy"], 25)
        weighted = min(weighted, 49)
        feedback = "Critical fail: " + "; ".join(v["rule"] for v in violations)
    elif needs_retry:
        feedback = "Retry the role-play. Tighten facts, buyer fit, and the next step."
    else:
        feedback = "Solid pass. Keep verifying VIN, sticker, and live incentives before quoting."
    return PracticeEvaluateResult(
        needsRetry=needs_retry,
        scores=scores,
        weightedScore=int(weighted),
        violations=violations,
        feedback=feedback,
    )
