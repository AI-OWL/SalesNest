"""Tenant keys for RLS GUC + vector-store namespace isolation."""

from __future__ import annotations

import logging
from contextvars import ContextVar
from typing import Optional
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

_current_org_id: ContextVar[Optional[str]] = ContextVar("salesnest_current_org_id", default=None)


def org_namespace(organization_id: UUID | str) -> str:
    return f"org:{organization_id}"


def session_namespace(session_id: str) -> str:
    return f"session:{(session_id or '').strip()}"


def vector_namespaces_for(
    session_id: str,
    organization_id: UUID | str | None = None,
) -> list[str]:
    """Namespaces a retrieval query may read. Org namespace is tried first when present."""
    sid = (session_id or "").strip()
    out: list[str] = []
    if organization_id:
        out.append(org_namespace(organization_id))
    if sid:
        out.append(session_namespace(sid))
    return out


def set_current_org_id(organization_id: UUID | str | None) -> None:
    """Remember the request tenant so new DB sessions can set `app.current_org_id`."""
    _current_org_id.set(str(organization_id) if organization_id else None)


def current_org_id() -> Optional[str]:
    return _current_org_id.get()


def apply_tenant_guc(db: Session, organization_id: UUID | str | None = None) -> None:
    """SET LOCAL app.current_org_id for tenant-keyed RLS (no-op if the GUC is unavailable)."""
    oid = str(organization_id or current_org_id() or "").strip()
    if not oid:
        return
    try:
        db.execute(text("SELECT set_config('app.current_org_id', :oid, true)"), {"oid": oid})
    except Exception:
        logger.debug("tenant GUC not applied", exc_info=True)


def bind_vector_session_to_org(session_id: str, organization_id: UUID | str) -> int:
    """Claim a pre-org RAG corpus for a tenant. Returns rows updated on chunks."""
    sid = (session_id or "").strip()
    if not sid or not organization_id:
        return 0
    ns = org_namespace(organization_id)
    oid = str(organization_id)
    from app.core.database import get_db_session

    sql = text(
        """
        UPDATE onboarding_rag_chunks
           SET organization_id = CAST(:oid AS uuid),
               vector_namespace = :ns
         WHERE session_id = :sid
        """
    )
    docs_sql = text(
        """
        UPDATE onboarding_rag_documents
           SET organization_id = CAST(:oid AS uuid),
               vector_namespace = :ns
         WHERE session_id = :sid
        """
    )
    jobs_sql = text(
        """
        UPDATE onboarding_rag_jobs
           SET organization_id = CAST(:oid AS uuid),
               vector_namespace = :ns
         WHERE session_id = :sid
        """
    )
    try:
        with get_db_session() as db:
            result = db.execute(sql, {"oid": oid, "ns": ns, "sid": sid})
            db.execute(docs_sql, {"oid": oid, "ns": ns, "sid": sid})
            db.execute(jobs_sql, {"oid": oid, "ns": ns, "sid": sid})
            return int(result.rowcount or 0)
    except Exception:
        logger.warning("bind_vector_session_to_org failed session=%s", sid, exc_info=True)
        return 0
