"""LangGraph node: analyze content for compliance, confidential info, and errors."""

from __future__ import annotations

import logging
import re
from typing import Any

logger = logging.getLogger(__name__)

_SENSITIVE_PATTERNS = [
    re.compile(r"\b(ssn|social security)\b", re.I),
    re.compile(r"\b(password|api[_-]?key|secret)\b", re.I),
    re.compile(r"\bconfidential\b", re.I),
    re.compile(r"\b\d{3}-\d{2}-\d{4}\b"),
]
_ERROR_PATTERNS = [
    re.compile(r"\b(error|failed|exception|violation)\b", re.I),
]


async def analyze_content(state: dict[str, Any]) -> dict[str, Any]:
    payloads = state.get("structured_payloads") or []
    issues = []
    severity = "none"

    for p in payloads:
        text = " ".join(
            filter(
                None,
                [
                    str(p.get("summary") or ""),
                    str((p.get("content") or {}).get("snippet") or ""),
                    str(p.get("title") or ""),
                ],
            )
        )
        flags = []
        for pat in _SENSITIVE_PATTERNS:
            if pat.search(text):
                flags.append("sensitive_data")
                break
        for pat in _ERROR_PATTERNS:
            if pat.search(text):
                flags.append("content_error")
                break
        if flags:
            issues.append(
                {
                    "external_id": p.get("external_id"),
                    "event_type": p.get("event_type"),
                    "flags": flags,
                    "summary": (p.get("summary") or "")[:200],
                }
            )

    if issues:
        has_sensitive = any("sensitive_data" in i["flags"] for i in issues)
        severity = "critical" if has_sensitive else "high"

    return {
        **state,
        "analysis": {
            "issues": issues,
            "issue_count": len(issues),
            "has_problem": len(issues) > 0,
            "severity": severity,
            "checked_payloads": len(payloads),
        },
    }
