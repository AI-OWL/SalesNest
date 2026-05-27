"""LangGraph state for the workplace intelligence pipeline."""

from __future__ import annotations

import operator
from typing import Annotated, Any, Dict, List, TypedDict


class IntelligenceState(TypedDict, total=False):
    """Shared state passed between graph nodes."""

    organization_id: str
    ingestion_job_id: str
    run_id: str
    context_pack: Dict[str, Any]
    company_dna_summary: str
    coaching_insights: Dict[str, Any]
    errors: Annotated[List[str], operator.add]
    triage: Dict[str, Any]
    patterns: Dict[str, Any]
    mistakes: Dict[str, Any]
    problems: Dict[str, Any]
    merged_signals: Dict[str, Any]
    practice_links: Dict[str, Any]
    curriculum: List[Dict[str, Any]]
    quality_report: Dict[str, Any]
    admin_decision: str
    final_status: str
    # Deterministic evidence verification outputs (anti-hallucination guardrails)
    refusal_message: str
    verification_report: Dict[str, Any]
