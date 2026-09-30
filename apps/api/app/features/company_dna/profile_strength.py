"""Profile strength gap analysis and guided LLM fill for Company Information."""

from __future__ import annotations

import logging
from typing import Any, Dict, List, Literal, Optional, Tuple

from app.features.company_dna.schemas import (
    CompanyDnaPatch,
    CompanyDnaWire,
    CompetitorItem,
    IcpProfile,
    LibraryHatchWizardMessage,
    ObjectionItem,
    ProfileStrengthGapItem,
    ProfileStrengthGapsResponse,
    ProfileStrengthStepRequest,
    ProfileStrengthStepResponse,
)
from app.features.hatch_ai.llm import openai_chat_json

logger = logging.getLogger(__name__)

_DIMENSION_WEIGHTS: Dict[str, float] = {
    "product": 0.22,
    "objections": 0.22,
    "icp": 0.22,
    "competitors": 0.18,
    "pricing": 0.16,
}

_DIMENSION_LABELS: Dict[str, str] = {
    "product": "Offer & narrative",
    "objections": "Objections & pushback",
    "icp": "ICP & buyers",
    "competitors": "Competitive positioning",
    "pricing": "Pricing context",
}


def _clip(s: str | None, n: int) -> str:
    t = (s or "").strip()
    if len(t) <= n:
        return t
    return t[: n - 1] + "…"


def _source_counts(wire: CompanyDnaWire) -> Tuple[int, int, int, int]:
    sf = wire.source_files if isinstance(wire.source_files, list) else []
    urls = docs = crm = 0
    for raw in sf:
        if not isinstance(raw, dict):
            continue
        typ = str(raw.get("type") or "").lower()
        src = str(raw.get("source") or "").lower()
        if typ == "url" or src == "web":
            urls += 1
        elif typ in ("pdf", "doc", "docx"):
            docs += 1
        elif src in ("hubspot", "salesforce"):
            crm += 1
    return urls, docs, crm, len(sf)


def _product_missing_hints(wire: CompanyDnaWire) -> List[str]:
    hints: List[str] = []
    urls, docs, crm, _total = _source_counts(wire)
    if urls == 0:
        hints.append("Link your company website or a public product page")
    if docs == 0:
        hints.append("Upload a product deck, one-pager, or sales PDF")
    if crm == 0:
        hints.append("Connect CRM or add call notes for live deal language")
    if not (wire.product_description or "").strip():
        hints.append("Add a clear product / offer description")
    if not (wire.company_name or "").strip():
        hints.append("Confirm company name")
    if not (wire.industry or "").strip():
        hints.append("Set your industry")
    vps = [v for v in (wire.value_propositions or []) if str(v).strip()]
    if len(vps) < 2:
        hints.append("Capture 2+ value propositions or proof points")
    return hints[:6]


def _objections_missing_hints(wire: CompanyDnaWire) -> List[str]:
    obs = wire.objections or []
    n = len(obs)
    hints: List[str] = []
    if n == 0:
        hints.append("List the top objections reps hear on calls")
    elif n < 3:
        hints.append(f"Add {3 - n} more common objections (aim for at least 3–5)")
    elif n < 5:
        hints.append("Add 1–2 more objections for fuller drill coverage")
    empty_rebuttals = sum(1 for o in obs if not (getattr(o, "ai_response", "") or "").strip())
    if empty_rebuttals and n:
        hints.append(f"Add talk-track responses for {empty_rebuttals} objection(s)")
    return hints[:5]


def _icp_missing_hints(wire: CompanyDnaWire) -> List[str]:
    icp = wire.icp or IcpProfile()
    hints: List[str] = []
    if not (icp.description or "").strip():
        hints.append("Describe your ideal customer profile")
    if not (icp.buyer_role or "").strip():
        hints.append("Name the primary buyer role (e.g. VP Sales, HR Director)")
    pains = [p for p in (icp.pain_points or []) if str(p).strip()]
    if len(pains) < 2:
        hints.append("Add at least 2 concrete buyer pain points")
    goals = [g for g in (icp.goals or []) if str(g).strip()]
    if len(goals) < 1:
        hints.append("Add trigger events or goals that drive purchases")
    if not (icp.company_size or "").strip():
        hints.append("Note typical company size or segment")
    return hints[:5]


def _competitors_missing_hints(wire: CompanyDnaWire) -> List[str]:
    comps = wire.competitors or []
    hints: List[str] = []
    if not comps:
        hints.append("Name your top 2–3 competitors")
        return hints
    missing_diff = [c for c in comps if not (getattr(c, "our_differentiator", "") or "").strip()]
    thin_intel = [
        c
        for c in comps
        if (getattr(c, "our_differentiator", "") or "").strip()
        and int(getattr(c, "intel_score", 0) or 0) < 60
    ]
    if missing_diff:
        names = ", ".join(c.name for c in missing_diff[:3] if c.name)
        hints.append(
            f"Add differentiators for {len(missing_diff)} competitor(s)"
            + (f" ({names})" if names else "")
        )
    elif thin_intel:
        hints.append("Deepen competitive intel (positioning / win themes) for listed rivals")
    if len(comps) < 2:
        hints.append("Add at least one more competitor you lose to")
    return hints[:5]


def _pricing_missing_hints(wire: CompanyDnaWire) -> List[str]:
    if (wire.pricing_context or "").strip():
        return []
    hints = ["Describe pricing model, typical ACV, and how reps talk about price"]
    if wire.deal_size_avg:
        hints.append("Expand deal-size context beyond the ACV number alone")
    return hints[:3]


_HINT_BUILDERS = {
    "product": _product_missing_hints,
    "objections": _objections_missing_hints,
    "icp": _icp_missing_hints,
    "competitors": _competitors_missing_hints,
    "pricing": _pricing_missing_hints,
}


def compute_profile_strength_gaps(wire: CompanyDnaWire) -> ProfileStrengthGapsResponse:
    hs = wire.health_scores
    overall = max(0, min(100, int(hs.overall or 0)))
    gaps: List[ProfileStrengthGapItem] = []

    for dim, weight in _DIMENSION_WEIGHTS.items():
        score = max(0, min(100, int(getattr(hs, dim, 0) or 0)))
        hints_fn = _HINT_BUILDERS.get(dim)
        missing = hints_fn(wire) if hints_fn else []
        # Skip dimensions that are both fully scored and have nothing missing.
        if score >= 100 and not missing:
            continue
        if score >= 100:
            continue
        if not missing:
            # Soft-complete: high score with no concrete missing hints — don't keep nagging.
            if score >= 85:
                continue
            missing = [f"Strengthen {_DIMENSION_LABELS.get(dim, dim)}"]
        potential = int(round(weight * (100 - score)))
        gaps.append(
            ProfileStrengthGapItem(
                dimension=dim,  # type: ignore[arg-type]
                label=_DIMENSION_LABELS.get(dim, dim),
                score=score,
                weight_pct=int(round(weight * 100)),
                potential_gain=potential,
                missing=missing,
            )
        )

    gaps.sort(key=lambda g: (-g.potential_gain, g.score))
    admin = [str(g).strip() for g in (wire.admin_gaps or []) if str(g).strip()][:4]

    return ProfileStrengthGapsResponse(
        overall=overall,
        remaining=max(0, 100 - overall),
        health_scores=hs,
        gaps=gaps,
        coach_tips=admin,
    )


def _dna_context_for_wizard(wire: CompanyDnaWire, gaps: ProfileStrengthGapsResponse) -> str:
    icp = wire.icp or IcpProfile()
    lines = [
        f"Company: {wire.company_name or 'Unknown'}",
        f"Industry: {wire.industry or '—'}",
        f"Profile strength: {gaps.overall}% ({gaps.remaining}% to 100%)",
        f"Product: {_clip(wire.product_description, 900) or '—'}",
        f"ICP: {_clip(icp.description, 600) or '—'}",
        f"Buyer role: {icp.buyer_role or '—'}",
        f"Pain points: {', '.join(icp.pain_points[:6]) or '—'}",
        f"Objections count: {len(wire.objections or [])}",
        f"Competitors: {', '.join(c.name for c in (wire.competitors or [])[:6]) or '—'}",
        f"Pricing: {_clip(wire.pricing_context, 400) or '—'}",
        "Priority gaps (weakest first):",
    ]
    for g in gaps.gaps[:5]:
        lines.append(f"- {g.label} ({g.score}%): " + "; ".join(g.missing[:3]))
    urls, docs, crm, total = _source_counts(wire)
    lines.append(f"Sources: {total} total ({urls} URLs, {docs} docs, {crm} CRM)")
    return "\n".join(lines)


def _top_focus_dimension(gaps: ProfileStrengthGapsResponse) -> str:
    if gaps.gaps:
        return gaps.gaps[0].dimension
    return "product"


def _merge_objections(existing: List[ObjectionItem], incoming: List[dict]) -> List[ObjectionItem]:
    seen = {o.text.strip().lower() for o in existing if o.text.strip()}
    out = list(existing)
    for raw in incoming:
        if not isinstance(raw, dict):
            continue
        text = str(raw.get("text") or "").strip()
        if not text or text.lower() in seen:
            continue
        seen.add(text.lower())
        out.append(
            ObjectionItem(
                text=text[:500],
                frequency=raw.get("frequency") or "common",
                ai_response=str(raw.get("ai_response") or "")[:2000],
            )
        )
    return out[:20]


def _merge_competitors(
    existing: List[CompetitorItem], incoming: List[dict]
) -> List[CompetitorItem]:
    by_name = {c.name.strip().lower(): c for c in existing if c.name.strip()}
    for raw in incoming:
        if not isinstance(raw, dict):
            continue
        name = str(raw.get("name") or "").strip()
        if not name:
            continue
        key = name.lower()
        prev = by_name.get(key)
        prev_diff = (prev.our_differentiator if prev else "") or ""
        new_diff = str(raw.get("our_differentiator") or prev_diff)[:800]
        prev_intel = int(prev.intel_score if prev else 0)
        try:
            incoming_intel = int(raw.get("intel_score") or 0)
        except (TypeError, ValueError):
            incoming_intel = 0
        intel = max(prev_intel, incoming_intel)
        # Filling a differentiator should raise intel so health_scores move.
        if new_diff.strip() and (not prev_diff.strip() or intel < 72):
            intel = max(intel, 78)
        if intel <= 0:
            intel = 72
        by_name[key] = CompetitorItem(
            name=name[:160],
            positioning=str(raw.get("positioning") or (prev.positioning if prev else ""))[:800],
            our_differentiator=new_diff,
            intel_score=min(100, intel),
        )
    return list(by_name.values())[:12]


def _heuristic_competitor_diff_patch(
    wire: CompanyDnaWire,
    last_user_text: str,
) -> Optional[CompanyDnaPatch]:
    """If the user answered a differentiator question but the LLM omitted dna_updates, apply it."""
    text = (last_user_text or "").strip()
    if len(text) < 8:
        return None
    comps = list(wire.competitors or [])
    if not comps:
        return None
    need = [c for c in comps if not (c.our_differentiator or "").strip()]
    targets = need if need else comps[:1]
    incoming = []
    for c in targets:
        incoming.append(
            {
                "name": c.name,
                "positioning": c.positioning,
                "our_differentiator": text[:800],
                "intel_score": max(int(c.intel_score or 0), 78),
            }
        )
    merged = _merge_competitors(comps, incoming)
    return CompanyDnaPatch(competitors=merged)


def _patch_from_llm_payload(raw: dict, wire: CompanyDnaWire) -> CompanyDnaPatch:
    patch_data: Dict[str, Any] = {}
    if raw.get("product_description"):
        patch_data["product_description"] = str(raw["product_description"])[:16000]
    if raw.get("pricing_context"):
        patch_data["pricing_context"] = str(raw["pricing_context"])[:4000]
    if raw.get("value_propositions") and isinstance(raw["value_propositions"], list):
        vps = [str(v).strip() for v in raw["value_propositions"] if str(v).strip()]
        if vps:
            patch_data["value_propositions"] = vps[:12]
    if raw.get("icp") and isinstance(raw["icp"], dict):
        cur = (wire.icp or IcpProfile()).model_dump()
        merged = {**cur, **raw["icp"]}
        patch_data["icp"] = IcpProfile.model_validate(merged)
    if raw.get("objections") and isinstance(raw["objections"], list):
        merged = _merge_objections(wire.objections or [], raw["objections"])
        patch_data["objections"] = merged
    if raw.get("competitors") and isinstance(raw["competitors"], list):
        merged = _merge_competitors(wire.competitors or [], raw["competitors"])
        patch_data["competitors"] = merged
    if raw.get("winning_patterns"):
        patch_data["winning_patterns"] = str(raw["winning_patterns"])[:30000]
    return CompanyDnaPatch.model_validate(patch_data)


_SYSTEM = """You help a sales leader strengthen their Company Information profile in SalesNest.
You receive COMPANY_DNA (existing answers — never ask them to repeat what is already clear) and GAPS (what is weak).

Your job each turn:
1) If the latest user message contains new factual answers, extract them into **dna_updates** (merge-friendly; do not wipe existing lists). ALWAYS extract when the user answered the prior ask — empty dna_updates is a failure.
2) Ask **one** focused follow-up question.
3) When the user has supplied enough for the prior gap OR all gaps are effectively covered, set **complete=true**.

CRITICAL — do not loop the same topic:
- If USER_TURN_COUNT >= 1 and the latest user message addressed FOCUS_MISSING (even briefly), your NEXT question MUST target the **next** priority gap from "Priority gaps" that is NOT the same FOCUS_DIMENSION.
- Never rephrase the same differentiator / same missing hint three times. Move on.
- For competitor answers: write dna_updates.competitors with name + our_differentiator (and intel_score >= 78 when a differentiator is provided).

Rules for questions (critical — be specific, never generic):
- BAD: "Tell us more about your company" / "Describe your product" / "What else should we know?"
- GOOD: Name the exact missing field from GAPS.missing and use company context.
- headline must reference the missing gap (e.g. "Buyer pain points still empty").
- subline should cite what already exists so the leader knows you read their DNA.
- suggested_replies: 3–5 short chips grounded in THEIR company/industry/competitors — not generic filler.
- One ask per turn. headline ~8–14 words; subline one helpful hint ~12–22 words.
- question field: empty unless it adds a new constraint beyond headline+subline.
- ui_kind: usually "free_text"; use "multi_select" when listing objections/competitors to pick from.
- dna_updates: only fields you can confidently fill from CONVERSATION + existing DNA. Use:
  - product_description, pricing_context, value_propositions (array of strings)
  - icp: { description, buyer_role, pain_points[], goals[], company_size }
  - objections: [{ text, frequency, ai_response }]
  - competitors: [{ name, positioning, our_differentiator, intel_score }]
- Never invent competitors or objections not implied by the user or DNA.
- complete=true only when remaining gaps for focus_dimension are addressed OR user explicitly says they are done.

Return STRICT JSON:
{
  "complete": boolean,
  "headline": string,
  "subline": string,
  "question": string,
  "ui_kind": "free_text" | "single_select" | "multi_select",
  "suggested_replies": string[],
  "placeholder": string,
  "assistant_message": string (max 14 words, optional),
  "dna_updates": object (fields to merge, may be {}),
  "applied_summary": string (when dna_updates non-empty: one line what you saved, max 120 chars)
}"""


async def run_profile_strength_step(
    wire: CompanyDnaWire,
    body: ProfileStrengthStepRequest,
) -> Tuple[ProfileStrengthStepResponse, Optional[CompanyDnaPatch]]:
    gaps = compute_profile_strength_gaps(wire)
    focus = body.focus_dimension or _top_focus_dimension(gaps)
    if not gaps.gaps:
        return (
            ProfileStrengthStepResponse(
                complete=True,
                headline="Profile is at 100%",
                subline="Your Company Information covers all core dimensions.",
                assistant_message="Nothing left to fill.",
                overall=gaps.overall,
                remaining=0,
                focus_dimension=focus,
            ),
            None,
        )

    if gaps.remaining <= 0:
        return (
            ProfileStrengthStepResponse(
                complete=True,
                headline="Profile strength is complete",
                subline="All core dimensions are fully covered.",
                overall=gaps.overall,
                remaining=0,
                focus_dimension=focus,
            ),
            None,
        )

    user_turns = sum(1 for m in body.messages if m.role == "user")
    if user_turns >= 12:
        return (
            ProfileStrengthStepResponse(
                complete=True,
                headline="Session complete",
                subline="We saved your answers — review cards or add sources anytime.",
                overall=gaps.overall,
                remaining=gaps.remaining,
                focus_dimension=focus,
            ),
            None,
        )

    # After the first answer, stop pinning the opening focus so we advance to the
    # next weakest gap instead of looping the same topic.
    if user_turns >= 1:
        focus = _top_focus_dimension(gaps)

    ctx = _dna_context_for_wizard(wire, gaps)
    convo_lines: List[str] = []
    for m in body.messages[-24:]:
        convo_lines.append(f"{m.role.upper()}: {m.content[:4000]}")

    focus_gap = next(
        (g for g in gaps.gaps if g.dimension == focus), gaps.gaps[0] if gaps.gaps else None
    )
    focus_missing = (
        "; ".join((focus_gap.missing if focus_gap else [])[:4]) or "strengthen this area"
    )
    focus_label = focus_gap.label if focus_gap else focus
    next_gaps = [g for g in gaps.gaps if g.dimension != focus][:3]
    next_gap_lines = (
        "\n".join(f"- {g.dimension} / {g.label}: " + "; ".join(g.missing[:2]) for g in next_gaps)
        or "- (none — profile nearly complete)"
    )

    user_blob = f"""COMPANY_DNA:
{ctx}

FOCUS_DIMENSION: {focus} ({focus_label})
FOCUS_MISSING: {focus_missing}
USER_TURN_COUNT: {user_turns}
NEXT_GAPS_IF_FOCUS_ADDRESSED:
{next_gap_lines}

If USER_TURN_COUNT is 0: ask about FOCUS_MISSING.
If USER_TURN_COUNT >= 1: extract dna_updates from the latest user answer, then ask about the first NEXT_GAPS item (do not repeat FOCUS_DIMENSION).

CONVERSATION:
{chr(10).join(convo_lines) if convo_lines else "(starting — no user answers yet)"}"""

    try:
        raw = await openai_chat_json(
            system=_SYSTEM,
            user=user_blob,
            model=None,
            temperature=0.35,
        )
    except Exception:
        logger.warning("profile_strength_llm_failed", exc_info=True)
        g0 = gaps.gaps[0]
        return (
            ProfileStrengthStepResponse(
                complete=False,
                headline=f"Tell us about {g0.label.lower()}",
                subline=g0.missing[0] if g0.missing else "Share what reps should know.",
                suggested_replies=[],
                overall=gaps.overall,
                remaining=gaps.remaining,
                focus_dimension=focus,
            ),
            None,
        )

    if not isinstance(raw, dict):
        raw = {}

    dna_raw = raw.get("dna_updates")
    patch: Optional[CompanyDnaPatch] = None
    if isinstance(dna_raw, dict) and dna_raw:
        try:
            patch = _patch_from_llm_payload(dna_raw, wire)
            if not patch.model_dump(exclude_none=True):
                patch = None
        except Exception:
            logger.warning("profile_strength_patch_parse_failed", exc_info=True)
            patch = None

    # Safety net: user answered a competitor/differentiator ask but LLM omitted dna_updates.
    if user_turns >= 1 and (focus == "competitors" or body.focus_dimension == "competitors"):
        last_user = next((m.content for m in reversed(body.messages) if m.role == "user"), "")
        needs_diff = any(not (c.our_differentiator or "").strip() for c in (wire.competitors or []))
        patch_has_comps = bool(patch and patch.competitors)
        if last_user and needs_diff and not patch_has_comps:
            heuristic = _heuristic_competitor_diff_patch(wire, last_user)
            if heuristic is not None:
                patch = heuristic
                if not str(raw.get("applied_summary") or "").strip():
                    raw["applied_summary"] = "Saved competitor differentiator from your answer."

    # Also apply heuristic when LLM returned competitors without differentiators filled
    # but the user clearly provided differentiator text while focused on competitors.
    if (
        user_turns >= 1
        and patch
        and patch.competitors
        and (focus == "competitors" or body.focus_dimension == "competitors")
    ):
        last_user = next((m.content for m in reversed(body.messages) if m.role == "user"), "")
        if last_user and len(last_user.strip()) >= 8:
            still_empty = [c for c in patch.competitors if not (c.our_differentiator or "").strip()]
            if still_empty:
                incoming = [
                    {
                        "name": c.name,
                        "positioning": c.positioning,
                        "our_differentiator": last_user.strip()[:800],
                        "intel_score": max(int(c.intel_score or 0), 78),
                    }
                    for c in patch.competitors
                ]
                patch = CompanyDnaPatch(
                    **{
                        **patch.model_dump(exclude_none=True),
                        "competitors": _merge_competitors(wire.competitors or [], incoming),
                    }
                )

    complete = bool(raw.get("complete")) and (gaps.remaining <= 5 or user_turns >= 3)

    ui_kind = raw.get("ui_kind") or "free_text"
    if ui_kind not in ("free_text", "single_select", "multi_select"):
        ui_kind = "free_text"

    replies_raw = raw.get("suggested_replies")
    replies: List[str] = []
    if isinstance(replies_raw, list):
        replies = [str(r).strip() for r in replies_raw if str(r).strip()][:6]

    # Prefer advancing the reported focus when we already have a user answer.
    response_focus = focus
    if user_turns >= 1 and next_gaps:
        response_focus = next_gaps[0].dimension

    return (
        ProfileStrengthStepResponse(
            complete=complete,
            headline=str(raw.get("headline") or "")[:240],
            subline=str(raw.get("subline") or "")[:400],
            question=str(raw.get("question") or "")[:400],
            ui_kind=ui_kind,  # type: ignore[arg-type]
            suggested_replies=replies,
            placeholder=str(raw.get("placeholder") or "")[:200],
            assistant_message=str(raw.get("assistant_message") or "")[:200],
            applied_summary=str(raw.get("applied_summary") or "")[:240],
            overall=gaps.overall,
            remaining=gaps.remaining,
            focus_dimension=response_focus,  # type: ignore[arg-type]
        ),
        patch,
    )
