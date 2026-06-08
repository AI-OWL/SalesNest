"""
High-level graph compilation, checkpointers, and orchestrator infrastructure.

Hatch-specific graphs live under ``ai_orchestrator/hatch/``. This module
provides shared compilation helpers for workspace-watch and admin-alert flows.
"""

from __future__ import annotations

import logging
from typing import Any, Callable, Optional

logger = logging.getLogger(__name__)


def compile_linear_graph(
    nodes: list[tuple[str, Callable]],
    *,
    entry: str,
    checkpointer: Optional[Any] = None,
) -> Any:
    """
    Compile a simple linear LangGraph when langgraph is installed.

    Returns None when langgraph is unavailable (dev/test without the extra).
    """
    try:
        from langgraph.graph import END, StateGraph
    except ImportError:
        logger.debug("langgraph not installed — graph compilation skipped")
        return None

    graph = StateGraph(dict)
    for name, fn in nodes:
        graph.add_node(name, fn)

    prev = entry
    for name, _ in nodes[1:]:
        graph.add_edge(prev, name)
        prev = name
    graph.add_edge(prev, END)
    graph.set_entry_point(entry)
    return graph.compile(checkpointer=checkpointer)
