"""
Granular, asynchronous AI logic blocks for LangGraph workspace watch.

| Node | Module | Description |
|------|--------|-------------|
| 1 | ``context_fetcher`` | Launches MCP client to pull contextual thread |
| 2 | ``critic_evaluator`` | Feeds context to LLM for structured analysis |
| 4 | ``course_generator`` | Content generation LLM executing admin commands |
"""

from nodes.context_fetcher import fetch_context
from nodes.critic_evaluator import evaluate_context
from nodes.course_generator import draft_course_content

__all__ = ["fetch_context", "evaluate_context", "draft_course_content"]
