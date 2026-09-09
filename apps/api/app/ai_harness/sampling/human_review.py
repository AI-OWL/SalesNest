"""Human-review sampling + decline-rate alerting (Part 5.2 / item 8)."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from typing import Any, Optional

from app.ai_harness.inventory import CapabilityId, RiskTier, get_capability

# Higher sampling for higher risk.
DEFAULT_SAMPLE_RATES: dict[RiskTier, float] = {
    RiskTier.HIGH: 0.20,
    RiskTier.MEDIUM_HIGH: 0.12,
    RiskTier.MEDIUM: 0.08,
    RiskTier.LOW: 0.03,
}

# Automatic engineering alert when decline rate exceeds this.
DEFAULT_DECLINE_ALERT_THRESHOLD = 0.40
DEFAULT_DECLINE_MIN_DECISIONS = 10


@dataclass
class ReviewSample:
    sample_id: str
    capability_id: str
    tenant_id: str
    content_ref: str
    original_decision: str
    spot_reviewer: Optional[str] = None
    spot_verdict: Optional[str] = None  # agree | disagree
    notes: str = ""


@dataclass
class DeclineAlert:
    capability_id: str
    request_type: str
    decline_rate: float
    sample_size: int
    message: str


@dataclass
class HumanReviewSampler:
    sample_rates: dict[RiskTier, float] = field(
        default_factory=lambda: dict(DEFAULT_SAMPLE_RATES)
    )
    decline_alert_threshold: float = DEFAULT_DECLINE_ALERT_THRESHOLD
    decline_min_decisions: int = DEFAULT_DECLINE_MIN_DECISIONS
    _queue: list[ReviewSample] = field(default_factory=list)
    _decision_counts: dict[str, dict[str, int]] = field(default_factory=dict)

    def should_sample(
        self,
        *,
        capability_id: CapabilityId | str,
        content_ref: str,
        elevated_rate: Optional[float] = None,
    ) -> bool:
        """Deterministic sampling from content_ref hash — stable across restarts."""
        cap = get_capability(capability_id)
        rate = elevated_rate if elevated_rate is not None else self.sample_rates[cap.risk]
        rate = max(0.0, min(1.0, float(rate)))
        if rate <= 0:
            return False
        digest = hashlib.sha256(f"{cap.id.value}:{content_ref}".encode()).hexdigest()
        bucket = int(digest[:8], 16) / 0xFFFFFFFF
        return bucket < rate

    def enqueue_if_sampled(
        self,
        *,
        capability_id: CapabilityId | str,
        tenant_id: str,
        content_ref: str,
        original_decision: str,
        elevated_rate: Optional[float] = None,
    ) -> Optional[ReviewSample]:
        if not self.should_sample(
            capability_id=capability_id,
            content_ref=content_ref,
            elevated_rate=elevated_rate,
        ):
            return None
        cap = get_capability(capability_id)
        sample = ReviewSample(
            sample_id=f"hrs_{hashlib.sha256(content_ref.encode()).hexdigest()[:12]}",
            capability_id=cap.id.value,
            tenant_id=str(tenant_id),
            content_ref=content_ref,
            original_decision=original_decision,
        )
        self._queue.append(sample)
        return sample

    def record_owner_decision(
        self,
        *,
        capability_id: CapabilityId | str,
        request_type: str,
        decision: str,
    ) -> Optional[DeclineAlert]:
        """Treat Action Items approvals/declines as first-class training signal."""
        cap = get_capability(capability_id)
        key = f"{cap.id.value}:{request_type}"
        counts = self._decision_counts.setdefault(key, {"approved": 0, "declined": 0})
        if decision == "approved":
            counts["approved"] += 1
        elif decision == "declined":
            counts["declined"] += 1
        else:
            return None

        total = counts["approved"] + counts["declined"]
        if total < self.decline_min_decisions:
            return None
        decline_rate = counts["declined"] / total
        if decline_rate >= self.decline_alert_threshold:
            return DeclineAlert(
                capability_id=cap.id.value,
                request_type=request_type,
                decline_rate=decline_rate,
                sample_size=total,
                message=(
                    f"Decline rate for {request_type} on {cap.id.value} is "
                    f"{decline_rate:.0%} over {total} decisions — engineering review required."
                ),
            )
        return None

    def record_spot_verdict(
        self,
        sample_id: str,
        *,
        reviewer: str,
        verdict: str,
        notes: str = "",
    ) -> ReviewSample:
        for s in self._queue:
            if s.sample_id == sample_id:
                s.spot_reviewer = reviewer
                s.spot_verdict = verdict
                s.notes = notes
                return s
        raise KeyError(f"sample not found: {sample_id}")

    def disagreement_cases(self) -> list[ReviewSample]:
        return [s for s in self._queue if s.spot_verdict == "disagree"]

    def pending(self) -> list[ReviewSample]:
        return [s for s in self._queue if s.spot_verdict is None]
