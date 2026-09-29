"""Enrich ingest payloads with history, CRM, and Company Information context."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.features.workspace.data import WorkspaceData
from app.workspace.coaching.memory_store import CoachingMemoryStore

logger = logging.getLogger(__name__)


class CoachingContextEnricher:
    def __init__(self, organization_id: UUID, connection_id: UUID):
        self.organization_id = organization_id
        self.connection_id = connection_id
        self.data = WorkspaceData()
        self.memory = CoachingMemoryStore(organization_id)

    def enrich(self, payloads: List[dict], *, provider: str) -> dict:
        history = self._channel_history(days=7, limit=40)
        dna_objections = self._company_dna_objections()
        crm_snippets = self._crm_context()
        memory_context = self.memory.context_for_llm()

        chunks: List[dict] = []
        for p in payloads[:20]:
            channel = (p.get("content") or {}).get("channel_name") or (p.get("content") or {}).get(
                "space_display_name"
            )
            related = [h for h in history if not channel or h.get("channel") == channel][:5]
            chunks.append(
                {
                    "source": provider,
                    "title": p.get("title") or p.get("summary"),
                    "summary": p.get("summary"),
                    "channel": channel,
                    "related_history": related,
                    "actor": (p.get("content") or {}).get("actor"),
                }
            )

        return {
            "history_events": len(history),
            "context_chunks": chunks,
            "memory_context": memory_context,
            "dna_objections": dna_objections[:10],
            "crm_context": crm_snippets,
            "mcp_sources": [provider],
        }

    def _channel_history(self, *, days: int, limit: int) -> List[dict]:
        events = self.data.list_org_ingest_events(
            organization_id=self.organization_id,
            providers=["slack", "google_chat", "microsoft_teams"],
            limit=limit * 2,
        )
        cutoff = datetime.utcnow() - timedelta(days=days)
        out: List[dict] = []
        for ev in events:
            occurred = ev.get("occurred_at")
            if occurred:
                try:
                    dt = datetime.fromisoformat(str(occurred).replace("Z", "+00:00"))
                    if dt.replace(tzinfo=None) < cutoff:
                        continue
                except ValueError:
                    pass
            payload = ev.get("payload") or {}
            structured = payload.get("structured") or {}
            content = structured.get("content") or {}
            out.append(
                {
                    "snippet": ev.get("snippet"),
                    "channel": content.get("channel_name") or content.get("space_display_name"),
                    "occurred_at": occurred,
                    "provider": ev.get("provider"),
                }
            )
            if len(out) >= limit:
                break
        return out

    def _company_dna_objections(self) -> List[str]:
        try:
            from app.features.company_dna.service import CompanyDnaSalesnestService

            wire = CompanyDnaSalesnestService().get_or_create(self.organization_id)
            objections = getattr(wire, "ai_generated_objections", None) or []
            return [str(o.get("objection") or o)[:200] for o in objections[:15] if o]
        except Exception:
            return []

    def _crm_context(self) -> List[str]:
        try:
            events = self.data.list_org_ingest_events(
                organization_id=self.organization_id,
                providers=["hubspot", "salesforce", "followupboss"],
                limit=8,
            )
            return [str(e.get("snippet") or "")[:120] for e in events if e.get("snippet")]
        except Exception:
            return []
