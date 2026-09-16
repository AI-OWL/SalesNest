"""Tenancy isolation at the data-access layer — never via prompt instructions (Part 7).

No prompt should ever be constructed with more than one tenant's raw data,
except the audited peer-benchmark aggregation path.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Callable, Iterable, Optional, Sequence, TypeVar

T = TypeVar("T")


class TenancyIsolationError(PermissionError):
    def __init__(self, message: str, *, code: str = "tenant_scope") -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class TenantScope:
    """Hard scope applied before any content reaches a prompt context window."""

    tenant_id: str  # dealership-group / org id
    unit_ids: frozenset[str] = field(default_factory=frozenset)

    def allows_unit(self, unit_id: str | None) -> bool:
        if not self.unit_ids:
            return True  # group-wide within tenant
        if unit_id is None:
            return False
        return str(unit_id) in self.unit_ids


def assert_single_tenant_context(tenant_ids: Iterable[str]) -> str:
    """Refuse multi-tenant raw context in a prompt."""
    unique = {str(t) for t in tenant_ids if t}
    if len(unique) == 0:
        raise TenancyIsolationError("tenant_id required", code="missing_tenant")
    if len(unique) > 1:
        raise TenancyIsolationError(
            f"refusing multi-tenant raw context: {sorted(unique)}",
            code="multi_tenant_raw",
        )
    return next(iter(unique))


def filter_by_tenant(
    rows: Sequence[T],
    *,
    tenant_id: str,
    get_tenant_id: Callable[[T], str],
) -> list[T]:
    tid = str(tenant_id)
    return [r for r in rows if str(get_tenant_id(r)) == tid]


def filter_by_scope(
    rows: Sequence[T],
    scope: TenantScope,
    *,
    get_tenant_id: Callable[[T], str],
    get_unit_id: Optional[Callable[[T], Optional[str]]] = None,
) -> list[T]:
    scoped = filter_by_tenant(rows, tenant_id=scope.tenant_id, get_tenant_id=get_tenant_id)
    if not scope.unit_ids or get_unit_id is None:
        return list(scoped)
    return [r for r in scoped if scope.allows_unit(get_unit_id(r))]


@dataclass(frozen=True)
class AnonymizedStat:
    """Pre-aggregated peer-benchmark cell — no raw per-tenant records."""

    metric: str
    cohort_key: str  # e.g. region_size_band — never a tenant name
    sample_size: int
    value: float
    unit: str
    percentile: Optional[float] = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "metric": self.metric,
            "cohort_key": self.cohort_key,
            "sample_size": self.sample_size,
            "value": self.value,
            "unit": self.unit,
            "percentile": self.percentile,
        }


# Minimum cohort size before a peer aggregate may be exposed (k-anonymity).
PEER_MIN_COHORT_SIZE = 5


class PeerAggregateService:
    """
    Audited boundary for cross-tenant benchmarking (surfaces 13–14).

    Only pre-aggregated, anonymized statistics leave this service. Raw
    per-tenant records are never retrievable through this path.
    """

    def __init__(self, aggregates: Optional[Sequence[AnonymizedStat]] = None) -> None:
        self._aggregates: list[AnonymizedStat] = list(aggregates or [])

    def ingest_aggregate(self, stat: AnonymizedStat) -> None:
        if stat.sample_size < PEER_MIN_COHORT_SIZE:
            raise TenancyIsolationError(
                f"cohort too small ({stat.sample_size} < {PEER_MIN_COHORT_SIZE})",
                code="k_anonymity",
            )
        # Reject anything that looks like a raw tenant identifier
        if _looks_like_tenant_id(stat.cohort_key):
            raise TenancyIsolationError(
                "cohort_key must not be a raw tenant identifier",
                code="raw_tenant_key",
            )
        self._aggregates.append(stat)

    def query(
        self,
        *,
        metric: str,
        cohort_key: Optional[str] = None,
    ) -> list[AnonymizedStat]:
        out = [a for a in self._aggregates if a.metric == metric]
        if cohort_key:
            out = [a for a in out if a.cohort_key == cohort_key]
        return list(out)

    def export_for_prompt(self, stats: Sequence[AnonymizedStat]) -> list[dict[str, Any]]:
        """Only anonymized dicts may enter a prompt context."""
        return [s.as_dict() for s in stats]


_UUIDISH = __import__("re").compile(
    r"^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$",
    __import__("re").IGNORECASE,
)


def _looks_like_tenant_id(value: str) -> bool:
    v = (value or "").strip()
    if _UUIDISH.match(v):
        return True
    if v.lower().startswith(("org_", "tenant_", "group_")):
        return True
    return False
