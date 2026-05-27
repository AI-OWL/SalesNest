"""Shared helpers for LangGraph nodes."""

from __future__ import annotations

import json
from typing import Any, Dict, List

from langchain_openai import ChatOpenAI


def llm_deterministic() -> ChatOpenAI:
    return ChatOpenAI(model="gpt-4o-mini", temperature=0.0)


def llm_creative() -> ChatOpenAI:
    return ChatOpenAI(model="gpt-4o-mini", temperature=0.35)


def context_event_count(context_pack: Dict[str, Any]) -> int:
    meta = context_pack.get("metadata") or {}
    if meta.get("event_count") is not None:
        return int(meta["event_count"])
    return len(context_pack.get("events") or [])


def context_events_summary(context_pack: Dict[str, Any], *, max_events: int = 80) -> str:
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
