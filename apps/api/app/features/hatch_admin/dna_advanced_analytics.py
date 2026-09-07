"""Advanced DNA analytics: quality, coverage, freshness, performance correlation."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.company_dna.schemas import CompanyDnaWire, CompetitorItem, ObjectionItem
from app.features.hatch_admin.admin_analytics_schemas import (
    DnaCoverageAreaRow,
    DnaCoverageResponse,
    DnaFixNextItem,
    DnaFreshnessAreaRow,
    DnaFreshnessResponse,
    DnaPerformanceAreaRow,
    DnaPerformanceResponse,
    DnaQualityAreaRow,
    DnaQualityResponse,
)
from app.models.hatch_courses import HatchCourse
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_modules import HatchModule
from app.models.playground_scenarios import PlaygroundScenario
from app.models.profiles import Profile
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

DNA_AREAS: list[tuple[str, str]] = [
    ("product", "Product"),
    ("objections", "Objections"),
    ("icp", "ICP"),
    ("competitors", "Competitors"),
    ("pricing", "Pricing"),
]

# Focus chip id prefixes / ids → DNA area key
_FOCUS_TO_AREA: dict[str, str] = {
    "product": "product",
    "value": "product",
    "method": "product",
    "industry": "product",
    "objections": "objections",
    "competitors": "competitors",
    "pricing": "pricing",
    "icp-role": "icp",
    "pains": "icp",
}

_BLOCK_TYPE_TO_AREA: list[tuple[str, str]] = [
    ("objection", "objections"),
    ("icp", "icp"),
    ("pitch", "product"),
    ("company", "product"),
    ("mission", "product"),
    ("value", "product"),
    ("competitor", "competitors"),
    ("pricing", "pricing"),
    ("price", "pricing"),
]


def _aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _days_since(dt: Optional[datetime], now: datetime) -> Optional[int]:
    dt = _aware(dt)
    if dt is None:
        return None
    return max(0, int((now - dt).total_seconds() // 86400))


def _focus_id_to_area(fid: str) -> Optional[str]:
    key = (fid or "").strip().lower()
    if not key:
        return None
    if key in _FOCUS_TO_AREA:
        return _FOCUS_TO_AREA[key]
    if key.startswith("pain-"):
        return "icp"
    if key.startswith("comp-"):
        return "competitors"
    for prefix, area in (
        ("objection", "objections"),
        ("competitor", "competitors"),
        ("pricing", "pricing"),
        ("product", "product"),
        ("icp", "icp"),
        ("value", "product"),
    ):
        if key.startswith(prefix):
            return area
    return None


def _quality_label(score: int) -> str:
    if score >= 70:
        return "Detailed"
    if score >= 40:
        return "Basic"
    return "Thin"


def _has_number(text: str) -> bool:
    return bool(re.search(r"\d", text or ""))


def score_dna_quality(wire: CompanyDnaWire, completeness: dict[str, int]) -> DnaQualityResponse:
    """Content-depth quality per DNA area (not just field fill)."""
    rows: list[DnaQualityAreaRow] = []
    fix_next: list[DnaFixNextItem] = []

    # --- Product ---
    desc = (wire.product_description or "").strip()
    props = [p for p in (wire.value_propositions or []) if str(p).strip()]
    product_q = 0
    if len(desc) >= 120:
        product_q += 45
    elif len(desc) >= 40:
        product_q += 25
    elif desc:
        product_q += 10
    product_q += min(40, len(props) * 15)
    if (wire.company_name or "").strip():
        product_q += 5
    product_q = min(100, product_q)
    product_detail = (
        f"{len(desc)} char pitch · {len(props)} value prop{'' if len(props) == 1 else 's'}"
    )
    rows.append(
        DnaQualityAreaRow(
            key="product",
            label="Product",
            completeness_pct=int(completeness.get("product") or 0),
            quality_pct=product_q,
            quality_label=_quality_label(product_q),
            detail=product_detail,
            metrics={
                "description_chars": len(desc),
                "value_propositions": len(props),
            },
        )
    )
    if not desc or len(desc) < 40:
        fix_next.append(
            DnaFixNextItem(
                area="product",
                kind="quality",
                priority=1,
                title="Product pitch is thin",
                detail="Add a real product description (who you help and why) — not just a product name.",
            )
        )
    elif len(props) < 2:
        fix_next.append(
            DnaFixNextItem(
                area="product",
                kind="quality",
                priority=2,
                title="Add value propositions",
                detail="Product has a description but fewer than 2 value props — add concrete outcomes reps can pitch.",
            )
        )

    # --- Objections ---
    objs = list(wire.objections or [])
    with_rebuttal = [
        o
        for o in objs
        if isinstance(o, ObjectionItem) and len((o.ai_response or "").strip()) >= 20
    ]
    n_obj = len(objs)
    n_reb = len(with_rebuttal)
    reb_pct = round(100 * n_reb / n_obj) if n_obj else 0
    obj_q = 0
    if n_obj >= 5:
        obj_q += 35
    elif n_obj >= 3:
        obj_q += 25
    elif n_obj >= 1:
        obj_q += 12
    obj_q += min(55, int(reb_pct * 0.55))
    if n_obj and reb_pct >= 70:
        obj_q = min(100, obj_q + 10)
    obj_q = min(100, obj_q)
    rows.append(
        DnaQualityAreaRow(
            key="objections",
            label="Objections",
            completeness_pct=int(completeness.get("objections") or 0),
            quality_pct=obj_q,
            quality_label=_quality_label(obj_q),
            detail=f"{n_obj} listed · {n_reb} with rebuttals ({reb_pct}%)",
            metrics={
                "count": n_obj,
                "with_rebuttals": n_reb,
                "rebuttal_pct": reb_pct,
            },
        )
    )
    if n_obj == 0:
        fix_next.append(
            DnaFixNextItem(
                area="objections",
                kind="completeness",
                priority=1,
                title="Objections section is empty",
                detail="Add your top field objections so Training Hub can build drills.",
            )
        )
    elif n_reb == 0:
        fix_next.append(
            DnaFixNextItem(
                area="objections",
                kind="quality",
                priority=1,
                title="Objections lack rebuttals",
                detail="Your objections are listed but none have rebuttals — add how reps should respond to each one.",
            )
        )
    elif reb_pct < 50:
        fix_next.append(
            DnaFixNextItem(
                area="objections",
                kind="quality",
                priority=2,
                title="Most objections lack rebuttals",
                detail=f"Only {n_reb} of {n_obj} objections have responses — fill talk tracks for the rest.",
            )
        )

    # --- ICP ---
    icp = wire.icp
    pains = [p for p in (icp.pain_points or []) if str(p).strip()]
    goals = [g for g in (icp.goals or []) if str(g).strip()]
    has_role = bool((icp.buyer_role or "").strip())
    has_desc = bool((icp.description or "").strip())
    has_size = bool((icp.company_size or "").strip())
    icp_q = 0
    if has_desc:
        icp_q += 20
    if has_role:
        icp_q += 25
    if len(pains) >= 2:
        icp_q += 30
    elif len(pains) == 1:
        icp_q += 15
    if goals:
        icp_q += 15
    if has_size:
        icp_q += 10
    icp_q = min(100, icp_q)
    rows.append(
        DnaQualityAreaRow(
            key="icp",
            label="ICP",
            completeness_pct=int(completeness.get("icp") or 0),
            quality_pct=icp_q,
            quality_label=_quality_label(icp_q),
            detail=(
                f"{'Buyer role · ' if has_role else ''}"
                f"{len(pains)} pain point{'' if len(pains) == 1 else 's'} · "
                f"{len(goals)} goal{'' if len(goals) == 1 else 's'}"
            ),
            metrics={
                "buyer_role": has_role,
                "pain_points": len(pains),
                "goals": len(goals),
                "has_description": has_desc,
            },
        )
    )
    if not has_role and not pains:
        fix_next.append(
            DnaFixNextItem(
                area="icp",
                kind="quality",
                priority=1,
                title="ICP is too generic",
                detail="Add a buyer role and specific pain points — not just a mid-market B2B blurb.",
            )
        )
    elif has_role and len(pains) < 2:
        fix_next.append(
            DnaFixNextItem(
                area="icp",
                kind="quality",
                priority=2,
                title="ICP needs more pain points",
                detail="Buyer role is set but pain points are thin — add at least 2 concrete pains.",
            )
        )

    # --- Competitors ---
    comps = [c for c in (wire.competitors or []) if (c.name or "").strip()]
    with_diff = [
        c
        for c in comps
        if isinstance(c, CompetitorItem) and len((c.our_differentiator or "").strip()) >= 12
    ]
    n_comp = len(comps)
    n_diff = len(with_diff)
    diff_pct = round(100 * n_diff / n_comp) if n_comp else 0
    comp_q = 0
    if n_comp >= 3:
        comp_q += 35
    elif n_comp >= 1:
        comp_q += 18
    comp_q += min(50, int(diff_pct * 0.5))
    positioned = sum(
        1
        for c in comps
        if isinstance(c, CompetitorItem) and len((c.positioning or "").strip()) >= 12
    )
    if positioned:
        comp_q = min(100, comp_q + 10)
    comp_q = min(100, comp_q)
    rows.append(
        DnaQualityAreaRow(
            key="competitors",
            label="Competitors",
            completeness_pct=int(completeness.get("competitors") or 0),
            quality_pct=comp_q,
            quality_label=_quality_label(comp_q),
            detail=f"{n_comp} named · {n_diff} with differentiators",
            metrics={
                "count": n_comp,
                "with_differentiators": n_diff,
                "differentiator_pct": diff_pct,
            },
        )
    )
    if n_comp == 0:
        fix_next.append(
            DnaFixNextItem(
                area="competitors",
                kind="completeness",
                priority=1,
                title="Competitors section is empty",
                detail="Add your top 3 competitors with how you win against each.",
            )
        )
    elif n_diff == 0:
        fix_next.append(
            DnaFixNextItem(
                area="competitors",
                kind="quality",
                priority=1,
                title="Competitors are names only",
                detail="Competitors are listed but none have differentiators — add how you win vs each.",
            )
        )

    # --- Pricing ---
    pricing = (wire.pricing_context or "").strip()
    thin_phrases = ("contact us", "call for pricing", "tbd", "n/a", "na")
    is_thin_phrase = pricing.lower() in thin_phrases or (
        len(pricing) < 20 and not _has_number(pricing) and wire.deal_size_avg is None
    )
    price_q = 0
    if pricing and not is_thin_phrase:
        price_q += 35 if len(pricing) >= 40 else 20
        if _has_number(pricing):
            price_q += 35
    if wire.deal_size_avg:
        price_q += 20
    if wire.sales_cycle_days:
        price_q += 10
    price_q = min(100, price_q)
    rows.append(
        DnaQualityAreaRow(
            key="pricing",
            label="Pricing",
            completeness_pct=int(completeness.get("pricing") or 0),
            quality_pct=price_q,
            quality_label=_quality_label(price_q),
            detail=(
                "Has figures"
                if _has_number(pricing) or wire.deal_size_avg
                else ("Text only" if pricing else "Empty")
            ),
            metrics={
                "pricing_chars": len(pricing),
                "has_figures": bool(_has_number(pricing) or wire.deal_size_avg),
                "deal_size_avg": wire.deal_size_avg,
            },
        )
    )
    if not pricing or is_thin_phrase:
        fix_next.append(
            DnaFixNextItem(
                area="pricing",
                kind="quality",
                priority=2,
                title="Pricing lacks real numbers",
                detail="Add a pricing model with actual figures (ACV, packages, or ranges) — not just “contact us”.",
            )
        )

    # Sort fix next by priority, cap 4
    fix_next.sort(key=lambda x: (x.priority, x.area))
    return DnaQualityResponse(areas=rows, fix_next=fix_next[:4])


def build_dna_coverage(
    db: Session,
    organization_id: UUID,
    wire: CompanyDnaWire,
) -> DnaCoverageResponse:
    """Cross-ref DNA content vs scenarios / course blocks / voice sessions."""
    # DNA item counts per area
    dna_counts = {
        "product": 1
        if (wire.product_description or "").strip() or wire.value_propositions
        else 0,
        "objections": len([o for o in (wire.objections or []) if (o.text or "").strip()]),
        "icp": max(
            1 if (wire.icp.buyer_role or wire.icp.description or "").strip() else 0,
            len([p for p in (wire.icp.pain_points or []) if str(p).strip()]),
        ),
        "competitors": len([c for c in (wire.competitors or []) if (c.name or "").strip()]),
        "pricing": 1 if (wire.pricing_context or "").strip() or wire.deal_size_avg else 0,
    }

    scenario_counts = {k: 0 for k, _ in DNA_AREAS}
    scenarios = (
        db.query(PlaygroundScenario)
        .filter(
            PlaygroundScenario.organization_id == organization_id,
            PlaygroundScenario.is_active.is_(True),
        )
        .all()
    )
    for sc in scenarios:
        tags = sc.tags if isinstance(sc.tags, list) else []
        areas_hit: set[str] = set()
        for tag in tags:
            area = _focus_id_to_area(str(tag))
            if area:
                areas_hit.add(area)
        # Also scan title/description lightly for keywords if no tags
        if not areas_hit:
            blob = f"{sc.title or ''} {sc.description or ''}".lower()
            for needle, area in (
                ("objection", "objections"),
                ("competitor", "competitors"),
                ("pricing", "pricing"),
                ("price", "pricing"),
                ("icp", "icp"),
                ("buyer", "icp"),
                ("product", "product"),
            ):
                if needle in blob:
                    areas_hit.add(area)
        for area in areas_hit:
            scenario_counts[area] = scenario_counts.get(area, 0) + 1

    course_counts = {k: 0 for k, _ in DNA_AREAS}
    course_ids = [
        r[0]
        for r in db.query(HatchCourse.id)
        .filter(HatchCourse.organization_id == organization_id)
        .all()
    ]
    if course_ids:
        blocks = (
            db.query(HatchModuleContentBlock.block_type, HatchModuleContentBlock.title)
            .join(HatchModule, HatchModule.id == HatchModuleContentBlock.module_id)
            .filter(HatchModule.course_id.in_(course_ids))
            .all()
        )
        for block_type, title in blocks:
            blob = f"{block_type or ''} {title or ''}".lower()
            for needle, area in _BLOCK_TYPE_TO_AREA:
                if needle in blob:
                    course_counts[area] = course_counts.get(area, 0) + 1
                    break

    voice_counts = {k: 0 for k, _ in DNA_AREAS}
    sessions = (
        db.query(TrainingSession.session_metadata)
        .join(Profile, Profile.id == TrainingSession.user_id)
        .filter(Profile.organization_id == organization_id)
        .limit(2000)
        .all()
    )
    for (meta,) in sessions:
        if not isinstance(meta, dict):
            continue
        areas_hit: set[str] = set()
        fid = meta.get("dna_focus_id")
        if fid:
            a = _focus_id_to_area(str(fid))
            if a:
                areas_hit.add(a)
        for sid in meta.get("scenario_focus_ids") or []:
            a = _focus_id_to_area(str(sid))
            if a:
                areas_hit.add(a)
        for area in areas_hit:
            voice_counts[area] = voice_counts.get(area, 0) + 1

    highlights: list[str] = []
    rows: list[DnaCoverageAreaRow] = []
    for key, label in DNA_AREAS:
        dna_n = dna_counts.get(key, 0)
        sc_n = scenario_counts.get(key, 0)
        co_n = course_counts.get(key, 0)
        vo_n = voice_counts.get(key, 0)
        unused = max(0, dna_n - sc_n) if key == "objections" and dna_n > sc_n else None
        rows.append(
            DnaCoverageAreaRow(
                key=key,
                label=label,
                dna_items=dna_n,
                courses=co_n,
                scenarios=sc_n,
                voice_prompts=vo_n,
                unused_items=unused,
            )
        )
        if key == "objections" and dna_n > 0 and sc_n < dna_n:
            highlights.append(
                f"You have {dna_n} objections in DNA but only {sc_n} appear in any Training Hub scenario"
                + (f" — {dna_n - sc_n} are unused" if dna_n > sc_n else "")
            )
        if key == "icp" and dna_n >= 3 and sc_n <= 1:
            highlights.append(
                f"ICP has {dna_n} signals but courses/scenarios only reference {sc_n}"
            )
        if dna_n > 0 and sc_n == 0 and co_n == 0:
            highlights.append(f"{label} has DNA content but no training coverage yet")

    return DnaCoverageResponse(
        areas=rows,
        highlights=highlights[:4],
        field_level_provenance=False,
        notes="Scenario coverage uses tags/focus ids; course coverage uses block_type heuristics. Competitors/pricing course mapping is approximate.",
    )


def build_dna_freshness(
    wire: CompanyDnaWire,
    dna_row_updated_at: Optional[datetime],
    dna_built_at: Optional[datetime],
    ai_insights: Any,
) -> DnaFreshnessResponse:
    """Per-area freshness proxies (no field-level timestamps exist)."""
    now = datetime.now(timezone.utc)
    updated = _aware(dna_row_updated_at) or _aware(wire.last_updated_at)
    built = _aware(dna_built_at) or _aware(wire.dna_built_at)

    # Infer overall source
    sources = wire.source_files or []
    has_crm = False
    has_upload = False
    latest_source_at: Optional[datetime] = None
    for sf in sources:
        if not isinstance(sf, dict):
            continue
        src = str(sf.get("source") or "").lower()
        if src in ("hubspot", "salesforce", "followupboss", "fub"):
            has_crm = True
        if src in ("upload", "web") or str(sf.get("type") or "") in ("pdf", "doc", "text", "url"):
            has_upload = True
        added = sf.get("added_at")
        if isinstance(added, datetime):
            latest_source_at = max(latest_source_at, _aware(added)) if latest_source_at else _aware(added)
        elif isinstance(added, str):
            try:
                parsed = _aware(datetime.fromisoformat(added.replace("Z", "+00:00")))
                if parsed:
                    latest_source_at = (
                        max(latest_source_at, parsed) if latest_source_at else parsed
                    )
            except ValueError:
                pass

    crm_enrichment_at: Optional[datetime] = None
    if isinstance(ai_insights, dict):
        crm = ai_insights.get("crm_enrichment")
        if isinstance(crm, dict):
            has_crm = True
            raw = crm.get("analyzed_at")
            if isinstance(raw, str):
                try:
                    crm_enrichment_at = _aware(
                        datetime.fromisoformat(raw.replace("Z", "+00:00"))
                    )
                except ValueError:
                    pass
            elif isinstance(raw, datetime):
                crm_enrichment_at = _aware(raw)

    if has_crm and has_upload:
        source_label = "CRM + documents"
    elif has_crm:
        source_label = "CRM sync"
    elif has_upload:
        source_label = "Document upload"
    else:
        source_label = "Manual edit"

    days = _days_since(updated, now)
    if days is None:
        stale = "unknown"
    elif days > 90:
        stale = "likely_stale"
    elif days > 60:
        stale = "may_be_outdated"
    else:
        stale = "fresh"

    # Same proxy date for all areas — honest about missing field-level tracking
    areas = [
        DnaFreshnessAreaRow(
            key=key,
            label=label,
            last_updated_at=updated,
            days_since_update=days,
            source=source_label,
            stale_status=stale,
        )
        for key, label in DNA_AREAS
    ]

    return DnaFreshnessResponse(
        areas=areas,
        overall_updated_at=updated,
        dna_built_at=built,
        crm_enrichment_at=crm_enrichment_at,
        latest_source_file_at=latest_source_at,
        field_level_tracking=False,
        notes="Field-level provenance is not stored — all areas share company_dna.updated_at plus CRM/source_files proxies.",
    )


def build_dna_performance(
    db: Session,
    organization_id: UUID,
    quality: DnaQualityResponse,
) -> DnaPerformanceResponse:
    """Correlate DNA strength with avg practice scores by focus area."""
    completeness = {a.key: a.completeness_pct for a in quality.areas}
    quality_pct = {a.key: a.quality_pct for a in quality.areas}

    # Aggregate session scores by DNA area
    score_sums: dict[str, float] = {k: 0.0 for k, _ in DNA_AREAS}
    score_counts: dict[str, int] = {k: 0 for k, _ in DNA_AREAS}

    rows_q = (
        db.query(TrainingSession.session_metadata, SessionScore.overall_score)
        .join(SessionScore, SessionScore.session_id == TrainingSession.id)
        .join(Profile, Profile.id == TrainingSession.user_id)
        .filter(
            Profile.organization_id == organization_id,
            TrainingSession.status == "completed",
            SessionScore.overall_score.isnot(None),
        )
        .limit(3000)
        .all()
    )

    for meta, overall in rows_q:
        if overall is None:
            continue
        try:
            score = float(overall)
        except (TypeError, ValueError):
            continue
        areas_hit: set[str] = set()
        if isinstance(meta, dict):
            fid = meta.get("dna_focus_id")
            if fid:
                a = _focus_id_to_area(str(fid))
                if a:
                    areas_hit.add(a)
            for sid in meta.get("scenario_focus_ids") or []:
                a = _focus_id_to_area(str(sid))
                if a:
                    areas_hit.add(a)
        if not areas_hit:
            continue
        for area in areas_hit:
            score_sums[area] += score
            score_counts[area] += 1

    mismatches: list[str] = []
    out_rows: list[DnaPerformanceAreaRow] = []
    for key, label in DNA_AREAS:
        dna_score = max(completeness.get(key, 0), quality_pct.get(key, 0))
        n = score_counts.get(key, 0)
        avg = round(score_sums[key] / n, 1) if n else None

        if avg is None:
            status = "no_practice"
            status_label = "No practice yet"
        elif dna_score >= 80 and avg < 60:
            status = "training_gap"
            status_label = "Training content may need improvement"
            mismatches.append(
                f"{label}: DNA is solid ({dna_score}%) but reps score {avg:.0f} — improve drills"
            )
        elif dna_score < 50 and avg is not None and avg >= 70:
            status = "dna_lag"
            status_label = "Reps know more than DNA captures"
            mismatches.append(
                f"{label}: Reps score {avg:.0f} but DNA is weak ({dna_score}%) — update DNA from the field"
            )
        elif dna_score >= 70 and avg is not None and avg >= 70:
            status = "working"
            status_label = "Working well"
        elif dna_score < 50 and (avg is None or avg < 60):
            status = "priority_gap"
            status_label = "Priority gap — fix DNA first"
            mismatches.append(f"{label}: DNA weak ({dna_score}%) and rep scores low — fix DNA first")
        else:
            status = "mixed"
            status_label = "Mixed"

        out_rows.append(
            DnaPerformanceAreaRow(
                key=key,
                label=label,
                dna_score=dna_score,
                quality_pct=quality_pct.get(key, 0),
                completeness_pct=completeness.get(key, 0),
                team_avg_score=avg,
                session_count=n,
                status=status,
                status_label=status_label,
            )
        )

    return DnaPerformanceResponse(
        areas=out_rows,
        mismatches=mismatches[:5],
        notes="Scores come from completed training sessions with dna_focus_id / scenario_focus_ids. Sessions without focus tags are excluded.",
    )


def infer_dna_upload_source(wire: CompanyDnaWire, ai_insights: Any) -> str:
    sources = wire.source_files or []
    has_crm = False
    has_doc = False
    for sf in sources:
        if not isinstance(sf, dict):
            continue
        src = str(sf.get("source") or "").lower()
        typ = str(sf.get("type") or "").lower()
        if src in ("hubspot", "salesforce", "followupboss", "fub"):
            has_crm = True
        if typ in ("pdf", "doc", "text", "url") or src in ("upload", "web"):
            has_doc = True
    if isinstance(ai_insights, dict) and ai_insights.get("crm_enrichment"):
        has_crm = True
    if has_crm and has_doc:
        return "CRM + documents"
    if has_crm:
        return "CRM"
    if has_doc:
        return "Document upload"
    return "Manual"
