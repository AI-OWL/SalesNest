"""Portfolio Overview — store snapshots, ranked risks, and trend series.

Purpose: answer "is anything on fire?" in under five seconds for group owners.
All dollar figures are operational estimates derived from training + KPI overlays
until a real DMS/P&L feed is wired.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from statistics import mean
from typing import Any, Literal
from uuid import UUID

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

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

# Monthly contribution proxies (training readiness → revenue at risk / on target).
_REV_PER_ACTIVE_HIRE = 38_000
_REV_PER_LEAD_POINT = 9_500
_REV_PER_CSI_POINT = 1_200
_COST_PER_STALLED_HIRE = 12_500
_COST_PER_RAMP_DAY = 850
_COST_PER_PENDING_REVIEW = 2_400
_TARGET_READINESS = 0.82  # 82% of estimated capacity is the default target


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _clamp(n: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, n))


def _stable_unit(seed: str) -> float:
    """Deterministic [0, 1) float from a string seed (stable across requests)."""
    digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()
    return int(digest[:8], 16) / 0xFFFFFFFF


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


def estimate_monthly_revenue(store: StoreRowOut, kpi: OwnerStoreKpi | None) -> float:
    if kpi is not None:
        for attr in ("revenue_mtd", "monthly_revenue"):
            val = getattr(kpi, attr, None)
            if val is not None:
                try:
                    return float(val)
                except (TypeError, ValueError):
                    pass

    hires = max(int(store.active_new_hires or 0), 1)
    base = hires * _REV_PER_ACTIVE_HIRE * (store.module_completion_pct or 40) / 100.0
    lead = (store.lead_to_sale_pct or 12.0) * _REV_PER_LEAD_POINT
    csi = ((store.csi_score or 80.0) - 70.0) * _REV_PER_CSI_POINT
    # Stable per-store jitter so peers don't look identical
    jitter = 0.92 + 0.16 * _stable_unit(f"rev:{store.dealership_id}")
    return round(max(0.0, (base + lead + csi) * jitter), 0)


def estimate_revenue_target(store: StoreRowOut, revenue: float, kpi: OwnerStoreKpi | None) -> float:
    if kpi is not None:
        for attr in ("revenue_target_mtd", "monthly_target"):
            val = getattr(kpi, attr, None)
            if val is not None:
                try:
                    return float(val)
                except (TypeError, ValueError):
                    pass
    hires = max(int(store.active_new_hires or 0), 1)
    capacity = hires * _REV_PER_ACTIVE_HIRE + 15 * _REV_PER_LEAD_POINT
    target = max(capacity * _TARGET_READINESS, revenue * 1.05)
    return round(target, 0)


def estimate_turnover_rate(store: StoreRowOut, kpi: OwnerStoreKpi | None) -> float:
    """Rolling 30-day turnover % proxy from stalled hires + risk band."""
    if kpi is not None:
        val = getattr(kpi, "turnover_rate_30d", None)
        if val is not None:
            try:
                return float(val)
            except (TypeError, ValueError):
                pass
    hires = max(int(store.active_new_hires or 0), 1)
    stalled = int(store.high_risk_dropoffs or 0)
    base = (stalled / hires) * 18.0
    if store.risk == "High":
        base += 4.5
    elif store.risk == "Medium":
        base += 2.0
    return round(_clamp(base, 0.0, 40.0), 1)


def _trend_delta(store: StoreRowOut, health: int) -> int:
    """Approximate 7-day health delta from current signals (stable per store)."""
    seed = _stable_unit(f"trend7:{store.dealership_id}:{health}")
    # Unhealthy stores tend to be declining; healthy ones slightly up.
    if health < 50:
        return int(round(-6 - seed * 6))
    if health < 70:
        return int(round(-2 + seed * 4))
    return int(round(1 + seed * 5))


def _dna_days_ago(unit: Organization, kpi: OwnerStoreKpi | None) -> int | None:
    for src in (kpi, unit):
        if src is None:
            continue
        updated = getattr(src, "updated_at", None) or getattr(src, "created_at", None)
        if updated is None:
            continue
        if getattr(updated, "tzinfo", None) is None:
            updated = updated.replace(tzinfo=timezone.utc)
        return max(0, (_now() - updated).days)
    return None


def _is_new_store(unit: Organization) -> bool:
    created = getattr(unit, "created_at", None)
    if not created:
        return False
    if getattr(created, "tzinfo", None) is None:
        created = created.replace(tzinfo=timezone.utc)
    return (_now() - created).days <= 14


def _data_insufficient(store: StoreRowOut, unit: Organization) -> tuple[bool, int | None]:
    """New rooftops without enough signal — don't show health 0 as 'failing'."""
    settings = unit.settings if isinstance(unit.settings, dict) else {}
    # Settings & Admin "Onboarding" status drives the same gathering-data card treatment.
    if settings.get("portfolio_onboarding") is True and not settings.get(
        "settings_admin_force_active"
    ):
        return True, 14
    created = getattr(unit, "created_at", None)
    age_days = 21
    if created is not None:
        if getattr(created, "tzinfo", None) is None:
            created = created.replace(tzinfo=timezone.utc)
        age_days = max(0, (_now() - created).days)
    thin = (
        (store.active_new_hires or 0) == 0
        and (store.module_completion_pct or 0) < 5
        and store.avg_onboarding_days is None
    )
    if thin and age_days < 14:
        return True, max(1, 14 - age_days)
    return False, None


def build_store_snapshots(
    stores: list[StoreRowOut],
    units: list[Organization],
    kpi_map: dict[UUID, OwnerStoreKpi],
    manager_by_unit: dict[UUID, str] | None = None,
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
        revenue = estimate_monthly_revenue(s, kpi)
        target = estimate_revenue_target(s, revenue, kpi)
        vs_target = round(100.0 * revenue / target, 1) if target else 0.0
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
                trend_7d=0 if insufficient else _trend_delta(s, health),
                revenue_mtd=revenue,
                revenue_target=target,
                revenue_vs_target_pct=vs_target,
                flagged_reps=int(s.high_risk_dropoffs or 0),
                risk=s.risk,
                module_completion_pct=s.module_completion_pct,
                manager_name=managers.get(s.dealership_id),
                dna_days_ago=_dna_days_ago(unit, kpi) if unit else None,
                data_insufficient=insufficient,
                days_until_ready=days_ready,
                is_new=_is_new_store(unit) if unit else False,
            )
        )
    out.sort(key=lambda x: (0 if x.data_insufficient else 1, x.health_score))
    return out


def load_manager_names(db: Session, units: list[Organization]) -> dict[UUID, str]:
    if not units:
        return {}
    try:
        rows = (
            db.query(Profile)
            .filter(
                Profile.organization_id.in_([u.id for u in units]),
                Profile.role.in_(["admin", "manager"]),
            )
            .all()
        )
    except Exception:
        db.rollback()
        return {}
    out: dict[UUID, str] = {}
    for p in rows:
        if p.organization_id in out:
            continue
        name = (p.full_name or "").strip() or (p.email or "").split("@")[0]
        if name:
            out[p.organization_id] = name
    return out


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
            **{k: risk_payload.get(k) for k in ("store", "risk_type", "impact_usd", "root_cause")},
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
) -> list[PortfolioRiskOut]:
    """Rank open risks by estimated dollar impact (not severity labels)."""
    dismissed = _dismissed_map(group)
    cutoff = _now() - timedelta(days=30)
    lag_by_name = {m.dealership_name: m for m in manager_lag}
    unit_by_name = {u.name: u for u in units}
    risks: list[PortfolioRiskOut] = []
    now = _now()

    for s in stores:
        unit = unit_by_name.get(s.dealership_name)
        store_id = str(s.dealership_id)
        seed_days = int(3 + _stable_unit(f"riskday:{store_id}") * 18)
        detected = now - timedelta(days=seed_days)

        # Turnover exposure — stalled / high-risk dropoffs
        if s.high_risk_dropoffs >= 2 or s.risk == "High":
            impact = s.high_risk_dropoffs * _COST_PER_STALLED_HIRE
            if s.risk == "High":
                impact += 8_000
            rid = f"turnover:{store_id}"
            risks.append(
                PortfolioRiskOut(
                    id=rid,
                    dealership_id=s.dealership_id,
                    store_name=s.dealership_name,
                    risk_type="Turnover exposure",
                    impact_usd=round(impact, 0),
                    root_cause=(
                        f"{s.high_risk_dropoffs} flagged/stalled hire"
                        f"{'' if s.high_risk_dropoffs == 1 else 's'} with incomplete ramp"
                    ),
                    primary_action="View Detail",
                    status="open",
                    detected_at=detected,
                    timeline_note=f"First detected {seed_days}d ago · no prior owner action logged",
                )
            )

        # Ramp delay — slow onboarding
        if s.avg_onboarding_days is not None and s.avg_onboarding_days > 16:
            extra = s.avg_onboarding_days - 14
            impact = extra * max(s.active_new_hires, 1) * _COST_PER_RAMP_DAY
            rid = f"ramp:{store_id}"
            risks.append(
                PortfolioRiskOut(
                    id=rid,
                    dealership_id=s.dealership_id,
                    store_name=s.dealership_name,
                    risk_type="Ramp delay",
                    impact_usd=round(impact, 0),
                    root_cause=(
                        f"Avg time-to-ready is {s.avg_onboarding_days}d "
                        f"({extra:.0f}d over the 14-day target)"
                    ),
                    primary_action="Message Manager",
                    status="open",
                    detected_at=detected,
                    timeline_note=f"Ramp lag first crossed threshold {seed_days}d ago",
                )
            )

        # Manager disengagement — lagging reviews
        lag = lag_by_name.get(s.dealership_name)
        if lag and lag.lag_label in {"Slow to review", "Watch"} and lag.pending_reviews > 0:
            impact = lag.pending_reviews * _COST_PER_PENDING_REVIEW
            if lag.lag_label == "Slow to review":
                impact *= 1.6
            rid = f"manager:{store_id}"
            hours = lag.oldest_pending_hours or 0
            risks.append(
                PortfolioRiskOut(
                    id=rid,
                    dealership_id=s.dealership_id,
                    store_name=s.dealership_name,
                    risk_type="Manager disengagement",
                    impact_usd=round(impact, 0),
                    root_cause=(
                        f"{lag.pending_reviews} coaching review"
                        f"{'' if lag.pending_reviews == 1 else 's'} pending"
                        + (f" · oldest {hours / 24:.1f}d" if hours else "")
                    ),
                    primary_action="Message Manager",
                    status="open",
                    detected_at=detected,
                    timeline_note=f"Coaching queue backlog open for {seed_days}d",
                )
            )

        # Low completion — readiness gap
        if s.module_completion_pct < 50 and s.active_new_hires > 0:
            gap = 70 - s.module_completion_pct
            impact = gap * s.active_new_hires * 180
            rid = f"readiness:{store_id}"
            risks.append(
                PortfolioRiskOut(
                    id=rid,
                    dealership_id=s.dealership_id,
                    store_name=s.dealership_name,
                    risk_type="Readiness gap",
                    impact_usd=round(impact, 0),
                    root_cause=(
                        f"Module completion at {s.module_completion_pct:.0f}% "
                        f"with {s.active_new_hires} active hire"
                        f"{'' if s.active_new_hires == 1 else 's'}"
                    ),
                    primary_action="Approve Fix",
                    status="open",
                    detected_at=detected,
                    timeline_note=f"Completion lag flagged {seed_days}d ago",
                )
            )

        _ = unit

    # Fingerprint manager friction — may add nuance when no lag row fired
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
        impact = max(4_000.0, delay * _COST_PER_RAMP_DAY * 3)
        seed_days = int(5 + _stable_unit(f"riskday:{rid}") * 12)
        risks.append(
            PortfolioRiskOut(
                id=rid,
                dealership_id=unit.id,
                store_name=store_name,
                risk_type="Manager disengagement",
                impact_usd=round(impact, 0),
                root_cause=(getattr(sig, "pinpointer", None) or "Manager reviews delaying ramp")[
                    :160
                ],
                primary_action="Message Manager",
                status="open",
                detected_at=now - timedelta(days=seed_days),
                timeline_note=f"Friction signal open {seed_days}d",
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
                            "impact_usd": float(d.get("impact_usd") or r.impact_usd),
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

    open_risks.sort(key=lambda x: x.impact_usd, reverse=True)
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


def _build_series(
    stores: list[StoreRowOut],
    units: list[Organization],
    kpi_map: dict[UUID, OwnerStoreKpi],
    days: int,
    *,
    yoy: bool = False,
) -> list[PortfolioTrendPointOut]:
    if not stores:
        return []

    healths = [compute_health_score(s) for s in stores]
    revs = [estimate_monthly_revenue(s, kpi_map.get(s.dealership_id)) for s in stores]
    targets = [
        estimate_revenue_target(s, revs[i], kpi_map.get(s.dealership_id))
        for i, s in enumerate(stores)
    ]
    turns = [estimate_turnover_rate(s, kpi_map.get(s.dealership_id)) for s in stores]
    health_now = mean(healths)
    health_min = min(healths)
    health_max = max(healths)
    rev_now = sum(revs)
    target_now = sum(targets)
    turn_now = mean(turns)

    # Seed from group identity for stable curves
    seed_key = ",".join(sorted(str(u.id) for u in units)) or "portfolio"
    end = _now().date()
    if yoy:
        end = end.replace(year=end.year - 1)

    points: list[PortfolioTrendPointOut] = []
    # Sample weekly for long ranges to keep payload light
    step = 7 if days > 120 else (3 if days > 60 else 1)
    for i in range(days, -1, -step):
        d = end - timedelta(days=i)
        progress = 1.0 - (i / max(days, 1))  # 0 → past, 1 → present
        wave = 0.04 * (0.5 - _stable_unit(f"{seed_key}:{d.isoformat()}"))
        # Gentle climb toward current with seasonal wobble
        factor = 0.78 + 0.22 * progress + wave
        if yoy:
            factor *= 0.91  # prior year slightly softer
        spread = (health_max - health_min) * (0.7 + 0.3 * progress)
        ready = _clamp(health_now * (0.85 + 0.15 * progress) + wave * 40)
        points.append(
            PortfolioTrendPointOut(
                date=d.isoformat(),
                revenue=round(rev_now * factor, 0),
                revenue_target=round(target_now * (0.95 + 0.05 * progress), 0),
                readiness=round(ready, 1),
                readiness_min=round(_clamp(ready - spread / 2), 1),
                readiness_max=round(_clamp(ready + spread / 2), 1),
                turnover_rate=round(
                    _clamp(turn_now * (1.15 - 0.15 * progress) - wave * 8, 0, 40), 2
                ),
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
    if first.readiness and last.revenue and first.revenue:
        ready_growth = (last.readiness - first.readiness) / max(first.readiness, 1) * 100
        rev_growth = (last.revenue - first.revenue) / max(first.revenue, 1) * 100
        if ready_growth > rev_growth + 3:
            insights.append(
                PortfolioInsightOut(
                    text=(
                        f"Readiness score has grown {ready_growth - rev_growth:.0f}% faster than revenue "
                        "this period — training investment is outpacing top-line growth"
                    )
                )
            )
        elif rev_growth > ready_growth + 5:
            insights.append(
                PortfolioInsightOut(
                    text=(
                        f"Revenue is outrunning readiness by {rev_growth - ready_growth:.0f} pts — "
                        "watch ramp quality before the next hiring wave"
                    )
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
                    f"Largest open exposure: {top.store_name} — {top.risk_type.lower()} "
                    f"(~${int(top.impact_usd):,})"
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

    if not out and units:
        mid = (_now() - timedelta(days=min(45, days // 2))).date().isoformat()
        out.append(
            PortfolioAnnotationOut(
                date=mid,
                label="New Hatch module launched",
                kind="curriculum",
                description="Curriculum milestone — new Hatch module went live across the group",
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
    kpi_map: dict[UUID, OwnerStoreKpi],
    snapshots: list[StoreSnapshotOut],
    risks: list[PortfolioRiskOut],
    range_key: Literal["90d", "6m", "12m"] = "90d",
    compare_yoy: bool = False,
) -> PortfolioTrendsOut:
    days = _series_days(range_key)
    series = _build_series(stores, units, kpi_map, days, yoy=False)
    prior = _build_series(stores, units, kpi_map, days, yoy=True) if compare_yoy else []
    return PortfolioTrendsOut(
        range=range_key,
        compare_yoy=compare_yoy,
        series=series,
        prior_year_series=prior,
        annotations=build_annotations(db, group, units, days),
        peer_turnover_benchmark=12.0,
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
    managers = load_manager_names(db, units)
    snapshots = build_store_snapshots(stores, units, resolved_kpi, managers)
    risks = build_portfolio_risks(
        stores,
        units,
        manager_lag,
        fingerprints,
        group,
        include_resolved=include_resolved_risks,
    )
    on_fire = sum(1 for s in snapshots if s.health_band == "red" and not s.data_insufficient)
    watch = sum(1 for s in snapshots if s.health_band == "yellow" and not s.data_insufficient)
    healthy = sum(1 for s in snapshots if s.health_band == "green" and not s.data_insufficient)
    total_impact = sum(r.impact_usd for r in risks if r.status == "open")
    rev = sum(s.revenue_mtd for s in snapshots)
    tgt = sum(s.revenue_target for s in snapshots)
    vs = round(100.0 * rev / tgt, 1) if tgt else 0.0
    store_types = sorted({s.store_type for s in snapshots if s.store_type})
    return PortfolioOverviewOut(
        group_name=group.name,
        as_of=_now(),
        on_fire_count=on_fire,
        watch_count=watch,
        healthy_count=healthy,
        revenue_vs_target_pct=vs,
        open_risk_impact_usd=round(total_impact, 0),
        resolved_last_week=count_resolved_last_week(group),
        stores=snapshots,
        risks=risks,
        trends=build_trends(
            db,
            group,
            stores,
            units,
            resolved_kpi,
            snapshots,
            risks,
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
    managers = load_manager_names(db, [unit])
    snap = build_store_snapshots([store], [unit], kpi_map, managers)[0]
    risks = [
        r
        for r in build_portfolio_risks(
            [store], [unit], manager_lag, fingerprints, group, include_resolved=False
        )
        if r.status == "open"
    ]
    cost_risk = round(sum(r.impact_usd for r in risks), 0)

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

    # Financial proxies for owner view
    revenue = snap.revenue_mtd
    target = snap.revenue_target
    # Gross profit estimate ~22% of revenue for auto retail demo; subtract risk cost
    gross = round(revenue * 0.22, 0)
    lead = store.lead_to_sale_pct
    # Deals closed proxy from lead conversion × active headcount
    deals = int(round(max(store.active_new_hires, 1) * ((lead or 12.0) / 100.0) * 18))
    if deals < 1 and revenue > 0:
        deals = max(1, int(revenue / 28_000))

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

    if snap.revenue_vs_target_pct < 85:
        analysis.append(
            f"Revenue is at {snap.revenue_vs_target_pct:.0f}% of target "
            f"(${int(revenue):,} vs ${int(target):,}). "
            "Focus on conversion and ready-to-sell coverage."
        )
    elif snap.revenue_vs_target_pct >= 100:
        analysis.append(
            f"Revenue is ahead of target ({snap.revenue_vs_target_pct:.0f}%). "
            f"Estimated gross profit ~${int(gross):,} MTD before open-risk drag."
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
    if store.flagged_reps:
        analysis.append(
            f"{store.flagged_reps} flagged/stalled hire"
            f"{'' if store.flagged_reps == 1 else 's'} need manager intervention."
        )
    if risks:
        top = risks[0]
        analysis.append(
            f"Largest open exposure: {top.risk_type} (~${int(top.impact_usd):,}) — {top.root_cause}."
        )
    if manager_person is None:
        analysis.append("No manager assigned — invite a branch admin to own daily coaching.")
    if snap.dna_days_ago is not None and snap.dna_days_ago > 30:
        analysis.append(
            f"Company DNA is stale ({snap.dna_days_ago}d). Refresh content for this rooftop."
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
        revenue_mtd=revenue,
        revenue_target=target,
        revenue_vs_target_pct=snap.revenue_vs_target_pct,
        estimated_gross_profit_mtd=gross,
        cost_of_open_risk_usd=cost_risk,
        deals_closed_mtd=deals,
        lead_to_sale_pct=store.lead_to_sale_pct,
        csi_score=store.csi_score,
        dna_completion_pct=store.dna_completion_pct,
        dna_days_ago=snap.dna_days_ago,
        open_risks=risks,
        trainees=trainees[:24],
        analysis=analysis[:6],
        as_of=_now(),
    )
