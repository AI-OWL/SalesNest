"""
Workspace watch LangGraph — load_memory → analyze → draft_alert.

Run from repo root::

    cd apps/api && source venv/bin/activate
    pip install -r ../ai-orchestrator/requirements.txt
    python -c "from salesnest_orchestrator.graphs.workspace_watch import build_graph; print(build_graph())"
"""

from __future__ import annotations

import sys
from pathlib import Path

_API_ROOT = Path(__file__).resolve().parents[3] / "api"
if str(_API_ROOT) not in sys.path:
    sys.path.insert(0, str(_API_ROOT))

from app.ai_orchestrator.edges import route_if_problem  # noqa: E402
from app.ai_orchestrator.nodes.context_fetcher import fetch_context  # noqa: E402
from app.ai_orchestrator.nodes.course_generator import draft_course_content  # noqa: E402
from app.ai_orchestrator.nodes.critic_evaluator import evaluate_context  # noqa: E402


def build_graph():
    """Compile the workspace watch graph when langgraph is available."""
    try:
        from langgraph.graph import END, StateGraph
    except ImportError:
        return None

    graph = StateGraph(dict)
    graph.add_node("load_memory", fetch_context)
    graph.add_node("analyze", evaluate_context)
    graph.add_node("draft_alert", draft_course_content)
    graph.set_entry_point("load_memory")
    graph.add_edge("load_memory", "analyze")
    graph.add_conditional_edges("analyze", route_if_problem, {"draft_alert": "draft_alert", "done": END})
    graph.add_edge("draft_alert", END)
    return graph.compile()
