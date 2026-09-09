"""Approval gate: Agent Proposes, Human Disposes."""

from app.ai_harness.approval.gate import (
    ApprovalGate,
    ApprovalGateError,
    WriteExecutionPermit,
)
from app.ai_harness.approval.policy import (
    NEVER_BULK_APPROVABLE,
    WriteActionType,
    resolve_bulk_policy,
)
from app.ai_harness.approval.reversibility import SnapshotStore, StateSnapshot

__all__ = [
    "ApprovalGate",
    "ApprovalGateError",
    "NEVER_BULK_APPROVABLE",
    "SnapshotStore",
    "StateSnapshot",
    "WriteActionType",
    "WriteExecutionPermit",
    "resolve_bulk_policy",
]
