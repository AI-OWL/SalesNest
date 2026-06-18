"""Persistent coaching context window — org-level memory retention."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.features.workspace.data import WorkspaceData

logger = logging.getLogger(__name__)

_CONTEXT_TTL_DAYS = 30
_MAX_RECENT_PATTERNS = 50


class CoachingMemoryStore:
    """Rolling org context for pattern detection and clustering."""

    def __init__(self, organization_id: UUID):
        self.organization_id = organization_id
        self._data = WorkspaceData()

    @property
    def memory_key(self) -> str:
        return f"coaching_context_{self.organization_id}"

    def load_context(self) -> dict:
        from app.database import get_db_session
        from app.models import AgentMemoryEntry

        with get_db_session() as db:
            row = (
                db.query(AgentMemoryEntry)
                .filter(
                    AgentMemoryEntry.organization_id == self.organization_id,
                    AgentMemoryEntry.profile_id.is_(None),
                    AgentMemoryEntry.memory_kind == "long",
                    AgentMemoryEntry.memory_key == self.memory_key,
                )
                .first()
            )
            if not row:
                return {"recent_patterns": [], "signal_totals": {}, "updated_at": None}
            return dict(row.content or {})

    def append_patterns(
        self,
        clusters: List[dict],
        *,
        sync_run_id: Optional[str] = None,
        provider: Optional[str] = None,
    ) -> None:
        ctx = self.load_context()
        recent = list(ctx.get("recent_patterns") or [])
        totals: Dict[str, int] = dict(ctx.get("signal_totals") or {})

        for c in clusters:
            key = c.get("pattern_key") or "unknown"
            totals[key] = int(totals.get(key, 0)) + int(c.get("signal_count") or 0)
            recent.append(
                {
                    "pattern_key": key,
                    "title": c.get("title"),
                    "signal_count": c.get("signal_count"),
                    "severity": c.get("severity"),
                    "provider": provider,
                    "sync_run_id": sync_run_id,
                    "at": datetime.utcnow().isoformat(),
                }
            )

        recent = recent[-_MAX_RECENT_PATTERNS:]
        content = {
            "recent_patterns": recent,
            "signal_totals": totals,
            "updated_at": datetime.utcnow().isoformat(),
        }
        expires = datetime.utcnow() + timedelta(days=_CONTEXT_TTL_DAYS)
        self._data.upsert_agent_memory(
            organization_id=self.organization_id,
            memory_kind="long",
            memory_key=self.memory_key,
            content=content,
            profile_id=None,
        )
        # Note: expires_at not set on upsert yet — TTL managed by periodic cleanup

    def context_for_llm(self, limit: int = 15) -> str:
        ctx = self.load_context()
        lines: List[str] = []
        for item in (ctx.get("recent_patterns") or [])[-limit:]:
            lines.append(
                f"- {item.get('title')} ({item.get('signal_count')} signals, {item.get('severity')})"
            )
        totals = ctx.get("signal_totals") or {}
        if totals:
            top = sorted(totals.items(), key=lambda x: x[1], reverse=True)[:5]
            lines.append("Top recurring themes: " + ", ".join(f"{k}({v})" for k, v in top))
        return "\n".join(lines) if lines else "No prior coaching patterns recorded."
