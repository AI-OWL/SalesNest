"""
Workspace ingestion analysis graph.

  load_queue → enrich_context ──┐
              detect_coaching ──┼→ cluster_patterns → merge_results → attention? → create_alerts
              analyze_content ──┘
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

    from edges import route_is_attention
    from nodes.ingest_analyze_content import analyze_content
    from nodes.ingest_cluster_patterns import cluster_patterns
    from nodes.ingest_create_alerts import create_alerts
    from nodes.ingest_detect_coaching import detect_coaching
    from nodes.ingest_enrich_context import enrich_context
    from nodes.ingest_load_queue import load_queue
    from nodes.ingest_merge_results import merge_results
    from state import WorkspaceIngestState

    graph = StateGraph(WorkspaceIngestState)
    graph.add_node("load_queue", load_queue)
    graph.add_node("enrich_context", enrich_context)
    graph.add_node("detect_coaching", detect_coaching)
    graph.add_node("analyze_content", analyze_content)
    graph.add_node("cluster_patterns", cluster_patterns)
    graph.add_node("merge_results", merge_results)
    graph.add_node("create_alerts", create_alerts)

    graph.set_entry_point("load_queue")
    graph.add_edge("load_queue", "enrich_context")
    graph.add_edge("load_queue", "detect_coaching")
    graph.add_edge("load_queue", "analyze_content")
    graph.add_edge("enrich_context", "cluster_patterns")
    graph.add_edge("detect_coaching", "cluster_patterns")
    graph.add_edge(["cluster_patterns", "analyze_content"], "merge_results")
    graph.add_conditional_edges(
        "merge_results",
        route_is_attention,
        {"create_alerts": "create_alerts", "done": END},
    )
    graph.add_edge("create_alerts", END)
    return graph.compile()
