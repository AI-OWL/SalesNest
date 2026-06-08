"""Short- and long-term agent memory persistence."""

from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.database import get_db_session
from app.models import AgentMemoryEntry


class AgentMemoryService:
    SHORT_TTL_HOURS = 24

    def get(
        self,
        organization_id: UUID,
        memory_kind: str,
        memory_key: str,
        *,
        profile_id: Optional[UUID] = None,
    ) -> Optional[Dict[str, Any]]:
        with get_db_session() as db:
            row = (
                db.query(AgentMemoryEntry)
                .filter(
                    AgentMemoryEntry.organization_id == organization_id,
                    AgentMemoryEntry.profile_id == profile_id,
                    AgentMemoryEntry.memory_kind == memory_kind,
                    AgentMemoryEntry.memory_key == memory_key,
                )
                .first()
            )
            if not row:
                return None
            if row.expires_at and row.expires_at < datetime.utcnow():
                return None
            return dict(row.content or {})

    def upsert(
        self,
        organization_id: UUID,
        memory_kind: str,
        memory_key: str,
        content: Dict[str, Any],
        *,
        profile_id: Optional[UUID] = None,
    ) -> None:
        expires_at = None
        if memory_kind == "short":
            expires_at = datetime.utcnow() + timedelta(hours=self.SHORT_TTL_HOURS)

        with get_db_session() as db:
            row = (
                db.query(AgentMemoryEntry)
                .filter(
                    AgentMemoryEntry.organization_id == organization_id,
                    AgentMemoryEntry.profile_id == profile_id,
                    AgentMemoryEntry.memory_kind == memory_kind,
                    AgentMemoryEntry.memory_key == memory_key,
                )
                .first()
            )
            if row:
                row.content = content
                row.expires_at = expires_at
                row.updated_at = datetime.utcnow()
            else:
                db.add(
                    AgentMemoryEntry(
                        organization_id=organization_id,
                        profile_id=profile_id,
                        memory_kind=memory_kind,
                        memory_key=memory_key,
                        content=content,
                        expires_at=expires_at,
                    )
                )

    def list_for_org(
        self, organization_id: UUID, memory_kind: str, *, limit: int = 50
    ) -> List[Dict[str, Any]]:
        with get_db_session() as db:
            rows = (
                db.query(AgentMemoryEntry)
                .filter(
                    AgentMemoryEntry.organization_id == organization_id,
                    AgentMemoryEntry.memory_kind == memory_kind,
                )
                .order_by(AgentMemoryEntry.updated_at.desc())
                .limit(limit)
                .all()
            )
            return [{"key": r.memory_key, "content": r.content} for r in rows]
