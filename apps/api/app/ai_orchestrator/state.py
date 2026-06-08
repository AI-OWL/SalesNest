"""
TypedDict defining the shared memory schema for LangGraph StateGraph runs.

Hatch curriculum graphs use per-feature state in ``ai_orchestrator/hatch/``.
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
