"""Action-type policy: bulk-approvable flags and blast-radius friction.

High-blast-radius actions (multi-store pushes, budget-adjacent) are hard-coded
as non-bulk-approvable regardless of any caller-supplied flag.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Any, Optional

from app.ai_harness.inventory import CapabilityId


class WriteActionType(str, Enum):
    DNA_UPDATE = "dna_update"
    MODULE_PUSH = "module_push"
    BUDGET_SUGGESTION = "budget_suggestion"
    CONFIG_CHANGE = "config_change"
    PLAYBOOK_COPY = "playbook_copy"
    OTHER = "other"


# Never bulk-approvable — hard-coded regardless of payload flags.
NEVER_BULK_APPROVABLE: frozenset[WriteActionType] = frozenset(
    {
        WriteActionType.BUDGET_SUGGESTION,
        WriteActionType.CONFIG_CHANGE,
    }
)

# Multi-store blast radius threshold: targeting this many stores raises friction.
MULTI_STORE_BLAST_THRESHOLD = 2

ACTION_TO_CAPABILITY: dict[WriteActionType, CapabilityId] = {
    WriteActionType.DNA_UPDATE: CapabilityId.DNA_UPDATE_DRAFTING,
    WriteActionType.MODULE_PUSH: CapabilityId.BEST_PRACTICE_PLAYBOOK,
    WriteActionType.BUDGET_SUGGESTION: CapabilityId.COACHING_SUGGESTION,
    WriteActionType.PLAYBOOK_COPY: CapabilityId.BEST_PRACTICE_PLAYBOOK,
    WriteActionType.CONFIG_CHANGE: CapabilityId.DNA_UPDATE_DRAFTING,
    WriteActionType.OTHER: CapabilityId.COACHING_SUGGESTION,
}


@dataclass(frozen=True)
class BulkPolicyResult:
    is_bulk_approvable: bool
    reason: str
    requires_elevated_confirmation: bool
    target_store_count: int


def parse_action_type(raw: str | WriteActionType | None) -> WriteActionType:
    if isinstance(raw, WriteActionType):
        return raw
    if not raw:
        return WriteActionType.OTHER
    try:
        return WriteActionType(str(raw))
    except ValueError:
        return WriteActionType.OTHER


def target_store_count(item: dict[str, Any]) -> int:
    preview = item.get("preview_data") if isinstance(item.get("preview_data"), dict) else {}
    targets = preview.get("target_stores")
    if isinstance(targets, list) and targets:
        return len(targets)
    # module push / DNA often have a single store_id
    if item.get("store_id"):
        return 1
    return 0


def resolve_bulk_policy(
    *,
    request_type: str | WriteActionType,
    claimed_bulk_approvable: bool = False,
    item: Optional[dict[str, Any]] = None,
) -> BulkPolicyResult:
    """
    Enforce bulk-approval rules at the service layer.

    - Budget / config: never bulk
    - Multi-store (blast radius >= threshold): never bulk + elevated confirmation
    - Otherwise honor the claimed flag
    """
    action = parse_action_type(request_type)
    stores = target_store_count(item or {})
    elevated = stores >= MULTI_STORE_BLAST_THRESHOLD

    if action in NEVER_BULK_APPROVABLE:
        return BulkPolicyResult(
            is_bulk_approvable=False,
            reason=f"{action.value} is hard-coded non-bulk-approvable",
            requires_elevated_confirmation=True,
            target_store_count=stores,
        )

    if elevated:
        return BulkPolicyResult(
            is_bulk_approvable=False,
            reason=(
                f"multi-store blast radius ({stores} stores) requires "
                "deliberate single-item confirmation"
            ),
            requires_elevated_confirmation=True,
            target_store_count=stores,
        )

    if not claimed_bulk_approvable:
        return BulkPolicyResult(
            is_bulk_approvable=False,
            reason="action type is not marked is_bulk_approvable",
            requires_elevated_confirmation=False,
            target_store_count=stores,
        )

    return BulkPolicyResult(
        is_bulk_approvable=True,
        reason="single-store / low-blast action marked bulk-approvable",
        requires_elevated_confirmation=False,
        target_store_count=stores,
    )


def capability_for_action(request_type: str | WriteActionType) -> CapabilityId:
    return ACTION_TO_CAPABILITY[parse_action_type(request_type)]
