"""LangGraph node: merge compliance and coaching analysis."""

from __future__ import annotations

from typing import Any


async def merge_results(state: dict[str, Any]) -> dict[str, Any]:
    analysis = state.get("analysis") or {}
    enrichment = state.get("enrichment") or {}
    clusters = state.get("coaching_clusters") or []

    compliance_issue = bool(analysis.get("has_problem")) or analysis.get("severity") in (
        "high",
        "critical",
    )
    coaching_issue = bool(state.get("coaching_needs_attention"))
    has_issue = compliance_issue or coaching_issue

    attention_clusters = [c for c in clusters if c.get("needs_attention")]
    ingest_status = "clean"
    if coaching_issue:
        ingest_status = "coaching_attention"
    elif compliance_issue:
        ingest_status = "compliance_issue"

    return {
        **state,
        "has_issue": has_issue,
        "ingest_status": ingest_status,
        "attention_clusters": attention_clusters,
        "merged_summary": {
            "queue_size": state.get("queue_size", 0),
            "history_events": enrichment.get("history_events", 0),
            "compliance_issues": analysis.get("issue_count", 0),
            "coaching_signals": state.get("coaching_signal_count", 0),
            "attention_clusters": len(attention_clusters),
            "severity": analysis.get("severity", "none"),
        },
    }
