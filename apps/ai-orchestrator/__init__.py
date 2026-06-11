"""
The AI Orchestrator (LangGraph engine).

Workspace watch: ``state`` → ``graph`` → ``edges`` → ``nodes/``
Hatch curriculum: ``hatch/`` (production lesson generation)
"""

from graph import build_graph, compile_linear_graph, compile_workspace_watch_graph

__all__ = ["build_graph", "compile_linear_graph", "compile_workspace_watch_graph"]
