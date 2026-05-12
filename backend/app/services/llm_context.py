"""Build LLM-ready company context from persisted Company DNA."""

from __future__ import annotations

from typing import List, Optional
from uuid import UUID

from app.database import get_db_session
from app.features.company_dna.service import _hydrate_objections_profile, recalculate_health_scores
from app.models.company_dna import CompanyDna


def _format_objections(dna: CompanyDna) -> str:
    obs = _hydrate_objections_profile(dna)
    lines: List[str] = []
    for o in obs[:12]:
        if not isinstance(o, dict):
            continue
        freq = o.get("frequency", "common")
        lines.append(f"- ({freq}) {o.get('text', '')}")
    return "\n".join(lines) if lines else "(none captured)"


def _format_competitors(dna: CompanyDna) -> str:
    raw = dna.competitors_profile
    if not isinstance(raw, list) or not raw:
        return "(none captured)"
    lines = []
    for c in raw[:8]:
        if not isinstance(c, dict):
            continue
        lines.append(
            f"- {c.get('name', 'Unknown')}: they pitch “{c.get('positioning', '')}”; "
            f"we win because {c.get('our_differentiator', '')}"
        )
    return "\n".join(lines)


def build_dna_context(workspace_id: str) -> str:
    """
    Returns a single text block prepended to module-generation prompts.
    workspace_id is the organization UUID string.
    """
    try:
        org_uuid = UUID(str(workspace_id))
    except Exception:
        return ""

    with get_db_session() as db:
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == org_uuid).first()
        if not dna:
            return ""

        icp = dna.icp_profile if isinstance(dna.icp_profile, dict) else {}
        pain = icp.get("pain_points") or []
        if not isinstance(pain, list):
            pain = []
        pain_str = ", ".join(str(p) for p in pain[:12])
        vps = dna.value_propositions if isinstance(dna.value_propositions, list) else []
        vp_str = ", ".join(str(v) for v in vps[:12])

        product = dna.product_description or dna.company_description or ""
        if len(product) > 4500:
            product = product[:4500] + "\n…[truncated]"

        ins = dna.ai_insights if isinstance(dna.ai_insights, dict) else {}
        hl = ins.get("admin_highlights")
        exec_block = ""
        if isinstance(hl, list) and hl:
            lines = "\n".join(f"- {str(x)[:220]}" for x in hl[:6] if str(x).strip())
            if lines:
                exec_block = "ADMIN SUMMARY (keep modules aligned with this):\n" + lines + "\n\n"
        tag = str(ins.get("admin_tagline") or "").strip()
        if tag:
            exec_block = f"ONE-LINE POSITIONING: {tag[:300]}\n\n" + exec_block

        icp_desc = (icp.get("description") or "").strip() or (dna.icp_description or "")

        return f"""{exec_block}
COMPANY PROFILE:
Company: {dna.company_name} — {dna.industry or 'Industry not set'}
Product: {product}

Value propositions: {vp_str or 'Not provided'}

IDEAL CUSTOMER:
{icp_desc}
Buyer role: {icp.get('buyer_role') or 'Not set'}
Pain points: {pain_str or 'Not provided'}

TOP OBJECTIONS REPS FACE:
{_format_objections(dna)}

COMPETITIVE LANDSCAPE:
{_format_competitors(dna)}

PRICING CONTEXT:
{dna.pricing_context or 'Not provided'}

DEAL CONTEXT:
Average deal: ${dna.deal_size_avg or 0} ARR (if set)
Sales cycle: {dna.sales_cycle_days or '—'} days
Winning patterns: {(dna.winning_patterns or 'Not provided')[:1200]}
""".strip()


def get_company_dna_for_modules(organization_id: UUID) -> Optional[dict]:
    """Structured dict for JSON injection into generation jobs."""
    with get_db_session() as db:
        dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
        if not dna:
            return None
        hs = recalculate_health_scores(dna)
        icp = dna.icp_profile if isinstance(dna.icp_profile, dict) else {}
        ins = dna.ai_insights if isinstance(dna.ai_insights, dict) else {}
        hl = ins.get("admin_highlights") if isinstance(ins.get("admin_highlights"), list) else []
        admin_highlights = [str(x) for x in hl[:8] if str(x).strip()]
        return {
            "company_name": dna.company_name,
            "industry": dna.industry,
            "product_description": dna.product_description or dna.company_description,
            "value_propositions": dna.value_propositions or [],
            "icp": icp,
            "objections": _hydrate_objections_profile(dna),
            "competitors": (
                dna.competitors_profile if isinstance(dna.competitors_profile, list) else []
            ),
            "pricing_context": dna.pricing_context,
            "call_recordings_summary": dna.call_summary or "",
            "health_scores": hs,
            "admin_tagline": str(ins.get("admin_tagline") or "").strip() or None,
            "admin_highlights": admin_highlights,
        }
