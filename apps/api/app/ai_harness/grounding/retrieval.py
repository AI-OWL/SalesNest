"""Grounding enforcement — retrieval must precede factual generation (Part 3.2).

Fail closed: if retrieval returns no relevant grounding, decline the claim
rather than fall back to the model's general knowledge.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Optional, Sequence

from app.ai_harness.types import SourceCitation


class GroundingError(ValueError):
    """Raised when generation would invent ungrounded facts."""

    def __init__(self, message: str, *, code: str = "ungrounded") -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class GroundingDocument:
    source_id: str
    source_kind: str
    tenant_id: str
    text: str
    record_path: str = ""
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class RetrievalResult:
    documents: tuple[GroundingDocument, ...]
    query: str
    tenant_id: str

    @property
    def ok(self) -> bool:
        return len(self.documents) > 0

    def citations(self, *, excerpt_chars: int = 240) -> list[SourceCitation]:
        out: list[SourceCitation] = []
        for doc in self.documents:
            excerpt = (doc.text or "").strip()
            if len(excerpt) > excerpt_chars:
                excerpt = excerpt[: excerpt_chars - 1] + "…"
            out.append(
                SourceCitation(
                    source_id=doc.source_id,
                    source_kind=doc.source_kind,
                    excerpt=excerpt,
                    record_path=doc.record_path,
                    tenant_id=doc.tenant_id,
                )
            )
        return out


def scope_documents_to_tenant(
    documents: Sequence[GroundingDocument],
    tenant_id: str,
) -> list[GroundingDocument]:
    """Hard data-access filter — never rely on prompt instructions for tenancy."""
    tid = str(tenant_id)
    return [d for d in documents if str(d.tenant_id) == tid]


def retrieve_grounding(
    *,
    tenant_id: str,
    query: str,
    corpus: Sequence[GroundingDocument],
    min_overlap_tokens: int = 1,
) -> RetrievalResult:
    """
    Deterministic keyword retrieval over a tenant-scoped corpus.

    Production systems swap the body for vector search; the tenancy filter and
    fail-closed contract stay identical.
    """
    scoped = scope_documents_to_tenant(corpus, tenant_id)
    q_tokens = {t.lower() for t in (query or "").split() if len(t) > 2}
    if not q_tokens:
        # Empty query: return nothing rather than dumping the whole corpus into a prompt.
        return RetrievalResult(documents=(), query=query, tenant_id=str(tenant_id))

    scored: list[tuple[int, GroundingDocument]] = []
    for doc in scoped:
        body = (doc.text or "").lower()
        overlap = sum(1 for t in q_tokens if t in body)
        if overlap >= min_overlap_tokens:
            scored.append((overlap, doc))
    scored.sort(key=lambda x: x[0], reverse=True)
    return RetrievalResult(
        documents=tuple(d for _, d in scored),
        query=query,
        tenant_id=str(tenant_id),
    )


def require_grounding(result: RetrievalResult, *, claim_label: str = "claim") -> RetrievalResult:
    if not result.ok:
        raise GroundingError(
            f"no grounding documents for {claim_label!r}; refusing to generate",
            code="ungrounded",
        )
    return result


def attach_citations_to_paragraphs(
    paragraphs: Sequence[str],
    citations: Sequence[SourceCitation],
) -> list[dict[str, Any]]:
    """Attach a machine-readable citation trace to every generated paragraph."""
    cite_list = list(citations)
    out: list[dict[str, Any]] = []
    for i, para in enumerate(paragraphs):
        # Round-robin when multiple paragraphs share the same retrieval set
        assigned = [cite_list[i % len(cite_list)]] if cite_list else []
        out.append(
            {
                "text": para,
                "citations": [
                    {
                        "source_id": c.source_id,
                        "source_kind": c.source_kind,
                        "excerpt": c.excerpt,
                        "record_path": c.record_path,
                        "tenant_id": c.tenant_id,
                    }
                    for c in assigned
                ],
            }
        )
    return out


def citation_supports_claim(claim: str, citation: SourceCitation) -> bool:
    """Lightweight eval helper: does the citation excerpt share tokens with the claim?"""
    claim_tokens = {t.lower() for t in claim.split() if len(t) > 3}
    excerpt_tokens = {t.lower() for t in (citation.excerpt or "").split() if len(t) > 3}
    if not claim_tokens or not excerpt_tokens:
        return False
    return bool(claim_tokens & excerpt_tokens)
