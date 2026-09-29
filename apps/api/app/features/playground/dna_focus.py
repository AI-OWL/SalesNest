"""Training Hub focus chips grounded in Company Information."""

from __future__ import annotations

from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.features.company_dna.schemas import CompanyDnaWire


class PlaygroundFocusArea(BaseModel):
    id: str
    label: str
    needles: List[str] = Field(default_factory=list)


_LABEL_LIMIT = 22


def _clip(text: str, limit: int = _LABEL_LIMIT) -> str:
    t = " ".join((text or "").split())
    if len(t) <= limit:
        return t
    return t[: limit - 1].rstrip() + "…"


def _is_area_name(text: str) -> bool:
    t = " ".join((text or "").split())
    if len(t) < 3 or len(t) > 28:
        return False
    if any(ch in t for ch in ".!?;:"):
        return False
    return len(t.split()) <= 5


def _needles(*parts: str) -> List[str]:
    out: List[str] = []
    seen: set[str] = set()
    for part in parts:
        for token in str(part or "").replace("/", " ").replace("-", " ").split():
            n = token.strip().lower()
            if len(n) < 3 or n in seen:
                continue
            if n in {"the", "and", "for", "with", "from", "that", "this", "your", "our"}:
                continue
            if len(n) < 4:
                continue
            seen.add(n)
            out.append(n)
            if len(out) >= 8:
                return out
    phrase = " ".join(str(p).strip() for p in parts if str(p).strip()).lower()
    if phrase and phrase not in seen and 4 <= len(phrase) <= 40:
        out.append(phrase[:40])
    return out


def focus_areas_from_wire(wire: CompanyDnaWire) -> List[PlaygroundFocusArea]:
    """Short DNA area names (ICP, objections, competitors…) — not full sentences."""
    areas: List[PlaygroundFocusArea] = []
    seen_labels: set[str] = set()

    def add(fid: str, label: str, *needles: str) -> None:
        lab = _clip(label)
        key = lab.lower()
        if len(lab) < 3 or key in seen_labels or len(areas) >= 12:
            return
        ns = _needles(*needles)
        if not ns:
            return
        seen_labels.add(key)
        areas.append(PlaygroundFocusArea(id=fid, label=lab, needles=ns))

    icp = wire.icp
    buyer = (icp.buyer_role or "").strip()
    if buyer:
        add(
            "icp-role", buyer if _is_area_name(buyer) else "Buyer ICP", buyer, icp.description or ""
        )

    pains = [str(p).strip() for p in (icp.pain_points or []) if str(p).strip()]
    short_pains = [p for p in pains if _is_area_name(p)]
    if short_pains:
        for i, pain in enumerate(short_pains[:2]):
            add(f"pain-{i}", pain, pain)
    elif pains:
        add("pains", "Pain points", *pains)

    objections = [
        (obj.text or "").strip() for obj in (wire.objections or []) if (obj.text or "").strip()
    ]
    if objections:
        add("objections", "Objections", *objections)

    comps = [c for c in (wire.competitors or []) if (c.name or "").strip()]
    if comps:
        needle_parts: list[str] = []
        for comp in comps[:6]:
            needle_parts.append((comp.name or "").strip())
            if (comp.positioning or "").strip():
                needle_parts.append(comp.positioning)
        add("competitors", "Competitors", *needle_parts, "competitor", "compete", "vs")

    if (wire.pricing_context or "").strip() or wire.deal_size_avg:
        add(
            "pricing",
            "Pricing",
            wire.pricing_context or "",
            "price",
            "pricing",
            "budget",
            "roi",
            "discount",
        )

    product = (wire.product_description or "").strip()
    if product or (wire.company_name or "").strip():
        add("product", "Product", wire.company_name or "", *product.split()[:8])

    values = [str(v).strip() for v in (wire.value_propositions or []) if str(v).strip()]
    if values:
        add("value", "Value props", *values)

    if (wire.sales_methodology or "").strip():
        add("method", "Sales motion", wire.sales_methodology)

    industry = (wire.industry or "").strip()
    if industry and _is_area_name(industry) and len(areas) < 12:
        add("industry", industry, industry)

    playbook = (wire.company_playbook or "").strip()
    patterns = (wire.winning_patterns or "").strip()
    company_blob = "\n".join(p for p in (playbook, patterns, wire.company_name or "") if p)
    policy_blob = "\n".join(
        p
        for p in (
            playbook,
            patterns,
            (wire.pricing_context or "").strip(),
            (wire.sales_methodology or "").strip(),
        )
        if p
    )
    if company_blob:
        add("company", "Company", wire.company_name or "", playbook, patterns)
    if "polic" in policy_blob.lower():
        add("policies", "Policies", "policy", "policies", playbook, patterns, policy_blob)

    return areas


_GENERIC_AREA_LABELS = {
    "product",
    "pricing",
    "value props",
    "sales motion",
    "buyer icp",
    "pain points",
    "objections",
    "competitors",
}


def matching_focus_ids(
    title: str,
    description: Optional[str],
    tags: Optional[List[str]],
    extra: str,
    areas: List[PlaygroundFocusArea],
) -> List[str]:
    """Which DNA focus chips this scenario belongs under (not All)."""
    if not areas:
        return []
    tag_l = {str(t).strip().lower() for t in (tags or []) if str(t).strip()}
    hay = " ".join(
        [
            str(title or ""),
            str(description or ""),
            " ".join(tags or []),
            extra or "",
        ]
    ).lower()

    scored: List[tuple[int, str]] = []
    for area in areas:
        score = 0
        aid = area.id.lower()
        if aid in tag_l:
            score += 6
        lab = (area.label or "").strip().lower()
        if lab and len(lab) >= 4 and lab in hay:
            score += 4
        for n in area.needles:
            n = (n or "").strip().lower()
            if len(n) < 4 or n not in hay:
                continue
            score += 2 if len(n) >= 7 else 1
        if score <= 0:
            continue
        need = 3 if lab in _GENERIC_AREA_LABELS else 2
        if score >= need:
            scored.append((score, area.id))

    scored.sort(key=lambda row: (-row[0], row[1]))
    return [aid for _, aid in scored[:3]]


def attach_focus_ids(
    cards: list, areas: List[PlaygroundFocusArea], hub_id: str | None = None
) -> None:
    from app.features.playground.predefined_dna_focus import attach_focus_ids as _attach

    _attach(cards, areas, hub_id=hub_id)


def focus_areas_for_org(organization_id: UUID) -> List[PlaygroundFocusArea]:
    try:
        from app.features.company_dna.dna_generation_context import get_wire_for_org

        wire = get_wire_for_org(organization_id)
    except Exception:
        return []
    return focus_areas_from_wire(wire)


_CONTEXT_LINE_LIMIT = 800


def _clip_context(text: str, limit: int = _CONTEXT_LINE_LIMIT) -> str:
    t = " ".join((text or "").split())
    if len(t) <= limit:
        return t
    return t[: limit - 1].rstrip() + "…"


def distribute_persona_counts(total: int, num_areas: int) -> List[int]:
    """Split `total` personas across `num_areas` as evenly as possible (extras go first)."""
    if num_areas <= 0:
        return [max(0, total)]
    if total <= 0:
        return [0] * num_areas
    base = total // num_areas
    rem = total % num_areas
    return [base + (1 if i < rem else 0) for i in range(num_areas)]


def generic_focus_area(wire: CompanyDnaWire) -> PlaygroundFocusArea:
    """Single fallback focus when org DNA yields no chips."""
    company = (wire.company_name or "Company").strip()
    product = (wire.product_description or "").strip()
    needles = _needles(company, product) or ["product"]
    return PlaygroundFocusArea(id="product", label="Product", needles=needles)


def focus_dna_context(wire: CompanyDnaWire, area: PlaygroundFocusArea) -> str:
    """
    Prompt-ready DNA slice for one Training Hub focus area.

    Pulls the same underlying fields as starter pills (objections, pains, competitors,
    pricing, product, etc.) but formatted for LLM grounding — not UI chip text.
    """
    aid = (area.id or "").strip()
    icp = wire.icp
    buyer = (icp.buyer_role or "").strip()
    icp_desc = (icp.description or "").strip()
    company = (wire.company_name or "").strip()
    product = (wire.product_description or "").strip()
    who = buyer or (icp_desc.split(".")[0].strip() if icp_desc else "") or "the buyer"
    lines: List[str] = []

    if aid == "icp-role":
        if buyer:
            # Prefer the full writeup; do not clip mid-persona (legacy rows truncated at 500).
            role_text = buyer if len(buyer) >= 80 else (icp_desc or buyer)
            lines.append(f"BUYER ROLE: {_clip_context(role_text, 4000)}")
        if icp_desc:
            lines.append(f"ICP DESCRIPTION: {_clip_context(icp_desc, 4000)}")
        if icp.company_size:
            lines.append(f"ICP COMPANY SIZE: {icp.company_size}")
        for goal in (icp.goals or [])[:8]:
            g = str(goal).strip()
            if g:
                lines.append(f"ICP GOAL / TRIGGER: {g}")

    elif aid.startswith("pain-"):
        suffix = aid.split("-", 1)[1] if "-" in aid else ""
        idx = int(suffix) if suffix.isdigit() else 0
        pains = [str(p).strip() for p in (icp.pain_points or []) if str(p).strip()]
        if pains and idx < len(pains):
            lines.append(f"PRIMARY PAIN POINT: {pains[idx]}")
            lines.append(f"TYPICAL BUYER: {who}")
        elif pains:
            lines.append("PAIN POINTS:\n" + "\n".join(f"- {p}" for p in pains[:8]))
            lines.append(f"TYPICAL BUYER: {who}")

    elif aid == "pains":
        pains = [str(p).strip() for p in (icp.pain_points or []) if str(p).strip()]
        if pains:
            lines.append("PAIN POINTS:\n" + "\n".join(f"- {p}" for p in pains[:8]))
            lines.append(f"TYPICAL BUYER: {who}")

    elif aid == "objections":
        obj_items = [o for o in (wire.objections or []) if (o.text or "").strip()]
        if obj_items:
            lines.append("KNOWN OBJECTIONS (paraphrase closely in objection_patterns):")
            for obj in obj_items[:8]:
                text = (obj.text or "").strip()
                freq = getattr(obj, "frequency", None) or "occasional"
                lines.append(f'- "{text}" ({freq})')
            lines.append(f"BUYER ROLE: {who}")

    elif aid == "competitors" or aid.startswith("comp-"):
        comps = [c for c in (wire.competitors or []) if (c.name or "").strip()]
        if aid.startswith("comp-"):
            suffix = aid.split("-", 1)[1] if "-" in aid else ""
            idx = int(suffix) if suffix.isdigit() else 0
            if comps and idx < len(comps):
                comp = comps[idx]
                name = (comp.name or "").strip()
                lines.append(f"COMPETITOR: {name}")
                if (comp.positioning or "").strip():
                    lines.append(f"THEIR POSITIONING: {_clip_context(comp.positioning)}")
                if (comp.our_differentiator or "").strip():
                    lines.append(f"OUR DIFFERENTIATOR: {_clip_context(comp.our_differentiator)}")
            elif comps:
                lines.append("COMPETITORS:")
                for comp in comps[:4]:
                    name = (comp.name or "").strip()
                    pos = (comp.positioning or "").strip()
                    line = f"- {name}"
                    if pos:
                        line += f": {_clip_context(pos, 200)}"
                    lines.append(line)
        elif comps:
            lines.append("COMPETITORS (use these names in cross-shop / competitive talk tracks):")
            for comp in comps[:6]:
                name = (comp.name or "").strip()
                pos = (comp.positioning or "").strip()
                diff = (comp.our_differentiator or "").strip()
                line = f"- {name}"
                if pos:
                    line += f": {_clip_context(pos, 200)}"
                lines.append(line)
                if diff:
                    lines.append(f"  Our edge vs them: {_clip_context(diff, 200)}")
            lines.append(f"BUYER ROLE: {who}")

    elif aid == "pricing":
        if (wire.pricing_context or "").strip():
            lines.append(f"PRICING CONTEXT: {_clip_context(wire.pricing_context)}")
        if wire.deal_size_avg is not None:
            lines.append(f"AVERAGE DEAL SIZE: {wire.deal_size_avg}")
        if wire.sales_cycle_days is not None:
            lines.append(f"SALES CYCLE (days): {wire.sales_cycle_days}")
        lines.append(f"TYPICAL BUYER: {who}")

    elif aid == "product":
        if company:
            lines.append(f"COMPANY: {company}")
        if product:
            lines.append(f"PRODUCT / OFFER: {_clip_context(product)}")

    elif aid == "value":
        values = [str(v).strip() for v in (wire.value_propositions or []) if str(v).strip()]
        if values:
            lines.append("VALUE PROPOSITIONS:\n" + "\n".join(f"- {v}" for v in values[:8]))

    elif aid == "method":
        if (wire.sales_methodology or "").strip():
            lines.append(f"SALES METHODOLOGY: {_clip_context(wire.sales_methodology)}")

    elif aid == "industry":
        if (wire.industry or "").strip():
            lines.append(f"INDUSTRY: {wire.industry}")

    elif aid == "policies":
        blob = "\n".join(
            p
            for p in ((wire.company_playbook or "").strip(), (wire.winning_patterns or "").strip())
            if p
        )
        if blob:
            lines.append(f"COMPANY POLICIES AND RULES:\n{_clip_context(blob, 4000)}")
        lines.append(
            "Build the hardest realistic pushback a prospect would use against these policies."
        )

    elif aid == "company":
        if company:
            lines.append(f"COMPANY: {company}")
        playbook = (wire.company_playbook or "").strip()
        if playbook:
            lines.append(f"COMPANY KNOWLEDGE:\n{_clip_context(playbook, 4000)}")
        if product:
            lines.append(f"PRODUCTS AND SERVICES: {_clip_context(product)}")

    if not lines:
        if product:
            lines.append(f"PRODUCT / OFFER: {_clip_context(product)}")
        elif company:
            lines.append(f"COMPANY: {company}")
        else:
            lines.append(f"FOCUS TOPIC: {area.label}")

    return "\n".join(lines)
