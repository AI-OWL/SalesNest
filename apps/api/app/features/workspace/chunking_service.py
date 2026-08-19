"""Persist document chunks after Drive file text extraction."""

from typing import Dict, List, Optional
from uuid import UUID

from app.database import get_db_session
from app.enterprise.tenant import org_namespace
from app.models import WorkspaceDocumentChunk
from app.workspace.contracts import DocumentChunkV1
from app.workspace.ingestion.chunking import chunk_text


class WorkspaceChunkingService:
    def store_chunks(
        self,
        *,
        organization_id: UUID,
        connection_id: UUID,
        external_file_id: str,
        full_text: str,
        metadata: Optional[Dict] = None,
    ) -> int:
        chunks: List[DocumentChunkV1] = chunk_text(external_file_id, full_text)
        written = 0
        with get_db_session() as db:
            for ch in chunks:
                existing = (
                    db.query(WorkspaceDocumentChunk)
                    .filter(
                        WorkspaceDocumentChunk.organization_id == organization_id,
                        WorkspaceDocumentChunk.connection_id == connection_id,
                        WorkspaceDocumentChunk.external_file_id == external_file_id,
                        WorkspaceDocumentChunk.chunk_index == ch.chunk_index,
                    )
                    .first()
                )
                meta = dict(ch.metadata or {})
                if metadata:
                    meta.update(metadata)
                if existing:
                    if existing.content_hash != ch.content_hash:
                        existing.content_text = ch.content_text
                        existing.content_hash = ch.content_hash
                        existing.metadata_ = meta
                        existing.vector_namespace = org_namespace(organization_id)
                        written += 1
                else:
                    db.add(
                        WorkspaceDocumentChunk(
                            organization_id=organization_id,
                            connection_id=connection_id,
                            external_file_id=external_file_id,
                            chunk_index=ch.chunk_index,
                            content_text=ch.content_text,
                            content_hash=ch.content_hash,
                            vector_namespace=org_namespace(organization_id),
                            metadata_=meta,
                        )
                    )
                    written += 1
        return written
