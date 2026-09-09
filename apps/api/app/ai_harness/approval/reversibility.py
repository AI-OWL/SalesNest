"""Prior-state snapshots enabling rollback of applied AI actions.

Every applied change must be revertible to the prior state (Part 3.5).
Snapshots are keyed by action_id and stored alongside approval records.
"""

from __future__ import annotations

import copy
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import uuid4


@dataclass
class StateSnapshot:
    snapshot_id: str
    action_id: str
    tenant_id: str
    created_at: datetime
    kind: str  # e.g. dna_document, module_assignment, budget_config
    prior_state: dict[str, Any]
    applied_state: Optional[dict[str, Any]] = None
    rolled_back_at: Optional[datetime] = None
    metadata: dict[str, Any] = field(default_factory=dict)

    def as_dict(self) -> dict[str, Any]:
        return {
            "snapshot_id": self.snapshot_id,
            "action_id": self.action_id,
            "tenant_id": self.tenant_id,
            "created_at": self.created_at.isoformat(),
            "kind": self.kind,
            "prior_state": copy.deepcopy(self.prior_state),
            "applied_state": copy.deepcopy(self.applied_state) if self.applied_state else None,
            "rolled_back_at": self.rolled_back_at.isoformat() if self.rolled_back_at else None,
            "metadata": dict(self.metadata),
        }


class SnapshotStore:
    """In-memory / dict-backed snapshot store.

    Production callers can persist via org settings or a dedicated table by
    serializing ``as_dict()``; this class is the service-layer contract.
    """

    def __init__(self, rows: Optional[dict[str, dict[str, Any]]] = None) -> None:
        self._rows: dict[str, dict[str, Any]] = dict(rows or {})

    def capture(
        self,
        *,
        action_id: str,
        tenant_id: str,
        kind: str,
        prior_state: dict[str, Any],
        metadata: Optional[dict[str, Any]] = None,
    ) -> StateSnapshot:
        snap = StateSnapshot(
            snapshot_id=f"snap_{uuid4().hex[:16]}",
            action_id=action_id,
            tenant_id=tenant_id,
            created_at=datetime.now(timezone.utc),
            kind=kind,
            prior_state=copy.deepcopy(prior_state),
            metadata=dict(metadata or {}),
        )
        self._rows[snap.snapshot_id] = snap.as_dict()
        return snap

    def mark_applied(self, snapshot_id: str, applied_state: dict[str, Any]) -> StateSnapshot:
        row = self._require(snapshot_id)
        row["applied_state"] = copy.deepcopy(applied_state)
        return self._from_row(row)

    def rollback(self, snapshot_id: str) -> dict[str, Any]:
        """Return the prior_state and mark the snapshot rolled back."""
        row = self._require(snapshot_id)
        if row.get("rolled_back_at"):
            raise ValueError(f"snapshot {snapshot_id} already rolled back")
        row["rolled_back_at"] = datetime.now(timezone.utc).isoformat()
        return copy.deepcopy(row["prior_state"])

    def get(self, snapshot_id: str) -> Optional[StateSnapshot]:
        row = self._rows.get(snapshot_id)
        return self._from_row(row) if row else None

    def for_action(self, action_id: str) -> list[StateSnapshot]:
        return [
            self._from_row(r)
            for r in self._rows.values()
            if r.get("action_id") == action_id
        ]

    def export(self) -> dict[str, dict[str, Any]]:
        return copy.deepcopy(self._rows)

    def _require(self, snapshot_id: str) -> dict[str, Any]:
        row = self._rows.get(snapshot_id)
        if not row:
            raise KeyError(f"snapshot not found: {snapshot_id}")
        return row

    @staticmethod
    def _from_row(row: dict[str, Any]) -> StateSnapshot:
        return StateSnapshot(
            snapshot_id=row["snapshot_id"],
            action_id=row["action_id"],
            tenant_id=row["tenant_id"],
            created_at=datetime.fromisoformat(row["created_at"]),
            kind=row["kind"],
            prior_state=copy.deepcopy(row.get("prior_state") or {}),
            applied_state=copy.deepcopy(row["applied_state"])
            if row.get("applied_state") is not None
            else None,
            rolled_back_at=(
                datetime.fromisoformat(row["rolled_back_at"])
                if row.get("rolled_back_at")
                else None
            ),
            metadata=dict(row.get("metadata") or {}),
        )
