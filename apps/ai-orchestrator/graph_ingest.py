"""
Workspace ingestion analysis graph (whiteboard flow).

  load_queue → enrich_context ─┐
              analyze_content ─┼→ merge_results → is_issue? → hitl_pause | END
"""

from __future__ import annotations

import logging
from typing import Any, Optional

logger = logging.getLogger(__name__)


def compile_workspace_ingest_graph() -> Optional[Any]:
    try:
        from langgraph.graph import END, StateGraph
    except ImportError:
        logger.debug("langgraph not installed — workspace ingest graph skipped")
        return None

    from edges import route_is_issue
    from nodes.ingest_analyze_content import analyze_content
    from nodes.ingest_enrich_context import enrich_context
    from nodes.ingest_hitl_pause import hitl_pause
    from nodes.ingest_load_queue import load_queue
    from nodes.ingest_merge_results import merge_results

    graph = StateGraph(dict)
    graph.add_node("load_queue", load_queue)
    graph.add_node("enrich_context", enrich_context)
    graph.add_node("analyze_content", analyze_content)
    graph.add_node("merge_results", merge_results)
    graph.add_node("hitl_pause", hitl_pause)

    graph.set_entry_point("load_queue")
    graph.add_edge("load_queue", "enrich_context")
    graph.add_edge("load_queue", "analyze_content")
    graph.add_edge("enrich_context", "merge_results")
    graph.add_edge("analyze_content", "merge_results")
    graph.add_conditional_edges(
        "merge_results",
        route_is_issue,
        {"hitl_pause": "hitl_pause", "done": END},
    )
    graph.add_edge("hitl_pause", END)
    return graph.compile()
