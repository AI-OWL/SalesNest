"""
Bridge CRM deal enrichment into Company Information columns and LLM prompt context.

Ensures objections, buyer language, lost stages, competitors, and deal stats
from HubSpot/Salesforce reach module generation, library flows, and voice role-play.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Sequence

from app.models.company_dna import CompanyDna
from app.models.hatch_config import HatchConfig


def _coerce_str_list(value: Any, *, max_items: int = 40, max_chars: int = 800) -> List[str]:
    if value is None:
        return []
    if isinstance(value, str):
        value = [value]
    if not isinstance(value, (list, tuple)):
        return []
    out: List[str] = []
    seen: set[str] = set()
    for item in value:
        s = str(item).strip()
        if not s or s in seen:
            continue
        seen.add(s)
        out.append(s[:max_chars])
        if len(out) >= max_items:
            break
    return out


def _merge_profile_objections(existing: Any, new_texts: Sequence[str]) -> List[dict]:
    rows: List[dict] = []
    seen: set[str] = set()
    if isinstance(existing, list):
        for item in existing:
            if isinstance(item, dict):
                t = str(item.get("text") or "").strip()
                if t and t not in seen:
                    seen.add(t)
                    rows.append(
                        {
                            "text": t[:500],
                            "frequency": item.get("frequency") or "common",
                            "ai_response": str(item.get("ai_response") or "")[:2000],
                        }
                    )
            elif isinstance(item, str) and item.strip():
                t = item.strip()
                if t not in seen:
                    seen.add(t)
                    rows.append({"text": t[:500], "frequency": "common", "ai_response": ""})

    for i, text in enumerate(new_texts):
        t = str(text).strip()
        if not t or t in seen:
            continue
        seen.add(t)
        freq = "very_common" if i < 8 else "common" if i < 20 else "occasional"
        rows.append({"text": t[:500], "frequency": freq, "ai_response": ""})

    return rows[:50]


def _merge_profile_competitors(existing: Any, names: Sequence[str]) -> List[dict]:
    rows: List[dict] = []
    seen: set[str] = set()
    if isinstance(existing, list):
        for item in existing:
            if isinstance(item, dict):
                n = str(item.get("name") or "").strip()
                if n and n.lower() not in seen:
                    seen.add(n.lower())
                    rows.append(
                        {
                            "name": n[:120],
                            "positioning": str(item.get("positioning") or "")[:500],
                            "our_differentiator": str(item.get("our_differentiator") or "")[:500],
                            "intel_score": int(item.get("intel_score") or 0),
                        }
                    )

    for name in names:
        n = str(name).strip()
        if not n or n.lower() in seen:
            continue
        seen.add(n.lower())
        rows.append(
            {
                "name": n[:120],
                "positioning": "Mentioned in closed-lost CRM deals",
                "our_differentiator": "",
                "intel_score": 65,
            }
        )

    return rows[:40]


def _crm_snapshot_from_insights(ai_insights: Any) -> Dict[str, Any]:
    if not isinstance(ai_insights, dict):
        return {}
    crm = ai_insights.get("crm_enrichment")
    return crm if isinstance(crm, dict) else {}


def _objection_strings_from_row(dna: CompanyDna, cfg: Optional[HatchConfig]) -> List[str]:
    crm = _crm_snapshot_from_insights(dna.ai_insights)
    out: List[str] = []
    out.extend(_coerce_str_list(crm.get("crm_objections")))
    if cfg and cfg.common_objections:
        out.extend(_coerce_str_list(cfg.common_objections))
    if isinstance(dna.objections_profile, list):
        for item in dna.objections_profile:
            if isinstance(item, dict) and item.get("text"):
                out.append(str(item["text"]))
    return list(dict.fromkeys(out))


def backfill_structured_dna_from_crm_snapshot(
    dna: CompanyDna,
    cfg: Optional[HatchConfig],
) -> bool:
    """If CRM enrichment exists but structured columns are empty, sync them once."""
    crm = _crm_snapshot_from_insights(dna.ai_insights)
    if not crm or not crm.get("crm_objections"):
        return False
    prof = dna.objections_profile
    if isinstance(prof, list) and len(prof) > 0:
        return False
    fields = dict(crm)
    fields["crm_provider"] = crm.get("provider") or "crm"
    apply_crm_fields_to_company_dna(dna, cfg, fields)
    return True


def _ai_generated_from_strings(objections: Sequence[str]) -> List[dict]:
    items: List[dict] = []
    for text in objections[:30]:
        t = str(text).strip()
        if not t:
            continue
        items.append(
            {
                "objection": t[:500],
                "category": "crm_pipeline",
                "severity": "high",
                "typical_role": "buyer",
            }
        )
    return items


def _ensure_crm_source_file(dna: CompanyDna, provider: str) -> None:
    prov = (provider or "").strip().lower()
    if prov not in ("hubspot", "salesforce"):
        return
    files = list(dna.source_files) if isinstance(dna.source_files, list) else []
    if any(str(x.get("source") or "").lower() == prov for x in files if isinstance(x, dict)):
        return
    files.append(
        {
            "id": f"crm-{prov}",
            "name": f"{prov.title()} CRM",
            "type": "call",
            "source": prov,
            "page_count": 0,
        }
    )
    dna.source_files = files


_CRM_PATTERN_PREFIXES = (
    "Buyer language from CRM deals:",
    "Stages where deals are often lost:",
    "CRM win rate (recent window):",
)


def apply_crm_fields_to_company_dna(
    dna: CompanyDna,
    cfg: Optional[HatchConfig],
    crm_fields: Dict[str, Any],
) -> None:
    """
    Persist CRM agent output into structured DNA columns used by module generators.
    """
    objections = _coerce_str_list(crm_fields.get("crm_objections"), max_items=40)
    buyer_language = _coerce_str_list(crm_fields.get("crm_buyer_language"), max_items=30)
    lost_stages = _coerce_str_list(crm_fields.get("top_lost_stages"), max_items=12)
    competitors = _coerce_str_list(crm_fields.get("competitor_mentions"), max_items=20)

    provider = str(crm_fields.get("crm_provider") or "crm").strip().lower()

    dna.objections_profile = _merge_profile_objections(dna.objections_profile, objections)
    dna.competitors_profile = _merge_profile_competitors(dna.competitors_profile, competitors)

    avg_deal = crm_fields.get("avg_deal_size")
    if avg_deal is not None:
        try:
            dna.deal_size_avg = int(float(avg_deal))
        except (TypeError, ValueError):
            pass

    cycle = crm_fields.get("avg_sales_cycle_days")
    if cycle is not None:
        try:
            dna.sales_cycle_days = int(cycle)
        except (TypeError, ValueError):
            pass

    # Health pricing dim only reads pricing_context — map CRM ACV into it when empty.
    if dna.deal_size_avg and not (dna.pricing_context or "").strip():
        cycle_bit = f"; typical cycle ~{dna.sales_cycle_days} days" if dna.sales_cycle_days else ""
        dna.pricing_context = f"Average deal size from CRM: ${dna.deal_size_avg:,}{cycle_bit}."

    pattern_bits: List[str] = []
    if buyer_language:
        pattern_bits.append("Buyer language from CRM deals: " + "; ".join(buyer_language[:12]))
    if lost_stages:
        pattern_bits.append("Stages where deals are often lost: " + ", ".join(lost_stages))
    win_rate = crm_fields.get("win_rate")
    if win_rate is not None:
        try:
            pattern_bits.append(f"CRM win rate (recent window): {float(win_rate) * 100:.0f}%")
        except (TypeError, ValueError):
            pass

    if pattern_bits:
        # Replace the previous CRM lines so repeated syncs don't pile up.
        existing = "\n".join(
            line
            for line in (dna.winning_patterns or "").splitlines()
            if not line.startswith(_CRM_PATTERN_PREFIXES)
        ).strip()
        block = "\n".join(pattern_bits)
        dna.winning_patterns = f"{existing}\n{block}".strip() if existing else block

    prior_ai = dna.ai_generated_objections if isinstance(dna.ai_generated_objections, list) else []
    crm_ai = _ai_generated_from_strings(objections)
    seen_obj: set[str] = set()
    merged_ai: List[dict] = []
    for item in [*crm_ai, *prior_ai]:
        if not isinstance(item, dict):
            continue
        key = str(item.get("objection") or item.get("text") or "").strip().lower()
        if not key or key in seen_obj:
            continue
        seen_obj.add(key)
        merged_ai.append(item)
    if merged_ai:
        dna.ai_generated_objections = merged_ai[:35]

    if cfg:
        prior_cfg = [str(x) for x in (cfg.common_objections or []) if str(x).strip()]
        cfg.common_objections = list(dict.fromkeys([*objections, *prior_cfg]))[:30]

    _ensure_crm_source_file(dna, provider)

    # Always refresh profile strength after CRM writes — callers historically skipped this.
    from app.features.company_dna.service import recalculate_health_scores

    dna.health_scores = recalculate_health_scores(dna)
    dna.updated_at = datetime.now(timezone.utc)


def format_crm_intelligence_block(
    dna: Optional[CompanyDna],
    cfg: Optional[HatchConfig] = None,
) -> str:
    """Structured CRM context for Hatch module / content generation prompts."""
    if not dna:
        return ""

    crm = _crm_snapshot_from_insights(dna.ai_insights)
    if not crm and not (cfg and cfg.common_objections):
        return ""

    parts: List[str] = ["CRM DEAL INTELLIGENCE (from connected pipeline):"]

    prov = str(crm.get("provider") or crm.get("crm_provider") or "").strip()
    if prov:
        parts.append(f"Source CRM: {prov}")

    if crm.get("win_rate") is not None:
        try:
            wr = float(crm["win_rate"])
            parts.append(f"Win rate: {wr * 100:.0f}%")
        except (TypeError, ValueError):
            pass

    if dna.deal_size_avg:
        parts.append(f"Average deal size: ${dna.deal_size_avg:,}")
    elif crm.get("avg_deal_size"):
        parts.append(f"Average deal size: ${crm.get('avg_deal_size')}")

    if dna.sales_cycle_days:
        parts.append(f"Sales cycle: {dna.sales_cycle_days} days")
    elif crm.get("avg_sales_cycle_days"):
        parts.append(f"Sales cycle: {crm.get('avg_sales_cycle_days')} days")

    lost_stages = _coerce_str_list(crm.get("top_lost_stages"))
    if lost_stages:
        parts.append(f"Top lost deal stages: {', '.join(lost_stages)}")

    objections = _objection_strings_from_row(dna, cfg)
    if objections:
        parts.append("Objections from closed-lost deals & CRM:")
        for o in objections[:20]:
            parts.append(f"  - {o}")

    buyer = _coerce_str_list(crm.get("crm_buyer_language"))
    if isinstance(dna.ai_insights, dict):
        buyer.extend(_coerce_str_list(dna.ai_insights.get("buyer_language")))
        buyer.extend(_coerce_str_list(dna.ai_insights.get("crm_buyer_language")))
    buyer = list(dict.fromkeys(buyer))[:15]
    if buyer:
        parts.append("Buyer language patterns (verbatim from deals):")
        for b in buyer:
            parts.append(f"  - {b}")

    competitors = _coerce_str_list(crm.get("competitor_mentions"))
    if isinstance(dna.ai_insights, dict):
        competitors.extend(_coerce_str_list(dna.ai_insights.get("competitor_mentions")))
    competitors = list(dict.fromkeys(competitors))[:12]
    if competitors:
        parts.append(f"Competitors in lost deals: {', '.join(competitors)}")

    battle = []
    if isinstance(dna.ai_insights, dict):
        battle.extend(_coerce_str_list(dna.ai_insights.get("battle_card_points")))
    if battle:
        parts.append("Battle card points:")
        for b in battle[:8]:
            parts.append(f"  - {b}")

    deals = crm.get("deals_analyzed") or crm.get("lost_deals_count")
    if deals:
        parts.append(f"Deals analyzed in CRM window: {deals}")

    if len(parts) <= 1:
        return ""

    return "\n".join(parts)


def format_wire_crm_supplement(
    *,
    deal_size_avg: Optional[int] = None,
    sales_cycle_days: Optional[int] = None,
    winning_patterns: Optional[str] = None,
    extra_objections: Optional[Sequence[str]] = None,
) -> str:
    """Extra CRM lines for library / wizard prompts from CompanyDnaWire fields."""
    parts: List[str] = []
    if deal_size_avg:
        parts.append(f"Avg CRM deal size: ${deal_size_avg:,}")
    if sales_cycle_days:
        parts.append(f"CRM sales cycle: {sales_cycle_days} days")
    if winning_patterns and winning_patterns.strip():
        parts.append(f"CRM patterns & buyer language:\n{winning_patterns.strip()[:1200]}")
    if extra_objections:
        bits = [str(o).strip() for o in extra_objections if str(o).strip()][:8]
        if bits:
            parts.append(f"Additional CRM objections: {'; '.join(bits)}")
    return "\n".join(parts)
