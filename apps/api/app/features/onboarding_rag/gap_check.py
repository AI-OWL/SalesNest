"""
Company Information completeness gap check for onboarding (80% overall health threshold).

When an org's Company Information row exists, overall completeness uses ``recalculate_health_scores``.
Per-section ``missing_fields`` lists unfilled DNA fields (labels match the review UI).

Falls back to upload-tab presence when org/DNA is not available yet (pre complete-team).
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import TYPE_CHECKING, Any, Callable, Dict, List, Literal, Optional, Set, Tuple
from uuid import UUID

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

SectionStatus = Literal["complete", "incomplete"]
OverallStatus = Literal["complete", "gaps_found"]

# Keep in sync with ORG_READINESS_DNA_PCT_MIN in hatch_learning/routes.py
DNA_COMPLETENESS_THRESHOLD = 80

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

FieldChecker = Callable[[Any], bool]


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


def _team_onboarding_blocks(dna: Any) -> Dict[str, Any]:
    ins = getattr(dna, "ai_insights", None)
    if not isinstance(ins, dict):
        return {}
    blocks = ins.get("team_onboarding_blocks")
    return dict(blocks) if isinstance(blocks, dict) else {}


def _block_field(blocks: Dict[str, Any], block_key: str, field_key: str) -> str:
    block = blocks.get(block_key)
    if not isinstance(block, dict):
        return ""
    val = block.get(field_key)
    return str(val).strip() if val is not None else ""


def _icp_dict(dna: Any) -> Dict[str, Any]:
    icp = getattr(dna, "icp_profile", None)
    return dict(icp) if isinstance(icp, dict) else {}


def _list_nonempty(dna: Any, attr: str) -> bool:
    val = getattr(dna, attr, None)
    return isinstance(val, list) and len(val) > 0


def _text_nonempty(dna: Any, attr: str) -> bool:
    val = getattr(dna, attr, None)
    return bool(val and str(val).strip())


# Labels align with frontend teamDnaReviewFields.ts gapLabels.
SECTION_DNA_FIELD_CHECKS: Dict[str, List[Tuple[str, FieldChecker]]] = {
    "company": [
        (
            "Company name",
            lambda d: bool((getattr(d, "company_name", None) or "").strip())
            and str(d.company_name).strip().lower() != "company",
        ),
        ("Industry", lambda d: _text_nonempty(d, "industry")),
        (
            "Market niche",
            lambda d: bool(
                _block_field(_team_onboarding_blocks(d), "company_identity", "market_niche")
                or _block_field(
                    _team_onboarding_blocks(d), "company_identity", "market_niche_detail"
                )
            ),
        ),
    ],
    "product": [
        (
            "Core product or service",
            lambda d: _text_nonempty(d, "product_description")
            or _text_nonempty(d, "company_description"),
        ),
        (
            "Key features or differentiators",
            lambda d: _list_nonempty(d, "value_propositions")
            or len((getattr(d, "product_description", None) or "").strip()) > 80,
        ),
        ("Pricing & deal economics", lambda d: _text_nonempty(d, "pricing_context")),
    ],
    "icp": [
        (
            "Ideal customer profile",
            lambda d: bool(
                (_icp_dict(d).get("description") or getattr(d, "icp_description", "") or "").strip()
            ),
        ),
        ("Primary buyer persona", lambda d: bool((_icp_dict(d).get("buyer_role") or "").strip())),
        (
            "Customer pain points",
            lambda d: isinstance(_icp_dict(d).get("pain_points"), list)
            and len(_icp_dict(d).get("pain_points") or []) > 0,
        ),
    ],
    "objections": [
        ("Common objections", lambda d: _list_nonempty(d, "objections_profile")),
        ("Top competitors", lambda d: _list_nonempty(d, "competitors_profile")),
    ],
    "sales-process": [
        (
            "Sales motion",
            lambda d: _text_nonempty(d, "winning_patterns")
            or _text_nonempty(d, "sales_methodology"),
        ),
        (
            "Sales scripts and closing",
            lambda d: bool(
                _block_field(
                    _team_onboarding_blocks(d), "sales_process_block", "scripts_and_closing"
                )
                or _block_field(_team_onboarding_blocks(d), "sales_process_block", "sales_motion")
            )
            or _text_nonempty(d, "winning_patterns"),
        ),
    ],
    "team-culture": [
        (
            "Top performer profile",
            lambda d: bool(
                _block_field(
                    _team_onboarding_blocks(d),
                    "great_looks_block",
                    "top_performer_description",
                )
            )
            or ("top performer" in (getattr(d, "winning_patterns", None) or "").lower()),
        ),
        (
            "Core values",
            lambda d: bool(
                _block_field(_team_onboarding_blocks(d), "culture_block", "core_values")
                or _block_field(_team_onboarding_blocks(d), "culture_block", "day_one_pride")
            )
            or _list_nonempty(d, "value_propositions"),
        ),
    ],
    "anything-else": [],
}


def _resolve_organization_id(
    session_id: str, organization_id: Optional[str] = None
) -> Optional[str]:
    org_raw = str(organization_id or "").strip()
    if org_raw:
        return org_raw
    from . import store

    row = store.get_autofill_map(session_id)
    if not row:
        return None
    notify = row.get("gap_email_notify")
    if not isinstance(notify, dict):
        return None
    org = str(notify.get("organization_id") or "").strip()
    return org or None


def _load_company_dna(organization_id: str, db: Optional["Session"] = None) -> Any | None:
    """Load CompanyDna by organization_id (column: company_dna.organization_id)."""
    from app.core.database import get_db_session
    from app.models.company_dna import CompanyDna

    org_raw = str(organization_id or "").strip()
    if not org_raw:
        logger.info(
            "onboarding.gap_check_company_dna_miss reason=empty_organization_id org=%s",
            organization_id,
        )
        return None

    try:
        org_uuid = UUID(org_raw)
    except ValueError:
        logger.info(
            "onboarding.gap_check_company_dna_miss reason=invalid_organization_id org=%s",
            org_raw,
        )
        return None

    def _query(session: "Session") -> Any | None:
        try:
            row = session.query(CompanyDna).filter(CompanyDna.organization_id == org_uuid).first()
            if row is None:
                return None
            # Detach before the session commits/closes so attributes stay usable downstream.
            session.expunge(row)
            return row
        except Exception:
            logger.warning(
                "onboarding.gap_check_company_dna_miss reason=query_failed org=%s",
                org_raw,
                exc_info=True,
            )
            return None

    if db is not None:
        return _query(db)

    with get_db_session() as session:
        return _query(session)


def _missing_fields_for_section(dna: Any, section_id: str) -> List[str]:
    checks = SECTION_DNA_FIELD_CHECKS.get(section_id, [])
    missing: List[str] = []
    for label, is_filled in checks:
        try:
            if not is_filled(dna):
                missing.append(label)
        except Exception:
            missing.append(label)
    return missing


def _sections_from_dna(dna: Any) -> List[Dict[str, Any]]:
    """Per-section missing_fields always reflect actual DNA field checks (independent of overall %)."""
    sections: List[Dict[str, Any]] = []
    for section_id in REQUIRED_SECTIONS:
        missing_fields = _missing_fields_for_section(dna, section_id)
        status: SectionStatus = "complete" if not missing_fields else "incomplete"
        sections.append(
            {
                "section_id": section_id,
                "label": section_display_name(section_id),
                "status": status,
                "missing_fields": missing_fields,
            }
        )
    return sections


def _evaluate_from_dna(dna: Any) -> Tuple[List[Dict[str, Any]], OverallStatus, int]:
    from app.features.company_dna.service import recalculate_health_scores

    health = recalculate_health_scores(dna)
    dna_pct = int(round(float(health.get("overall", 0) or 0)))
    sections = _sections_from_dna(dna)
    # If every onboarding section has no missing_fields, treat the profile as complete.
    # This avoids contradictory states like:
    #   sections[*].status == "complete" for all tabs
    #   overall == "gaps_found"
    # which blocks onboarding despite no actionable gaps in the UI.
    has_section_gaps = any(s.get("status") != "complete" for s in sections)
    if not has_section_gaps:
        overall: OverallStatus = "complete"
        dna_pct = max(dna_pct, DNA_COMPLETENESS_THRESHOLD)
    else:
        overall = "complete" if dna_pct >= DNA_COMPLETENESS_THRESHOLD else "gaps_found"
    return sections, overall, dna_pct


def evaluate_section_gaps_from_uploads(uploaded_section_ids: Set[str]) -> List[Dict[str, Any]]:
    """Return per-section gap entries from upload presence (pre-org fallback)."""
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


def _evaluate_from_upload_presence(session_id: str) -> Dict[str, Any]:
    uploaded = get_uploaded_section_ids(session_id)
    sections = evaluate_section_gaps_from_uploads(uploaded)
    gap_ids = [s["section_id"] for s in sections if s["status"] == "incomplete"]
    complete_ids = [s["section_id"] for s in sections if s["status"] == "complete"]
    has_gaps = len(gap_ids) > 0
    return {
        "sections": sections,
        "overall": "gaps_found" if has_gaps else "complete",
        "complete_sections": complete_ids,
        "gap_sections": gap_ids,
        "uploaded": len(complete_ids),
        "missing": len(gap_ids),
        "dna_pct": None,
        "scoring_mode": "upload_presence",
    }


def _has_value(payload: Any) -> bool:
    if not isinstance(payload, dict):
        return False
    value = payload.get("value")
    if isinstance(value, list):
        return any(str(v).strip() for v in value)
    return value is not None and bool(str(value).strip())


def compute_field_health(fields: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Freshness + confidence over extracted fields. Never affects ``overall`` / ``dna_pct``."""
    if fields is None:
        return None
    from .freshness_check import freshness_input_from_autofill, summarize_field_health

    inputs = [
        freshness_input_from_autofill(key, payload)
        for key, payload in fields.items()
        if _has_value(payload)
    ]
    return summarize_field_health(inputs)


def evaluate_gap_report(
    session_id: str,
    job_id: Optional[str] = None,
    fields: Optional[Dict[str, Any]] = None,
    organization_id: Optional[str] = None,
    db: Optional["Session"] = None,
) -> Dict[str, Any]:
    """
    Gap report for an onboarding RAG session.

    Uses Company Information health (>= 80% overall) when org DNA exists; otherwise upload presence.
    ``fields`` (the AutofillMap) only feeds the non-blocking ``health`` block; completeness
    reads persisted CompanyDna.

    Pass ``db`` when evaluating inside an open transaction (e.g. complete_team) so the
    bootstrapped CompanyDna row is visible before commit.
    """
    try:
        health = compute_field_health(fields)
    except Exception:
        logger.warning("onboarding.field_health_failed session=%s", session_id, exc_info=True)
        health = None

    payload: Optional[Dict[str, Any]] = None
    org_id: Optional[str] = None

    try:
        org_id = _resolve_organization_id(session_id, organization_id)
        if org_id:
            dna = _load_company_dna(org_id, db=db)
            if dna is not None:
                try:
                    sections, overall, dna_pct = _evaluate_from_dna(dna)
                    gap_ids = [s["section_id"] for s in sections if s["status"] == "incomplete"]
                    complete_ids = [s["section_id"] for s in sections if s["status"] == "complete"]
                    payload = {
                        "sections": sections,
                        "overall": overall,
                        "complete_sections": complete_ids,
                        "gap_sections": gap_ids,
                        "uploaded": len(complete_ids),
                        "missing": len(gap_ids),
                        "dna_pct": dna_pct,
                        "scoring_mode": "dna_health",
                    }
                except Exception:
                    logger.warning(
                        "onboarding.gap_check_fallback reason=dna_scoring_failed session=%s org=%s",
                        session_id,
                        org_id,
                        exc_info=True,
                    )
            else:
                logger.info(
                    "onboarding.gap_check_fallback reason=company_dna_not_found session=%s org=%s "
                    "using_db_session=%s",
                    session_id,
                    org_id,
                    db is not None,
                )
        else:
            logger.info(
                "onboarding.gap_check_fallback reason=no_organization_id session=%s using_db_session=%s",
                session_id,
                db is not None,
            )
    except Exception:
        logger.warning(
            "onboarding.gap_check_fallback reason=dna_path_failed session=%s org=%s",
            session_id,
            org_id,
            exc_info=True,
        )

    if payload is None:
        payload = _evaluate_from_upload_presence(session_id)

    return {
        "session_id": session_id,
        "job_id": job_id,
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        **payload,
        "total": len(REQUIRED_SECTIONS),
        "health": health,
    }
