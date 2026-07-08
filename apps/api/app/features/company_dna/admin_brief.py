"""LLM-backed admin-facing Company DNA brief — cached by content fingerprint (one API call per real change)."""

from __future__ import annotations

import hashlib
import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple

from app.config import settings
from app.features.company_dna.llm_usage import record_dna_llm_usage
from app.features.company_dna.schemas import _coerce_icp, _coerce_source_files
from app.features.hatch_ai.llm import openai_chat_json_sync
from app.models.company_dna import CompanyDna

logger = logging.getLogger(__name__)

_MAX_TAGLINE = 240
_MAX_BULLET = 160


def compute_brief_fingerprint(dna: CompanyDna) -> str:
    pd = (dna.product_description or "")[:14000]
    cd = (dna.company_description or "")[:4000]
    icp = json.dumps(_coerce_icp(dna.icp_profile), sort_keys=True)[:6000]
    sf = json.dumps(_coerce_source_files(dna.source_files), sort_keys=True)[:8000]
    vps = json.dumps(dna.value_propositions or [], sort_keys=True)[:2000]
    raw = (
        f"{dna.company_name}|{dna.industry}|{pd}|{cd}|{icp}|{sf}|{vps}|"
        f"{(dna.pricing_context or '')[:800]}|{(dna.winning_patterns or '')[:800]}"
    )
    return hashlib.sha256(raw.encode("utf-8", errors="ignore")).hexdigest()


def _clip(s: str, n: int) -> str:
    t = (s or "").strip().replace("\n", " ")
    if len(t) <= n:
        return t
    return t[: n - 1] + "…"


def _heuristic_brief(dna: CompanyDna) -> Tuple[str, List[str], List[str]]:
    text = (dna.product_description or dna.company_description or "").strip()
    cd = (dna.company_description or "").strip()
    name = (dna.company_name or "Your company").strip()
    if text:
        first = text.split("\n")[0].strip()
        tagline = _clip(first, _MAX_TAGLINE)
    else:
        tagline = (
            f"{name} — connect a website, upload a doc, or sync CRM to summarize your profile."
        )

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

    highlights: List[str] = []
    if urls:
        highlights.append(f"{urls} website source(s) ingested for positioning and language.")
    if docs:
        highlights.append(f"{docs} document(s) on file for objections, pricing, or talk tracks.")
    if crm:
        highlights.append("CRM-connected context is available for buyer realism.")

    txt_len = len(text)
    if txt_len > 500:
        highlights.insert(
            0,
            "Your team onboarding answers are saved as the primary company narrative.",
        )
    if len(cd) > 600:
        highlights.append(
            "Structured setup (identity, offer, ICP, culture) is grouped in your playbook below.",
        )

    icp = _coerce_icp(dna.icp_profile)
    if (icp.get("description") or "").strip():
        highlights.append(
            "Ideal customer notes are captured — discovery drills can stay on-message."
        )
    vps = dna.value_propositions if isinstance(dna.value_propositions, list) else []
    if vps and str(vps[0]).strip():
        highlights.append("Value propositions are defined for rep coaching.")

    if not highlights:
        if text or cd:
            highlights.append(
                "Profile text is on file from onboarding — add a website or PDF when you want evidence-based scoring.",
            )
        else:
            highlights.append(
                "Add at least one source so SalesNest can distill admin-ready highlights."
            )

    gaps: List[str] = []
    if not text and not sf:
        gaps.append("No narrative or files yet — upload or link a source.")
    if not (dna.pricing_context or "").strip():
        gaps.append("Pricing context is thin — add a page or doc if reps negotiate price.")
    obs = dna.objections_profile if isinstance(dna.objections_profile, list) else []
    if len(obs) < 3:
        gaps.append("Few objections captured — add calls or objection lists for stronger drills.")

    return tagline, highlights[:6], gaps[:3]


def _clean_str_list(raw: Any, limit: int) -> List[str]:
    if not isinstance(raw, list):
        return []
    out: List[str] = []
    for x in raw:
        s = _clip(str(x), _MAX_BULLET)
        if s and s not in out:
            out.append(s)
        if len(out) >= limit:
            break
    return out


def _build_user_payload(dna: CompanyDna) -> str:
    icp = _coerce_icp(dna.icp_profile)
    sf = _coerce_source_files(dna.source_files)
    source_summary: List[str] = []
    for x in sf[:24]:
        if not isinstance(x, dict):
            continue
        nm = str(x.get("name") or "")[:120]
        typ = str(x.get("type") or "")
        src = str(x.get("source") or "")
        if nm:
            source_summary.append(f"- {typ or 'file'} ({src or 'upload'}): {nm}")

    body = (dna.product_description or dna.company_description or "")[:9000]
    vps = dna.value_propositions if isinstance(dna.value_propositions, list) else []
    vp_lines = "\n".join(f"- {str(v)[:200]}" for v in vps[:8] if str(v).strip())

    return json.dumps(
        {
            "company_name": dna.company_name,
            "industry": dna.industry,
            "narrative_excerpt": body,
            "value_props": vp_lines or None,
            "icp_description": (icp.get("description") or "")[:1200],
            "buyer_role": (icp.get("buyer_role") or "")[:200],
            "pain_points": (
                icp.get("pain_points") if isinstance(icp.get("pain_points"), list) else []
            ),
            "pricing_context": (dna.pricing_context or "")[:800],
            "sources": source_summary,
        },
        ensure_ascii=False,
    )


def apply_admin_brief_if_needed(db, row: CompanyDna, *, allow_llm: bool = True) -> None:
    """
    Refresh stored admin brief when underlying DNA / sources change.
    Skips OpenAI when fingerprint matches (reduces API load).
    Use allow_llm=False on hot read paths (e.g. GET) so only heuristics run.
    """
    fp = compute_brief_fingerprint(row)
    insights: Dict[str, Any] = row.ai_insights if isinstance(row.ai_insights, dict) else {}
    if insights.get("brief_fingerprint") == fp and (insights.get("admin_tagline") or "").strip():
        return

    tagline, highlights, gaps = _heuristic_brief(row)

    if allow_llm and settings.OPENAI_API_KEY:
        try:
            system = """You are a concise B2B sales-enablement editor. Output ONLY valid JSON with keys:
tagline (string, max 220 chars): one plain sentence — what the company sells and to whom. No marketing fluff.
highlights (array of 3-5 strings, each max 140 chars): factual bullets an admin needs — offerings, buyers, proof, programs, differentiators. No hashtags, no "click here", no duplicate ideas.
gaps_for_admin (array of 1-3 strings): what is still missing for sharp training modules (e.g. pricing, objections, competitors). Professional tone.
Rules: Use only information supported by the input. If information is thin, say so briefly. English only."""

            user = (
                "Distill this workspace DNA for an admin dashboard card.\n\nINPUT_JSON:\n"
                + _build_user_payload(row)
            )
            brief_model = settings.ENRICHMENT_MODEL
            data, usage = openai_chat_json_sync(
                system,
                user,
                model=brief_model,
                temperature=0.2,
                timeout=50.0,
                return_usage=True,
            )
            record_dna_llm_usage(
                row.organization_id,
                "admin_brief",
                usage,
                model=brief_model,
            )
            t = str(data.get("tagline") or "").strip()
            if t:
                tagline = _clip(t, _MAX_TAGLINE)
            hl = _clean_str_list(data.get("highlights"), 5)
            if hl:
                highlights = hl
            g = _clean_str_list(data.get("gaps_for_admin"), 3)
            if g:
                gaps = g
        except Exception:
            logger.warning("company_dna.admin_brief_llm_failed", exc_info=True)

    merged = {
        **insights,
        "admin_tagline": tagline,
        "admin_highlights": highlights,
        "admin_gaps": gaps,
        "brief_fingerprint": fp,
        "brief_generated_at": datetime.now(timezone.utc).isoformat(),
    }
    row.ai_insights = merged
    row.updated_at = datetime.now(timezone.utc)
    db.flush()


def read_admin_brief_from_insights(insights: Any) -> Tuple[Optional[str], List[str], List[str]]:
    if not isinstance(insights, dict):
        return None, [], []
    tag = str(insights.get("admin_tagline") or "").strip() or None
    highs = _clean_str_list(insights.get("admin_highlights"), 8)
    gaps = _clean_str_list(insights.get("admin_gaps"), 5)
    return tag, highs, gaps
