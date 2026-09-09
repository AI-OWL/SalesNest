"""Approval-gate middleware — Agent Proposes, Human Disposes (Part 2 / Part 3.5).

Every write-capable AI action (DNA updates, module pushes, config changes)
must pass through ``require_approval_before_write`` before execution. The
backend refuses to apply without a valid, logged approval record.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import uuid4

from app.ai_harness.approval.policy import (
    BulkPolicyResult,
    WriteActionType,
    capability_for_action,
    parse_action_type,
    resolve_bulk_policy,
)
from app.ai_harness.approval.reversibility import SnapshotStore, StateSnapshot
from app.ai_harness.types import ApprovalRecord, HumanDecision


class ApprovalGateError(PermissionError):
    """Raised when a write is attempted without a valid approval record."""

    def __init__(self, message: str, *, code: str = "approval_required") -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class WriteExecutionPermit:
    """Token proving the gate passed — attach to the apply call."""

    permit_id: str
    approval: ApprovalRecord
    snapshot: Optional[StateSnapshot]
    bulk_policy: BulkPolicyResult


class ApprovalGate:
    """Service-layer gate. Not UI middleware — callers must invoke explicitly."""

    def __init__(
        self,
        *,
        snapshots: Optional[SnapshotStore] = None,
        approvals: Optional[dict[str, dict[str, Any]]] = None,
    ) -> None:
        self.snapshots = snapshots or SnapshotStore()
        self._approvals: dict[str, dict[str, Any]] = dict(approvals or {})

    def record_decision(
        self,
        *,
        action_id: str,
        tenant_id: str,
        decided_by: str,
        decision: HumanDecision | str,
        request_type: str | WriteActionType,
        is_bulk: bool = False,
        note: Optional[str] = None,
        item: Optional[dict[str, Any]] = None,
        prior_state: Optional[dict[str, Any]] = None,
        snapshot_kind: str = "content",
    ) -> ApprovalRecord:
        decision_enum = (
            decision if isinstance(decision, HumanDecision) else HumanDecision(decision)
        )
        action = parse_action_type(request_type)
        policy = resolve_bulk_policy(
            request_type=action,
            claimed_bulk_approvable=bool((item or {}).get("is_bulk_approvable")),
            item=item,
        )

        if is_bulk and not policy.is_bulk_approvable:
            raise ApprovalGateError(
                policy.reason,
                code="bulk_not_allowed",
            )

        snapshot_id: Optional[str] = None
        if decision_enum == HumanDecision.APPROVED and prior_state is not None:
            snap = self.snapshots.capture(
                action_id=action_id,
                tenant_id=tenant_id,
                kind=snapshot_kind,
                prior_state=prior_state,
                metadata={"request_type": action.value},
            )
            snapshot_id = snap.snapshot_id

        record = ApprovalRecord(
            approval_id=f"appr_{uuid4().hex[:16]}",
            action_id=action_id,
            capability_id=capability_for_action(action),
            tenant_id=tenant_id,
            decided_by=decided_by,
            decided_at=datetime.now(timezone.utc),
            decision=decision_enum,
            request_type=action.value,
            is_bulk=is_bulk,
            note=note,
            prior_state_snapshot_id=snapshot_id,
        )
        self._approvals[record.approval_id] = record.as_dict()
        # Also index by action for lookup
        self._approvals[f"action:{action_id}"] = record.as_dict()
        return record

    def require_approval_before_write(
        self,
        *,
        action_id: str,
        tenant_id: str,
        request_type: str | WriteActionType,
        item: Optional[dict[str, Any]] = None,
    ) -> WriteExecutionPermit:
        """
        Refuse execution unless a valid approved record exists for this action.

        Call this immediately before applying a DNA update / module push / etc.
        """
        row = self._approvals.get(f"action:{action_id}")
        if not row:
            raise ApprovalGateError(
                f"no approval record for action {action_id}",
                code="approval_required",
            )
        if row.get("tenant_id") != tenant_id:
            raise ApprovalGateError(
                "approval tenant mismatch",
                code="tenant_mismatch",
            )
        if row.get("decision") != HumanDecision.APPROVED.value:
            raise ApprovalGateError(
                f"action {action_id} is not approved (status={row.get('decision')})",
                code="not_approved",
            )

        action = parse_action_type(request_type)
        if row.get("request_type") and row["request_type"] != action.value:
            raise ApprovalGateError(
                "approval request_type mismatch",
                code="type_mismatch",
            )

        policy = resolve_bulk_policy(
            request_type=action,
            claimed_bulk_approvable=bool((item or {}).get("is_bulk_approvable")),
            item=item,
        )
        if row.get("is_bulk") and not policy.is_bulk_approvable:
            raise ApprovalGateError(policy.reason, code="bulk_not_allowed")

        approval = ApprovalRecord(
            approval_id=row["approval_id"],
            action_id=row["action_id"],
            capability_id=capability_for_action(row.get("request_type") or action),
            tenant_id=row["tenant_id"],
            decided_by=row["decided_by"],
            decided_at=datetime.fromisoformat(row["decided_at"]),
            decision=HumanDecision(row["decision"]),
            request_type=row["request_type"],
            is_bulk=bool(row.get("is_bulk")),
            note=row.get("note"),
            prior_state_snapshot_id=row.get("prior_state_snapshot_id"),
        )
        snap = (
            self.snapshots.get(approval.prior_state_snapshot_id)
            if approval.prior_state_snapshot_id
            else None
        )
        return WriteExecutionPermit(
            permit_id=f"permit_{uuid4().hex[:12]}",
            approval=approval,
            snapshot=snap,
            bulk_policy=policy,
        )

    def rollback(self, snapshot_id: str) -> dict[str, Any]:
        return self.snapshots.rollback(snapshot_id)

    def export_approvals(self) -> dict[str, dict[str, Any]]:
        return dict(self._approvals)
