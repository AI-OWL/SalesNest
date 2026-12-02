"""Compose review sessions from candidate pools (pure selection)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal, Optional, Sequence

from .config import SrsConfig, get_srs_config
from .format_selector import different_format, select_format

SessionKind = Literal[
    "warmup",
    "due_review",
    "mistakes",
    "course_checkin",
    "mastery_test",
    "cross_course",
    "interleaved",
]


@dataclass(frozen=True)
class CandidateItem:
    item_id: str
    p_recall: float = 1.0
    lapses: int = 0
    streak: int = 0
    status: str = "new"
    last_format: Optional[str] = None
    difficulty: int = 3
    course_id: Optional[str] = None
    concept_ids: tuple[str, ...] = ()
    available_formats: tuple[str, ...] = ()
    importance: float = 1.0


@dataclass(frozen=True)
class PlannedQuestion:
    item_id: str
    format: str
    requeue_depth: int = 0  # 0 = primary; >0 = wrong-answer requeue slot offset


@dataclass
class SessionPlan:
    kind: SessionKind
    items: list[PlannedQuestion] = field(default_factory=list)
    backlog_remaining: int = 0
    backlog_days_estimate: int = 0


def estimate_backlog_days(due_count: int, max_per_day: int) -> int:
    if due_count <= 0 or max_per_day <= 0:
        return 0
    return max(1, (due_count + max_per_day - 1) // max_per_day)


def _take_unique(
    pools: Sequence[Sequence[CandidateItem]],
    *,
    counts: Sequence[int],
    limit: int,
) -> list[CandidateItem]:
    seen: set[str] = set()
    out: list[CandidateItem] = []
    for pool, n in zip(pools, counts):
        for cand in pool:
            if len(out) >= limit:
                return out
            if n <= 0:
                break
            if cand.item_id in seen:
                continue
            seen.add(cand.item_id)
            out.append(cand)
            n -= 1
    # Fill remainder from concatenated pools by lowest p_recall / highest importance
    rest = [c for pool in pools for c in pool if c.item_id not in seen]
    rest.sort(key=lambda c: (c.p_recall, -c.importance, -c.lapses))
    for cand in rest:
        if len(out) >= limit:
            break
        seen.add(cand.item_id)
        out.append(cand)
    return out


def _plan_formats(
    cands: Sequence[CandidateItem], *, mastery: bool = False
) -> list[PlannedQuestion]:
    planned: list[PlannedQuestion] = []
    for c in cands:
        fmt = select_format(
            p_recall=0.9 if mastery else c.p_recall,
            lapses=0 if mastery else c.lapses,
            streak=c.streak if not mastery else max(c.streak, 2),
            status=c.status,
            last_format=c.last_format,
            available=c.available_formats or None,
            force_easier=False if mastery else c.status == "relearning",
        )
        if mastery and c.available_formats:
            hard = [
                f
                for f in c.available_formats
                if f
                in (
                    "scenario_choice",
                    "spot_the_mistake",
                    "scenario_open",
                    "explain_in_own_words",
                    "short_text",
                )
            ]
            if hard:
                fmt = (
                    hard[0] if hard[0] != c.last_format else (hard[1] if len(hard) > 1 else hard[0])
                )
        planned.append(PlannedQuestion(item_id=c.item_id, format=fmt))
    return planned


def build_session(
    kind: SessionKind,
    *,
    due: Sequence[CandidateItem] = (),
    weak: Sequence[CandidateItem] = (),
    new: Sequence[CandidateItem] = (),
    cross: Sequence[CandidateItem] = (),
    prereq_gap: Sequence[CandidateItem] = (),
    mistakes: Sequence[CandidateItem] = (),
    course_items: Sequence[CandidateItem] = (),
    cfg: Optional[SrsConfig] = None,
) -> SessionPlan:
    cfg = cfg or get_srs_config()
    limit = cfg.max_session_items
    due_sorted = sorted(due, key=lambda c: (c.p_recall, -c.importance))
    weak_sorted = sorted(weak, key=lambda c: (-c.lapses, c.p_recall))
    new_sorted = list(new)
    cross_sorted = list(cross)
    backlog = max(0, len(due_sorted) - limit)

    if kind == "warmup":
        # 6 most decayed across courses
        picked = _take_unique([due_sorted, weak_sorted], counts=[6, 0], limit=min(6, limit))
        return SessionPlan(
            kind=kind,
            items=_plan_formats(picked),
            backlog_remaining=max(0, len(due_sorted) - len(picked)),
            backlog_days_estimate=estimate_backlog_days(len(due_sorted), limit),
        )

    if kind == "mistakes":
        # Easier formats first via force_easier in selector through relearning status
        pool = [
            CandidateItem(**{**c.__dict__, "status": "relearning"})
            for c in (mistakes or weak_sorted or due_sorted)
        ]
        picked = _take_unique([pool], counts=[limit], limit=limit)
        return SessionPlan(kind=kind, items=_plan_formats(picked), backlog_remaining=backlog)

    if kind == "course_checkin":
        pool = list(course_items) or due_sorted
        picked = _take_unique([pool], counts=[min(10, limit)], limit=min(10, limit))
        return SessionPlan(kind=kind, items=_plan_formats(picked))

    if kind == "mastery_test":
        pool = list(course_items) or due_sorted
        # Prefer harder / higher streak items
        pool = sorted(pool, key=lambda c: (-c.difficulty, -c.streak, c.p_recall))
        picked = _take_unique([pool], counts=[min(20, limit)], limit=min(20, max(limit, 20)))
        # Mastery allows up to 20 even if MAX_SESSION_ITEMS is 15 — spec says 20
        return SessionPlan(kind=kind, items=_plan_formats(picked, mastery=True))

    if kind == "cross_course":
        picked = _take_unique([cross_sorted, due_sorted], counts=[5, 0], limit=min(5, limit))
        return SessionPlan(kind=kind, items=_plan_formats(picked))

    if kind == "interleaved":
        # 2–3 old + rest new (caller passes new as current lesson items)
        old = due_sorted or weak_sorted
        n_old = min(3, max(2, len(old)), limit)
        n_new = max(0, limit - n_old)
        picked = _take_unique([old, new_sorted], counts=[n_old, n_new], limit=limit)
        return SessionPlan(kind=kind, items=_plan_formats(picked))

    # due_review default composition
    n_due = int(round(limit * cfg.due_ratio))
    n_weak = int(round(limit * cfg.weak_ratio))
    n_new = int(round(limit * cfg.new_ratio))
    n_cross = max(0, limit - n_due - n_weak - n_new)
    # Prerequisite mini: if gaps provided and kind still due_review, prefer injecting gaps
    if prereq_gap:
        gap_n = min(5, limit)
        picked = _take_unique([prereq_gap, due_sorted], counts=[gap_n, limit - gap_n], limit=limit)
    else:
        picked = _take_unique(
            [due_sorted, weak_sorted, new_sorted, cross_sorted],
            counts=[n_due, n_weak, n_new, n_cross],
            limit=limit,
        )
    return SessionPlan(
        kind=kind,
        items=_plan_formats(picked),
        backlog_remaining=backlog,
        backlog_days_estimate=estimate_backlog_days(len(due_sorted), limit),
    )


def requeue_after_wrong(
    queue: list[PlannedQuestion],
    *,
    item_id: str,
    previous_format: str,
    available_formats: Sequence[str],
    position: int,
    requeue_count: int,
    max_requeues: int = 2,
) -> list[PlannedQuestion]:
    """Insert item 3–5 slots later in a different format (max 2 requeues)."""
    if requeue_count >= max_requeues:
        return queue
    fmt = different_format(previous_format, available=available_formats, prefer_easier=True)
    offset = 3 + (requeue_count % 3)  # 3,4,5
    insert_at = min(len(queue), position + 1 + offset)
    new_q = PlannedQuestion(item_id=item_id, format=fmt, requeue_depth=requeue_count + 1)
    out = list(queue)
    out.insert(insert_at, new_q)
    return out


def concept_mastery(
    item_states: Sequence[tuple[float, int]],
) -> float:
    """Weighted mean of p_recall by difficulty (1–5)."""
    if not item_states:
        return 0.0
    num = 0.0
    den = 0.0
    for p, difficulty in item_states:
        w = max(1, min(5, int(difficulty)))
        num += float(p) * w
        den += w
    return max(0.0, min(1.0, num / den if den else 0.0))
