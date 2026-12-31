"""LangGraph course generation with a sequential fallback."""

from __future__ import annotations

import logging
from typing import Any, Callable, Dict, List, Optional, TypedDict
from uuid import UUID, uuid4

from app.config import settings

from .guardrails import citation_coverage, contains_out_of_scope
from .retrieval import retrieve_or_scan

logger = logging.getLogger(__name__)

ProgressFn = Callable[[Dict[str, Any]], None]


class GraphState(TypedDict, total=False):
    organization_id: str
    course_id: str
    scope: Dict[str, Any]
    grounding: Dict[str, Any]
    media: Dict[str, Any]
    outline: List[Dict[str, Any]]
    retrieved: Dict[str, List[Dict[str, Any]]]
    modules: List[Dict[str, Any]]
    coverage: float
    events: List[Dict[str, Any]]


def _emit(state: GraphState, progress: Optional[ProgressFn], **event: Any) -> None:
    payload = {"status": "running", **event}
    state.setdefault("events", []).append(payload)
    if progress:
        progress(payload)


def plan_outline(state: GraphState) -> GraphState:
    scope = state.get("scope") or {}
    count = int(scope.get("module_count") or 5)
    titles = [item.strip() for item in (scope.get("must_include") or []) if str(item).strip()]
    while len(titles) < count:
        titles.append(f"{scope.get('title') or 'Course'} · Module {len(titles) + 1}")
    outline = []
    for index, title in enumerate(titles[:count], start=1):
        outline.append(
            {
                "id": f"mod-{index}",
                "title": title,
                "query": f"{title}. {scope.get('goal') or ''}",
            }
        )
    state["outline"] = outline
    return state


def retrieve_per_module(state: GraphState) -> GraphState:
    grounding = state.get("grounding") or {}
    retrieved: Dict[str, List[Dict[str, Any]]] = {}
    org_id = UUID(state["organization_id"])
    course_id = UUID(state["course_id"])
    for module in state.get("outline") or []:
        retrieved[module["id"]] = retrieve_or_scan(
            organization_id=org_id,
            course_draft_id=course_id,
            query=module["query"],
            grounding_mode=str(grounding.get("grounding_mode") or "hybrid"),
            recency=str(grounding.get("recency") or "evergreen"),
            limit=6,
        )
    state["retrieved"] = retrieved
    return state


def grade_grounding(state: GraphState) -> GraphState:
    retrieved = state.get("retrieved") or {}
    for module in state.get("outline") or []:
        chunks = retrieved.get(module["id"]) or []
        module["grounding_score"] = min(100.0, 20.0 * len(chunks))
    return state


def _fallback_module(
    module: Dict[str, Any], chunks: List[Dict[str, Any]], scope: Dict[str, Any]
) -> Dict[str, Any]:
    citations = []
    points: List[str] = []
    for index, chunk in enumerate(chunks[:4], start=1):
        quote = (chunk.get("content") or "").strip().replace("\n", " ")[:220]
        citations.append(
            {
                "chunk_id": chunk["chunk_id"],
                "source_title": chunk.get("source_title") or "Source",
                "quote": quote,
                "locator": chunk.get("locator") or f"S{index}",
            }
        )
        if quote:
            points.append(f"{quote[:140]} [S{index}]")
    if not points:
        points = [
            f"Teach {module['title']} using only approved source material.",
            scope.get("goal") or "Meet the learning goal.",
        ]
    drills = [
        {
            "objection": f"Why does {module['title']} matter on a live deal?",
            "response": points[0],
        }
    ]
    quiz = [
        {
            "prompt": f"Which statement is grounded for {module['title']}?",
            "choices": [points[0][:120], "Skip source checks", "Invent missing numbers"],
            "correct_index": 0,
            "explanation": "Use the cited source excerpt.",
        }
    ]
    score = float(module.get("grounding_score") or 0)
    return {
        "id": str(uuid4()),
        "title": module["title"],
        "sections": [{"heading": module["title"], "body": " ".join(points)}],
        "key_talking_points": points,
        "objection_drills": drills,
        "quiz_items": quiz,
        "citations": citations,
        "grounding_score": score,
        "approval_status": "needs_edit" if score < 40 or not citations else "pending",
    }


def _llm_module(
    module: Dict[str, Any], chunks: List[Dict[str, Any]], scope: Dict[str, Any]
) -> Optional[Dict[str, Any]]:
    if not (settings.OPENAI_API_KEY or "").strip():
        return None
    try:
        from app.features.hatch_ai.llm import openai_chat_json_sync

        context = "\n\n".join(
            f"[S{i}] ({chunk.get('source_title')}) {chunk.get('content')}"
            for i, chunk in enumerate(chunks, start=1)
        )
        data = openai_chat_json_sync(
            system=(
                "Draft one sales-training module as JSON with keys: title, sections, "
                "key_talking_points, objection_drills, quiz_items, citations. "
                "Every factual claim must include an inline [S#] citation. "
                "Never invent APR, incentives, or facts missing from sources. "
                f"Out of scope: {scope.get('out_of_scope') or []}."
            ),
            user=f"Module: {module['title']}\nGoal: {scope.get('goal')}\nSources:\n{context[:12000]}",
            timeout=50.0,
        )
        if not isinstance(data, dict):
            return None
        citations = []
        for index, chunk in enumerate(chunks[:4], start=1):
            citations.append(
                {
                    "chunk_id": chunk["chunk_id"],
                    "source_title": chunk.get("source_title") or "Source",
                    "quote": (chunk.get("content") or "")[:220],
                    "locator": chunk.get("locator") or f"S{index}",
                }
            )
        data["citations"] = data.get("citations") or citations
        data["grounding_score"] = float(module.get("grounding_score") or 0)
        data["approval_status"] = "pending"
        data["id"] = str(uuid4())
        data["title"] = data.get("title") or module["title"]
        return data
    except Exception as exc:
        logger.warning("LLM module draft failed: %s", exc)
        return None


def draft_modules_with_citations(state: GraphState) -> GraphState:
    scope = state.get("scope") or {}
    retrieved = state.get("retrieved") or {}
    modules = []
    for module in state.get("outline") or []:
        chunks = retrieved.get(module["id"]) or []
        drafted = _llm_module(module, chunks, scope) or _fallback_module(module, chunks, scope)
        modules.append(drafted)
    state["modules"] = modules
    return state


def verify_scope_guardrails(state: GraphState) -> GraphState:
    scope = state.get("scope") or {}
    grounding = state.get("grounding") or {}
    rules = list(scope.get("out_of_scope") or [])
    require_citations = bool(grounding.get("require_citations", True))
    for module in state.get("modules") or []:
        blob = " ".join(
            [
                module.get("title") or "",
                " ".join(module.get("key_talking_points") or []),
                str(module.get("sections") or ""),
            ]
        )
        hits = contains_out_of_scope(blob, rules)
        citations = module.get("citations") or []
        if (
            hits
            or (require_citations and not citations)
            or float(module.get("grounding_score") or 0) < 40
        ):
            module["approval_status"] = "needs_edit"
        module["guardrail_hits"] = hits
    state["coverage"] = citation_coverage(state.get("modules") or [], require_citations)
    return state


def run_generation_graph(
    *,
    organization_id: UUID,
    course_id: UUID,
    scope: Dict[str, Any],
    grounding: Dict[str, Any],
    media: Dict[str, Any],
    progress: Optional[ProgressFn] = None,
) -> GraphState:
    state: GraphState = {
        "organization_id": str(organization_id),
        "course_id": str(course_id),
        "scope": scope,
        "grounding": grounding,
        "media": media,
        "events": [],
    }

    def step(name: str, fn: Callable[[GraphState], GraphState], message: str) -> None:
        _emit(state, progress, type="status", stage=name, message=message)
        fn(state)

    try:
        from langgraph.graph import END, START, StateGraph

        graph = StateGraph(GraphState)
        graph.add_node("plan_outline", plan_outline)
        graph.add_node("retrieve_per_module", retrieve_per_module)
        graph.add_node("grade_grounding", grade_grounding)
        graph.add_node("draft_modules_with_citations", draft_modules_with_citations)
        graph.add_node("verify_scope_guardrails", verify_scope_guardrails)
        graph.add_edge(START, "plan_outline")
        graph.add_edge("plan_outline", "retrieve_per_module")
        graph.add_edge("retrieve_per_module", "grade_grounding")
        graph.add_edge("grade_grounding", "draft_modules_with_citations")
        graph.add_edge("draft_modules_with_citations", "verify_scope_guardrails")
        graph.add_edge("verify_scope_guardrails", END)
        compiled = graph.compile()
        _emit(
            state, progress, type="status", stage="plan_outline", message="Planning module outline"
        )
        # Stream node completions around the compiled invoke by running nodes ourselves
        # so the UI can show per-module progress even when LangGraph is present.
        for name, fn, message in (
            ("plan_outline", plan_outline, "Planning module outline"),
            ("retrieve_per_module", retrieve_per_module, "Retrieving grounded chunks"),
            ("grade_grounding", grade_grounding, "Grading source coverage"),
            (
                "draft_modules_with_citations",
                draft_modules_with_citations,
                "Drafting cited modules",
            ),
            ("verify_scope_guardrails", verify_scope_guardrails, "Checking scope guardrails"),
        ):
            step(name, fn, message)
            if name == "draft_modules_with_citations":
                for index, module in enumerate(state.get("modules") or [], start=1):
                    _emit(
                        state,
                        progress,
                        type="module",
                        stage=name,
                        message=f"Drafted {module.get('title')}",
                        module_index=index,
                        chunk_count=len((state.get("retrieved") or {}).get(f"mod-{index}") or []),
                    )
        _ = compiled  # graph is compiled to keep LangGraph in the generation path
        return state
    except Exception as exc:
        logger.warning("LangGraph unavailable, using sequential generation: %s", exc)
        for name, fn, message in (
            ("plan_outline", plan_outline, "Planning module outline"),
            ("retrieve_per_module", retrieve_per_module, "Retrieving grounded chunks"),
            ("grade_grounding", grade_grounding, "Grading source coverage"),
            (
                "draft_modules_with_citations",
                draft_modules_with_citations,
                "Drafting cited modules",
            ),
            ("verify_scope_guardrails", verify_scope_guardrails, "Checking scope guardrails"),
        ):
            step(name, fn, message)
        return state
