"""Assemble and run the LangGraph workplace intelligence pipeline."""

from __future__ import annotations

from typing import Any, Dict, Optional

from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Command

from workplace_intel.agents.nodes import (
    admin_review_node,
    curriculum_drafter_node,
    discard_node,
    load_context_node,
    merge_signals_node,
    pattern_miner_node,
    parallel_specialists_node,
    persist_node,
    practice_linker_node,
    quality_check_node,
    skip_node,
    triage_node,
)
from workplace_intel.agents.nodes.admin_review import route_after_admin
from workplace_intel.agents.nodes.triage import route_after_triage
from workplace_intel.agents.state import IntelligenceState
from workplace_intel.logging_config import get_logger

logger = get_logger(__name__)

_compiled_graph: Optional[CompiledStateGraph] = None
_checkpointer: Optional[AsyncPostgresSaver] = None


def build_graph() -> StateGraph:
    """
    Pipeline (Phase 2):

    load_context → triage → pattern_miner → specialists → merge
      → practice_linker → curriculum_drafter → quality_check
      → admin_review (HITL) → persist | discard
    """
    builder = StateGraph(IntelligenceState)
    builder.add_node("load_context", load_context_node)
    builder.add_node("triage", triage_node)
    builder.add_node("pattern_miner", pattern_miner_node)
    builder.add_node("parallel_specialists", parallel_specialists_node)
    builder.add_node("merge_signals", merge_signals_node)
    builder.add_node("practice_linker", practice_linker_node)
    builder.add_node("curriculum_drafter", curriculum_drafter_node)
    builder.add_node("quality_check", quality_check_node)
    builder.add_node("admin_review", admin_review_node)
    builder.add_node("persist", persist_node)
    builder.add_node("discard", discard_node)
    builder.add_node("skip", skip_node)

    builder.add_edge(START, "load_context")
    builder.add_edge("load_context", "triage")
    builder.add_conditional_edges(
        "triage",
        route_after_triage,
        {"pattern_miner": "pattern_miner", "skip": "skip"},
    )
    builder.add_edge("skip", END)
    builder.add_edge("pattern_miner", "parallel_specialists")
    builder.add_edge("parallel_specialists", "merge_signals")
    builder.add_edge("merge_signals", "practice_linker")
    builder.add_edge("practice_linker", "curriculum_drafter")
    builder.add_edge("curriculum_drafter", "quality_check")
    builder.add_conditional_edges(
        "quality_check",
        lambda s: "admin_review" if (s.get("curriculum") or []) else "skip",
        {"admin_review": "admin_review", "skip": "skip"},
    )
    builder.add_conditional_edges(
        "admin_review",
        route_after_admin,
        {"persist": "persist", "discard": "discard"},
    )
    builder.add_edge("persist", END)
    builder.add_edge("discard", END)
    return builder


async def init_compiled_graph(database_url: str) -> CompiledStateGraph:
    global _compiled_graph, _checkpointer
    if _compiled_graph is not None:
        return _compiled_graph

    _checkpointer = AsyncPostgresSaver.from_conn_string(database_url)
    await _checkpointer.setup()
    _compiled_graph = build_graph().compile(checkpointer=_checkpointer)
    logger.info("graph_compiled", checkpointer="AsyncPostgresSaver")
    return _compiled_graph


def get_compiled_graph() -> CompiledStateGraph:
    if _compiled_graph is None:
        raise RuntimeError("Graph not initialized; call init_compiled_graph() first")
    return _compiled_graph


async def is_graph_paused_for_review(thread_id: str) -> bool:
    app = get_compiled_graph()
    config = {"configurable": {"thread_id": thread_id}}
    snapshot = await app.aget_state(config)
    if not snapshot or not snapshot.next:
        return False
    return "admin_review" in snapshot.next


async def run_intelligence_graph(
    *,
    input_state: Optional[IntelligenceState] = None,
    thread_id: str,
    resume: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    app = get_compiled_graph()
    config = {"configurable": {"thread_id": thread_id}}
    if resume is not None:
        return await app.ainvoke(Command(resume=resume), config=config)
    if input_state is None:
        raise ValueError("input_state is required when not resuming")
    return await app.ainvoke(input_state, config=config)
