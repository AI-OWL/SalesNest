"""
High-level graph compilation, checkpointers, and orchestrator interface.

Hatch curriculum graphs live under ``hatch/``. This module compiles the
**workspace watch** graph (Flow B) and shared linear helpers.
"""

from __future__ import annotations

import logging
from typing import Any, Callable, Optional

logger = logging.getLogger(__name__)


def compile_workspace_watch_graph() -> Any:
    """
    Compile workspace watch: load_memory → analyze → draft_alert.

    Returns None when langgraph is not installed.
    """
    try:
        from langgraph.graph import END, StateGraph
    except ImportError:
        logger.debug("langgraph not installed — workspace watch graph skipped")
        return None

    from edges import route_if_problem
    from nodes.context_fetcher import fetch_context
    from nodes.course_generator import draft_course_content
    from nodes.critic_evaluator import evaluate_context

    graph = StateGraph(dict)
    graph.add_node("load_memory", fetch_context)
    graph.add_node("analyze", evaluate_context)
    graph.add_node("draft_alert", draft_course_content)
    graph.set_entry_point("load_memory")
    graph.add_edge("load_memory", "analyze")
    graph.add_conditional_edges(
        "analyze",
        route_if_problem,
        {"draft_alert": "draft_alert", "done": END},
    )
    graph.add_edge("draft_alert", END)
    return graph.compile()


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


# Worker / CLI alias
build_graph = compile_workspace_watch_graph

# Auth lifecycle graph (OAuth 2.1 post-connect)
try:
    from graph_auth import compile_workspace_auth_graph
except ImportError:
    compile_workspace_auth_graph = None  # type: ignore[misc, assignment]
