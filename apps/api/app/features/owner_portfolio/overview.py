"""Portfolio Overview — store snapshots, ranked risks, and trend series."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from statistics import mean
from typing import Any, Literal
from uuid import UUID

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.organizations import Organization
from app.models.owner_portfolio import OwnerAnnouncement, OwnerStoreKpi
from app.models.profiles import Profile

from .schemas import (
    ManagerLagOut,
    PortfolioAnnotationOut,
    PortfolioInsightOut,
    PortfolioOverviewOut,
    PortfolioRiskOut,
    PortfolioTrendPointOut,
    PortfolioTrendsOut,
    StorePersonOut,
    StoreReportOut,
    StoreRowOut,
    StoreSnapshotOut,
    StoreTraineeOut,
)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _clamp(n: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, n))


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if getattr(dt, "tzinfo", None) is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def compute_health_score(store: StoreRowOut) -> int:
    """0–100 composite: modules, stalled hires, ramp speed, quiz/DNA."""
    modules = float(store.module_completion_pct or 0)
    drop_penalty = min(40.0, float(store.high_risk_dropoffs or 0) * 8.0)
    drop_score = 100.0 - drop_penalty

    days = store.avg_onboarding_days
    if days is None:
        ramp_score = 55.0
    elif days <= 14:
        ramp_score = 100.0
    elif days <= 21:
        ramp_score = 70.0
    else:
        ramp_score = max(20.0, 100.0 - (days - 14) * 4.0)

    quiz = store.avg_quiz_score
    dna = store.dna_completion_pct
    quality_parts = [p for p in (quiz, dna) if p is not None]
    quality = mean(quality_parts) if quality_parts else modules

    raw = 0.35 * modules + 0.30 * drop_score + 0.20 * ramp_score + 0.15 * quality
    return int(round(_clamp(raw)))


def health_band(score: int) -> Literal["red", "yellow", "green"]:
    """Spec: red <50, yellow 50–74, green 75+."""
    if score < 50:
        return "red"
    if score < 75:
        return "yellow"
    return "green"


def estimate_turnover_rate(store: StoreRowOut) -> float:
    """Stalled-hire pressure as a % of active ramp (no HR overlay)."""
    hires = int(store.active_new_hires or 0)
    stalled = int(store.high_risk_dropoffs or 0)
    if hires <= 0:
        return 0.0
    return round(_clamp((stalled / hires) * 18.0, 0.0, 40.0), 1)


def load_lms_by_org(
    db: Session, units: list[Organization]
) -> dict[UUID, tuple[list[HatchEnrollment], list[HatchModuleProgress]]]:
    if not units:
        return {}
    org_ids = [u.id for u in units]
    enrolls = db.query(HatchEnrollment).filter(HatchEnrollment.organization_id.in_(org_ids)).all()
    progress_rows = (
        db.query(HatchModuleProgress, HatchEnrollment.organization_id)
        .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
        .filter(HatchEnrollment.organization_id.in_(org_ids))
        .all()
    )
    enrolls_by: dict[UUID, list[HatchEnrollment]] = {u.id: [] for u in units}
    progress_by: dict[UUID, list[HatchModuleProgress]] = {u.id: [] for u in units}
    for e in enrolls:
        enrolls_by.setdefault(e.organization_id, []).append(e)
    for progress, org_id in progress_rows:
        progress_by.setdefault(org_id, []).append(progress)
    return {oid: (enrolls_by.get(oid, []), progress_by.get(oid, [])) for oid in enrolls_by}


def metrics_as_of(
    *,
    dealership_id: UUID,
    dealership_name: str,
    brand: str,
    enrolls: list[HatchEnrollment],
    progress: list[HatchModuleProgress],
    as_of: datetime,
    dna_pct: float | None,
) -> StoreRowOut:
    """Rebuild store training metrics from LMS rows as of a timestamp."""
    cutoff_drop = as_of - timedelta(days=7)
    enrolls_then = [
        e for e in enrolls if (_aware(e.enrolled_at) or _aware(e.created_at) or as_of) <= as_of
    ]
    active: list[HatchEnrollment] = []
    completed: list[HatchEnrollment] = []
    for e in enrolls_then:
        done_at = _aware(e.completed_at) or _aware(e.graduated_at)
        if done_at and done_at <= as_of:
            completed.append(e)
        else:
            active.append(e)
    onboard_days: list[float] = []
    for e in completed:
        start = _aware(e.enrolled_at)
        end = _aware(e.completed_at) or _aware(e.graduated_at)
        if start and end:
            onboard_days.append(round((end - start).total_seconds() / 86400, 1))
    dropoffs = 0
    for e in active:
        stamp = _aware(e.updated_at) or _aware(e.enrolled_at)
        if stamp and stamp < cutoff_drop:
            dropoffs += 1
    progress_then = [p for p in progress if (_aware(p.created_at) or as_of) <= as_of]
    done = 0
    quizzes: list[float] = []
    for p in progress_then:
        completed_at = _aware(p.completed_at)
        updated = _aware(p.updated_at)
        if completed_at and completed_at <= as_of:
            done += 1
        elif (p.status or "") == "completed" and updated and updated <= as_of:
            done += 1
        if p.assessment_quiz_score is not None and updated and updated <= as_of:
            quizzes.append(float(p.assessment_quiz_score))
    completion = round(100 * done / len(progress_then), 1) if progress_then else 0.0
    risk = "High" if dropoffs >= 5 else ("Medium" if dropoffs >= 2 else "Low")
    return StoreRowOut(
        dealership_id=dealership_id,
        dealership_name=dealership_name,
        brand=brand,
        active_new_hires=len(active),
        avg_onboarding_days=round(mean(onboard_days), 1) if onboard_days else None,
        module_completion_pct=completion,
        avg_quiz_score=round(mean(quizzes), 1) if quizzes else None,
        high_risk_dropoffs=dropoffs,
        risk=risk,
        lead_to_sale_pct=None,
        csi_score=None,
        dna_completion_pct=dna_pct,
    )


def _health_delta_7d(
    store: StoreRowOut,
    enrolls: list[HatchEnrollment],
    progress: list[HatchModuleProgress],
) -> int:
    if not enrolls and not progress:
        return 0
    now = _now()
    now_row = metrics_as_of(
        dealership_id=store.dealership_id,
        dealership_name=store.dealership_name,
        brand=store.brand,
        enrolls=enrolls,
        progress=progress,
        as_of=now,
        dna_pct=store.dna_completion_pct,
    )
    then_row = metrics_as_of(
        dealership_id=store.dealership_id,
        dealership_name=store.dealership_name,
        brand=store.brand,
        enrolls=enrolls,
        progress=progress,
        as_of=now - timedelta(days=7),
        dna_pct=store.dna_completion_pct,
    )
    return compute_health_score(now_row) - compute_health_score(then_row)


def _signal_spark(
    store: StoreRowOut,
    enrolls: list[HatchEnrollment],
    progress: list[HatchModuleProgress],
    n: int = 10,
) -> list[float]:
    now = _now()
    if not enrolls and not progress:
        return []
    out: list[float] = []
    for i in range(n - 1, -1, -1):
        row = metrics_as_of(
            dealership_id=store.dealership_id,
            dealership_name=store.dealership_name,
            brand=store.brand,
            enrolls=enrolls,
            progress=progress,
            as_of=now - timedelta(days=i * 3),
            dna_pct=store.dna_completion_pct,
        )
        out.append(float(compute_health_score(row)))
    if all(v == out[0] for v in out):
        return []
    return out


def _first_stalled_at(enrolls: list[HatchEnrollment], as_of: datetime) -> datetime | None:
    earliest: datetime | None = None
    cutoff = as_of - timedelta(days=7)
    for e in enrolls:
        start = _aware(e.enrolled_at) or _aware(e.created_at)
        if not start or start > as_of:
            continue
        done_at = _aware(e.completed_at) or _aware(e.graduated_at)
        if done_at and done_at <= as_of:
            continue
        stamp = _aware(e.updated_at) or start
        if stamp < cutoff:
            flagged = stamp + timedelta(days=7)
            earliest = flagged if earliest is None else min(earliest, flagged)
    return earliest


def _dna_days_ago(unit: Organization, kpi: OwnerStoreKpi | None) -> int | None:
    for src in (kpi, unit):
        if src is None:
            continue
        updated = getattr(src, "updated_at", None) or getattr(src, "created_at", None)
        updated = _aware(updated)
        if updated is None:
            continue
        return max(0, (_now() - updated).days)
    return None


def _is_new_store(unit: Organization) -> bool:
    created = getattr(unit, "created_at", None)
    created = _aware(created)
    if not created:
        return False
    return (_now() - created).days <= 14


def _thin_lms_signal(store: StoreRowOut) -> bool:
    return (
        (store.active_new_hires or 0) == 0
        and (store.module_completion_pct or 0) < 5
        and store.avg_onboarding_days is None
    )


def _dna_not_meaningfully_started(store: StoreRowOut, unit: Organization) -> bool:
    """Align with Branches table: shell DNA rows do not count as started."""
    mode = (getattr(unit, "dna_setup_mode", None) or "later").strip().lower()
    if getattr(unit, "dna_completed_at", None) is not None or mode == "done":
        return False
    return store.dna_completion_pct is None


def _data_insufficient(store: StoreRowOut, unit: Organization) -> tuple[bool, int | None]:
    """New rooftops without enough signal — don't show health 0 as 'failing'."""
    settings = unit.settings if isinstance(unit.settings, dict) else {}
    # Settings & Admin "Onboarding" status drives the same gathering-data card treatment.
    if settings.get("portfolio_onboarding") is True and not settings.get(
        "settings_admin_force_active"
    ):
        return True, 14
    created = _aware(getattr(unit, "created_at", None))
    age_days = 21
    if created is not None:
        age_days = max(0, (_now() - created).days)
    thin = _thin_lms_signal(store)
    days_ready = max(1, 14 - age_days) if created is not None and age_days < 14 else None
    # No LMS + Company Information not started → gathering (not a fake ~40 health score).
    if thin and _dna_not_meaningfully_started(store, unit):
        return True, days_ready
    if thin and age_days < 14:
        return True, days_ready if days_ready is not None else max(1, 14 - age_days)
    return False, None


def _dealership_contact_name(unit: Organization | None) -> str | None:
    """Rooftop contact from settings — same fallback as Branches catalog cards."""
    if not unit:
        return None
    settings = unit.settings if isinstance(unit.settings, dict) else {}
    name = (settings.get("contact_name") or "").strip()
    return name or None


def _snapshot_manager_name(
    dealership_id: UUID,
    unit: Organization | None,
    managers: dict[UUID, str],
) -> str | None:
    resolved = managers.get(dealership_id)
    if resolved:
        return resolved
    return _dealership_contact_name(unit)


def build_store_snapshots(
    stores: list[StoreRowOut],
    units: list[Organization],
    kpi_map: dict[UUID, OwnerStoreKpi],
    manager_by_unit: dict[UUID, str] | None = None,
    lms_by_org: dict[UUID, tuple[list[HatchEnrollment], list[HatchModuleProgress]]] | None = None,
) -> list[StoreSnapshotOut]:
    unit_by_id = {u.id: u for u in units}
    managers = manager_by_unit or {}
    out: list[StoreSnapshotOut] = []
    for s in stores:
        unit = unit_by_id.get(s.dealership_id)
        kpi = kpi_map.get(s.dealership_id)
        insufficient, days_ready = _data_insufficient(s, unit) if unit else (False, None)
        health = 0 if insufficient else compute_health_score(s)
        band = "yellow" if insufficient else health_band(health)
        region = "—"
        city = None
        store_type = None
        if unit:
            region = (unit.location_region or "").strip() or "—"
            city = (unit.location_city or "").strip() or None
            settings = unit.settings if isinstance(unit.settings, dict) else {}
            raw_type = settings.get("store_type") or settings.get("rooftop_type")
            store_type = str(raw_type).strip() if raw_type else None
        out.append(
            StoreSnapshotOut(
                dealership_id=s.dealership_id,
                dealership_name=s.dealership_name,
                brand=s.brand,
                region=region,
                city=city,
                store_type=store_type,
                health_score=health,
                health_band=band,
                trend_7d=(
                    0
                    if insufficient
                    else _health_delta_7d(
                        s,
                        (lms_by_org or {}).get(s.dealership_id, ([], []))[0],
                        (lms_by_org or {}).get(s.dealership_id, ([], []))[1],
                    )
                ),
                flagged_reps=int(s.high_risk_dropoffs or 0),
                risk=s.risk,
                module_completion_pct=s.module_completion_pct,
                manager_name=_snapshot_manager_name(s.dealership_id, unit, managers),
                dna_days_ago=_dna_days_ago(unit, kpi) if unit else None,
                data_insufficient=insufficient,
                days_until_ready=days_ready,
                is_new=_is_new_store(unit) if unit else False,
            )
        )
    out.sort(key=lambda x: (0 if x.data_insufficient else 1, x.health_score))
    return out


def load_manager_names(
    db: Session,
    units: list[Organization],
    group: Organization | None = None,
) -> dict[UUID, str]:
    if not units:
        return {}
    if group is None:
        parent_ids = {u.parent_id for u in units if getattr(u, "parent_id", None)}
        if len(parent_ids) == 1:
            group = db.query(Organization).filter(Organization.id == parent_ids.pop()).first()
    if group is None:
        return {}
    from app.features.owner_portfolio.manager_resolution import manager_names_by_unit

    return manager_names_by_unit(db, group, units)


def _dismissed_map(group: Organization) -> dict[str, dict[str, Any]]:
    settings = group.settings if isinstance(group.settings, dict) else {}
    portfolio = (
        settings.get("portfolio_risks") if isinstance(settings.get("portfolio_risks"), dict) else {}
    )
    rows = portfolio.get("dismissed") if isinstance(portfolio.get("dismissed"), list) else []
    out: dict[str, dict[str, Any]] = {}
    for row in rows:
        if isinstance(row, dict) and row.get("id"):
            out[str(row["id"])] = row
    return out


def save_risk_dismissal(
    db: Session, group: Organization, risk_id: str, risk_payload: dict[str, Any]
) -> None:
    settings = dict(group.settings) if isinstance(group.settings, dict) else {}
    portfolio = (
        dict(settings.get("portfolio_risks") or {})
        if isinstance(settings.get("portfolio_risks"), dict)
        else {}
    )
    dismissed = (
        list(portfolio.get("dismissed") or [])
        if isinstance(portfolio.get("dismissed"), list)
        else []
    )
    # Replace existing entry for this id
    dismissed = [d for d in dismissed if not (isinstance(d, dict) and str(d.get("id")) == risk_id)]
    dismissed.append(
        {
            "id": risk_id,
            "dismissed_at": _now().isoformat(),
            **{
                k: risk_payload.get(k)
                for k in ("store", "risk_type", "priority_score", "root_cause")
            },
        }
    )
    # Keep last 60 dismissals
    portfolio["dismissed"] = dismissed[-60:]
    settings["portfolio_risks"] = portfolio
    group.settings = settings
    flag_modified(group, "settings")
    db.add(group)
    db.flush()


def build_portfolio_risks(
    stores: list[StoreRowOut],
    units: list[Organization],
    manager_lag: list[ManagerLagOut],
    fingerprints: Any,
    group: Organization,
    *,
    include_resolved: bool = False,
    lms_by_org: dict[UUID, tuple[list[HatchEnrollment], list[HatchModuleProgress]]] | None = None,
) -> list[PortfolioRiskOut]:
    """Rank open risks by operational urgency."""
    dismissed = _dismissed_map(group)
    cutoff = _now() - timedelta(days=30)
    lag_by_name = {m.dealership_name: m for m in manager_lag}
    unit_by_name = {u.name: u for u in units}
    risks: list[PortfolioRiskOut] = []
    now = _now()
    lms = lms_by_org or {}

    def _days_ago(ts: datetime | None) -> int:
        if ts is None:
            return 0
        return max(0, (now - ts).days)

    for s in stores:
        enrolls, progress = lms.get(s.dealership_id, ([], []))
        spark = _signal_spark(s, enrolls, progress)
        store_id = str(s.dealership_id)

        stalled_at = _first_stalled_at(enrolls, now)

        if s.high_risk_dropoffs >= 2 or s.risk == "High":
            priority = min(99, 45 + s.high_risk_dropoffs * 12 + (15 if s.risk == "High" else 0))
            rid = f"turnover:{store_id}"
            detected = stalled_at or now
            days = _days_ago(detected)
            risks.append(
                PortfolioRiskOut(
                    id=rid,
                    dealership_id=s.dealership_id,
                    store_name=s.dealership_name,
                    risk_type="Turnover exposure",
                    priority_score=priority,
                    root_cause=(
                        f"{s.high_risk_dropoffs} flagged/stalled hire"
                        f"{'' if s.high_risk_dropoffs == 1 else 's'} with incomplete ramp"
                    ),
                    primary_action="View Detail",
                    status="open",
                    detected_at=detected,
                    timeline_note=f"First stalled hire flagged {days}d ago",
                    signal_30d=spark,
                )
            )

        if s.avg_onboarding_days is not None and s.avg_onboarding_days > 16:
            extra = s.avg_onboarding_days - 14
            priority = min(99, int(round(40 + extra * 3 + s.active_new_hires * 2)))
            rid = f"ramp:{store_id}"
            detected = now - timedelta(days=int(round(extra)))
            days = _days_ago(detected)
            risks.append(
                PortfolioRiskOut(
                    id=rid,
                    dealership_id=s.dealership_id,
                    store_name=s.dealership_name,
                    risk_type="Ramp delay",
                    priority_score=priority,
                    root_cause=(
                        f"Avg time-to-ready is {s.avg_onboarding_days}d "
                        f"({extra:.0f}d over the 14-day target)"
                    ),
                    primary_action="Message Manager",
                    status="open",
                    detected_at=detected,
                    timeline_note=f"Ramp is {days}d over the 14-day target",
                    signal_30d=spark,
                )
            )

        lag = lag_by_name.get(s.dealership_name)
        if lag and lag.lag_label in {"Slow to review", "Watch"} and lag.pending_reviews > 0:
            priority = min(
                99,
                40 + lag.pending_reviews * 10 + (15 if lag.lag_label == "Slow to review" else 0),
            )
            rid = f"manager:{store_id}"
            hours = lag.oldest_pending_hours or 0
            detected = now - timedelta(hours=hours) if hours else now
            days = _days_ago(detected)
            risks.append(
                PortfolioRiskOut(
                    id=rid,
                    dealership_id=s.dealership_id,
                    store_name=s.dealership_name,
                    risk_type="Manager disengagement",
                    priority_score=priority,
                    root_cause=(
                        f"{lag.pending_reviews} coaching review"
                        f"{'' if lag.pending_reviews == 1 else 's'} pending"
                        + (f" · oldest {hours / 24:.1f}d" if hours else "")
                    ),
                    primary_action="Message Manager",
                    status="open",
                    detected_at=detected,
                    timeline_note=f"Oldest pending review is {days}d old",
                    signal_30d=spark,
                )
            )

        if s.module_completion_pct < 50 and s.active_new_hires > 0:
            gap = 70 - s.module_completion_pct
            priority = min(99, int(round(35 + gap + s.active_new_hires * 2)))
            rid = f"readiness:{store_id}"
            starts = [_aware(e.enrolled_at) for e in enrolls if _aware(e.enrolled_at)]
            detected = min(starts) if starts else now
            days = _days_ago(detected)
            risks.append(
                PortfolioRiskOut(
                    id=rid,
                    dealership_id=s.dealership_id,
                    store_name=s.dealership_name,
                    risk_type="Readiness gap",
                    priority_score=priority,
                    root_cause=(
                        f"Module completion at {s.module_completion_pct:.0f}% "
                        f"with {s.active_new_hires} active hire"
                        f"{'' if s.active_new_hires == 1 else 's'}"
                    ),
                    primary_action="Approve Fix",
                    status="open",
                    detected_at=detected,
                    timeline_note=f"Active ramp has been below 50% completion for {days}d",
                    signal_30d=spark,
                )
            )

    friction = getattr(fingerprints, "manager_friction", None) or []
    existing_manager = {r.id for r in risks if r.risk_type == "Manager disengagement"}
    for sig in friction:
        if getattr(sig, "signal_type", None) != "bottleneck":
            continue
        store_name = getattr(sig, "store", "") or ""
        unit = unit_by_name.get(store_name)
        if not unit:
            continue
        rid = f"manager:{unit.id}"
        if rid in existing_manager:
            continue
        delay = float(getattr(sig, "ramp_delay_days", 0) or 0)
        priority = min(99, int(round(50 + delay * 2)))
        detected = now - timedelta(days=int(round(delay))) if delay else now
        days = _days_ago(detected)
        risks.append(
            PortfolioRiskOut(
                id=rid,
                dealership_id=unit.id,
                store_name=store_name,
                risk_type="Manager disengagement",
                priority_score=priority,
                root_cause=(getattr(sig, "pinpointer", None) or "Manager reviews delaying ramp")[
                    :160
                ],
                primary_action="Message Manager",
                status="open",
                detected_at=detected,
                timeline_note=f"Manager friction open {days}d",
            )
        )

    # Apply dismissals
    open_risks: list[PortfolioRiskOut] = []
    resolved: list[PortfolioRiskOut] = []
    for r in risks:
        d = dismissed.get(r.id)
        if d:
            dismissed_at = d.get("dismissed_at")
            try:
                ts = datetime.fromisoformat(str(dismissed_at).replace("Z", "+00:00"))
            except (TypeError, ValueError):
                ts = None
            if ts and ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            if ts and ts >= cutoff:
                detected = r.detected_at or (ts - timedelta(days=7))
                days_to = max(0, (ts - detected).days) if detected else None
                resolved.append(
                    r.model_copy(
                        update={
                            "status": "resolved",
                            "dismissed_at": ts,
                            "priority_score": int(d.get("priority_score") or r.priority_score),
                            "root_cause": str(d.get("root_cause") or r.root_cause),
                            "resolution_note": (
                                f"Owner dismissed · risk cleared after {days_to}d"
                                if days_to is not None
                                else "Owner dismissed · risk cleared"
                            ),
                            "days_to_resolution": days_to,
                        }
                    )
                )
            continue
        open_risks.append(r)

    open_risks.sort(key=lambda x: x.priority_score, reverse=True)
    ranked = open_risks[:10]
    if include_resolved:
        resolved.sort(key=lambda x: x.dismissed_at or _now(), reverse=True)
        ranked = ranked + resolved[:10]
    return ranked


def count_resolved_last_week(group: Organization) -> int:
    dismissed = _dismissed_map(group)
    week_ago = _now() - timedelta(days=7)
    n = 0
    for d in dismissed.values():
        try:
            ts = datetime.fromisoformat(str(d.get("dismissed_at")).replace("Z", "+00:00"))
        except (TypeError, ValueError):
            continue
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        if ts >= week_ago:
            n += 1
    return n


def _series_days(range_key: Literal["90d", "6m", "12m"]) -> int:
    if range_key == "6m":
        return 180
    if range_key == "12m":
        return 365
    return 90


def _lms_has_history(
    lms_by_org: dict[UUID, tuple[list[HatchEnrollment], list[HatchModuleProgress]]],
) -> bool:
    for enrolls, progress in lms_by_org.values():
        if enrolls or progress:
            return True
    return False


def _build_series(
    stores: list[StoreRowOut],
    lms_by_org: dict[UUID, tuple[list[HatchEnrollment], list[HatchModuleProgress]]],
    days: int,
    *,
    yoy: bool = False,
) -> list[PortfolioTrendPointOut]:
    if not stores or not _lms_has_history(lms_by_org):
        return []

    end = _now()
    if yoy:
        try:
            end = end.replace(year=end.year - 1)
        except ValueError:
            end = end - timedelta(days=365)

    window_start = end - timedelta(days=days)
    first_event: datetime | None = None
    for enrolls, progress in lms_by_org.values():
        for e in enrolls:
            t = _aware(e.enrolled_at) or _aware(getattr(e, "created_at", None))
            if t and (first_event is None or t < first_event):
                first_event = t
        for p in progress:
            t = _aware(getattr(p, "created_at", None))
            if t and (first_event is None or t < first_event):
                first_event = t
    if first_event and first_event > window_start:
        window_start = first_event
    span_days = max(0, int((end - window_start).total_seconds() // 86400))
    if span_days < 1:
        return []

    step = 7 if span_days > 120 else (3 if span_days > 60 else 1)
    points: list[PortfolioTrendPointOut] = []
    for i in range(span_days, -1, -step):
        as_of = end - timedelta(days=i)
        if as_of < window_start:
            continue
        healths: list[int] = []
        turns: list[float] = []
        for s in stores:
            enrolls, progress = lms_by_org.get(s.dealership_id, ([], []))
            row = metrics_as_of(
                dealership_id=s.dealership_id,
                dealership_name=s.dealership_name,
                brand=s.brand,
                enrolls=enrolls,
                progress=progress,
                as_of=as_of,
                dna_pct=None,
            )
            healths.append(compute_health_score(row))
            turns.append(estimate_turnover_rate(row))
        ready = mean(healths) if healths else 0.0
        points.append(
            PortfolioTrendPointOut(
                date=as_of.date().isoformat(),
                readiness=round(ready, 1),
                readiness_min=round(float(min(healths)), 1) if healths else 0.0,
                readiness_max=round(float(max(healths)), 1) if healths else 0.0,
                turnover_rate=round(mean(turns) if turns else 0.0, 2),
            )
        )
    return points


def _build_insights(
    series: list[PortfolioTrendPointOut],
    stores: list[StoreSnapshotOut],
    risks: list[PortfolioRiskOut],
) -> list[PortfolioInsightOut]:
    if not series:
        return []
    insights: list[PortfolioInsightOut] = []
    first, last = series[0], series[-1]
    readiness_change = last.readiness - first.readiness
    if abs(readiness_change) >= 3:
        direction = "improved" if readiness_change > 0 else "declined"
        insights.append(
            PortfolioInsightOut(
                text=f"Portfolio readiness {direction} {abs(readiness_change):.0f} points this period."
            )
        )

    # Peak turnover callout
    peak = max(series, key=lambda p: p.turnover_rate)
    if peak.turnover_rate >= 10 and stores:
        weak = min(
            (s for s in stores if not s.data_insufficient),
            key=lambda s: s.health_score,
            default=None,
        )
        if weak:
            month = datetime.fromisoformat(peak.date).strftime("%B")
            insights.append(
                PortfolioInsightOut(
                    text=(
                        f"Turnover pressure peaked in {month}, correlating with weakness at "
                        f"{weak.dealership_name}"
                    )
                )
            )

    open_risks = [r for r in risks if r.status == "open"]
    if open_risks:
        top = open_risks[0]
        insights.append(
            PortfolioInsightOut(
                text=(
                    f"Highest-priority open signal: {top.store_name} — "
                    f"{top.risk_type.lower()} (priority {top.priority_score})."
                )
            )
        )

    return insights[:3]


def build_annotations(
    db: Session,
    group: Organization,
    units: list[Organization],
    days: int,
) -> list[PortfolioAnnotationOut]:
    start = _now() - timedelta(days=days)
    out: list[PortfolioAnnotationOut] = []

    recent_units = [
        u
        for u in units
        if getattr(u, "created_at", None)
        and u.created_at.replace(tzinfo=u.created_at.tzinfo or timezone.utc) >= start
    ]
    if recent_units:
        by_week: dict[str, list[Organization]] = {}
        for u in recent_units:
            ca = u.created_at.replace(tzinfo=u.created_at.tzinfo or timezone.utc)
            key = (ca - timedelta(days=ca.weekday())).date().isoformat()
            by_week.setdefault(key, []).append(u)
        for week, bunch in sorted(by_week.items()):
            n = len(bunch)
            label = f"{n} store{'s' if n != 1 else ''} onboarded"
            if n == 1:
                label = f"{bunch[0].name} onboarded"
            out.append(
                PortfolioAnnotationOut(
                    date=week,
                    label=label,
                    kind="onboarding",
                    description=f"{', '.join(u.name for u in bunch[:3])} joined the portfolio",
                )
            )

    try:
        anns = (
            db.query(OwnerAnnouncement)
            .filter(
                OwnerAnnouncement.group_id == group.id,
                OwnerAnnouncement.created_at >= start,
            )
            .order_by(OwnerAnnouncement.created_at.desc())
            .limit(6)
            .all()
        )
    except Exception:
        db.rollback()
        anns = []
    for a in anns:
        if not a.created_at:
            continue
        out.append(
            PortfolioAnnotationOut(
                date=a.created_at.date().isoformat(),
                label=a.title[:48],
                kind="broadcast",
                description=(a.body or "")[:120] or None,
            )
        )

    out.sort(key=lambda a: a.date)
    # Spec: keep markers sparse — prefer weekly clusters, max ~8
    return out[:8]


def build_trends(
    db: Session,
    group: Organization,
    stores: list[StoreRowOut],
    units: list[Organization],
    snapshots: list[StoreSnapshotOut],
    risks: list[PortfolioRiskOut],
    lms_by_org: dict[UUID, tuple[list[HatchEnrollment], list[HatchModuleProgress]]],
    range_key: Literal["90d", "6m", "12m"] = "90d",
    compare_yoy: bool = False,
) -> PortfolioTrendsOut:
    days = _series_days(range_key)
    series = _build_series(stores, lms_by_org, days, yoy=False)
    prior = _build_series(stores, lms_by_org, days, yoy=True) if compare_yoy else []
    return PortfolioTrendsOut(
        range=range_key,
        compare_yoy=compare_yoy,
        series=series,
        prior_year_series=prior,
        annotations=build_annotations(db, group, units, days),
        peer_turnover_benchmark=None,
        insights=_build_insights(series, snapshots, risks),
    )


def load_kpi_map(db: Session, units: list[Organization]) -> dict[UUID, OwnerStoreKpi]:
    if not units:
        return {}
    try:
        return {
            row.organization_id: row
            for row in db.query(OwnerStoreKpi)
            .filter(OwnerStoreKpi.organization_id.in_([u.id for u in units]))
            .all()
        }
    except Exception:
        db.rollback()
        return {}


def build_portfolio_overview(
    db: Session,
    group: Organization,
    units: list[Organization],
    stores: list[StoreRowOut],
    manager_lag: list[ManagerLagOut],
    fingerprints: Any,
    *,
    include_resolved_risks: bool = False,
    trend_range: Literal["90d", "6m", "12m"] = "90d",
    compare_yoy: bool = False,
    kpi_map: dict[UUID, OwnerStoreKpi] | None = None,
) -> PortfolioOverviewOut:
    resolved_kpi = kpi_map if kpi_map is not None else load_kpi_map(db, units)
    lms_by_org = load_lms_by_org(db, units)
    managers = load_manager_names(db, units, group)
    snapshots = build_store_snapshots(stores, units, resolved_kpi, managers, lms_by_org)
    risks = build_portfolio_risks(
        stores,
        units,
        manager_lag,
        fingerprints,
        group,
        include_resolved=include_resolved_risks,
        lms_by_org=lms_by_org,
    )
    on_fire = sum(1 for s in snapshots if s.health_band == "red" and not s.data_insufficient)
    watch = sum(1 for s in snapshots if s.health_band == "yellow" and not s.data_insufficient)
    healthy = sum(1 for s in snapshots if s.health_band == "green" and not s.data_insufficient)
    store_types = sorted({s.store_type for s in snapshots if s.store_type})
    return PortfolioOverviewOut(
        group_name=group.name,
        as_of=_now(),
        on_fire_count=on_fire,
        watch_count=watch,
        healthy_count=healthy,
        resolved_last_week=count_resolved_last_week(group),
        stores=snapshots,
        risks=risks,
        trends=build_trends(
            db,
            group,
            stores,
            units,
            snapshots,
            risks,
            lms_by_org,
            range_key=trend_range,
            compare_yoy=compare_yoy,
        ),
        regions=sorted(
            {(u.location_region or "").strip() for u in units if (u.location_region or "").strip()}
        ),
        store_types=store_types,
    )


def resolve_manager_for_store(db: Session, dealership_id: UUID) -> Profile | None:
    return (
        db.query(Profile)
        .filter(
            Profile.organization_id == dealership_id,
            Profile.role.in_(["admin", "manager"]),
        )
        .first()
    )


def build_store_report(
    db: Session,
    group: Organization,
    unit: Organization,
    store: StoreRowOut,
    manager_lag: list[ManagerLagOut],
    fingerprints: Any,
) -> StoreReportOut:
    """End-to-end owner report card for a single branch."""
    from app.models.hatch_enrollments import HatchEnrollment
    from app.models.hatch_module_progress import HatchModuleProgress

    kpi_map = load_kpi_map(db, [unit])
    lms_by_org = load_lms_by_org(db, [unit])
    managers = load_manager_names(db, [unit], group)
    snap = build_store_snapshots([store], [unit], kpi_map, managers, lms_by_org)[0]
    risks = [
        r
        for r in build_portfolio_risks(
            [store],
            [unit],
            manager_lag,
            fingerprints,
            group,
            include_resolved=False,
            lms_by_org=lms_by_org,
        )
        if r.status == "open"
    ]
    profiles = (
        db.query(Profile)
        .filter(Profile.organization_id == unit.id)
        .order_by(Profile.role.asc(), Profile.full_name.asc())
        .all()
    )
    enrolls = db.query(HatchEnrollment).filter(HatchEnrollment.organization_id == unit.id).all()
    enroll_by_user: dict[UUID, list] = {}
    for e in enrolls:
        enroll_by_user.setdefault(e.user_id, []).append(e)

    progress_rows = (
        db.query(HatchModuleProgress)
        .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
        .filter(HatchEnrollment.organization_id == unit.id)
        .all()
    )
    progress_by_enroll: dict[UUID, list] = {}
    for p in progress_rows:
        progress_by_enroll.setdefault(p.enrollment_id, []).append(p)

    team: list[StorePersonOut] = []
    manager_person: StorePersonOut | None = None
    for p in profiles:
        statuses = [e.status or "enrolled" for e in enroll_by_user.get(p.id, [])]
        training_status = None
        if statuses:
            if any(s in {"enrolled", "in_progress"} for s in statuses):
                training_status = "in_progress"
            elif any(s in {"completed", "graduated"} for s in statuses):
                training_status = "completed"
            else:
                training_status = statuses[0]
        person = StorePersonOut(
            id=p.id,
            full_name=(p.full_name or None),
            email=p.email or "",
            role=p.role or "salesrep",
            training_status=training_status,
        )
        team.append(person)
        if manager_person is None and (p.role or "") in {"admin", "manager"}:
            manager_person = person

    trainees: list[StoreTraineeOut] = []
    people_in_training = 0
    people_completed = 0
    for e in enrolls:
        status = e.status or "enrolled"
        mods = progress_by_enroll.get(e.id, [])
        done = sum(1 for m in mods if m.status == "completed")
        total = len(mods) or 1
        pct = round(100.0 * done / total, 1) if mods else 0.0
        days_ramp = None
        if e.enrolled_at:
            start = e.enrolled_at.replace(tzinfo=e.enrolled_at.tzinfo or timezone.utc)
            days_ramp = max(0, (_now() - start).days)
        profile = next((pr for pr in profiles if pr.id == e.user_id), None)
        name = (profile.full_name if profile and profile.full_name else None) or (
            (profile.email if profile else None) or "Learner"
        )
        if status in {"enrolled", "in_progress"}:
            people_in_training += 1
        if status in {"completed", "graduated"}:
            people_completed += 1
        trainees.append(
            StoreTraineeOut(
                name=name,
                email=profile.email if profile else None,
                status=status,
                modules_done=done,
                modules_total=total if mods else 0,
                progress_pct=pct,
                days_in_ramp=days_ramp,
            )
        )
    trainees.sort(key=lambda t: (0 if t.status in {"enrolled", "in_progress"} else 1, t.name))

    admins_count = sum(1 for p in team if p.role in {"admin", "manager"})
    reps_count = sum(1 for p in team if p.role not in {"admin", "manager", "owner"})

    analysis: list[str] = []
    if snap.health_band == "red":
        analysis.append(
            f"Health is critical at {snap.health_score}. Prioritize flagged reps and open risks before adding headcount."
        )
    elif snap.health_band == "yellow":
        analysis.append(
            f"Health is on watch ({snap.health_score}). Close the gap to 75+ by clearing ramp blockers this week."
        )
    else:
        analysis.append(
            f"Health is solid at {snap.health_score}. Protect the ramp cadence and keep DNA current."
        )

    if people_in_training:
        analysis.append(
            f"{people_in_training} people currently in training"
            + (
                f" · avg ramp {store.avg_onboarding_days:.0f}d"
                if store.avg_onboarding_days is not None
                else ""
            )
            + "."
        )
    if store.high_risk_dropoffs:
        analysis.append(
            f"{store.high_risk_dropoffs} flagged/stalled hire"
            f"{'' if store.high_risk_dropoffs == 1 else 's'} need manager intervention."
        )
    if risks:
        top = risks[0]
        analysis.append(
            f"Highest-priority open signal: {top.risk_type} "
            f"(priority {top.priority_score}) — {top.root_cause}."
        )
    if manager_person is None:
        analysis.append("No manager assigned — invite a branch admin to own daily coaching.")
    if snap.dna_days_ago is not None and snap.dna_days_ago > 30:
        analysis.append(
            f"Company Information is stale ({snap.dna_days_ago}d). Refresh content for this rooftop."
        )

    return StoreReportOut(
        dealership_id=unit.id,
        dealership_name=unit.name,
        brand=snap.brand,
        region=snap.region,
        city=snap.city,
        health_score=snap.health_score,
        health_band=snap.health_band,
        trend_7d=snap.trend_7d,
        manager=manager_person,
        team=team,
        headcount=len(team),
        admins_count=admins_count,
        reps_count=reps_count,
        new_hires_active=int(store.active_new_hires or 0),
        people_in_training=people_in_training or int(store.active_new_hires or 0),
        people_completed=people_completed,
        module_completion_pct=store.module_completion_pct,
        avg_quiz_score=store.avg_quiz_score,
        avg_onboarding_days=store.avg_onboarding_days,
        flagged_reps=int(store.high_risk_dropoffs or 0),
        lead_to_sale_pct=store.lead_to_sale_pct,
        csi_score=store.csi_score,
        dna_completion_pct=store.dna_completion_pct,
        dna_days_ago=snap.dna_days_ago,
        open_risks=risks,
        trainees=trainees[:24],
        analysis=analysis[:6],
        as_of=_now(),
    )
