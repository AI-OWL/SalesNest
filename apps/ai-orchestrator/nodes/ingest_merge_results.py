"""LangGraph node: merge parallel enrichment and analysis results."""

from __future__ import annotations

from typing import Any


async def merge_results(state: dict[str, Any]) -> dict[str, Any]:
    analysis = state.get("analysis") or {}
    enrichment = state.get("enrichment") or {}
    has_issue = bool(analysis.get("has_problem")) or analysis.get("severity") in (
        "high",
        "critical",
    )
    return {
        **state,
        "has_issue": has_issue,
        "ingest_status": "issue_detected" if has_issue else "clean",
        "merged_summary": {
            "queue_size": state.get("queue_size", 0),
            "history_events": enrichment.get("history_events", 0),
            "issue_count": analysis.get("issue_count", 0),
            "severity": analysis.get("severity", "none"),
        },
    }
