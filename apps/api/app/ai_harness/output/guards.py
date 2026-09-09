"""Output-layer guardrails: why-explanations, numeric sanity, PII scrubbing."""

from __future__ import annotations

import re
from typing import Any, Optional

from app.ai_harness.types import WhyExplanation

# --- Why am I seeing this (Part 4) -------------------------------------------


class WhyContractError(ValueError):
    pass


def build_why(
    *,
    signal: str,
    threshold: str,
    observed_value: str,
    plain_language: str,
    rule_id: str,
) -> WhyExplanation:
    if not plain_language.strip():
        raise WhyContractError("plain_language is required")
    if "our ai detected" in plain_language.lower():
        raise WhyContractError("vague AI attribution is not allowed in why explanations")
    if not rule_id.strip():
        raise WhyContractError("rule_id is required")
    return WhyExplanation(
        signal=signal.strip(),
        threshold=threshold.strip(),
        observed_value=str(observed_value).strip(),
        plain_language=plain_language.strip(),
        rule_id=rule_id.strip(),
    )


def require_why_fields(payload: dict[str, Any]) -> WhyExplanation:
    """Release gate: every AI flag/score/suggestion must carry a why explanation."""
    why = payload.get("why") or payload.get("trigger_explanation")
    if isinstance(why, WhyExplanation):
        return why
    if isinstance(why, dict):
        return build_why(
            signal=str(why.get("signal") or ""),
            threshold=str(why.get("threshold") or ""),
            observed_value=str(why.get("observed_value") or ""),
            plain_language=str(why.get("plain_language") or why.get("detail") or ""),
            rule_id=str(why.get("rule_id") or ""),
        )
    if isinstance(why, str) and why.strip():
        # Legacy plain-language trigger_explanation — wrap with explicit fields if present
        return build_why(
            signal=str(payload.get("alert_type") or payload.get("request_type") or "signal"),
            threshold=str(payload.get("threshold") or "see detail"),
            observed_value=str(
                (payload.get("supporting_metric") or {}).get("value")
                if isinstance(payload.get("supporting_metric"), dict)
                else payload.get("observed_value") or "see detail"
            ),
            plain_language=why.strip(),
            rule_id=str(payload.get("rule_id") or payload.get("id") or "legacy_trigger"),
        )
    raise WhyContractError("missing why / trigger_explanation — surface not ready to ship")


# --- Numeric sanity bounds (Part 3.4) ----------------------------------------


class SanityBoundsError(ValueError):
    def __init__(self, message: str, *, code: str = "sanity_bounds") -> None:
        super().__init__(message)
        self.code = code


def check_revenue_at_risk(
    revenue_at_risk: float,
    *,
    store_total_revenue: float,
) -> float:
    if revenue_at_risk < 0:
        raise SanityBoundsError("revenue_at_risk cannot be negative", code="negative")
    if store_total_revenue > 0 and revenue_at_risk > store_total_revenue * 1.05:
        # 5% tolerance for rounding; beyond that is a data-quality incident
        raise SanityBoundsError(
            f"revenue_at_risk ({revenue_at_risk}) exceeds store revenue ({store_total_revenue})",
            code="exceeds_store_revenue",
        )
    return float(revenue_at_risk)


def check_percentage_lift(pct: float, *, max_abs: float = 100.0) -> float:
    if abs(pct) > max_abs:
        raise SanityBoundsError(
            f"projected lift {pct}% exceeds sane bound ±{max_abs}%",
            code="impossible_lift",
        )
    return float(pct)


def check_days_to_resolution(days: float, *, max_days: float = 365.0) -> float:
    if days < 0:
        raise SanityBoundsError("days_to_resolution cannot be negative", code="negative")
    if days > max_days:
        raise SanityBoundsError(
            f"days_to_resolution {days} exceeds {max_days}",
            code="implausible_days",
        )
    return float(days)


def check_readiness_pct(pct: float) -> float:
    if pct < 0 or pct > 100:
        raise SanityBoundsError(
            f"readiness {pct} outside 0–100",
            code="readiness_bounds",
        )
    return float(pct)


# --- PII scrubbing for cross-store / cross-tenant outputs --------------------

_EMAIL_RE = re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.IGNORECASE)
_PHONE_RE = re.compile(r"\b(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}\b")


def scrub_pii(text: str, *, known_names: Optional[list[str]] = None) -> str:
    out = _EMAIL_RE.sub("[redacted-email]", text or "")
    out = _PHONE_RE.sub("[redacted-phone]", out)
    for name in known_names or []:
        n = (name or "").strip()
        if len(n) >= 2:
            out = re.sub(re.escape(n), "[redacted-name]", out, flags=re.IGNORECASE)
    return out
