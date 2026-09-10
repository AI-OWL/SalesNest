"""People & Readiness aggregations from live Hatch LMS telemetry.

No seeded / synthetic people. Empty lists when data is missing.
Tenure = days since enrollment (program tenure), not HR hire date.
Confidence = avg quiz score; competence = avg call/milestone score.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from statistics import mean, median
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.hatch_call_attempts import HatchCallAttempt
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.organizations import Organization
from app.models.profiles import Profile

from .schemas import (
    ActiveBranchOut,
    BenchKeyRepOut,
    BenchRoleCoverageOut,
    BenchStrengthRowOut,
    ConfidenceCompetenceRowOut,
    DistributionBucketOut,
    PerformanceTrendPointOut,
    PerformanceTrendRepOut,
    PeopleReadinessOut,
    RampCohortPointOut,
    RampRepRowOut,
    RepReadinessRowOut,
    RetentionBandPointOut,
    TurnoverRiskRowOut,
)

RAMP_CURVE_DAYS = (0, 8, 15, 23, 30, 38, 45, 53, 60, 68, 75, 83, 90)
ACTIVE_ENROLL_STATUSES = {"enrolled", "in_progress"}
DONE_ENROLL_STATUSES = {"completed", "graduated"}
IDLE_DROPOFF_DAYS = 7
RAMP_WINDOW_DAYS = 90
TREND_STEP_DAYS = 15
TREND_DIRECTION_THRESHOLD = 3


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _build_performance_trend(
    rid: str,
    meta: dict,
    call_attempts_by_progress: dict[UUID, list[HatchCallAttempt]],
) -> PerformanceTrendRepOut | None:
    """Build cumulative 90-day LMS snapshots without filling synthetic scores."""
    now = _now()
    start = now - timedelta(days=RAMP_WINDOW_DAYS)
    rows: list[HatchModuleProgress] = meta["progress_rows"]
    total_modules = max(int(meta["total_modules"]), 1)
    points: list[PerformanceTrendPointOut] = []

    for elapsed in range(0, RAMP_WINDOW_DAYS + 1, TREND_STEP_DAYS):
        endpoint = start + timedelta(days=elapsed)
        completed = 0
        quiz_scores: list[float] = []
        call_scores: list[float] = []
        roleplay_results: list[bool] = []
        has_activity = False

        for progress in rows:
            progress_at = _aware(progress.completed_at or progress.updated_at or progress.created_at)
            if progress_at and progress_at <= endpoint:
                has_activity = True
                if progress.status == "completed":
                    completed += 1
                if progress.assessment_quiz_score is not None:
                    quiz_scores.append(float(progress.assessment_quiz_score))
                if progress.milestone_call_score is not None:
                    call_scores.append(float(progress.milestone_call_score))
                if progress.milestone_call_passed is not None:
                    roleplay_results.append(bool(progress.milestone_call_passed))

            for attempt in call_attempts_by_progress.get(progress.id, []):
                attempt_at = _aware(attempt.created_at)
                if not attempt_at or attempt_at > endpoint:
                    continue
                has_activity = True
                if attempt.score is not None:
                    call_scores.append(float(attempt.score))
                if attempt.passed is not None:
                    roleplay_results.append(bool(attempt.passed))

        if not has_activity:
            continue

        completion_pace = int(round(100 * completed / total_modules))
        quiz = int(round(mean(quiz_scores))) if quiz_scores else None
        call = int(round(mean(call_scores))) if call_scores else None
        roleplay = (
            int(round(100 * sum(roleplay_results) / len(roleplay_results)))
            if roleplay_results
            else None
        )
        performance_inputs = [v for v in (quiz, call, roleplay) if v is not None]
        performance = (
            int(round(mean(performance_inputs))) if performance_inputs else completion_pace
        )
        readiness_inputs = [completion_pace]
        if quiz is not None:
            readiness_inputs.extend([quiz, quiz])
        if call is not None:
            readiness_inputs.append(call)
        readiness = int(round(mean(readiness_inputs)))
        points.append(
            PerformanceTrendPointOut(
                date=endpoint.date().isoformat(),
                readinessScore=max(0, min(100, readiness)),
                performanceScore=max(0, min(100, performance)),
                quizScore=quiz,
                callScore=call,
                completionPace=completion_pace,
                roleplayPassRate=roleplay,
            )
        )

    if len(points) < 2:
        return None
    change = points[-1].performanceScore - points[0].performanceScore
    direction = (
        "improving"
        if change >= TREND_DIRECTION_THRESHOLD
        else "declining"
        if change <= -TREND_DIRECTION_THRESHOLD
        else "stable"
    )
    return PerformanceTrendRepOut(
        id=rid,
        name=meta["name"],
        store=meta["unit"].name,
        direction=direction,
        change=change,
        points=points,
    )


def _days_since(dt: datetime | None) -> int:
    stamp = _aware(dt)
    if not stamp:
        return 0
    return max(0, int((_now() - stamp).total_seconds() // 86400))


def _region_label(unit: Organization) -> str:
    code = (unit.location_region or "").strip()
    if not code:
        return unit.location_city or "Unassigned region"
    return code


def _flag_modules(progress_rows: list[HatchModuleProgress]) -> tuple[list[str], str]:
    """Aggregate quiz/time/placement risk flags across a learner's modules."""
    flags: list[str] = []
    worst = "ready"
    for p in progress_rows:
        if p.assessment_quiz_score is None and not p.placed_out:
            continue
        score = p.assessment_quiz_score or 0
        mins = round((p.time_spent_seconds or 0) / 60, 1)
        attempts = p.assessment_quiz_attempts or 1
        local: list[str] = []
        if mins < 3 and p.assessment_quiz_score is not None:
            local.append("Sub-3 min completion")
        if score >= 85 and mins < 5:
            local.append("High score, very fast")
        if attempts >= 3:
            local.append(f"{attempts} quiz attempts needed")
        if p.placed_out:
            local.append("Skipped training via placement")
        flags.extend(local)
        if len(local) >= 2:
            worst = "high_risk"
        elif len(local) == 1 and worst == "ready":
            worst = "watch"
    # de-dupe preserving order
    seen: set[str] = set()
    uniq: list[str] = []
    for f in flags:
        if f not in seen:
            seen.add(f)
            uniq.append(f)
    return uniq, worst


def _band_from(
    status: str,
    flag_tier: str,
    completion_pct: float,
    idle_days: int,
) -> str:
    if flag_tier == "high_risk" or idle_days >= IDLE_DROPOFF_DAYS * 2:
        return "red"
    if (
        flag_tier == "watch"
        or idle_days >= IDLE_DROPOFF_DAYS
        or (status in ACTIVE_ENROLL_STATUSES and completion_pct < 40)
    ):
        return "yellow"
    if status in DONE_ENROLL_STATUSES or completion_pct >= 70:
        return "green"
    if status in ACTIVE_ENROLL_STATUSES:
        return "yellow"
    return "green"


def _objections_from_flags(flags: list[str]) -> list[str]:
    out: list[str] = []
    for f in flags:
        if "placement" in f.lower():
            out.append("Placement skip / incomplete training")
        elif "attempt" in f.lower():
            out.append("Quiz mastery struggle")
        elif "fast" in f.lower() or "sub-3" in f.lower():
            out.append("Rote / speed-through risk")
        else:
            out.append(f)
    # unique, max 3
    seen: set[str] = set()
    uniq: list[str] = []
    for o in out:
        if o not in seen:
            seen.add(o)
            uniq.append(o)
    return uniq[:3]


def _pct_parts(g: int, y: int, r: int) -> tuple[float, float, float]:
    total = g + y + r
    if total <= 0:
        return 0.0, 0.0, 0.0
    return (
        round(100 * g / total, 1),
        round(100 * y / total, 1),
        round(100 * r / total, 1),
    )


def _bucketize(reps: list[RepReadinessRowOut], key_fn) -> list[DistributionBucketOut]:
    groups: dict[str, list[RepReadinessRowOut]] = defaultdict(list)
    for r in reps:
        groups[key_fn(r)].append(r)
    out: list[DistributionBucketOut] = []
    for key in sorted(groups.keys()):
        rows = groups[key]
        g = sum(1 for x in rows if x.band == "green")
        y = sum(1 for x in rows if x.band == "yellow")
        red = sum(1 for x in rows if x.band == "red")
        gp, yp, rp = _pct_parts(g, y, red)
        out.append(
            DistributionBucketOut(
                key=key,
                label=key,
                green=g,
                yellow=y,
                red=red,
                total=len(rows),
                greenPct=gp,
                yellowPct=yp,
                redPct=rp,
            )
        )
    return out


def _depth_cap(count: int) -> float:
    """Map headcount to 0–2 backup-depth scale used by the UI."""
    if count <= 0:
        return 0.0
    if count == 1:
        return 1.0
    return 2.0


def build_people_readiness(
    db: Session,
    group: Organization,
    units: list[Organization],
    active_unit_id: UUID | None,
) -> PeopleReadinessOut:
    unit_by_id = {u.id: u for u in units}
    org_ids = [u.id for u in units]
    active_branch: ActiveBranchOut | None = None
    if active_unit_id and active_unit_id in unit_by_id:
        u = unit_by_id[active_unit_id]
        active_branch = ActiveBranchOut(id=u.id, name=u.name)

    empty = PeopleReadinessOut(
        groupName=group.name,
        activeBranch=active_branch,
        stores=sorted(u.name for u in units),
        regions=sorted({_region_label(u) for u in units}),
        reps=[],
        distributionByStore=[],
        distributionByRegion=[],
        portfolioMix={
            "green": 0,
            "yellow": 0,
            "red": 0,
            "total": 0,
            "greenPct": 0,
            "yellowPct": 0,
            "redPct": 0,
        },
        bench=[],
        rampCurve=[],
        rampReps=[],
        historicalAvgDaysToCert=None,
        turnover=[],
        retentionCorrelation=[],
        confidenceGap=[],
        performanceTrends=[],
    )
    if not org_ids:
        return empty

    enrollments = (
        db.query(HatchEnrollment, Profile)
        .join(Profile, Profile.id == HatchEnrollment.user_id)
        .filter(HatchEnrollment.organization_id.in_(org_ids))
        .all()
    )
    if not enrollments:
        return empty

    enroll_ids = [e.id for e, _ in enrollments]
    progress_all = (
        db.query(HatchModuleProgress)
        .filter(HatchModuleProgress.enrollment_id.in_(enroll_ids))
        .all()
    )
    progress_by_enroll: dict[UUID, list[HatchModuleProgress]] = defaultdict(list)
    for p in progress_all:
        progress_by_enroll[p.enrollment_id].append(p)

    # Module counts per course for ramp
    course_ids = {e.course_id for e, _ in enrollments if e.course_id}
    modules_by_course: dict[UUID, int] = defaultdict(int)
    if course_ids:
        for mid, cid in (
            db.query(HatchModule.id, HatchModule.course_id)
            .filter(HatchModule.course_id.in_(list(course_ids)))
            .all()
        ):
            modules_by_course[cid] += 1

    # Call scores for competence
    progress_ids = [p.id for p in progress_all]
    call_scores_by_progress: dict[UUID, list[float]] = defaultdict(list)
    call_attempts_by_progress: dict[UUID, list[HatchCallAttempt]] = defaultdict(list)
    if progress_ids:
        call_attempts = (
            db.query(HatchCallAttempt)
            .filter(HatchCallAttempt.module_progress_id.in_(progress_ids))
            .all()
        )
        for attempt in call_attempts:
            call_attempts_by_progress[attempt.module_progress_id].append(attempt)
            if attempt.score is not None:
                call_scores_by_progress[attempt.module_progress_id].append(float(attempt.score))

    # One row per user+store: prefer active enrollment, else most recent
    best_by_user_store: dict[tuple[UUID, UUID], tuple[HatchEnrollment, Profile]] = {}
    for enroll, profile in enrollments:
        key = (enroll.user_id, enroll.organization_id)
        prev = best_by_user_store.get(key)
        if prev is None:
            best_by_user_store[key] = (enroll, profile)
            continue
        prev_e, _ = prev
        prev_active = (prev_e.status or "") in ACTIVE_ENROLL_STATUSES
        cur_active = (enroll.status or "") in ACTIVE_ENROLL_STATUSES
        if cur_active and not prev_active:
            best_by_user_store[key] = (enroll, profile)
        elif cur_active == prev_active:
            prev_ts = _aware(prev_e.enrolled_at) or datetime.min.replace(tzinfo=timezone.utc)
            cur_ts = _aware(enroll.enrolled_at) or datetime.min.replace(tzinfo=timezone.utc)
            if cur_ts >= prev_ts:
                best_by_user_store[key] = (enroll, profile)

    reps: list[RepReadinessRowOut] = []
    learner_meta: dict[str, dict] = {}  # id → extras for other tabs

    for enroll, profile in best_by_user_store.values():
        unit = unit_by_id.get(enroll.organization_id)
        if not unit:
            continue
        rows = progress_by_enroll.get(enroll.id, [])
        total_modules = max(modules_by_course.get(enroll.course_id, 0), 1)
        completed = sum(1 for p in rows if p.status == "completed")
        completion_pct = round(100 * completed / total_modules, 1)
        flags, flag_tier = _flag_modules(rows)
        stamp = _aware(enroll.updated_at) or _aware(enroll.enrolled_at)
        idle_days = _days_since(stamp) if (enroll.status or "") in ACTIVE_ENROLL_STATUSES else 0
        band = _band_from(enroll.status or "", flag_tier, completion_pct, idle_days)
        tenure = _days_since(enroll.enrolled_at)
        quizzes = [p.assessment_quiz_score for p in rows if p.assessment_quiz_score is not None]
        quiz_avg = round(mean(quizzes), 1) if quizzes else None
        call_vals: list[float] = []
        for p in rows:
            if p.milestone_call_score is not None:
                call_vals.append(float(p.milestone_call_score))
            call_vals.extend(call_scores_by_progress.get(p.id, []))
        call_avg = round(mean(call_vals), 1) if call_vals else None

        name = (profile.full_name or "").strip() or "Unknown rep"
        rid = str(enroll.id)
        pin = (
            f"{'At risk' if band == 'red' else 'Watch' if band == 'yellow' else 'Ready'}: "
            f"{name} at {unit.name}"
            + (
                f" — {', '.join(flags[:2])}."
                if flags
                else f" — {completion_pct:.0f}% modules complete."
            )
        )
        reps.append(
            RepReadinessRowOut(
                id=rid,
                name=name,
                store=unit.name,
                region=_region_label(unit),
                tenureDays=tenure,
                band=band,
                weakObjectionCategories=_objections_from_flags(flags),
                pinpointer=pin,
                quizScore=quiz_avg,
                source="signal",
            )
        )
        learner_meta[rid] = {
            "enroll": enroll,
            "profile": profile,
            "unit": unit,
            "flags": flags,
            "flag_tier": flag_tier,
            "completion_pct": completion_pct,
            "completed_modules": completed,
            "total_modules": total_modules,
            "idle_days": idle_days,
            "quiz_avg": quiz_avg,
            "call_avg": call_avg,
            "tenure": tenure,
            "band": band,
            "name": name,
            "progress_rows": rows,
        }

    g = sum(1 for r in reps if r.band == "green")
    y = sum(1 for r in reps if r.band == "yellow")
    red_n = sum(1 for r in reps if r.band == "red")
    gp, yp, rp = _pct_parts(g, y, red_n)
    portfolio_mix = {
        "green": g,
        "yellow": y,
        "red": red_n,
        "total": len(reps),
        "greenPct": gp,
        "yellowPct": yp,
        "redPct": rp,
    }

    # ── Bench strength (real ready / at-risk counts; no invented job roles) ──
    graduated_days: list[float] = []
    for enroll, _ in enrollments:
        if (enroll.status or "") in DONE_ENROLL_STATUSES and enroll.enrolled_at:
            end = enroll.graduated_at or enroll.completed_at
            if end:
                d = (_aware(end) - _aware(enroll.enrolled_at)).total_seconds() / 86400
                if d >= 0:
                    graduated_days.append(d)
    median_cert = median(graduated_days) if graduated_days else None
    historical_avg_days_to_cert = (
        int(round(mean(graduated_days))) if graduated_days else None
    )

    bench: list[BenchStrengthRowOut] = []
    for unit in units:
        store_reps = [r for r in reps if r.store == unit.name]
        green_reps = [r for r in store_reps if r.band == "green"]
        red_reps = [r for r in store_reps if r.band == "red"]
        yellow_reps = [r for r in store_reps if r.band == "yellow"]
        graduated_n = sum(
            1
            for rid, m in learner_meta.items()
            if m["unit"].id == unit.id and (m["enroll"].status or "") in DONE_ENROLL_STATUSES
        )
        near_ready_n = sum(
            1
            for m in learner_meta.values()
            if m["unit"].id == unit.id and m["band"] != "red" and m["completion_pct"] >= 70
        )
        active_n = sum(
            1
            for m in learner_meta.values()
            if m["unit"].id == unit.id and (m["enroll"].status or "") in ACTIVE_ENROLL_STATUSES
        )
        role_coverage = [
            BenchRoleCoverageOut(role="Certified / graduated", backupCount=_depth_cap(graduated_n)),
            BenchRoleCoverageOut(role="Near-ready (≥70%)", backupCount=_depth_cap(near_ready_n)),
            BenchRoleCoverageOut(role="Active learners", backupCount=_depth_cap(active_n)),
        ]
        avg_depth = round(mean(r.backupCount for r in role_coverage), 2) if role_coverage else 0.0
        backup_ready = len(green_reps)
        # Gap proxy: idle dropoffs × typical cert days (real idle learners)
        idle_n = sum(
            1
            for m in learner_meta.values()
            if m["unit"].id == unit.id and m["idle_days"] >= IDLE_DROPOFF_DAYS
        )
        gap_days = int(round(idle_n * (median_cert or 21) / max(active_n, 1))) if idle_n else 0
        exposure = backup_ready <= 1
        if backup_ready == 0 and gap_days > 21:
            severity = "critical"
            readiness_label = "None"
            risk_flag = "Red exposure"
        elif backup_ready <= 1 and (gap_days > 14 or len(red_reps) > 0):
            severity = "high"
            readiness_label = "Marginal"
            risk_flag = "High risk"
        else:
            severity = "ok"
            readiness_label = "Good"
            risk_flag = "Covered"
        key_reps = [BenchKeyRepOut(name=r.name, role="At-risk learner") for r in red_reps[:3]]
        if not key_reps and yellow_reps:
            key_reps = [BenchKeyRepOut(name=yellow_reps[0].name, role="Watch-band learner")]
        bench.append(
            BenchStrengthRowOut(
                store=unit.name,
                brand=unit.brand or unit.name,
                city=unit.location_city or "",
                state=unit.location_region or "",
                region=_region_label(unit),
                keyReps=key_reps,
                keyRepsAtRisk=[k.name for k in key_reps],
                roleCoverage=role_coverage,
                avgBackupDepth=avg_depth,
                backupReadyCount=backup_ready,
                coverageGapDays=gap_days,
                exposure=exposure,
                severity=severity,
                readinessLabel=readiness_label,
                riskFlag=risk_flag,
            )
        )
    bench.sort(key=lambda b: {"critical": 0, "high": 1, "ok": 2}.get(b.severity, 3))

    # ── New hire ramp (named active enrollments ≤ 90 days) ──
    ramp_reps: list[RampRepRowOut] = []
    for rid, m in learner_meta.items():
        enroll: HatchEnrollment = m["enroll"]
        if (enroll.status or "") not in ACTIVE_ENROLL_STATUSES:
            continue
        if m["tenure"] > RAMP_WINDOW_DAYS:
            continue
        start = _aware(enroll.enrolled_at) or _now()
        # Project remaining days from current pace vs median cert
        remaining = max(
            7,
            int(round((median_cert or 60) * (1 - m["completion_pct"] / 100))),
        )
        projected = m["tenure"] + remaining
        ramp_reps.append(
            RampRepRowOut(
                id=rid,
                name=m["name"],
                store=m["unit"].name,
                startDate=start.date().isoformat(),
                cohortMonth=start.strftime("%b %Y"),
                currentModule=min(
                    m["completed_modules"] + (1 if m["completion_pct"] < 100 else 0),
                    m["total_modules"],
                ),
                totalModules=m["total_modules"],
                projectedDaysToCert=projected,
                actualDaysToCert=None,
                readinessScore=int(round(m["completion_pct"])),
            )
        )
    # Graduated inside window → actual days
    for enroll, profile in enrollments:
        if (enroll.status or "") not in DONE_ENROLL_STATUSES:
            continue
        end = _aware(enroll.graduated_at or enroll.completed_at)
        start = _aware(enroll.enrolled_at)
        if not end or not start:
            continue
        days = int((end - start).total_seconds() // 86400)
        if days > RAMP_WINDOW_DAYS * 2:
            continue
        unit = unit_by_id.get(enroll.organization_id)
        if not unit:
            continue
        rows = progress_by_enroll.get(enroll.id, [])
        total_modules = max(modules_by_course.get(enroll.course_id, 0), 1)
        completed = sum(1 for p in rows if p.status == "completed")
        ramp_reps.append(
            RampRepRowOut(
                id=f"grad-{enroll.id}",
                name=(profile.full_name or "").strip() or "Unknown rep",
                store=unit.name,
                startDate=start.date().isoformat(),
                cohortMonth=start.strftime("%b %Y"),
                currentModule=total_modules,
                totalModules=total_modules,
                projectedDaysToCert=days,
                actualDaysToCert=days,
                readinessScore=100 if completed else int(round(100 * completed / total_modules)),
            )
        )

    # Curve: bin active/recent ramp learners by days enrolled; benchmark from median cert pace
    def _benchmark(day: int) -> int:
        pace = median_cert or 60
        return min(96, int(round(100 * day / max(pace, 1))))

    ramp_curve: list[RampCohortPointOut] = []
    active_ramp_meta = [
        m
        for m in learner_meta.values()
        if (m["enroll"].status or "") in ACTIVE_ENROLL_STATUSES and m["tenure"] <= RAMP_WINDOW_DAYS
    ]
    for day in RAMP_CURVE_DAYS:
        # Learners who have reached this day: estimated readiness at that day
        # = current readiness * (day / tenure) when tenure > 0 and day <= tenure,
        # else current readiness (they've passed this day).
        scores: list[float] = []
        for m in active_ramp_meta:
            tenure = max(m["tenure"], 1)
            ready = float(m["completion_pct"])
            if day <= tenure:
                scores.append(ready * (day / tenure))
            else:
                scores.append(ready)
        cohort = int(round(mean(scores))) if scores else 0
        ramp_curve.append(
            RampCohortPointOut(
                day=day,
                cohortScore=cohort,
                benchmarkScore=_benchmark(day),
            )
        )

    # ── 90-day performance trends from dated Hatch progress + roleplays ──
    performance_trends: list[PerformanceTrendRepOut] = []
    for rid, meta in learner_meta.items():
        trend = _build_performance_trend(rid, meta, call_attempts_by_progress)
        if trend is not None:
            performance_trends.append(trend)
    performance_trends.sort(
        key=lambda t: (
            {"declining": 0, "improving": 1, "stable": 2}.get(t.direction, 3),
            t.change,
            t.name,
        )
    )
    trend_by_id = {trend.id: trend for trend in performance_trends}

    # ── Turnover risk (decline trend + idle/current-state LMS signals) ──
    turnover: list[TurnoverRiskRowOut] = []
    for rid, m in learner_meta.items():
        trend = trend_by_id.get(rid)
        is_declining = trend is not None and trend.direction == "declining"
        if m["band"] == "green" and not is_declining:
            continue
        factors = list(m["flags"][:2])
        if is_declining:
            factors.insert(0, f"Performance down {abs(trend.change)} pts over 90 days")
        if m["idle_days"] >= IDLE_DROPOFF_DAYS:
            factors.append(f"No learning activity for {m['idle_days']} days")
        if m["completion_pct"] < 40 and (m["enroll"].status or "") in ACTIVE_ENROLL_STATUSES:
            factors.append(f"Only {m['completion_pct']:.0f}% modules complete")
        if not factors:
            continue
        # Deterministic risk score from real signals
        score = 40
        if m["flag_tier"] == "high_risk":
            score += 30
        elif m["flag_tier"] == "watch":
            score += 15
        score += min(25, m["idle_days"] * 2)
        if m["completion_pct"] < 40:
            score += 10
        if is_declining:
            score += min(25, abs(trend.change) * 2)
        score = min(99, score)
        action = (
            "Schedule a retention 1:1 this week and assign a peer buddy coach."
            if score >= 70
            else "Add two objection roleplays and a manager check-in before next shift block."
        )
        turnover.append(
            TurnoverRiskRowOut(
                id=f"turnover-{rid}",
                name=m["name"],
                store=m["unit"].name,
                riskScore=score,
                contributingFactors=factors[:3],
                suggestedAction=action,
            )
        )
    turnover.sort(key=lambda t: t.riskScore, reverse=True)

    # ── Retention correlation: avg program tenure by readiness band (no padding) ──
    retention: list[RetentionBandPointOut] = []
    for band_key, label in (("red", "Red"), ("yellow", "Yellow"), ("green", "Green")):
        band_reps = [r for r in reps if r.band == band_key]
        if not band_reps:
            continue
        avg_days = int(round(mean(r.tenureDays for r in band_reps)))
        retention.append(
            RetentionBandPointOut(
                band=label,
                avgTenureDays=avg_days,
                sampleSize=len(band_reps),
            )
        )

    # ── Confidence gap: quiz knowledge vs call competence (only pairs with both) ──
    confidence_gap: list[ConfidenceCompetenceRowOut] = []
    for rid, m in learner_meta.items():
        if m["quiz_avg"] is None or m["call_avg"] is None:
            continue
        confidence = int(round(m["quiz_avg"]))
        competence = int(round(m["call_avg"]))
        gap = confidence - competence
        confidence_gap.append(
            ConfidenceCompetenceRowOut(
                id=f"gap-{rid}",
                name=m["name"],
                store=m["unit"].name,
                confidence=confidence,
                competence=competence,
                gapSize=gap,
                flagged=confidence >= 70 and competence < 60,
            )
        )
    confidence_gap.sort(key=lambda r: (not r.flagged, -r.gapSize))

    return PeopleReadinessOut(
        groupName=group.name,
        activeBranch=active_branch,
        stores=sorted(u.name for u in units),
        regions=sorted({_region_label(u) for u in units}),
        reps=reps,
        distributionByStore=_bucketize(reps, lambda r: r.store),
        distributionByRegion=_bucketize(reps, lambda r: r.region),
        portfolioMix=portfolio_mix,
        bench=bench,
        rampCurve=ramp_curve,
        rampReps=ramp_reps,
        historicalAvgDaysToCert=historical_avg_days_to_cert,
        turnover=turnover,
        retentionCorrelation=retention,
        confidenceGap=confidence_gap,
        performanceTrends=performance_trends,
    )
