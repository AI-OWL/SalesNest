"""
Owner Coaching & Actions aggregations.

Honesty rules (same bar as people_readiness):
- Flagged reps come from LMS quiz/time/attempt signals only.
- Manager engagement uses pending coaching alert lag / friction — no invented
  login cadence, coaching session counts, DNA edit counts, or engagement scores.
- Interventions are factual groupings of those signals (+ curriculum bottlenecks).
- Store baselines expose LMS completion/quiz/active learners only — no revenue.
- Empty lists when nothing qualifies; never pad synthetic people.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.organizations import Organization
from app.models.profiles import Profile

from . import aggregates
from .schemas import (
    CoachingActionsOut,
    CoachingFlaggedRepOut,
    CoachingInterventionOut,
    CoachingManagerEngagementOut,
    CoachingManagerOut,
    CoachingStoreBaselineOut,
    CoachingStoreOut,
)


def _slug(parts: list[str]) -> str:
    raw = "-".join(p.strip().lower().replace(" ", "-") for p in parts if p and p.strip())
    return raw[:120] or "row"


def _category_from_flags(flags: list[str]) -> str:
    blob = " ".join(flags).lower()
    if any(k in blob for k in ("financ", "payment", "price")):
        return "Financing objections"
    if "placement" in blob or "skip" in blob:
        return "Curriculum gaps"
    if "attempt" in blob:
        return "Assessment mastery"
    if "fast" in blob or "min" in blob:
        return "Practice depth"
    if flags:
        return flags[0][:48]
    return "Coaching focus"


def _plan_from_flags(flags: list[str], pinpointer: str) -> str:
    if flags:
        joined = "; ".join(flags[:3])
        return (
            f"Review live evidence: {joined}. Confirm brand knowledge with a desk "
            f"shadow or roleplay before returning to floor."
        )
    if pinpointer:
        return f"Follow up on: {pinpointer}"
    return "Schedule a coaching check-in on the flagged LMS signals."


def _managers_by_store(db: Session, units: list[Organization]) -> dict[str, list[tuple[str, str]]]:
    """store name -> [(profile_id, display_name), ...]"""
    if not units:
        return {}
    org_ids = [u.id for u in units]
    name_by_id = {u.id: u.name for u in units}
    profiles = (
        db.query(Profile)
        .filter(
            Profile.organization_id.in_(org_ids),
            Profile.role.in_(["admin", "manager"]),
        )
        .all()
    )
    out: dict[str, list[tuple[str, str]]] = defaultdict(list)
    for p in profiles:
        store = name_by_id.get(p.organization_id) if p.organization_id else None
        if not store:
            continue
        label = (p.full_name or "").strip() or (p.email or "Manager")
        out[store].append((str(p.id), label))
    return out


def build_coaching_actions(
    db: Session,
    group: Organization,
    units: list[Organization],
    active_unit_id: Optional[UUID] = None,
) -> CoachingActionsOut:
    _ = active_unit_id  # reserved for branch-scoped filters later

    empty = CoachingActionsOut(
        groupName=group.name or "Portfolio",
        stores=[],
        managers=[],
        flaggedReps=[],
        managerEngagement=[],
        interventions=[],
        storeBaselines=[],
    )
    if not units:
        return empty

    stores = aggregates.build_store_rows(db, units)
    manager_lag = aggregates.build_manager_lag(db, units)
    friction = aggregates.build_manager_friction(db, units, manager_lag)
    signals = aggregates.build_rep_readiness(db, units)
    bottlenecks = aggregates.build_bottlenecks(db, units)
    mgr_map = _managers_by_store(db, units)

    store_outs = [CoachingStoreOut(id=str(s.dealership_id), name=s.dealership_name) for s in stores]

    manager_outs: list[CoachingManagerOut] = []
    for store_name, people in mgr_map.items():
        for pid, label in people:
            manager_outs.append(
                CoachingManagerOut(
                    id=pid,
                    name=label,
                    store=store_name,
                    organizationId=next((str(u.id) for u in units if u.name == store_name), None),
                )
            )

    # Deduplicate flagged reps by name+store (aggregate is module-row based)
    flagged_map: dict[tuple[str, str], CoachingFlaggedRepOut] = {}
    for sig in signals:
        key = (sig.rep_name, sig.store)
        urgency = "high" if sig.signal_type == "high_risk" else "medium"
        mgrs = mgr_map.get(sig.store) or []
        suggested = mgrs[0][1] if mgrs else None
        issue = "; ".join(sig.flags[:3]) if sig.flags else (sig.pinpointer or "LMS readiness flag")
        existing = flagged_map.get(key)
        if existing:
            # Keep worse urgency; merge flags
            merged_flags = list(dict.fromkeys([*(existing.flags or []), *sig.flags]))
            existing.flags = merged_flags
            existing.issue = "; ".join(merged_flags[:3]) if merged_flags else existing.issue
            if urgency == "high":
                existing.urgency = "high"
                existing.signalType = "high_risk"
            if sig.quiz_score is not None and (
                existing.quizScore is None or sig.quiz_score < existing.quizScore
            ):
                existing.quizScore = sig.quiz_score
            continue

        flagged_map[key] = CoachingFlaggedRepOut(
            id=_slug(["flag", sig.store, sig.rep_name]),
            name=sig.rep_name,
            store=sig.store,
            issue=issue,
            coachingPlan=_plan_from_flags(sig.flags, sig.pinpointer),
            urgency=urgency,
            signalType=sig.signal_type,
            impactScore=None,
            suggestedManager=suggested,
            dueDate=None,
            assigned=False,
            quizScore=sig.quiz_score,
            flags=list(sig.flags),
            pinpointer=sig.pinpointer,
        )

    flagged_reps = list(flagged_map.values())
    flagged_reps.sort(key=lambda r: (0 if r.urgency == "high" else 1, r.store, r.name))

    # Manager engagement: lag rows + friction overlays; no invented scores
    friction_by_store = {f.store: f for f in friction}
    engagement: list[CoachingManagerEngagementOut] = []
    seen_mgr: set[tuple[str, str]] = set()

    for lag in manager_lag:
        fr = friction_by_store.get(lag.dealership_name)
        mgr_name = (
            fr.manager_name
            if fr
            else (
                (mgr_map.get(lag.dealership_name) or [(None, f"Manager · {lag.dealership_name}")])[
                    0
                ][1]
            )
        )
        key = (mgr_name, lag.dealership_name)
        if key in seen_mgr:
            continue
        seen_mgr.add(key)
        disengaged = lag.lag_label == "Slow to review" or (
            fr is not None and fr.signal_type == "bottleneck"
        )
        engagement.append(
            CoachingManagerEngagementOut(
                id=_slug(["mgr", lag.dealership_name, mgr_name]),
                manager=mgr_name,
                store=lag.dealership_name,
                loginFrequencyPerWeek=None,
                coachingSessionsLogged=None,
                dnaEditsMade=None,
                responseHours=lag.oldest_pending_hours,
                engagementScore=None,
                disengaged=disengaged,
                pendingReviews=lag.pending_reviews,
                lagLabel=lag.lag_label,
                frictionSignalType=fr.signal_type if fr else None,
            )
        )

    # Include friction-only managers not already covered
    for fr in friction:
        key = (fr.manager_name, fr.store)
        if key in seen_mgr:
            continue
        seen_mgr.add(key)
        engagement.append(
            CoachingManagerEngagementOut(
                id=_slug(["fric", fr.store, fr.manager_name]),
                manager=fr.manager_name,
                store=fr.store,
                loginFrequencyPerWeek=None,
                coachingSessionsLogged=None,
                dnaEditsMade=None,
                responseHours=fr.oldest_pending_hours,
                engagementScore=None,
                disengaged=fr.signal_type == "bottleneck",
                pendingReviews=fr.pending_tasks,
                lagLabel=None,
                frictionSignalType=fr.signal_type,
            )
        )

    engagement.sort(key=lambda m: (0 if m.disengaged else 1, -(m.responseHours or 0), m.store))

    # Interventions: group flagged by store + optional bottlenecks
    by_store_flags: dict[str, list[CoachingFlaggedRepOut]] = defaultdict(list)
    for r in flagged_reps:
        by_store_flags[r.store].append(r)

    active_by_store = {s.dealership_name: s.active_new_hires for s in stores}
    interventions: list[CoachingInterventionOut] = []

    for store_name, rows in by_store_flags.items():
        flag_blob: list[str] = []
        for r in rows:
            flag_blob.extend(r.flags)
        category = _category_from_flags(flag_blob)
        total = active_by_store.get(store_name)
        n = len(rows)
        interventions.append(
            CoachingInterventionOut(
                id=_slug(["int", store_name, category]),
                store=store_name,
                recommendation=(
                    f"{store_name} has {n} flagged learner"
                    f"{'' if n == 1 else 's'} on {category.lower()}. "
                    f"Run a focused coaching huddle on the live LMS signals before adding more content."
                ),
                category=category,
                flaggedCount=n,
                totalReps=total if total and total > 0 else None,
                effortHours=None,
                impactLabel=None,
                impactScore=None,
                scheduled=False,
            )
        )

    for b in bottlenecks[:6]:
        interventions.append(
            CoachingInterventionOut(
                id=_slug(["bn", b.slowest_store, b.module_title]),
                store=b.slowest_store,
                recommendation=(
                    f"{b.slowest_store} is {b.extra_days_vs_peers}d behind peers on "
                    f'"{b.module_title}". A focused coaching huddle would close the curriculum '
                    f"gap faster than more content."
                ),
                category="Curriculum bottleneck",
                flaggedCount=0,
                totalReps=active_by_store.get(b.slowest_store) or None,
                effortHours=None,
                impactLabel=None,
                impactScore=None,
                scheduled=False,
            )
        )

    interventions.sort(key=lambda i: (-i.flaggedCount, i.store))

    baselines: list[CoachingStoreBaselineOut] = []
    for s in stores:
        readiness = None
        if s.avg_quiz_score is not None or s.module_completion_pct:
            quiz = s.avg_quiz_score if s.avg_quiz_score is not None else s.module_completion_pct
            readiness = int(round(s.module_completion_pct * 0.55 + quiz * 0.45))
        baselines.append(
            CoachingStoreBaselineOut(
                storeId=str(s.dealership_id),
                storeName=s.dealership_name,
                readiness=readiness,
                revenuePerMonth=None,
                headcount=s.active_new_hires if s.active_new_hires > 0 else None,
                moduleCompletionPct=s.module_completion_pct,
                avgQuizScore=s.avg_quiz_score,
                risk=s.risk,
            )
        )

    return CoachingActionsOut(
        groupName=group.name or "Portfolio",
        stores=store_outs,
        managers=manager_outs,
        flaggedReps=flagged_reps,
        managerEngagement=engagement,
        interventions=interventions,
        storeBaselines=baselines,
    )
