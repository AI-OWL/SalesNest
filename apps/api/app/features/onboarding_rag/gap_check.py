"""
Upload-section completeness / gap check (presence only).

Each of the 7 upload tabs passes when at least one document was ingested with that
section_id in document metadata. No RAG field extraction or confidence checks.

Consumers: resume upload badges (step 4), gap email (step 8b), review UI (step 9).
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional, Set

SectionStatus = Literal["complete", "incomplete"]
OverallStatus = Literal["complete", "gaps_found"]

# Tab IDs from frontend TEAM_DOCUMENT_UPLOAD_SECTIONS (teamDocumentUploadSections.ts).
REQUIRED_SECTIONS: tuple[str, ...] = (
    "company",
    "product",
    "icp",
    "objections",
    "sales-process",
    "team-culture",
    "anything-else",
)

SECTION_NAMES: Dict[str, str] = {
    "company": "Company Overview",
    "product": "Products & Services",
    "icp": "Ideal Customer Profile",
    "objections": "Objections & Responses",
    "sales-process": "Sales Process",
    "team-culture": "Team & Training",
    "anything-else": "Additional Information",
}


def section_display_name(section_id: str) -> str:
    return SECTION_NAMES.get(section_id, section_id.replace("-", " ").title())


def get_uploaded_section_ids(session_id: str) -> Set[str]:
    """Section IDs with at least one ingested document for this session."""
    from . import store

    uploaded: Set[str] = set()
    for doc in store.list_documents(session_id):
        sid = doc.get("section_id")
        if sid and str(sid).strip() in REQUIRED_SECTIONS:
            uploaded.add(str(sid).strip())
    return uploaded


def evaluate_section_gaps_from_uploads(uploaded_section_ids: Set[str]) -> List[Dict[str, Any]]:
    """Return per-section gap entries (no session metadata)."""
    sections: List[Dict[str, Any]] = []
    for section_id in REQUIRED_SECTIONS:
        has_upload = section_id in uploaded_section_ids
        sections.append(
            {
                "section_id": section_id,
                "label": section_display_name(section_id),
                "status": "complete" if has_upload else "incomplete",
                "missing_fields": [],
            }
        )
    return sections


def evaluate_gap_report(
    session_id: str,
    job_id: Optional[str] = None,
    fields: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Presence-based gap report for an onboarding RAG session.

    ``fields`` is ignored (kept for call-site compatibility with pipeline/store).
    """
    del fields  # presence-only; extraction map not used

    uploaded = get_uploaded_section_ids(session_id)
    sections = evaluate_section_gaps_from_uploads(uploaded)
    gap_ids = [s for s in REQUIRED_SECTIONS if s not in uploaded]
    complete_ids = [s for s in REQUIRED_SECTIONS if s in uploaded]
    has_gaps = len(gap_ids) > 0

    return {
        "session_id": session_id,
        "job_id": job_id,
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        "overall": "gaps_found" if has_gaps else "complete",
        "sections": sections,
        "complete_sections": complete_ids,
        "gap_sections": gap_ids,
        "total": len(REQUIRED_SECTIONS),
        "uploaded": len(complete_ids),
        "missing": len(gap_ids),
    }
