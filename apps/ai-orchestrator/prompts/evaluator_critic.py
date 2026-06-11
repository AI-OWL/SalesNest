"""
System instructions for detecting alignment issues (workspace watch Node 2).

Renders ``workspace/evaluator_critic.j2``.
"""

from __future__ import annotations

from typing import Any


def _chunks_to_events(chunks: list[Any]) -> list[dict[str, str]]:
    events: list[dict[str, str]] = []
    for chunk in chunks:
        if isinstance(chunk, dict):
            events.append(
                {
                    "event_type": str(chunk.get("source") or chunk.get("type") or "chunk"),
                    "snippet": str(chunk.get("content") or chunk.get("snippet") or "")[:500],
                    "actor_email": str(chunk.get("actor_email") or "unknown"),
                }
            )
        else:
            events.append(
                {
                    "event_type": "chunk",
                    "snippet": str(chunk)[:500],
                    "actor_email": "unknown",
                }
            )
    return events


def render_evaluator_critic_prompt(
    *,
    organization_id: str,
    chunks: list[Any] | None = None,
    events: list[dict[str, str]] | None = None,
) -> str:
    from prompts.registry import render_workspace_prompt

    normalized = events if events is not None else _chunks_to_events(chunks or [])
    return render_workspace_prompt(
        "evaluator_critic",
        {"organization_id": organization_id, "events": normalized},
    )
