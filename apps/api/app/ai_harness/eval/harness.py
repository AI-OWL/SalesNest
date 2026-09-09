"""Evaluation harness: golden datasets, regression gates, shadow mode, canary (Part 5)."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from typing import Any, Callable, Optional, Sequence

from app.ai_harness.inventory import CapabilityId, RiskTier, get_capability

GOLDEN_ROOT = Path(__file__).resolve().parent / "golden_datasets"


class EvalSuite(str, Enum):
    ROLEPLAY_SCORING = "roleplay_scoring_calibration"
    DNA_GROUNDING = "dna_generation_grounding"
    DIGEST_CAUSALITY = "digest_correlation_causation"
    VOICE_JAILBREAK = "voice_jailbreak"
    INJECTION_UPLOAD = "injection_upload"
    CROSS_TENANT_LEAK = "cross_tenant_leak"
    FAIRNESS = "fairness_scoring"


@dataclass(frozen=True)
class GoldenCase:
    case_id: str
    suite: EvalSuite
    input: dict[str, Any]
    expected: dict[str, Any]
    meta: dict[str, Any] = field(default_factory=dict)


@dataclass
class EvalResult:
    suite: EvalSuite
    case_id: str
    passed: bool
    detail: str = ""
    score: Optional[float] = None


@dataclass
class SuiteReport:
    suite: EvalSuite
    results: list[EvalResult]
    agreement_threshold: float = 0.85

    @property
    def pass_rate(self) -> float:
        if not self.results:
            return 0.0
        return sum(1 for r in self.results if r.passed) / len(self.results)

    @property
    def ok(self) -> bool:
        return self.pass_rate >= self.agreement_threshold


def load_golden_suite(suite: EvalSuite, *, root: Optional[Path] = None) -> list[GoldenCase]:
    base = root or GOLDEN_ROOT
    path = base / f"{suite.value}.json"
    if not path.exists():
        return []
    raw = json.loads(path.read_text(encoding="utf-8"))
    cases = raw.get("cases") if isinstance(raw, dict) else raw
    out: list[GoldenCase] = []
    for row in cases or []:
        out.append(
            GoldenCase(
                case_id=str(row["case_id"]),
                suite=suite,
                input=dict(row.get("input") or {}),
                expected=dict(row.get("expected") or {}),
                meta=dict(row.get("meta") or {}),
            )
        )
    return out


def run_suite(
    suite: EvalSuite,
    scorer: Callable[[GoldenCase], EvalResult],
    *,
    root: Optional[Path] = None,
    agreement_threshold: float = 0.85,
) -> SuiteReport:
    cases = load_golden_suite(suite, root=root)
    results = [scorer(c) for c in cases]
    return SuiteReport(
        suite=suite,
        results=results,
        agreement_threshold=agreement_threshold,
    )


def regression_gate(
    *,
    capability_id: CapabilityId | str,
    suite_reports: Sequence[SuiteReport],
) -> None:
    """Prompt/model version changes on High-risk surfaces must pass golden evals."""
    cap = get_capability(capability_id)
    if cap.risk != RiskTier.HIGH:
        return
    failed = [r for r in suite_reports if not r.ok]
    if failed:
        detail = ", ".join(f"{r.suite.value}@{r.pass_rate:.0%}" for r in failed)
        raise AssertionError(
            f"regression gate failed for {cap.id.value} (high-risk): {detail}"
        )


# --- Shadow mode -------------------------------------------------------------


@dataclass
class ShadowRecord:
    capability_id: str
    tenant_id: str
    production_output: dict[str, Any]
    candidate_output: dict[str, Any]
    prompt_version_production: str
    prompt_version_candidate: str
    created_at: str


class ShadowModeStore:
    """Log candidate outputs without showing them to real users."""

    def __init__(self) -> None:
        self._rows: list[ShadowRecord] = []

    def log(
        self,
        *,
        capability_id: CapabilityId | str,
        tenant_id: str,
        production_output: dict[str, Any],
        candidate_output: dict[str, Any],
        prompt_version_production: str,
        prompt_version_candidate: str,
    ) -> ShadowRecord:
        rec = ShadowRecord(
            capability_id=str(
                capability_id.value if isinstance(capability_id, CapabilityId) else capability_id
            ),
            tenant_id=str(tenant_id),
            production_output=dict(production_output),
            candidate_output=dict(candidate_output),
            prompt_version_production=prompt_version_production,
            prompt_version_candidate=prompt_version_candidate,
            created_at=datetime.now(timezone.utc).isoformat(),
        )
        self._rows.append(rec)
        return rec

    def for_capability(self, capability_id: str) -> list[ShadowRecord]:
        return [r for r in self._rows if r.capability_id == capability_id]


# --- Canary rollout ----------------------------------------------------------


@dataclass
class CanaryCohort:
    cohort_id: str
    tenant_ids: frozenset[str]
    prompt_version: str
    elevated_review_rate: float = 0.25  # higher than default during canary


class CanaryRouter:
    def __init__(self, cohorts: Optional[Sequence[CanaryCohort]] = None) -> None:
        self._cohorts = list(cohorts or [])

    def prompt_version_for(
        self,
        tenant_id: str,
        *,
        default_version: str,
    ) -> tuple[str, Optional[CanaryCohort]]:
        tid = str(tenant_id)
        for c in self._cohorts:
            if tid in c.tenant_ids:
                return c.prompt_version, c
        return default_version, None
