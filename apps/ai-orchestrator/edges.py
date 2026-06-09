"""
Conditional routing functions for LangGraph edges (e.g. ``route_if_problem``).
"""

from __future__ import annotations

from typing import Any


def route_if_problem(state: dict[str, Any]) -> str:
    """Route to alert drafting when analysis flags alignment issues."""
    analysis = state.get("analysis") or {}
    if analysis.get("has_problem") or analysis.get("severity") in ("high", "critical"):
        return "draft_alert"
    return "done"


def route_on_errors(state: dict[str, Any]) -> str:
    """Short-circuit to error handling when prior nodes recorded failures."""
    errors = state.get("errors") or []
    if errors:
        return "handle_errors"
    return "continue"
