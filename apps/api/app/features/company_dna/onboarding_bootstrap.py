"""Seed CompanyDna from team onboarding payload (single LLM-supported pass)."""

from __future__ import annotations

import logging
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.company_dna.admin_brief import apply_admin_brief_if_needed
from app.models.company_dna import CompanyDna

_BUYER_ROLE_MAX = 8000

logger = logging.getLogger(__name__)


def _truncate_at_sentence(text: str, max_len: int = _BUYER_ROLE_MAX) -> str:
    t = (text or "").strip()
    if max_len <= 0 or len(t) <= max_len:
        return t
    cut = t[:max_len]
    floor = int(max_len * 0.5)
    for sep in (". ", ".\n", "! ", "? "):
        idx = cut.rfind(sep)
        if idx >= floor:
            return cut[: idx + 1].strip()
    idx = cut.rfind(" ")
    if idx >= floor:
        return cut[:idx].rstrip() + "…"
    return cut.rstrip() + "…"


def _s(v: Any) -> str:
    return (str(v) if v is not None else "").strip()


def _split_bullet_lines(raw: str, *, max_items: int) -> List[str]:
    out: List[str] = []
    if not raw.strip():
        return out
    for line in raw.replace("\r", "").split("\n"):
        for seg in re.split(r"[;•]", line):
            t = seg.strip().lstrip("-*0123456789.) ").strip()
            if len(t) < 4:
                continue
            out.append(t[:500])
            if len(out) >= max_items:
                return out
    return out


def _competitor_name_tokens(raw: str, *, max_items: int) -> List[str]:
    """Split competitor field: newlines/bullets, or comma-separated inline list."""
    s = raw.strip()
    if not s:
        return []
    if "\n" in s or "•" in s or ";" in s:
        return _split_bullet_lines(s, max_items=max_items)
    if "," in s and len(s) < 800:
        parts = [p.strip() for p in s.split(",") if len(p.strip()) > 1]
        if len(parts) >= 2:
            return parts[:max_items]
    return _split_bullet_lines(s, max_items=max_items)


def _objection_phrase_tokens(raw: str, *, max_items: int) -> List[str]:
    """Split objections: lines/bullets, or pipe/comma-separated phrases."""
    s = raw.strip()
    if not s:
        return []
    if "\n" in s or "•" in s:
        return _split_bullet_lines(s, max_items=max_items)
    if "|" in s and len(s) < 4000:
        parts = [p.strip() for p in s.split("|") if len(p.strip()) >= 8]
        if len(parts) >= 2:
            return parts[:max_items]
    if "," in s and len(s) < 4000:
        parts = [p.strip() for p in s.split(",") if len(p.strip()) >= 10]
        if len(parts) >= 2:
            return parts[:max_items]
    return _split_bullet_lines(s, max_items=max_items)


def _objection_line_to_entry(line: str) -> Optional[Dict[str, Any]]:
    t = line.strip().lstrip("-*0123456789.) ").strip()
    if len(t) < 8:
        return None
    if "|" in t:
        obj, _, reb = t.partition("|")
        objection = obj.strip()
        rebuttal = reb.strip()
        if len(objection) >= 3:
            return {
                "text": objection[:500],
                "frequency": "common",
                "ai_response": rebuttal[:2000],
            }
    return {"text": t[:500], "frequency": "common", "ai_response": ""}


def _lines_to_objections(text: str, *, max_items: int = 14) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    if "\n" in text or "•" in text:
        for line in text.replace("\r", "").split("\n"):
            entry = _objection_line_to_entry(line)
            if entry:
                out.append(entry)
            if len(out) >= max_items:
                return out
    if out:
        return out
    for t in _objection_phrase_tokens(text, max_items=max_items * 2):
        if len(t) < 8:
            continue
        if "|" in t:
            entry = _objection_line_to_entry(t)
            if entry:
                out.append(entry)
        else:
            out.append({"text": t[:500], "frequency": "common", "ai_response": ""})
        if len(out) >= max_items:
            break
    return out


def _lines_to_competitors(text: str, *, max_items: int = 10) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    for t in _competitor_name_tokens(text, max_items=max_items * 2):
        if len(t) < 2:
            continue
        out.append(
            {
                "name": t[:160],
                "positioning": "",
                "our_differentiator": "",
                "intel_score": 42,
            }
        )
        if len(out) >= max_items:
            break
    return out


def _format_block(title: str, data: Optional[Dict[str, Any]]) -> str:
    if not data or not isinstance(data, dict):
        return ""
    lines = [f"## {title}"]
    for k, val in data.items():
        if val is None or val == "":
            continue
        lines.append(f"**{k}:**\n{_s(val)}")
    return "\n".join(lines).strip()


def _objections_profile_empty(row: CompanyDna) -> bool:
    p = row.objections_profile
    return not isinstance(p, list) or len(p) == 0


def _competitors_profile_empty(row: CompanyDna) -> bool:
    p = row.competitors_profile
    return not isinstance(p, list) or len(p) == 0


def _pricing_context_empty(row: CompanyDna) -> bool:
    return not (row.pricing_context or "").strip()


def _competitor_lines_from_block(wyb: Dict[str, Any]) -> str:
    return _s(wyb.get("top_competitors")) or _s(wyb.get("competitors"))


def _pricing_bits_from_blocks(
    wyb: Optional[Dict[str, Any]],
    spb: Optional[Dict[str, Any]],
) -> list[str]:
    price_bits: list[str] = []
    sources: list[tuple[str, str]] = []
    if isinstance(wyb, dict):
        sources.extend(
            [
                ("Pricing model", "pricing_model"),
                ("Deal economics", "deal_economics"),
                ("ACV / deal size", "acv_deal_size"),
                ("Sales cycle", "sales_cycle_length"),
            ]
        )
        block = wyb
    else:
        block = {}
    seen_labels: set[str] = set()
    if isinstance(spb, dict):
        for label, key in (
            ("ACV / deal size", "acv_deal_size"),
            ("Sales cycle", "sales_cycle_length"),
        ):
            val = _s(spb.get(key))
            if val and label not in seen_labels:
                price_bits.append(f"{label}: {val}")
                seen_labels.add(label)
    for label, key in sources:
        val = _s(block.get(key))
        if val and label not in seen_labels:
            price_bits.append(f"{label}: {val}")
            seen_labels.add(label)
    return price_bits


def rehydrate_structured_dna_from_saved_blocks(row: CompanyDna) -> bool:
    """
    If team onboarding stored structured blocks in ai_insights but earlier completion
    omitted seeding (strict client gates), fill objections / competitors / pricing / thin ICP
    from those blocks. Idempotent when profiles are already populated.
    """
    ins = row.ai_insights if isinstance(row.ai_insights, dict) else None
    if not ins:
        return False
    blocks = ins.get("team_onboarding_blocks")
    if not isinstance(blocks, dict):
        return False
    wyb = blocks.get("what_you_sell_block")
    icp_b = blocks.get("icp_block")
    spb = blocks.get("sales_process_block")
    if not isinstance(wyb, dict):
        wyb = None
    if not isinstance(icp_b, dict):
        icp_b = None
    if not isinstance(spb, dict):
        spb = None
    if not wyb and not icp_b and not spb:
        return False

    changed = False

    if icp_b and _objections_profile_empty(row):
        obj_lines = _s(icp_b.get("common_objections"))
        if obj_lines:
            parsed = _lines_to_objections(obj_lines)
            if parsed:
                row.objections_profile = parsed
                changed = True

    if wyb and _competitors_profile_empty(row):
        comp_lines = _competitor_lines_from_block(wyb)
        if comp_lines:
            comps = _lines_to_competitors(comp_lines)
            if comps:
                row.competitors_profile = comps
                changed = True

    if (wyb or spb) and _pricing_context_empty(row):
        price_bits = _pricing_bits_from_blocks(wyb, spb)
        if price_bits:
            row.pricing_context = "\n".join(price_bits)[:4000]
            changed = True

    if wyb and not (row.value_propositions or []):
        vc: list[str] = []
        for key in ("one_line_pitch", "key_features"):
            v = _s(wyb.get(key))
            if v:
                vc.append(v[:400])
        if vc:
            row.value_propositions = vc[:12]
            changed = True

    if spb:
        motion_parts = [
            _s(spb.get("sales_motion")),
            _s(spb.get("scripts_and_closing")),
        ]
        motion_text = "\n\n".join(p for p in motion_parts if p)
        if motion_text and not (row.winning_patterns or "").strip():
            row.winning_patterns = motion_text[:30000]
            changed = True
        elif motion_text and (row.winning_patterns or "").strip():
            wp = (row.winning_patterns or "").strip()
            if motion_text[:80] not in wp:
                row.winning_patterns = f"{wp}\n\n{motion_text}"[:30000]
                changed = True

    if icp_b:
        icp = dict(row.icp_profile or {}) if isinstance(row.icp_profile, dict) else {}
        desc_parts = [
            _s(icp_b.get("ideal_customer_profile")),
            _s(icp_b.get("primary_buyer_persona")),
            _s(icp_b.get("pain_points")),
        ]
        merged_icp = "\n\n".join(p for p in desc_parts if p)
        if merged_icp and not (icp.get("description") or "").strip():
            icp["description"] = merged_icp[:20000]
            changed = True
        br = _s(icp_b.get("primary_buyer_role")) or _s(icp_b.get("primary_buyer_persona"))
        if br and not (icp.get("buyer_role") or "").strip():
            icp["buyer_role"] = _truncate_at_sentence(br, _BUYER_ROLE_MAX)
            changed = True
        pains = _split_bullet_lines(_s(icp_b.get("pain_points")), max_items=14)
        cur_pains = icp.get("pain_points")
        if pains and (not isinstance(cur_pains, list) or len(cur_pains) == 0):
            icp["pain_points"] = pains
            changed = True
        triggers = _split_bullet_lines(_s(icp_b.get("trigger_events")), max_items=10)
        cur_goals = icp.get("goals")
        if triggers and (not isinstance(cur_goals, list) or len(cur_goals) == 0):
            icp["goals"] = triggers
            changed = True
        row.icp_profile = icp
        if (icp.get("description") or "").strip():
            row.icp_description = str(icp["description"])[:20000]

    return changed


def bootstrap_company_dna_from_team_onboarding(
    db: Session,
    organization_id: UUID,
    *,
    organization_name: str,
    industry: str,
    what_selling: str,
    company_identity: Optional[Dict[str, Any]] = None,
    what_you_sell_block: Optional[Dict[str, Any]] = None,
    icp_block: Optional[Dict[str, Any]] = None,
    great_looks_block: Optional[Dict[str, Any]] = None,
    culture_block: Optional[Dict[str, Any]] = None,
    sales_process_block: Optional[Dict[str, Any]] = None,
    sales_team_block: Optional[Dict[str, Any]] = None,
    closing_notes: Optional[str] = None,
) -> None:
    """Create or update CompanyDna row using structured onboarding answers (grounded text, no CRM crawl)."""
    row = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()
    if not row:
        row = CompanyDna(
            organization_id=organization_id,
            company_name=(organization_name or "Company")[:255],
            industry=(industry or "")[:255] or None,
            product_description=(what_selling or "")[:16000] if what_selling else None,
            company_description=None,
            icp_profile={},
            value_propositions=[],
            health_scores={},
        )
        db.add(row)
        db.flush()

    row.company_name = (organization_name or row.company_name or "Company")[:255]
    row.industry = (industry or row.industry or "")[:255] or None
    row.product_description = (
        (what_selling or row.product_description or "")[:16000]
        if what_selling
        else row.product_description
    )

    icp = dict(row.icp_profile or {}) if isinstance(row.icp_profile, dict) else {}
    if icp_block and isinstance(icp_block, dict):
        desc_parts = [
            _s(icp_block.get("ideal_customer_profile")),
            _s(icp_block.get("primary_buyer_persona")),
            _s(icp_block.get("pain_points")),
        ]
        merged_icp = "\n\n".join(p for p in desc_parts if p)
        if merged_icp:
            icp["description"] = merged_icp[:20000]
        br = _s(icp_block.get("primary_buyer_role")) or _s(icp_block.get("primary_buyer_persona"))
        if br:
            icp["buyer_role"] = _truncate_at_sentence(br, _BUYER_ROLE_MAX)
        pains = _split_bullet_lines(_s(icp_block.get("pain_points")), max_items=14)
        if pains:
            icp["pain_points"] = pains
        triggers = _split_bullet_lines(_s(icp_block.get("trigger_events")), max_items=10)
        if triggers:
            icp["goals"] = triggers
        obj_lines = _s(icp_block.get("common_objections"))
        if obj_lines:
            parsed = _lines_to_objections(obj_lines)
            if parsed:
                row.objections_profile = parsed
    row.icp_profile = icp
    if (icp.get("description") or "").strip():
        row.icp_description = str(icp["description"])[:20000]

    narrative_parts = [
        _format_block("Company identity", company_identity),
        _format_block("What you sell", what_you_sell_block),
        _format_block("Buyers & ICP", icp_block),
        _format_block("Sales process", sales_process_block),
        _format_block("Sales team", sales_team_block),
        _format_block('What "great" looks like', great_looks_block),
        _format_block("Culture & communication", culture_block),
    ]
    cn = _s(closing_notes)
    if cn:
        narrative_parts.append(f"## Final session notes\n{cn[:4000]}")
    bundle = "\n\n\n".join(p for p in narrative_parts if p).strip()

    wn = (
        _s(great_looks_block.get("top_performer_description"))
        if isinstance(great_looks_block, dict)
        else ""
    )
    sp_motion = ""
    if isinstance(sales_process_block, dict):
        sp_parts = [
            _s(sales_process_block.get("sales_motion")),
            _s(sales_process_block.get("scripts_and_closing")),
        ]
        sp_motion = "\n\n".join(p for p in sp_parts if p)
    kult = ""
    if isinstance(culture_block, dict):
        styles = culture_block.get("communication_styles")
        if isinstance(styles, list) and styles:
            kult = ", ".join(_s(x) for x in styles if _s(x))[:2000]
        if not kult:
            kult = _s(culture_block.get("communication_style"))
    if isinstance(great_looks_block, dict):
        km = _s(great_looks_block.get("key_metrics"))
        wp: list[str] = []
        if wn:
            wp.append(f"Top performers: {wn}")
        if km:
            wp.append(f"Key metrics: {km}")
        if sp_motion:
            wp.append(f"Sales process: {sp_motion}")
        if wp:
            row.winning_patterns = "\n".join(wp)[:30000]
    elif sp_motion:
        row.winning_patterns = sp_motion[:30000]

    if kult:
        extras = (
            _s(culture_block.get("communication_style_custom"))
            if isinstance(culture_block, dict)
            else ""
        )
        row.sales_methodology = (
            f"Communication style: {kult}" + (f"\nNotes: {extras[:1200]}" if extras else "")
        )[:10000]

    insights: Dict[str, Any] = dict(row.ai_insights) if isinstance(row.ai_insights, dict) else {}
    insights["team_onboarding_bundle"] = bundle[:32000]
    insights["team_onboarding_blocks"] = {
        "company_identity": company_identity,
        "what_you_sell_block": what_you_sell_block,
        "icp_block": icp_block,
        "sales_process_block": sales_process_block,
        "sales_team_block": sales_team_block,
        "great_looks_block": great_looks_block,
        "culture_block": culture_block,
    }
    insights["onboarding_dna_version"] = 1
    if cn:
        insights["onboarding_closing_notes"] = cn[:8000]
    row.ai_insights = insights

    if bundle and len(bundle) > 800:
        row.company_description = bundle[:12000]

    vc: list[str] = []
    if isinstance(what_you_sell_block, dict):
        for key in ("one_line_pitch", "key_features"):
            v = _s(what_you_sell_block.get(key))
            if v:
                vc.append(v[:400])
        comp_lines = _competitor_lines_from_block(what_you_sell_block)
        if comp_lines:
            comps = _lines_to_competitors(comp_lines)
            if comps:
                row.competitors_profile = comps
        price_bits = _pricing_bits_from_blocks(what_you_sell_block, sales_process_block)
        if price_bits:
            row.pricing_context = "\n".join(price_bits)[:4000]
        core = _s(what_you_sell_block.get("core_product"))
        pitch = _s(what_you_sell_block.get("one_line_pitch"))
        if pitch and not (row.product_description or "").strip():
            row.product_description = pitch[:16000]
        elif core and len((row.product_description or "").strip()) < 40:
            row.product_description = core[:16000]
        features = _s(what_you_sell_block.get("key_features"))
        if features and len(features) > 80 and not vc:
            vc.append(features[:400])
    if isinstance(culture_block, dict):
        for key in ("core_values", "day_one_pride"):
            v = _s(culture_block.get(key))
            if v:
                vc.append(v[:400])
    if vc:
        row.value_propositions = vc[:12]

    row.dna_built_at = datetime.now(timezone.utc)
    db.flush()
    try:
        from app.features.company_dna.service import recalculate_health_scores

        row.health_scores = recalculate_health_scores(row)
        db.flush()
    except Exception:
        logger.warning("company_dna.recalculate_health_after_onboarding_failed", exc_info=True)
    try:
        # Heuristic-only on first seed — keeps completion under ~1s; user can "Regenerate profile" from DNA for LLM polish.
        apply_admin_brief_if_needed(db, row, allow_llm=False)
    except Exception:
        logger.warning("company_dna.apply_admin_brief_after_onboarding_failed", exc_info=True)
