"""
Workspace watch graph state — mirrors ``app.ai_orchestrator.state.OrchestratorState``.
"""

from __future__ import annotations

from typing import Any, TypedDict


class WorkspaceWatchState(TypedDict, total=False):
    organization_id: str
    context_chunks: list[dict[str, Any]]
    analysis: dict[str, Any]
    draft_alert: dict[str, Any]
    errors: list[str]
