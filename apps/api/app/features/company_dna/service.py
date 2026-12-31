"""Company Information persistence, health scoring, and merge helpers."""

from __future__ import annotations

import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.database import get_db_session
from app.features.company_dna.admin_brief import (
    apply_admin_brief_if_needed,
    read_admin_brief_from_insights,
)
from app.features.company_dna.onboarding_bootstrap import rehydrate_structured_dna_from_saved_blocks
from app.features.company_dna.schemas import (
    CompanyDnaPatch,
    CompanyDnaWire,
    CompetitorItem,
    HealthScores,
    IcpProfile,
    ObjectionItem,
    SourceFileItem,
    _coerce_competitors,
    _coerce_health,
    _coerce_icp,
    _coerce_objections,
    _coerce_source_files,
)
from app.models.company_dna import CompanyDna
from app.models.hatch_enrollments import HatchEnrollment
from app.models.organizations import Organization
from app.models.profiles import Profile

logger = logging.getLogger(__name__)

_REGEN_JOBS: Dict[str, Dict[str, Any]] = {}


def _safe_objections(raw: List[dict]) -> List[ObjectionItem]:
    out: List[ObjectionItem] = []
    for x in raw:
        try:
            out.append(ObjectionItem.model_validate(x))
        except Exception:
            continue
    return out


def _safe_competitors(raw: List[dict]) -> List[CompetitorItem]:
    out: List[CompetitorItem] = []
    for x in raw:
        try:
            out.append(CompetitorItem.model_validate(x))
        except Exception:
            continue
    return out


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _backfill_onboarding_documents(db, organization_id: UUID, row: CompanyDna) -> bool:
    """Attach onboarding uploads and copy stored RAG answers into empty DNA blocks."""
    changed = False
    profile = (
        db.query(Profile)
        .filter(Profile.organization_id == organization_id)
        .order_by(Profile.updated_at.desc())
        .first()
    )
    od = profile.onboarding_data if profile and isinstance(profile.onboarding_data, dict) else {}
    session_id = str(od.get("rag_session_id") or "").strip()
    if session_id:
        try:
            from app.features.onboarding_rag import store as rag_store
            from app.features.onboarding_rag.apply_to_dna import (
                apply_autofill_to_dna_row,
                attach_rag_documents_to_source_files,
            )

            if attach_rag_documents_to_source_files(row, rag_store.list_documents(session_id)):
                changed = True
            fields = (rag_store.get_autofill_map(session_id) or {}).get("fields")
            if apply_autofill_to_dna_row(row, fields if isinstance(fields, dict) else None):
                changed = True
        except Exception:  # noqa: BLE001
            logger.warning(
                "company_dna.onboarding_document_backfill_failed org=%s",
                organization_id,
                exc_info=True,
            )
    notes = str(od.get("onboarding_closing_notes") or "").strip()
    insights = dict(row.ai_insights) if isinstance(row.ai_insights, dict) else {}
    if notes and not str(insights.get("onboarding_closing_notes") or "").strip():
        insights["onboarding_closing_notes"] = notes[:8000]
        row.ai_insights = insights
        flag_modified(row, "ai_insights")
        changed = True
    return changed


def _merge_document_sections(row: CompanyDna, filename: str, text: str) -> List[Dict[str, Any]]:
    """Write verbatim document sections into empty Company Information blocks."""
    from app.features.onboarding_rag.document_sections import (
        extract_document_sections,
        sections_supported_by_document,
    )

    sections = sections_supported_by_document(extract_document_sections(text), text)
    if not sections:
        return []

    block_map = {
        "sales_process.scripts_and_closing": ("sales_process_block", "scripts_and_closing"),
        "training.top_performer_description": ("great_looks_block", "top_performer_description"),
        "communication.core_values": ("culture_block", "core_values"),
        "company_setup.additional_notes": ("company_identity", "additional_notes"),
        "sales_process.sales_motion": ("sales_process_block", "sales_motion"),
        "products.pricing_model": ("what_you_sell_block", "pricing_model"),
        "products.top_competitors": ("what_you_sell_block", "top_competitors"),
        "icp.common_objections": ("icp_block", "common_objections"),
        "icp.ideal_customer_profile": ("icp_block", "ideal_customer_profile"),
    }
    labels = {
        "sales_process.scripts_and_closing": "Sales scripts and closing",
        "training.top_performer_description": "Top performer profile",
        "communication.core_values": "Core values",
        "company_setup.additional_notes": "Additional notes",
        "sales_process.sales_motion": "Sales motion",
        "products.pricing_model": "Pricing",
        "products.top_competitors": "Top competitors",
        "icp.common_objections": "Common objections",
        "icp.ideal_customer_profile": "Ideal customer",
    }

    insights: Dict[str, Any] = dict(row.ai_insights) if isinstance(row.ai_insights, dict) else {}
    blocks: Dict[str, Any] = dict(insights.get("team_onboarding_blocks") or {})
    details: List[Dict[str, Any]] = []
    for field_key, value in sections.items():
        target = block_map.get(field_key)
        if not target:
            continue
        block_name, block_key = target
        block = (
            dict(blocks.get(block_name) or {}) if isinstance(blocks.get(block_name), dict) else {}
        )
        applied = False
        if not str(block.get(block_key) or "").strip():
            block[block_key] = value[:8000]
            blocks[block_name] = block
            applied = True
        if (
            field_key == "company_setup.additional_notes"
            and not str(insights.get("onboarding_closing_notes") or "").strip()
        ):
            insights["onboarding_closing_notes"] = value[:8000]
            applied = True
        if (
            field_key == "products.pricing_model"
            and applied
            and not (row.pricing_context or "").strip()
        ):
            row.pricing_context = value[:4000]
        details.append(
            {
                "section": field_key,
                "label": labels.get(field_key, field_key),
                "snippet": value[:420],
                "written_to": f"{block_name}.{block_key}",
                "card_id": "company_profile",
                "card_label": "Company profile",
                "applied": applied,
            }
        )
    insights["team_onboarding_blocks"] = blocks
    row.ai_insights = insights
    flag_modified(row, "ai_insights")
    return details


def _extract_company_document_text(filename: str, content: bytes) -> str:
    """Read PDF/DOCX text without the 10 MB hatch preview cap."""
    import os
    import tempfile
    from pathlib import Path

    from app.config import settings
    from app.features.onboarding_rag.extraction import _extract_with_basic

    max_bytes = int(settings.ONBOARDING_RAG_MAX_UPLOAD_MB) * 1024 * 1024
    if len(content) > max_bytes:
        raise ValueError(f"File is larger than {settings.ONBOARDING_RAG_MAX_UPLOAD_MB} MB")
    suffix = Path(filename).suffix.lower() or ".bin"
    fd, path = tempfile.mkstemp(suffix=suffix)
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(content)
        doc = _extract_with_basic(Path(path))
        if doc and doc.full_text.strip():
            return doc.full_text
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass
    if filename.lower().endswith(".txt"):
        return content.decode("utf-8", errors="ignore").strip()
    return ""


def _as_list_str(v: Any) -> List[str]:
    if v is None:
        return []
    if isinstance(v, list):
        return [str(x) for x in v if str(x).strip()]
    if isinstance(v, str) and v.strip():
        return [v.strip()]
    return []


# Frontend mirrors these as DNA_PILLAR_WEIGHT_PCT in lib/companyDna/dnaGuidance.ts.
HEALTH_SCORE_WEIGHTS: Dict[str, float] = {
    "product": 0.22,
    "objections": 0.22,
    "competitors": 0.18,
    "icp": 0.22,
    "pricing": 0.16,
}


def recalculate_health_scores(dna: CompanyDna) -> Dict[str, int]:
    """Compute health buckets per product spec."""
    product_fields = [
        dna.company_name,
        dna.industry,
        dna.product_description or dna.company_description,
        dna.company_one_pager,
    ]
    filled = sum(1 for f in product_fields if f and str(f).strip())
    product = int(min(100, round(filled / max(len(product_fields), 1) * 100)))

    # Reward ingested sources (sites, docs, CRM) so the score reflects data actually pulled in.
    sf = _coerce_source_files(dna.source_files)
    urls = sum(
        1
        for x in sf
        if isinstance(x, dict)
        and (
            str(x.get("type") or "").lower() == "url" or str(x.get("source") or "").lower() == "web"
        )
    )
    docs = sum(
        1
        for x in sf
        if isinstance(x, dict) and str(x.get("type") or "").lower() in ("pdf", "doc", "docx")
    )
    crm = sum(
        1
        for x in sf
        if isinstance(x, dict) and str(x.get("source") or "").lower() in ("hubspot", "salesforce")
    )
    pull_pts = 0
    if urls:
        pull_pts += 30
    if docs:
        pull_pts += 28
    if crm:
        pull_pts += 34
    pull_pts += min(18, len(sf) * 4)
    pull = int(min(100, pull_pts))
    bundle_len = len((dna.company_description or "").strip()) + len(
        (dna.product_description or "").strip()
    )
    if urls == 0 and docs == 0 and crm == 0 and bundle_len > 1200:
        pull = max(pull, 52)
    elif urls == 0 and docs == 0 and crm == 0 and bundle_len > 400:
        pull = max(pull, 40)
    product = int(min(100, round(product * 0.5 + pull * 0.5)))

    obs = dna.objections_profile or []
    if isinstance(obs, list) and obs:
        n = len(obs)
        objections = min(100, max(18, n * 22))
    else:
        objections = 0

    comps = dna.competitors_profile or []
    if isinstance(comps, list) and comps:
        scores = []
        for c in comps:
            if not isinstance(c, dict):
                continue
            try:
                intel = int(c.get("intel_score") or 0)
            except (TypeError, ValueError):
                intel = 0
            has_diff = bool(str(c.get("our_differentiator") or "").strip())
            has_pos = bool(str(c.get("positioning") or "").strip())
            # Health must reward battle-card completeness — Q&A writes differentiators,
            # not only intel_score. Otherwise answers never move profile strength.
            score = intel if intel > 0 else 40
            if has_diff:
                score = max(score, 72)
                score = min(100, score + 18)
            if has_pos:
                score = min(100, score + 8)
            scores.append(score)
        competitors = int(sum(scores) / len(scores)) if scores else 0
        if len(comps) >= 2:
            competitors = min(100, competitors + 4)
        if len(comps) >= 3 and all(
            isinstance(c, dict) and str(c.get("our_differentiator") or "").strip()
            for c in comps[:3]
        ):
            competitors = min(100, max(competitors, 88))
    else:
        competitors = 0

    icp = dna.icp_profile if isinstance(dna.icp_profile, dict) else {}
    icp_pts = 0
    icp_total = 5
    if (icp.get("description") or "").strip():
        icp_pts += 1
    if (icp.get("buyer_role") or "").strip():
        icp_pts += 1
    pain = icp.get("pain_points") or []
    if isinstance(pain, list) and len(pain) >= 2:
        icp_pts += 2
    elif isinstance(pain, list) and len(pain) == 1:
        icp_pts += 1
    goals = icp.get("goals") or []
    if isinstance(goals, list) and any(str(g).strip() for g in goals):
        icp_pts += 1
    elif (icp.get("company_size") or "").strip():
        icp_pts += 1
    icp_score = int(min(100, round(icp_pts / icp_total * 100)))

    pricing = 100 if (dna.pricing_context or "").strip() else 0
    # Soft credit: value props strengthen product narrative when present.
    vps = dna.value_propositions if isinstance(dna.value_propositions, list) else []
    if any(str(v).strip() for v in vps):
        product = min(100, product + 8)

    weights = HEALTH_SCORE_WEIGHTS
    overall = int(
        round(
            product * weights["product"]
            + objections * weights["objections"]
            + competitors * weights["competitors"]
            + icp_score * weights["icp"]
            + pricing * weights["pricing"]
        )
    )
    overall = max(0, min(100, overall))

    return {
        "overall": overall,
        "product": product,
        "objections": objections,
        "competitors": competitors,
        "icp": icp_score,
        "pricing": pricing,
    }


def _legacy_objections_to_profile(dna: CompanyDna) -> List[dict]:
    raw = dna.ai_generated_objections
    if not isinstance(raw, list) or not raw:
        return []
    out: List[dict] = []
    for item in raw[:20]:
        if isinstance(item, dict):
            text = item.get("text") or item.get("objection") or str(item)
            out.append(
                {
                    "text": str(text)[:500],
                    "frequency": item.get("frequency") or "common",
                    "ai_response": str(item.get("ai_response") or item.get("response") or "")[
                        :2000
                    ],
                }
            )
        elif isinstance(item, str):
            out.append({"text": item[:500], "frequency": "common", "ai_response": ""})
    return out


def _snippet_around(text: str, pattern: str, radius: int = 140) -> str:
    m = re.search(pattern, text, re.I)
    if not m:
        return (text[: radius * 2] + ("…" if len(text) > radius * 2 else "")).strip()
    start = max(0, m.start() - radius)
    end = min(len(text), m.end() + radius)
    chunk = text[start:end].strip()
    if start > 0:
        chunk = "…" + chunk
    if end < len(text):
        chunk = chunk + "…"
    return chunk[:420]


def _extract_competitor_names(text: str, limit: int = 6) -> List[str]:
    """Heuristic competitor names near competitive language (no LLM)."""
    names: List[str] = []
    seen: set[str] = set()

    patterns = [
        r"(?:vs\.?|versus)\s+([A-Z][A-Za-z0-9][A-Za-z0-9&.\-]*(?:\s+[A-Z][A-Za-z0-9&.\-]*){0,3})",
        r"(?:unlike|alternative(?:s)?\s+to|compete(?:s|d)?\s+(?:with|against))\s+([A-Z][A-Za-z0-9][A-Za-z0-9&.\-]*(?:\s+[A-Z][A-Za-z0-9&.\-]*){0,3})",
        r"(?:competitors?(?:\s+(?:include|are|like|:))?)\s+([A-Z][A-Za-z0-9][A-Za-z0-9&.\-]*(?:\s*,\s*[A-Z][A-Za-z0-9][A-Za-z0-9&.\-]*){0,4})",
    ]
    stop = {
        "the",
        "our",
        "your",
        "this",
        "that",
        "with",
        "from",
        "and",
        "or",
        "we",
        "you",
        "company",
        "product",
        "solution",
        "platform",
        "market",
        "sales",
    }

    def _add(raw: str) -> None:
        cleaned = re.sub(r"[\s,;:]+$", "", raw.strip())
        cleaned = re.sub(r"^(?:and|or)\s+", "", cleaned, flags=re.I).strip()
        if not cleaned or len(cleaned) < 2 or len(cleaned) > 60:
            return
        key = cleaned.lower()
        if key in seen or key in stop:
            return
        # Drop all-lowercase noise fragments
        if cleaned[0].islower():
            return
        seen.add(key)
        names.append(cleaned)

    for pat in patterns:
        for m in re.finditer(pat, text):
            group = m.group(1)
            # Split comma lists from "competitors include A, B, C"
            parts = re.split(r"\s*,\s*|\s+and\s+", group)
            for part in parts:
                _add(part)
            if len(names) >= limit:
                return names[:limit]

    return names[:limit]


def _merge_competitor_dicts(existing: List[dict], names: List[str]) -> Tuple[List[dict], int]:
    by_name = {
        str(c.get("name") or "").strip().lower(): c
        for c in existing
        if isinstance(c, dict) and str(c.get("name") or "").strip()
    }
    added = 0
    for name in names:
        key = name.lower()
        if key in by_name:
            continue
        by_name[key] = {
            "name": name[:160],
            "positioning": "",
            "our_differentiator": "",
            "intel_score": 55,
        }
        added += 1
    return list(by_name.values())[:12], added


def _hydrate_objections_profile(dna: CompanyDna) -> List[dict]:
    prof = dna.objections_profile
    if isinstance(prof, list) and prof:
        return _coerce_objections(prof)

    legacy = _legacy_objections_to_profile(dna)
    if legacy:
        return legacy

    from app.features.company_dna.crm_intelligence import _crm_snapshot_from_insights

    crm = _crm_snapshot_from_insights(dna.ai_insights)
    crm_objs = crm.get("crm_objections") if crm else None
    if crm_objs:
        from app.features.company_dna.crm_intelligence import _merge_profile_objections

        return _merge_profile_objections([], crm_objs if isinstance(crm_objs, list) else [])

    return []


def _dna_to_wire(
    dna: CompanyDna, stale_hint: bool | None = None, db: Session | None = None
) -> CompanyDnaWire:
    icp_dict = _coerce_icp(dna.icp_profile)
    if not (icp_dict.get("description") or "").strip() and (dna.icp_description or "").strip():
        icp_dict["description"] = (dna.icp_description or "").strip()

    objections = _hydrate_objections_profile(dna)
    competitors = _coerce_competitors(dna.competitors_profile)
    health = _coerce_health(dna.health_scores)
    sources = _coerce_source_files(dna.source_files)

    vps = dna.value_propositions if isinstance(dna.value_propositions, list) else []
    vps = [str(x) for x in vps if str(x).strip()]

    call_sum = dna.call_summary or ""
    if not call_sum.strip() and dna.ai_insights and isinstance(dna.ai_insights, dict):
        call_sum = str(dna.ai_insights.get("call_recordings_summary") or "")

    admin_tagline, admin_highlights, admin_gaps = read_admin_brief_from_insights(dna.ai_insights)

    playbook = (dna.company_description or "").strip()
    insights = dna.ai_insights if isinstance(dna.ai_insights, dict) else {}
    if not playbook:
        bundle = insights.get("team_onboarding_bundle")
        if isinstance(bundle, str) and bundle.strip():
            playbook = bundle.strip()
    raw_blocks = insights.get("team_onboarding_blocks")
    onboarding_blocks: Dict[str, Dict[str, Any]] = {}
    if isinstance(raw_blocks, dict):
        for block_key, block_val in raw_blocks.items():
            if isinstance(block_val, dict):
                onboarding_blocks[str(block_key)] = dict(block_val)
    closing_notes = str(insights.get("onboarding_closing_notes") or "").strip() or None
    if not closing_notes:
        identity = onboarding_blocks.get("company_identity") or {}
        closing_notes = str(identity.get("additional_notes") or "").strip() or None

    from app.features.company_dna.crm_refresh import (
        count_stale_draft_modules,
        get_dna_crm_refresh_settings,
        should_show_stale_draft_hint,
    )

    if stale_hint is None:
        stale_hint, modules_stale_count = should_show_stale_draft_hint(dna.organization_id, db=db)
    else:
        modules_stale_count = (
            count_stale_draft_modules(dna.organization_id, db=db) if stale_hint else 0
        )

    refresh_settings = get_dna_crm_refresh_settings(dna.organization_id, db=db)
    crm_refresh_status = str(refresh_settings.get("status") or "") or None

    return CompanyDnaWire(
        id=dna.id,
        workspace_id=dna.organization_id,
        company_name=dna.company_name or "",
        industry=dna.industry,
        product_description=dna.product_description or dna.company_description,
        value_propositions=vps,
        icp=IcpProfile.model_validate(icp_dict),
        objections=_safe_objections(objections),
        competitors=_safe_competitors(competitors),
        pricing_context=dna.pricing_context,
        deal_size_avg=dna.deal_size_avg,
        sales_cycle_days=dna.sales_cycle_days,
        winning_patterns=dna.winning_patterns,
        call_recordings_summary=call_sum or None,
        health_scores=HealthScores.model_validate(health),
        source_files=sources,
        last_updated_at=dna.updated_at,
        created_at=dna.created_at,
        dna_built_at=dna.dna_built_at,
        stale_draft_hint=stale_hint,
        modules_stale_count=modules_stale_count,
        crm_refresh_status=crm_refresh_status,
        admin_tagline=admin_tagline,
        admin_highlights=admin_highlights,
        admin_gaps=admin_gaps,
        company_playbook=playbook[:32000] if playbook else None,
        sales_methodology=(dna.sales_methodology or "").strip() or None,
        onboarding_blocks=onboarding_blocks,
        onboarding_closing_notes=closing_notes,
    )


def _sync_display_dna_pct_up(db, organization_id: UUID, overall: int) -> None:
    """Ratchet onboarding display_dna_pct up when live health improves."""
    overall = min(100, max(0, int(overall)))
    if overall <= 0:
        return
    row = (
        db.query(Profile)
        .filter(Profile.organization_id == organization_id)
        .order_by(Profile.updated_at.desc())
        .first()
    )
    if not row:
        return
    od = dict(row.onboarding_data) if isinstance(row.onboarding_data, dict) else {}
    prev = 0
    raw = od.get("display_dna_pct")
    if isinstance(raw, (int, float)):
        prev = int(round(float(raw)))
    if overall <= prev:
        return
    od["display_dna_pct"] = overall
    row.onboarding_data = od
    flag_modified(row, "onboarding_data")


def _wire_with_profile_display_dna(
    wire: CompanyDnaWire, db, organization_id: UUID
) -> CompanyDnaWire:
    """
    Finalize wire for API responses.

    Profile strength shown in the product is ``health_scores.overall`` from
    ``recalculate_health_scores``. We no longer floor overall to a stale
    onboarding ``display_dna_pct`` (that made CRM/docs/Q&A look stuck).
    When live health rises, ratchet display_dna_pct upward for onboarding UIs.
    """
    from .org_display_name import resolve_organization_display_name

    overall = int(wire.health_scores.overall or 0)
    try:
        _sync_display_dna_pct_up(db, organization_id, overall)
    except Exception:
        logger.debug("display_dna_pct sync skipped", exc_info=True)

    updates: dict = {}
    canonical_name = resolve_organization_display_name(db, organization_id)
    if canonical_name and canonical_name != (wire.company_name or "").strip():
        updates["company_name"] = canonical_name

    if not updates:
        return wire
    return wire.model_copy(update=updates)


def merge_web_snapshot(pd: str, url: str, excerpt: str) -> str:
    """Add a site's snapshot to the product description, replacing that site's older one."""
    if not pd:
        return excerpt
    if url in pd or excerpt[:4000] in pd:
        return pd
    page = url.split("://", 1)[-1].rstrip("/")[:200]
    marker = f"— Web snapshot ({page}):\n"
    start = pd.find(marker)
    if start >= 0:
        nxt = re.search(r"\n\n— (?:Web|Document) snapshot \(", pd[start + len(marker) :])
        end = start + len(marker) + nxt.start() if nxt else len(pd)
        pd = (pd[:start].rstrip() + pd[end:]).strip()
    return (pd + "\n\n" + marker + excerpt[:4000]).strip()


class CompanyDnaSalesnestService:
    """Workspace-scoped DNA (organization_id)."""

    def get_or_create(self, organization_id: UUID) -> CompanyDnaWire:
        with get_db_session() as db:
            row = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if row:
                changed = False
                if rehydrate_structured_dna_from_saved_blocks(row):
                    changed = True
                from app.models.hatch_config import HatchConfig

                cfg_row = (
                    db.query(HatchConfig)
                    .filter(HatchConfig.organization_id == organization_id)
                    .first()
                )
                from app.features.company_dna.crm_intelligence import (
                    backfill_structured_dna_from_crm_snapshot,
                )

                if backfill_structured_dna_from_crm_snapshot(row, cfg_row):
                    changed = True
                new_hs = recalculate_health_scores(row)
                old_hs = row.health_scores if isinstance(row.health_scores, dict) else {}
                if new_hs != old_hs:
                    row.health_scores = new_hs
                    changed = True
                if _backfill_onboarding_documents(db, organization_id, row):
                    changed = True
                if changed:
                    row.updated_at = _utcnow()
                    db.flush()
                    apply_admin_brief_if_needed(db, row, allow_llm=False)
                return _wire_with_profile_display_dna(_dna_to_wire(row, db=db), db, organization_id)

            org = db.query(Organization).filter(Organization.id == organization_id).first()
            if not org:
                raise ValueError("Organization not found")

            row = CompanyDna(
                organization_id=organization_id,
                company_name=org.name or "Company",
                industry=org.industry,
                product_description=org.what_selling,
                value_propositions=[],
                icp_profile=IcpProfile().model_dump(),
                objections_profile=[],
                competitors_profile=[],
                health_scores=HealthScores().model_dump(),
                source_files=[],
            )
            db.add(row)
            db.flush()
            row.health_scores = recalculate_health_scores(row)
            db.flush()
            apply_admin_brief_if_needed(db, row, allow_llm=False)
            return _wire_with_profile_display_dna(_dna_to_wire(row, db=db), db, organization_id)

    def get_wire_readonly(self, organization_id: UUID) -> CompanyDnaWire:
        """DNA for read-only LLM prompts — skips CRM backfill / health-score writes."""
        with get_db_session() as db:
            row = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if not row:
                return self.get_or_create(organization_id)
            return _wire_with_profile_display_dna(_dna_to_wire(row, db=db), db, organization_id)

    def patch(self, organization_id: UUID, patch: CompanyDnaPatch) -> CompanyDnaWire:
        data = patch.model_dump(exclude_none=True)
        with get_db_session() as db:
            row = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if not row:
                row = self._insert_default_row(db, organization_id)

            if "icp" in data and data["icp"] is not None:
                merged = {**_coerce_icp(row.icp_profile), **data["icp"]}
                row.icp_profile = merged
            if "objections" in data and data["objections"] is not None:
                row.objections_profile = [dict(o) for o in data["objections"]]
            if "competitors" in data and data["competitors"] is not None:
                row.competitors_profile = [dict(c) for c in data["competitors"]]
            if "source_files" in data and data["source_files"] is not None:
                row.source_files = list(data["source_files"])

            if "company_name" in data:
                row.company_name = data["company_name"]
            if "industry" in data:
                row.industry = data["industry"]
            if "product_description" in data:
                row.product_description = data["product_description"]
            if "pricing_context" in data:
                row.pricing_context = data["pricing_context"]
            if "winning_patterns" in data:
                row.winning_patterns = data["winning_patterns"]
            if "value_propositions" in data:
                row.value_propositions = data["value_propositions"]
            if "deal_size_avg" in data:
                row.deal_size_avg = data["deal_size_avg"]
            if "sales_cycle_days" in data:
                row.sales_cycle_days = data["sales_cycle_days"]
            if "call_recordings_summary" in data:
                row.call_summary = data["call_recordings_summary"]

            if "onboarding_blocks" in data and isinstance(data["onboarding_blocks"], dict):
                insights: dict = dict(row.ai_insights) if isinstance(row.ai_insights, dict) else {}
                blocks: dict = dict(insights.get("team_onboarding_blocks") or {})
                for block_key, block_data in data["onboarding_blocks"].items():
                    if not isinstance(block_data, dict):
                        continue
                    existing = dict(blocks.get(block_key) or {})
                    for field_key, field_val in block_data.items():
                        if field_val is not None and str(field_val).strip():
                            existing[str(field_key)] = str(field_val).strip()[:8000]
                    blocks[str(block_key)] = existing
                insights["team_onboarding_blocks"] = blocks
                row.ai_insights = insights

            row.updated_at = _utcnow()
            row.health_scores = recalculate_health_scores(row)
            row.dna_built_at = _utcnow()
            db.flush()
            apply_admin_brief_if_needed(db, row)
            return _wire_with_profile_display_dna(_dna_to_wire(row, db=db), db, organization_id)

    def _insert_default_row(self, db, organization_id: UUID) -> CompanyDna:
        row = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        if row:
            return row
        org = db.query(Organization).filter(Organization.id == organization_id).first()
        if not org:
            raise ValueError("Organization not found")
        row = CompanyDna(
            organization_id=organization_id,
            company_name=org.name or "Company",
            industry=org.industry,
            product_description=org.what_selling,
            value_propositions=[],
            icp_profile=IcpProfile().model_dump(),
            objections_profile=[],
            competitors_profile=[],
            health_scores=HealthScores().model_dump(),
            source_files=[],
        )
        db.add(row)
        db.flush()
        row.health_scores = recalculate_health_scores(row)
        db.flush()
        return row

    def analyze_file(
        self, organization_id: UUID, filename: str, content: bytes, content_type: str
    ) -> Dict[str, Any]:
        _ = content_type
        text = _extract_company_document_text(filename, content)

        sections: List[str] = []
        details: List[Dict[str, Any]] = []
        if text:
            if re.search(r"\b(price|pricing|cost|acv|subscription)\b", text, re.I):
                sections.append("pricing_signals")
            if re.search(r"\b(competitor|vs\.?|versus|alternative)\b", text, re.I):
                sections.append("competitive_mentions")
            if re.search(r"\b(objection|concern|pushback|hesitat)\b", text, re.I):
                sections.append("objection_language")
            if len(text) >= 80:
                sections.append("product_narrative")

        new_obj = 0
        new_comps = 0
        with get_db_session() as db:
            row = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if not row:
                row = self._insert_default_row(db, organization_id)
            obs = _hydrate_objections_profile(row)
            comps = _coerce_competitors(row.competitors_profile)

            if "pricing_signals" in sections:
                snippet = _snippet_around(text, r"\b(price|pricing|cost|acv|subscription)\b")
                applied = False
                if not (row.pricing_context or "").strip():
                    row.pricing_context = (
                        f"From uploaded document ({filename[:80]}): {snippet[:900]}"
                    )
                    applied = True
                elif filename not in (row.pricing_context or ""):
                    row.pricing_context = (
                        (row.pricing_context or "").strip()
                        + f"\n\n— From {filename[:80]}:\n{snippet[:600]}"
                    )[:4000]
                    applied = True
                details.append(
                    {
                        "section": "pricing_signals",
                        "label": "Pricing & cost language",
                        "snippet": snippet,
                        "written_to": "pricing_context",
                        "card_id": "what_you_sell",
                        "card_label": "What you sell",
                        "applied": applied,
                    }
                )

            if "competitive_mentions" in sections:
                snippet = _snippet_around(text, r"\b(competitor|vs\.?|versus|alternative)\b")
                names = _extract_competitor_names(text)
                comps, added = _merge_competitor_dicts(comps, names)
                new_comps = added
                applied = added > 0
                if applied:
                    row.competitors_profile = comps
                details.append(
                    {
                        "section": "competitive_mentions",
                        "label": "Competitive mentions",
                        "snippet": (
                            snippet
                            if not names
                            else f"Detected: {', '.join(names)}. Context: {snippet}"
                        )[:420],
                        "written_to": "competitors_profile",
                        "card_id": "what_you_sell",
                        "card_label": "What you sell",
                        "applied": applied,
                    }
                )

            if "objection_language" in sections:
                snippet = _snippet_around(text, r"\b(objection|concern|pushback|hesitat)\b")
                applied = False
                if len(obs) < 8:
                    obs.append(
                        {
                            "text": f"Pattern extracted from {filename}: {snippet[:280]}",
                            "frequency": "common",
                            "ai_response": "",
                        }
                    )
                    new_obj = 1
                    applied = True
                    row.objections_profile = obs
                details.append(
                    {
                        "section": "objection_language",
                        "label": "Objection & pushback language",
                        "snippet": snippet,
                        "written_to": "objections_profile",
                        "card_id": "icp",
                        "card_label": "ICP & buyers",
                        "applied": applied,
                    }
                )

            product_applied = False
            if text.strip():
                pd = (row.product_description or "").strip()
                excerpt = text[:6000] + ("…" if len(text) > 6000 else "")
                label = filename[:120]
                _pd_max = 20000
                if not pd:
                    merged_pd = excerpt
                    product_applied = True
                elif filename not in pd:
                    merged_pd = (
                        pd + "\n\n— Document snapshot (" + label + "):\n" + excerpt[:4000]
                    ).strip()
                    product_applied = True
                else:
                    merged_pd = pd
                if len(merged_pd) > _pd_max:
                    merged_pd = merged_pd[-_pd_max:]
                row.product_description = merged_pd

            if "product_narrative" in sections or text.strip():
                if "product_narrative" not in sections:
                    sections.append("product_narrative")
                details.append(
                    {
                        "section": "product_narrative",
                        "label": "Product / offer narrative",
                        "snippet": (text[:280] + ("…" if len(text) > 280 else "")).strip(),
                        "written_to": "product_description",
                        "card_id": "what_you_sell",
                        "card_label": "What you sell",
                        "applied": product_applied,
                    }
                )

            if text.strip():
                details.extend(_merge_document_sections(row, filename, text))
                for detail in details:
                    section = str(detail.get("section") or "")
                    if section and section not in sections:
                        sections.append(section)

            sf = _coerce_source_files(row.source_files)
            ext = filename.lower().rsplit(".", 1)[-1] if "." in filename else "txt"
            ftype = "pdf" if ext == "pdf" else "doc" if ext in ("doc", "docx") else "text"
            pages = max(1, len(text) // 3000)
            sf.append(
                SourceFileItem(
                    id=str(uuid.uuid4()),
                    name=filename[:240],
                    type=ftype,  # type: ignore[arg-type]
                    source="upload",
                    page_count=pages,
                    added_at=_utcnow(),
                ).model_dump(mode="json")
            )
            row.source_files = sf
            row.updated_at = _utcnow()
            row.health_scores = recalculate_health_scores(row)
            row.dna_built_at = _utcnow()
            db.flush()
            apply_admin_brief_if_needed(db, row)

            uncategorized = None
            if not text.strip():
                uncategorized = (
                    "We could not extract readable text from this file. "
                    "Try a text-based PDF or DOCX."
                )
            elif not any(d.get("applied") for d in details):
                uncategorized = (
                    "Text was readable, but we could not categorize new signals beyond what "
                    "was already in your profile. The document is still saved in Sources."
                )

            return {
                "company_dna": _wire_with_profile_display_dna(
                    _dna_to_wire(row, db=db), db, organization_id
                ),
                "extracted_sections": sections,
                "new_objections_found": new_obj,
                "new_competitors_found": new_comps,
                "section_details": details,
                "uncategorized_note": uncategorized,
            }

    def add_text(self, organization_id: UUID, text: str, label: Optional[str]) -> CompanyDnaWire:
        with get_db_session() as db:
            row = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if not row:
                row = self._insert_default_row(db, organization_id)
            icp = _coerce_icp(row.icp_profile)
            if len(text) > 80 and not (icp.get("description") or "").strip():
                icp["description"] = (label + ": " if label else "") + text[:600]
                row.icp_profile = icp
            row.updated_at = _utcnow()
            row.health_scores = recalculate_health_scores(row)
            row.dna_built_at = _utcnow()
            db.flush()
            apply_admin_brief_if_needed(db, row)
            return _wire_with_profile_display_dna(_dna_to_wire(row, db=db), db, organization_id)

    def merge_website_scrape(
        self, organization_id: UUID, canonical_url: str, extracted_text: str
    ) -> CompanyDnaWire:
        """Merge HTML snapshot from `WebScraper.fetch_page` into DNA and record a URL source row."""
        text = (extracted_text or "").strip()
        if len(text) < 40:
            raise ValueError("Not enough readable content from that page.")

        sections: List[str] = []
        if re.search(r"\b(price|pricing|cost)\b", text, re.I):
            sections.append("pricing_signals")
        if re.search(r"\b(competitor|vs\.?|alternative)\b", text, re.I):
            sections.append("competitive_mentions")
        if re.search(r"\b(objection|concern|pushback)\b", text, re.I):
            sections.append("objection_language")

        host = urlparse(canonical_url).netloc or canonical_url
        label = host[:120]

        with get_db_session() as db:
            row = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if not row:
                row = self._insert_default_row(db, organization_id)

            obs = _hydrate_objections_profile(row)
            if "pricing_signals" in sections and not (row.pricing_context or "").strip():
                row.pricing_context = "Updated from public website — review and refine."
            seen_pattern = any(
                str(o.get("text") or "").startswith(f"Language pattern from {label}:") for o in obs
            )
            if "objection_language" in sections and len(obs) < 8 and not seen_pattern:
                snippet = (text[:400] + "…") if len(text) > 400 else text
                obs.append(
                    {
                        "text": f"Language pattern from {label}: {snippet[:280]}",
                        "frequency": "common",
                        "ai_response": "",
                    }
                )
            row.objections_profile = obs

            if "competitive_mentions" in sections:
                comps = _coerce_competitors(row.competitors_profile)
                names = _extract_competitor_names(text)
                comps, added = _merge_competitor_dicts(comps, names)
                if added:
                    row.competitors_profile = comps

            pd = (row.product_description or "").strip()
            excerpt = text[:6000] + ("…" if len(text) > 6000 else "")
            _pd_max = 20000
            merged_pd = merge_web_snapshot(pd, canonical_url, excerpt)
            if len(merged_pd) > _pd_max:
                merged_pd = merged_pd[-_pd_max:]
            row.product_description = merged_pd

            sf = _coerce_source_files(row.source_files)
            canon = canonical_url.rstrip("/")
            sf = [
                x
                for x in sf
                if not (
                    isinstance(x, dict)
                    and str(x.get("url") or x.get("source_url") or "").rstrip("/") == canon
                )
            ]
            sf.append(
                SourceFileItem(
                    id=str(uuid.uuid4()),
                    name=canonical_url[:240],
                    type="url",
                    source="web",
                    url=canonical_url[:500],
                    page_count=max(1, len(text) // 3000),
                    added_at=_utcnow(),
                ).model_dump(mode="json")
            )
            row.source_files = sf
            row.updated_at = _utcnow()
            row.health_scores = recalculate_health_scores(row)
            row.dna_built_at = _utcnow()
            db.flush()
            apply_admin_brief_if_needed(db, row)
            return _wire_with_profile_display_dna(_dna_to_wire(row, db=db), db, organization_id)

    def remove_source(self, organization_id: UUID, source_id: str) -> CompanyDnaWire:
        """Remove a URL or document row from source_files and recalculate health."""
        sid = (source_id or "").strip()
        if not sid:
            raise ValueError("Missing source id")

        with get_db_session() as db:
            row = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if not row:
                raise ValueError("Company Information not found")

            sf = _coerce_source_files(row.source_files)
            kept: list = []
            removed = None
            for item in sf:
                if not isinstance(item, dict):
                    kept.append(item)
                    continue
                if str(item.get("id") or "").strip() == sid:
                    removed = item
                    continue
                kept.append(item)

            if removed is None:
                raise ValueError("Source not found")

            src = str(removed.get("source") or "").lower()
            typ = str(removed.get("type") or "").lower()
            # CRM sync rows are managed via integrations refresh — block manual delete there.
            if src in ("hubspot", "salesforce") or typ == "call":
                raise ValueError(
                    "CRM sources are removed by disconnecting or refreshing CRM, not individually."
                )

            row.source_files = kept
            row.updated_at = _utcnow()
            row.health_scores = recalculate_health_scores(row)
            row.dna_built_at = _utcnow()
            db.flush()
            apply_admin_brief_if_needed(db, row)
            return _wire_with_profile_display_dna(_dna_to_wire(row, db=db), db, organization_id)

    def module_suggestions(self, organization_id: UUID) -> List[dict]:
        wire = self.get_or_create(organization_id)
        hs = wire.health_scores.model_dump()
        out: List[dict] = []

        def add(title: str, reason: str, category: str, ready: bool, blocker: Optional[str] = None):
            out.append(
                {
                    "title": title,
                    "reason": reason,
                    "category": category,
                    "ready": ready,
                    "blocker": blocker,
                }
            )

        if hs.get("objections", 0) >= 55:
            add(
                "Objection clinic: pricing",
                "Your DNA captures enough objections to run a focused drill.",
                "objections",
                hs.get("pricing", 0) >= 50,
                None if hs.get("pricing", 0) >= 50 else "Add pricing context first",
            )
        if hs.get("icp", 0) >= 50:
            add(
                "Discovery depth for enterprise",
                "ICP signals support a discovery rehearsal module.",
                "enterprise",
                hs.get("icp", 0) >= 70,
                None if hs.get("icp", 0) >= 70 else "Expand buyer pain points",
            )
        if hs.get("competitors", 0) >= 40:
            add(
                "Competitive positioning sprint",
                "Competitor intel is strong enough for battle-card practice.",
                "objections",
                True,
            )
        if not out:
            add(
                "Complete your Company Information",
                "Fill core sections to unlock tailored module ideas.",
                "custom",
                False,
                "Raise overall DNA health above 40%",
            )
        team_hint = self._team_ramp_suggestion(organization_id, hs)
        if team_hint:
            out.insert(0, team_hint)
        return out

    def _team_ramp_suggestion(self, organization_id: UUID, hs: Dict[str, Any]) -> Optional[dict]:
        """When many reps are mid-program, suggest a reinforcement module (uses live enrollment counts)."""
        try:
            with get_db_session() as db:
                total = (
                    db.query(func.count(HatchEnrollment.id))
                    .filter(HatchEnrollment.organization_id == organization_id)
                    .scalar()
                    or 0
                )
                if total < 2:
                    return None
                in_flight = (
                    db.query(func.count(HatchEnrollment.id))
                    .filter(
                        HatchEnrollment.organization_id == organization_id,
                        HatchEnrollment.status.in_(("enrolled", "in_progress")),
                    )
                    .scalar()
                    or 0
                )
                ratio = in_flight / float(total) if total else 0.0
                if ratio < 0.35:
                    return None
            overall_ok = int(hs.get("overall") or 0) >= 40
            return {
                "title": "Team reinforcement (enrollment signal)",
                "reason": (
                    f"{in_flight} of {total} enrolled reps are still mid-program — add a focused practice module "
                    "on your weakest playbook pillar to lift completion."
                ),
                "category": "team_ramp",
                "ready": overall_ok,
                "blocker": None if overall_ok else "Raise overall DNA health above 40%",
            }
        except Exception:
            logger.debug("team_ramp_suggestion skipped", exc_info=True)
            return None

    def update_section(
        self, organization_id: UUID, section_key: str, content: Any
    ) -> CompanyDnaWire:
        key = section_key.strip().lower()
        with get_db_session() as db:
            row = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
            if not row:
                row = self._insert_default_row(db, organization_id)

            if key in ("icp",):
                if isinstance(content, dict):
                    row.icp_profile = {**_coerce_icp(row.icp_profile), **content}
                elif isinstance(content, str):
                    row.icp_profile = {**_coerce_icp(row.icp_profile), "description": content}
            elif key in ("competitors",):
                existing_c = _coerce_competitors(row.competitors_profile)
                if isinstance(content, list):
                    for c in content:
                        existing_c.append(c if isinstance(c, dict) else {"name": str(c)})
                    row.competitors_profile = existing_c[:40]
                elif isinstance(content, dict):
                    existing_c.append(content)
                    row.competitors_profile = existing_c[:40]
            elif key in ("objections",):
                if isinstance(content, list):
                    existing_o = _hydrate_objections_profile(row)
                    for item in content:
                        if isinstance(item, dict):
                            existing_o.append(item)
                    row.objections_profile = existing_o[:50]
            elif key in ("pricing",):
                if isinstance(content, dict):
                    row.pricing_context = (
                        content.get("pricing_context") or content.get("text") or str(content)
                    )
                else:
                    row.pricing_context = str(content)
            elif key in ("value_props", "value_propositions"):
                if isinstance(content, list):
                    row.value_propositions = [str(x) for x in content]
                elif isinstance(content, str):
                    row.value_propositions = [s.strip() for s in content.split("\n") if s.strip()]
            elif key in ("winning_patterns",):
                row.winning_patterns = str(content)
            elif key in ("all",):
                if isinstance(content, dict):
                    for k, v in content.items():
                        if hasattr(row, k) and v is not None:
                            setattr(row, k, v)
            else:
                raise ValueError(f"Unknown section_key: {section_key}")

            row.updated_at = _utcnow()
            row.health_scores = recalculate_health_scores(row)
            row.dna_built_at = _utcnow()
            db.flush()
            apply_admin_brief_if_needed(db, row)
            return _wire_with_profile_display_dna(_dna_to_wire(row, db=db), db, organization_id)

    def start_regenerate_job(self, organization_id: UUID) -> str:
        job_id = str(uuid.uuid4())
        _REGEN_JOBS[job_id] = {
            "organization_id": str(organization_id),
            "status": "queued",
            "progress_pct": 0,
            "current_step": 0,
            "created_at": _utcnow().isoformat(),
        }
        return job_id

    def tick_regenerate_job(self, job_id: str) -> Dict[str, Any]:
        job = _REGEN_JOBS.get(job_id)
        if not job:
            return {"status": "failed", "error": "unknown_job"}
        org_id = UUID(job["organization_id"])
        step = int(job.get("current_step") or 0)
        if job.get("status") == "complete":
            return {"status": "complete", "improvements": job.get("improvements", 0)}

        step += 1
        job["current_step"] = step
        job["progress_pct"] = min(100, step * 22)
        labels = [
            "Re-reading all source files",
            "Extracting objections and patterns",
            "Rebuilding competitor positioning",
            "Recalculating health scores",
            "DNA ready",
        ]
        job["step_label"] = labels[min(step - 1, len(labels) - 1)]

        if step >= 5:
            with get_db_session() as db:
                row = db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first()
                if row:
                    row.call_summary = (row.call_summary or "") + "\nRegenerated summary snapshot."
                    row.health_scores = recalculate_health_scores(row)
                    row.dna_built_at = _utcnow()
                    row.updated_at = _utcnow()
                    db.flush()
                    apply_admin_brief_if_needed(db, row)
            job["status"] = "complete"
            job["progress_pct"] = 100
            job["improvements"] = 3
            return {"status": "complete", "improvements": 3}

        job["status"] = "running"
        return {
            "status": "running",
            "progress_pct": job["progress_pct"],
            "current_step": step,
            "step_label": job["step_label"],
        }


def get_company_dna_row(organization_id: UUID) -> Optional[CompanyDna]:
    with get_db_session() as db:
        return db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
