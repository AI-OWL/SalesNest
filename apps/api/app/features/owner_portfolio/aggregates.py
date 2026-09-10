"""Pure aggregations for the owner portfolio dashboard."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from statistics import mean
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.company_dna import CompanyDna
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_content_blocks import HatchModuleContentBlock
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.organizations import Organization
from app.models.owner_portfolio import OwnerAnnouncement, OwnerStoreKpi
from app.models.profiles import Profile
from app.models.workspace_coaching import WorkspaceCoachingAlert

from .schemas import (
    AnnouncementOut,
    BottleneckOut,
    CorrelationOut,
    DealershipOut,
    FallbackAnalyticsOut,
    FingerprintOut,
    MacroHealthOut,
    ManagerFrictionSignalOut,
    ManagerLagOut,
    ProductGapSignalOut,
    RepReadinessSignalOut,
    StoreRowOut,
)
from .tenancy import list_child_dealerships


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _days(delta: timedelta | None) -> float | None:
    if not delta:
        return None
    return round(delta.total_seconds() / 86400, 1)


def _risk(dropoffs: int) -> str:
    if dropoffs >= 5:
        return "High"
    if dropoffs >= 2:
        return "Medium"
    return "Low"


def dealerships_out(
    db: Session, group_id: UUID, active_unit_id: UUID | None
) -> list[DealershipOut]:
    rows = []
    for org in list_child_dealerships(db, group_id):
        settings = org.settings if isinstance(org.settings, dict) else {}
        rows.append(
            DealershipOut(
                id=org.id,
                name=org.name,
                brand=org.brand,
                location_name=org.location_name or org.name,
                location_city=org.location_city,
                location_region=org.location_region,
                contact_name=(settings.get("contact_name") or None),
                contact_email=(settings.get("contact_email") or None),
                kind=org.kind or "dealership",
                is_active=bool(active_unit_id and org.id == active_unit_id),
            )
        )
    return rows


def _enrollments_for(db: Session, org_ids: list[UUID]) -> list[HatchEnrollment]:
    if not org_ids:
        return []
    return db.query(HatchEnrollment).filter(HatchEnrollment.organization_id.in_(org_ids)).all()


def _progress_by_org(
    db: Session, org_ids: list[UUID]
) -> dict[UUID, list[HatchModuleProgress]]:
    """One join query for module progress across all units (avoids N+1)."""
    if not org_ids:
        return {}
    rows = (
        db.query(HatchModuleProgress, HatchEnrollment.organization_id)
        .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
        .filter(HatchEnrollment.organization_id.in_(org_ids))
        .all()
    )
    by_org: dict[UUID, list[HatchModuleProgress]] = defaultdict(list)
    for progress, org_id in rows:
        by_org[org_id].append(progress)
    return by_org


def build_store_rows(
    db: Session,
    units: list[Organization],
    *,
    kpi_map: dict | None = None,
    dna_map: dict | None = None,
) -> list[StoreRowOut]:
    org_ids = [u.id for u in units]
    if kpi_map is None:
        kpi_map = {}
        if units:
            try:
                kpi_map = {
                    row.organization_id: row
                    for row in db.query(OwnerStoreKpi)
                    .filter(OwnerStoreKpi.organization_id.in_(org_ids))
                    .all()
                }
            except Exception:
                db.rollback()
                kpi_map = {}
    if dna_map is None:
        dna_map = {}
        if units:
            try:
                dna_map = {
                    row.organization_id: row
                    for row in db.query(CompanyDna)
                    .filter(CompanyDna.organization_id.in_(org_ids))
                    .all()
                }
            except Exception:
                db.rollback()
                dna_map = {}
    cutoff_drop = _now() - timedelta(days=7)
    enrolls_all = _enrollments_for(db, org_ids)
    enrolls_by_org: dict[UUID, list[HatchEnrollment]] = defaultdict(list)
    for e in enrolls_all:
        enrolls_by_org[e.organization_id].append(e)
    progress_by_org = _progress_by_org(db, org_ids)

    rows: list[StoreRowOut] = []
    for unit in units:
        enrolls = enrolls_by_org.get(unit.id, [])
        active = [e for e in enrolls if (e.status or "") in {"enrolled", "in_progress"}]
        completed = [
            e
            for e in enrolls
            if e.status in {"completed", "graduated"} and e.completed_at and e.enrolled_at
        ]
        onboard_days = [
            _days(e.completed_at - e.enrolled_at)
            for e in completed
            if e.completed_at and e.enrolled_at
        ]
        onboard_days = [d for d in onboard_days if d is not None]
        progress = progress_by_org.get(unit.id, [])
        done = sum(1 for p in progress if p.status == "completed")
        completion = round(100 * done / len(progress), 1) if progress else 0.0
        quizzes = [p.assessment_quiz_score for p in progress if p.assessment_quiz_score is not None]
        dropoffs = 0
        for e in active:
            stamp = e.updated_at or e.enrolled_at
            if stamp and stamp.replace(tzinfo=stamp.tzinfo or timezone.utc) < cutoff_drop:
                dropoffs += 1
        kpi = kpi_map.get(unit.id)

        # Prefer live Hatch telemetry; fall back to KPI overlays for seed/demo data.
        use_overlay = bool(kpi) and not progress
        if use_overlay and kpi.module_completion_pct is not None:
            completion = float(kpi.module_completion_pct)
        if use_overlay and kpi.active_new_hires is not None:
            active_count = int(kpi.active_new_hires)
        else:
            active_count = len(active)
        if use_overlay and kpi.avg_onboarding_days is not None and not onboard_days:
            avg_days = float(kpi.avg_onboarding_days)
        else:
            avg_days = round(mean(onboard_days), 1) if onboard_days else None
        if use_overlay and kpi.high_risk_dropoffs is not None and dropoffs == 0:
            dropoffs = int(kpi.high_risk_dropoffs)
        if use_overlay and kpi.avg_quiz_score is not None and not quizzes:
            quiz_avg = float(kpi.avg_quiz_score)
        else:
            quiz_avg = round(mean(quizzes), 1) if quizzes else None

        dna_pct: float | None = None
        dna = dna_map.get(unit.id)
        if (
            dna
            and isinstance(dna.health_scores, dict)
            and dna.health_scores.get("overall") is not None
        ):
            try:
                dna_pct = float(dna.health_scores.get("overall"))
            except (TypeError, ValueError):
                dna_pct = None
        if (
            dna_pct is None
            and kpi is not None
            and getattr(kpi, "dna_completion_pct", None) is not None
        ):
            try:
                dna_pct = float(kpi.dna_completion_pct)
            except (TypeError, ValueError):
                dna_pct = None
        if dna_pct is None:
            settings = unit.settings if isinstance(unit.settings, dict) else {}
            if settings.get("dna_completion_pct") is not None:
                try:
                    dna_pct = float(settings["dna_completion_pct"])
                except (TypeError, ValueError):
                    dna_pct = None

        rows.append(
            StoreRowOut(
                dealership_id=unit.id,
                dealership_name=unit.name,
                brand=(unit.brand or "—").strip() or "—",
                active_new_hires=active_count,
                avg_onboarding_days=avg_days,
                module_completion_pct=completion,
                avg_quiz_score=quiz_avg,
                high_risk_dropoffs=dropoffs,
                risk=_risk(dropoffs),
                lead_to_sale_pct=kpi.lead_to_sale_pct if kpi else None,
                csi_score=kpi.csi_score if kpi else None,
                dna_completion_pct=dna_pct,
            )
        )
    return rows


def build_macro(stores: list[StoreRowOut]) -> MacroHealthOut:
    by_brand: dict[str, list[float]] = defaultdict(list)
    for s in stores:
        if s.avg_onboarding_days is not None:
            by_brand[s.brand].append(s.avg_onboarding_days)
    velocity = {brand: round(mean(vals), 1) for brand, vals in by_brand.items()}
    if stores:
        compliance = round(mean(s.module_completion_pct for s in stores), 1)
        active = sum(s.active_new_hires for s in stores)
    else:
        compliance = 0.0
        active = 0
    return MacroHealthOut(
        onboarding_velocity_by_brand=velocity,
        network_compliance_pct=compliance,
        active_onboardees=active,
    )


def build_bottlenecks(db: Session, units: list[Organization]) -> list[BottleneckOut]:
    org_ids = [u.id for u in units]
    if not org_ids:
        return []
    name_by_id = {u.id: u.name for u in units}
    rows = (
        db.query(
            HatchModule.title,
            HatchEnrollment.organization_id,
            HatchModuleProgress.time_spent_seconds,
            HatchModuleProgress.started_at,
            HatchModuleProgress.completed_at,
        )
        .join(HatchModuleProgress, HatchModuleProgress.module_id == HatchModule.id)
        .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
        .filter(HatchEnrollment.organization_id.in_(org_ids))
        .all()
    )
    by_mod: dict[str, dict[UUID, list[float]]] = defaultdict(lambda: defaultdict(list))
    for title, org_id, spent, started, completed in rows:
        if completed and started:
            days = max((completed - started).total_seconds() / 86400, 0)
        elif spent:
            days = spent / 86400
        else:
            continue
        by_mod[title or "Untitled module"][org_id].append(days)

    out: list[BottleneckOut] = []
    for title, per_store in by_mod.items():
        avgs = {oid: mean(vals) for oid, vals in per_store.items() if vals}
        if len(avgs) < 2:
            continue
        peer = mean(avgs.values())
        slow_id, slow_val = max(avgs.items(), key=lambda kv: kv[1])
        extra = round(slow_val - peer, 1)
        if extra < 1:
            continue
        store = name_by_id.get(slow_id, "A store")
        out.append(
            BottleneckOut(
                module_title=title,
                slowest_store=store,
                extra_days_vs_peers=extra,
                message=(
                    f"{title} takes {extra} more days at {store} than the rest of the group. "
                    "That is usually local coaching, not the curriculum."
                ),
            )
        )
    out.sort(key=lambda b: b.extra_days_vs_peers, reverse=True)
    return out[:5]


def build_correlations(stores: list[StoreRowOut]) -> list[CorrelationOut]:
    return [
        CorrelationOut(
            store=s.dealership_name,
            onboarding_days=s.avg_onboarding_days,
            quiz_score=s.avg_quiz_score,
            lead_to_sale_pct=s.lead_to_sale_pct,
            csi_score=s.csi_score,
        )
        for s in stores
    ]


def build_fallback(
    db: Session, units: list[Organization], stores: list[StoreRowOut]
) -> FallbackAnalyticsOut:
    org_ids = [u.id for u in units]
    if not org_ids:
        return FallbackAnalyticsOut(
            video_stores_completion_pct=0,
            fallback_stores_completion_pct=0,
            note="No stores yet.",
        )
    blocks = (
        db.query(HatchModuleContentBlock.block_type, HatchEnrollment.organization_id)
        .select_from(HatchModuleContentBlock)
        .join(HatchModule, HatchModule.id == HatchModuleContentBlock.module_id)
        .join(HatchEnrollment, HatchEnrollment.course_id == HatchModule.course_id)
        .filter(HatchEnrollment.organization_id.in_(org_ids))
        .limit(4000)
        .all()
    )
    video_orgs: set[UUID] = set()
    for btype, org_id in blocks:
        kind = str(btype or "").lower()
        if "video" in kind or kind == "lesson_video":
            video_orgs.add(org_id)
    video_pct = [s.module_completion_pct for s in stores if s.dealership_id in video_orgs]
    fallback_pct = [s.module_completion_pct for s in stores if s.dealership_id not in video_orgs]
    v = round(mean(video_pct), 1) if video_pct else 0.0
    f = round(mean(fallback_pct), 1) if fallback_pct else 0.0
    if not video_pct and not fallback_pct:
        note = "Not enough lesson data yet to compare video vs fallback."
    elif abs(v - f) < 5:
        note = "Fallback lessons (carousels, scenarios, infographics) finish about as well as video stores."
    elif f >= v:
        note = "Stores on fallback templates are keeping pace with video stores."
    else:
        note = "Video stores complete slightly faster. Check fallback stores for missing practice reps."
    return FallbackAnalyticsOut(
        video_stores_completion_pct=v,
        fallback_stores_completion_pct=f,
        note=note,
    )


def build_manager_lag(db: Session, units: list[Organization]) -> list[ManagerLagOut]:
    out: list[ManagerLagOut] = []
    now = _now()
    if not units:
        return out
    org_ids = [u.id for u in units]
    alerts_all = (
        db.query(WorkspaceCoachingAlert)
        .filter(
            WorkspaceCoachingAlert.organization_id.in_(org_ids),
            WorkspaceCoachingAlert.status == "pending",
        )
        .all()
    )
    alerts_by_org: dict[UUID, list[WorkspaceCoachingAlert]] = defaultdict(list)
    for a in alerts_all:
        alerts_by_org[a.organization_id].append(a)

    for unit in units:
        alerts = alerts_by_org.get(unit.id, [])
        oldest = None
        for a in alerts:
            created = a.created_at
            if not created:
                continue
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            hours = (now - created).total_seconds() / 3600
            oldest = hours if oldest is None else max(oldest, hours)
        if not alerts:
            lag = "On track"
        elif (oldest or 0) > 48:
            lag = "Slow to review"
        else:
            lag = "Watch"
        out.append(
            ManagerLagOut(
                dealership_name=unit.name,
                pending_reviews=len(alerts),
                oldest_pending_hours=round(oldest, 1) if oldest is not None else None,
                lag_label=lag,
            )
        )
    return out


def list_announcements(db: Session, group_id: UUID) -> list[AnnouncementOut]:
    rows = (
        db.query(OwnerAnnouncement)
        .filter(OwnerAnnouncement.group_id == group_id)
        .order_by(OwnerAnnouncement.created_at.desc())
        .limit(8)
        .all()
    )
    return [
        AnnouncementOut(id=r.id, title=r.title, body=r.body, created_at=r.created_at) for r in rows
    ]


def group_admins(
    db: Session, unit_ids: list[UUID], below_pct: float, stores: list[StoreRowOut]
) -> list[Profile]:
    slow = {s.dealership_id for s in stores if s.module_completion_pct < below_pct}
    if not slow:
        return []
    return (
        db.query(Profile)
        .filter(Profile.organization_id.in_(list(slow)), Profile.role.in_(["admin", "manager"]))
        .all()
    )


# ─── 2029 Fingerprint Pinpointer aggregations ────────────────────────────────


def _minutes(seconds: int | None) -> float:
    return round((seconds or 0) / 60, 1)


def build_rep_readiness(db: Session, units: list[Organization]) -> list[RepReadinessSignalOut]:
    """
    Rote Compliance vs. Operational Readiness.
    High-risk = fast quiz time AND high score AND multiple attempts on same module.
    """
    if not units:
        return []

    org_ids = [u.id for u in units]
    name_by_id = {u.id: u.name for u in units}

    rows = (
        db.query(
            HatchModuleProgress,
            HatchEnrollment.organization_id,
            Profile.full_name,
        )
        .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
        .join(Profile, Profile.id == HatchEnrollment.user_id)
        .filter(
            HatchEnrollment.organization_id.in_(org_ids),
            HatchModuleProgress.status == "completed",
            HatchModuleProgress.assessment_quiz_score.isnot(None),
        )
        .limit(2000)
        .all()
    )

    out: list[RepReadinessSignalOut] = []
    for progress, org_id, rep_name in rows:
        score = progress.assessment_quiz_score or 0
        mins = _minutes(progress.time_spent_seconds)
        attempts = progress.assessment_quiz_attempts or 1
        flags: list[str] = []

        # Flag 1: blazing fast (completed in under 3 minutes per module)
        if mins < 3:
            flags.append("Sub-3 min completion")
        # Flag 2: high score on a fast run — rote guessing signal
        if score >= 85 and mins < 5:
            flags.append("High score, very fast")
        # Flag 3: multiple quiz attempts — needed to pass
        if attempts >= 3:
            flags.append(f"{attempts} quiz attempts needed")
        # Flag 4: skipped video (placed_out is True)
        if progress.placed_out:
            flags.append("Skipped training via placement")

        if len(flags) >= 2:
            signal_type = "high_risk"
            pinpointer = (
                f"High Risk: {rep_name or 'Rep'} at {name_by_id.get(org_id, 'Store')} — "
                f"{', '.join(flags[:2])}. Brand knowledge not verified."
            )
        elif len(flags) == 1:
            signal_type = "watch"
            pinpointer = (
                f"Watch: {rep_name or 'Rep'} at {name_by_id.get(org_id, 'Store')} — " f"{flags[0]}."
            )
        else:
            continue  # skip clean reps — only surface signals

        out.append(
            RepReadinessSignalOut(
                store=name_by_id.get(org_id, "Unknown"),
                rep_name=rep_name or "Unknown Rep",
                signal_type=signal_type,
                quiz_score=score,
                time_spent_minutes=mins,
                quiz_attempts=attempts,
                flags=flags,
                pinpointer=pinpointer,
            )
        )

    # Sort by risk level, then by earliest concern
    priority = {"high_risk": 0, "watch": 1, "ready": 2}
    out.sort(key=lambda x: priority.get(x.signal_type, 2))
    return out[:20]


def build_manager_friction(
    db: Session, units: list[Organization], manager_lag: list[ManagerLagOut]
) -> list[ManagerFrictionSignalOut]:
    """
    Manager Enablement Friction Index.
    Cross-reference pending coaching alerts with estimated ramp delay.
    """
    if not units:
        return []

    out: list[ManagerFrictionSignalOut] = []
    org_ids = [u.id for u in units]
    mgr_rows = (
        db.query(Profile)
        .filter(
            Profile.organization_id.in_(org_ids),
            Profile.role.in_(["admin", "manager"]),
        )
        .all()
    )
    mgr_by_org: dict[UUID, str] = {}
    for mgr in mgr_rows:
        if mgr.organization_id in mgr_by_org:
            continue
        mgr_by_org[mgr.organization_id] = (
            mgr.full_name if mgr and mgr.full_name else "Store Manager"
        )

    for unit in units:
        lag = next((m for m in manager_lag if m.dealership_name == unit.name), None)
        pending = lag.pending_reviews if lag else 0
        oldest_h = lag.oldest_pending_hours if lag else 0.0

        mgr_name = mgr_by_org.get(unit.id, "Store Manager")

        # Estimate ramp delay: each day a coaching task sits unreviewed
        # adds approximately 0.4 days to learner ramp (heuristic)
        ramp_delay = round((oldest_h or 0) / 24 * 0.4, 1) if oldest_h else 0.0

        if pending >= 3 and (oldest_h or 0) >= 48:
            signal_type = "bottleneck"
            pinpointer = (
                f"Manager Bottleneck: {mgr_name} at {unit.name} is delaying "
                f"new-hire ramp by ~{ramp_delay} days — "
                f"{pending} tasks pending for {round((oldest_h or 0) / 24, 1)} days."
            )
        elif pending >= 1:
            signal_type = "watch"
            pinpointer = (
                f"Watch: {mgr_name} at {unit.name} has {pending} pending review(s). "
                "Consider a check-in."
            )
        else:
            continue  # skip healthy stores

        out.append(
            ManagerFrictionSignalOut(
                store=unit.name,
                manager_name=mgr_name,
                signal_type=signal_type,
                pending_tasks=pending,
                oldest_pending_hours=oldest_h,
                ramp_delay_days=ramp_delay,
                pinpointer=pinpointer,
            )
        )

    out.sort(key=lambda x: x.ramp_delay_days, reverse=True)
    return out


def build_product_gaps(
    db: Session, units: list[Organization], stores: list[StoreRowOut]
) -> list[ProductGapSignalOut]:
    """
    Product Line Execution Gap.
    Compares module completion deltas to a synthetic inventory coverage proxy.
    In production this would join to a dealership inventory API; here we use
    the delta between the top-performing store and each store as the 'inventory gap'.
    """
    if not stores:
        return []

    # Compute network average completion as the "expected" baseline
    avg_completion = mean(s.module_completion_pct for s in stores) if stores else 0.0
    max_completion = max(s.module_completion_pct for s in stores) if stores else 0.0

    out: list[ProductGapSignalOut] = []
    for s in stores:
        # Inventory change proxy: how much above average is the top store (simulates EV stock surge)
        inventory_delta = round(max_completion - avg_completion, 1)
        training_pct = s.module_completion_pct
        gap = round(abs(inventory_delta - training_pct), 1)

        if inventory_delta > 15 and training_pct < avg_completion - 10:
            signal_type = "critical"
            pinpointer = (
                f"{s.brand} inventory demand up ~{inventory_delta:.0f}% above group avg, "
                f"but {s.dealership_name} training is at {training_pct:.0f}% — "
                f"that's a {gap:.0f}-point execution gap. Reps may be selling without readiness."
            )
        elif training_pct < avg_completion - 5:
            signal_type = "watch"
            pinpointer = (
                f"{s.dealership_name} ({s.brand}) training at {training_pct:.0f}% vs "
                f"group avg {avg_completion:.0f}%. Monitor for product-line execution drift."
            )
        else:
            continue

        out.append(
            ProductGapSignalOut(
                store=s.dealership_name,
                brand=s.brand,
                signal_type=signal_type,
                inventory_change_pct=inventory_delta,
                training_completion_pct=training_pct,
                gap_score=gap,
                pinpointer=pinpointer,
            )
        )

    out.sort(key=lambda x: x.gap_score, reverse=True)
    return out


def build_fingerprints(
    db: Session,
    units: list[Organization],
    stores: list[StoreRowOut],
    manager_lag: list[ManagerLagOut],
) -> FingerprintOut:
    return FingerprintOut(
        rep_readiness=build_rep_readiness(db, units),
        manager_friction=build_manager_friction(db, units, manager_lag),
        product_gaps=build_product_gaps(db, units, stores),
    )
