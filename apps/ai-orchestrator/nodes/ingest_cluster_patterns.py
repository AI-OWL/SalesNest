"""LangGraph node: cluster coaching signals and score attention."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from app.workspace.coaching.clusterer import cluster_signals
from app.workspace.coaching.contracts import CoachingSignalV1
from app.workspace.coaching.memory_store import CoachingMemoryStore
from app.workspace.coaching.scorer import score_cluster


async def cluster_patterns(state: dict[str, Any]) -> dict[str, Any]:
    raw_signals = state.get("coaching_signals") or []
    signals = [CoachingSignalV1.model_validate(s) for s in raw_signals]
    clusters = [score_cluster(c) for c in cluster_signals(signals)]

    org_id = state.get("organization_id")
    if org_id:
        memory = CoachingMemoryStore(UUID(str(org_id)))
        memory.append_patterns(
            [c.model_dump(mode="json") for c in clusters],
            sync_run_id=state.get("sync_run_id"),
            provider=state.get("provider"),
        )

    needs_attention = any(c.needs_attention for c in clusters)
    return {
        **state,
        "coaching_clusters": [c.model_dump(mode="json") for c in clusters],
        "coaching_needs_attention": needs_attention,
    }
