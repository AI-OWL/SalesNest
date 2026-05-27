"""LangGraph multi-agent workplace intelligence orchestrator (Phase 2)."""

from __future__ import annotations

import asyncio
import json
import operator
from typing import Annotated, Any, Dict, List, Literal, Optional, TypedDict

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Command, interrupt

from workplace_intel.agents.schemas import (
    CurriculumDrafterOutput,
    MistakeExtractorOutput,
    PatternMinerOutput,
    PriorityLevel,
    ProblemSpotterOutput,
    TriageAction,
    TriageResult,
)
from workplace_intel.logging_config import get_logger
from workplace_intel.prompts import (
    CURRICULUM_DRAFTER_SYSTEM,
    MISTAKE_EXTRACTOR_SYSTEM,
    PATTERN_MINER_SYSTEM,
    PROBLEM_SPOTTER_SYSTEM,
    TRIAGE_SYSTEM,
)

logger = get_logger(__name__)

_compiled_graph: Optional[CompiledStateGraph] = None
_checkpointer: Optional[AsyncPostgresSaver] = None


class IntelligenceState(TypedDict, total=False):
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
    curriculum: List[Dict[str, Any]]
    admin_decision: str
    final_status: str


def _llm_deterministic() -> ChatOpenAI:
    return ChatOpenAI(model="gpt-4o-mini", temperature=0.0)


def _llm_creative() -> ChatOpenAI:
    return ChatOpenAI(model="gpt-4o-mini", temperature=0.35)


def _context_event_count(context_pack: Dict[str, Any]) -> int:
    meta = context_pack.get("metadata") or {}
    if meta.get("event_count") is not None:
        return int(meta["event_count"])
    return len(context_pack.get("events") or [])


def _context_events_summary(context_pack: Dict[str, Any], *, max_events: int = 80) -> str:
    events = context_pack.get("events") or []
    lines: List[str] = []
    for ev in events[:max_events]:
        lines.append(
            json.dumps(
                {
                    "event_id": ev.get("event_id") or str(ev.get("id")),
                    "provider": ev.get("provider"),
                    "thread_id": ev.get("thread_id"),
                    "channel_name": ev.get("channel_name") or ev.get("channel_id"),
                    "author_id": ev.get("author_id")
                    or ev.get("author_display_name")
                    or ev.get("author_email"),
                    "occurred_at": str(ev.get("occurred_at")),
                    "body_redacted": (ev.get("body_redacted") or ev.get("content") or "")[:1200],
                },
                default=str,
            )
        )
    return "\n".join(lines)


async def load_context_node(state: IntelligenceState) -> Dict[str, Any]:
    context_pack = state.get("context_pack")
    if not context_pack:
        logger.error("load_context_missing_pack", run_id=state.get("run_id"))
        return {"errors": ["context_pack missing from invocation input"]}
    count = _context_event_count(context_pack)
    logger.info("load_context_ok", event_count=count, run_id=state.get("run_id"))
    return {}


async def triage_node(state: IntelligenceState) -> Dict[str, Any]:
    context_pack = state.get("context_pack") or {}
    events = context_pack.get("events") or []
    if not events:
        triage = TriageResult(
            action=TriageAction.SKIP,
            branch="empty_context_pack",
            priority=PriorityLevel.LOW,
        )
        return {"triage": triage.model_dump()}

    company_dna = state.get("company_dna_summary") or ""
    triage_context = (
        f"{TRIAGE_SYSTEM}\n"
        f"Company DNA summary: {company_dna[:4000]}\n"
        f"Event count: {len(events)}"
    )
    structured = _llm_deterministic().with_structured_output(TriageResult)
    result: TriageResult = await structured.ainvoke(
        [
            SystemMessage(content=triage_context),
            HumanMessage(content=_context_events_summary(context_pack, max_events=25)),
        ]
    )
    logger.info("triage_complete", action=result.action.value, branch=result.branch)
    return {"triage": result.model_dump()}


async def pattern_miner_node(state: IntelligenceState) -> Dict[str, Any]:
    context_pack = state.get("context_pack") or {}
    structured = _llm_deterministic().with_structured_output(PatternMinerOutput)
    result: PatternMinerOutput = await structured.ainvoke(
        [
            SystemMessage(content=PATTERN_MINER_SYSTEM),
            HumanMessage(content=_context_events_summary(context_pack)),
        ]
    )
    logger.info("pattern_miner_complete", cluster_count=len(result.clusters))
    return {"patterns": result.model_dump()}


async def mistake_extractor_node(state: IntelligenceState) -> Dict[str, Any]:
    context_pack = state.get("context_pack") or {}
    reference = state.get("company_dna_summary") or state.get("coaching_insights") or {}
    structured = _llm_deterministic().with_structured_output(MistakeExtractorOutput)
    result: MistakeExtractorOutput = await structured.ainvoke(
        [
            SystemMessage(content=MISTAKE_EXTRACTOR_SYSTEM),
            HumanMessage(
                content=(
                    f"Reference profile:\n{json.dumps(reference, default=str)[:6000]}\n\n"
                    f"Events:\n{_context_events_summary(context_pack)}"
                )
            ),
        ]
    )
    logger.info("mistake_extractor_complete", mistake_count=len(result.items))
    return {"mistakes": result.model_dump()}


async def problem_spotter_node(state: IntelligenceState) -> Dict[str, Any]:
    context_pack = state.get("context_pack") or {}
    structured = _llm_deterministic().with_structured_output(ProblemSpotterOutput)
    result: ProblemSpotterOutput = await structured.ainvoke(
        [
            SystemMessage(content=PROBLEM_SPOTTER_SYSTEM),
            HumanMessage(content=_context_events_summary(context_pack)),
        ]
    )
    logger.info("problem_spotter_complete", problem_count=len(result.items))
    return {"problems": result.model_dump()}


async def parallel_specialists_node(state: IntelligenceState) -> Dict[str, Any]:
    """Run mistake extractor and problem spotter concurrently."""
    mistake_result, problem_result = await asyncio.gather(
        mistake_extractor_node(state),
        problem_spotter_node(state),
    )
    merged: Dict[str, Any] = {}
    merged.update(mistake_result)
    merged.update(problem_result)
    return merged


async def merge_signals_node(state: IntelligenceState) -> Dict[str, Any]:
    merged = {
        "patterns": state.get("patterns") or {},
        "mistakes": state.get("mistakes") or {},
        "problems": state.get("problems") or {},
        "triage": state.get("triage") or {},
        "event_count": _context_event_count(state.get("context_pack") or {}),
    }
    logger.info(
        "merge_signals_complete",
        pattern_clusters=len((merged["patterns"].get("clusters") or [])),
        mistakes=len((merged["mistakes"].get("items") or [])),
        problems=len((merged["problems"].get("items") or [])),
    )
    return {"merged_signals": merged}


async def curriculum_drafter_node(state: IntelligenceState) -> Dict[str, Any]:
    merged = state.get("merged_signals") or {}
    company_dna = state.get("company_dna_summary") or ""
    structured = _llm_creative().with_structured_output(CurriculumDrafterOutput)
    result: CurriculumDrafterOutput = await structured.ainvoke(
        [
            SystemMessage(content=CURRICULUM_DRAFTER_SYSTEM),
            HumanMessage(
                content=(
                    f"Company DNA:\n{company_dna[:5000]}\n\n"
                    f"Merged signals:\n{json.dumps(merged, default=str)[:12000]}"
                )
            ),
        ]
    )
    proposals = [p.model_dump() for p in result.proposals]
    logger.info("curriculum_drafter_complete", proposal_count=len(proposals))
    return {"curriculum": proposals}


async def admin_review_node(state: IntelligenceState) -> Dict[str, Any]:
    command_payload = interrupt(
        {
            "message": "Awaiting admin approval for generated curriculum proposals",
            "status": "pending_review",
            "proposals": state.get("curriculum") or [],
            "merged_signals": state.get("merged_signals") or {},
        }
    )
    decision = "discard"
    curriculum_override: Optional[List[Dict[str, Any]]] = None
    if isinstance(command_payload, dict):
        decision = str(
            command_payload.get("admin_decision")
            or command_payload.get("decision")
            or command_payload.get("action")
            or "discard"
        )
        curriculum_override = command_payload.get("modified_curriculum_drafts")
    elif isinstance(command_payload, str):
        decision = command_payload
    logger.info("admin_review_resumed", decision=decision, has_modified_drafts=bool(curriculum_override))
    out: Dict[str, Any] = {"admin_decision": decision}
    if curriculum_override is not None:
        out["curriculum"] = curriculum_override
    return out


async def persist_node(state: IntelligenceState) -> Dict[str, Any]:
    logger.info("persist_approved", run_id=state.get("run_id"))
    return {"final_status": "completed"}


async def discard_node(state: IntelligenceState) -> Dict[str, Any]:
    logger.info("discard_curriculum", run_id=state.get("run_id"), decision=state.get("admin_decision"))
    return {"final_status": "discarded"}


async def skip_node(state: IntelligenceState) -> Dict[str, Any]:
    logger.info("triage_skip", run_id=state.get("run_id"), branch=(state.get("triage") or {}).get("branch"))
    return {"final_status": "skipped"}


def route_after_triage(state: IntelligenceState) -> Literal["pattern_miner", "skip"]:
    triage = state.get("triage") or {}
    if triage.get("action") == TriageAction.SKIP.value:
        return "skip"
    return "pattern_miner"


def route_after_admin(state: IntelligenceState) -> Literal["persist", "discard"]:
    decision = (state.get("admin_decision") or "").lower()
    if decision in ("approve", "approved", "accept", "persist", "modify"):
        return "persist"
    if decision in ("rejected", "reject", "discard", "delete", "deleted"):
        return "discard"
    return "discard"


def build_graph() -> StateGraph:
    builder = StateGraph(IntelligenceState)
    builder.add_node("load_context", load_context_node)
    builder.add_node("triage", triage_node)
    builder.add_node("pattern_miner", pattern_miner_node)
    builder.add_node("parallel_specialists", parallel_specialists_node)
    builder.add_node("merge_signals", merge_signals_node)
    builder.add_node("curriculum_drafter", curriculum_drafter_node)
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
    builder.add_edge("merge_signals", "curriculum_drafter")
    builder.add_edge("curriculum_drafter", "admin_review")
    builder.add_conditional_edges(
        "admin_review",
        route_after_admin,
        {"persist": "persist", "discard": "discard"},
    )
    builder.add_edge("persist", END)
    builder.add_edge("discard", END)
    return builder


async def init_compiled_graph(database_url: str) -> CompiledStateGraph:
    """Initialize durable Postgres checkpointer and compiled graph (once per process)."""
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
    """True when execution is dehydrated at the admin_review interrupt gate."""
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
    """Invoke or resume the graph."""
    app = get_compiled_graph()
    config = {"configurable": {"thread_id": thread_id}}
    if resume is not None:
        return await app.ainvoke(Command(resume=resume), config=config)
    if input_state is None:
        raise ValueError("input_state is required when not resuming")
    return await app.ainvoke(input_state, config=config)
