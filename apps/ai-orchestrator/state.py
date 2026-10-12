"""
TypedDict defining the shared memory schema for LangGraph StateGraph runs.

Hatch curriculum graphs use per-feature state in ``hatch/``.
Workspace watch graphs extend this base schema.
"""

from __future__ import annotations

from typing import Any, TypedDict


class OrchestratorState(TypedDict, total=False):
    """Base state passed between orchestrator nodes."""

    organization_id: str
    user_id: str
    context_chunks: list[dict[str, Any]]
    analysis: dict[str, Any]
    draft_alert: dict[str, Any]
    errors: list[str]


class WorkspaceIngestState(TypedDict, total=False):
    """Per-key channels for the workspace ingest graph.

    Parallel nodes must write disjoint keys. A plain ``dict`` schema is one
    ``__root__`` channel, so fan-out updates raise INVALID_CONCURRENT_GRAPH_UPDATE.
    """

    organization_id: str
    connection_id: str
    provider: str
    sync_run_id: str
    events_ingested: int
    structured_payloads: list[dict[str, Any]]
    queue_size: int
    ingest_status: str
    errors: list[str]
    enrichment: dict[str, Any]
    context_chunks: list[dict[str, Any]]
    coaching_signals: list[dict[str, Any]]
    coaching_signal_count: int
    analysis: dict[str, Any]
    coaching_clusters: list[dict[str, Any]]
    coaching_needs_attention: bool
    has_issue: bool
    attention_clusters: list[dict[str, Any]]
    merged_summary: dict[str, Any]
    alert_ids: list[Any]
    admin_notification: dict[str, Any]
