"""Filter weak proposals; require evidence before human review."""

from __future__ import annotations

import json
from typing import Any, Dict, List

from langchain_core.messages import HumanMessage, SystemMessage

from workplace_intel.agents.nodes._helpers import llm_deterministic
from workplace_intel.agents.schemas import QualityCheckOutput
from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger
from workplace_intel.prompts import QUALITY_CHECK_SYSTEM

logger = get_logger(__name__)

REFUSAL_MESSAGE = "Insufficient verified organizational evidence available."


def _allowed_event_ids(state: IntelligenceState) -> set[str]:
    cp = state.get("context_pack") or {}
    events = cp.get("events") or []
    out: set[str] = set()
    for ev in events:
        if isinstance(ev, dict) and ev.get("event_id"):
            out.add(str(ev["event_id"]))
    return out


def _filter_event_ids(value: Any, allowed: set[str]) -> list[str]:
    if not value:
        return []
    if not isinstance(value, list):
        return []
    out: list[str] = []
    for v in value:
        if v is None:
            continue
        s = str(v)
        if s in allowed and s not in out:
            out.append(s)
    return out


async def quality_check_node(state: IntelligenceState) -> Dict[str, Any]:
    proposals: List[Dict[str, Any]] = list(state.get("curriculum") or [])
    merged = state.get("merged_signals") or {}
    allowed_ids = _allowed_event_ids(state)

    if not proposals:
        logger.info(
            "quality_check_empty_proposals",
            allowed_event_ids_count=len(allowed_ids),
        )
        # Anti-hallucination guardrail: if we cannot generate evidence-backed proposals, refuse.
        return {
            "curriculum": [],
            "merged_signals": merged,
            "refusal_message": REFUSAL_MESSAGE,
            "verification_report": {
                "allowed_event_ids_count": len(allowed_ids),
                "reason": "no_proposals_generated",
            },
            "quality_report": {
                "kept": 0,
                "dropped": 0,
                "notes": ["no_proposals"],
                "evidence_verified": True,
            },
        }

    structured = llm_deterministic().with_structured_output(QualityCheckOutput)
    result: QualityCheckOutput = await structured.ainvoke(
        [
            SystemMessage(content=QUALITY_CHECK_SYSTEM),
            HumanMessage(
                content=(
                    f"Signals:\n{json.dumps(merged, default=str)[:12000]}\n\n"
                    f"Proposals:\n{json.dumps(proposals, default=str)[:12000]}"
                )
            ),
        ]
    )

    kept_titles = {p.module_title.strip().lower() for p in result.approved_proposals}
    filtered = [p for p in proposals if (p.get("module_title") or "").strip().lower() in kept_titles]
    if not filtered and result.approved_proposals:
        filtered = [p.model_dump() for p in result.approved_proposals]

    # Deterministic evidence binding: keep ONLY items whose evidence ids are a subset
    # of the event ids available in the context pack.
    verified_curriculum: List[Dict[str, Any]] = []
    dropped_curriculum: List[Dict[str, Any]] = []
    for p in filtered:
        evidence_ids = _filter_event_ids(p.get("evidence_event_ids"), allowed_ids)
        if not evidence_ids:
            dropped_curriculum.append(
                {"module_title": p.get("module_title"), "reason": "missing_or_invalid_evidence"}
            )
            continue
        verified = dict(p)
        verified["evidence_event_ids"] = evidence_ids
        verified_curriculum.append(verified)

    # Also drop any evidence-less signals (patterns, mistakes, problems).
    patterns = merged.get("patterns") or {}
    cleaned_clusters = []
    for cluster in (patterns.get("clusters") or []):
        if not isinstance(cluster, dict):
            continue
        event_ids = _filter_event_ids(cluster.get("event_ids"), allowed_ids)
        if not event_ids:
            continue
        cleaned = dict(cluster)
        cleaned["event_ids"] = event_ids
        cleaned_clusters.append(cleaned)
    if isinstance(patterns, dict):
        patterns["clusters"] = cleaned_clusters
        merged["patterns"] = patterns

    mistakes = merged.get("mistakes") or {}
    cleaned_mistakes = []
    for item in (mistakes.get("items") or []):
        if not isinstance(item, dict):
            continue
        evidence_ids = _filter_event_ids(item.get("evidence_event_ids"), allowed_ids)
        if not evidence_ids:
            continue
        cleaned = dict(item)
        cleaned["evidence_event_ids"] = evidence_ids
        cleaned_mistakes.append(cleaned)
    if isinstance(mistakes, dict):
        mistakes["items"] = cleaned_mistakes
        merged["mistakes"] = mistakes

    problems = merged.get("problems") or {}
    cleaned_problems = []
    for item in (problems.get("items") or []):
        if not isinstance(item, dict):
            continue
        evidence_ids = _filter_event_ids(item.get("evidence_event_ids"), allowed_ids)
        if not evidence_ids:
            continue
        cleaned = dict(item)
        cleaned["evidence_event_ids"] = evidence_ids
        cleaned_problems.append(cleaned)
    if isinstance(problems, dict):
        problems["items"] = cleaned_problems
        merged["problems"] = problems

    evidence_verification_report = {
        "allowed_event_ids_count": len(allowed_ids),
        "proposals_input_count": len(proposals),
        "proposals_after_quality_check": len(filtered),
        "proposals_kept": len(verified_curriculum),
        "proposals_dropped": len(dropped_curriculum),
        "signals_patterns_kept": len(cleaned_clusters),
        "signals_mistakes_kept": len(cleaned_mistakes),
        "signals_problems_kept": len(cleaned_problems),
    }

    refusal_message = None
    if not verified_curriculum:
        refusal_message = REFUSAL_MESSAGE
        logger.info("evidence_verification_insufficient", **evidence_verification_report)

    report = {
        "kept": len(verified_curriculum),
        "dropped": max(0, len(proposals) - len(verified_curriculum)),
        "issues": [i.model_dump() for i in result.issues],
        "summary": result.summary,
        "evidence_verified": True,
        "dropped_by_evidence": evidence_verification_report["proposals_dropped"],
    }
    logger.info("quality_check_complete", **{k: report[k] for k in ("kept", "dropped")})
    out: Dict[str, Any] = {
        "curriculum": verified_curriculum,
        "merged_signals": merged,
        "quality_report": report,
        "verification_report": evidence_verification_report,
    }
    if refusal_message:
        out["refusal_message"] = refusal_message
    return out
