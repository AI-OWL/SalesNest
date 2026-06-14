"""
Workspace OAuth 2.1 auth orchestration graph.

Flow: fetch_tokens → validate_connection → prepare_mcp_context
"""

from __future__ import annotations

import logging
from typing import Any, Optional

logger = logging.getLogger(__name__)


def compile_workspace_auth_graph() -> Optional[Any]:
    """
    Compile workspace auth lifecycle graph for post-OAuth token vault + MCP handoff.

    Returns None when langgraph is not installed.
    """
    try:
        from langgraph.graph import END, StateGraph
    except ImportError:
        logger.debug("langgraph not installed — workspace auth graph skipped")
        return None

    from nodes.auth_fetch_tokens import fetch_tokens
    from nodes.auth_prepare_mcp import prepare_mcp_context
    from nodes.auth_validate_connection import validate_connection

    graph = StateGraph(dict)
    graph.add_node("fetch_tokens", fetch_tokens)
    graph.add_node("validate_connection", validate_connection)
    graph.add_node("prepare_mcp_context", prepare_mcp_context)
    graph.set_entry_point("fetch_tokens")
    graph.add_edge("fetch_tokens", "validate_connection")
    graph.add_edge("validate_connection", "prepare_mcp_context")
    graph.add_edge("prepare_mcp_context", END)
    return graph.compile()
