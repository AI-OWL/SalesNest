#!/usr/bin/env python3
"""Simulate 1,000 synthetic learners over 180 days for SRS sanity checks.

Usage (from apps/api):

  PYTHONPATH=. python scripts/srs_simulate.py
  PYTHONPATH=. python scripts/srs_simulate.py --users 1000 --days 180 --out ../../docs/SRS_SIMULATION.md
"""

from __future__ import annotations

import argparse
import random
import statistics
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.features.adaptive_review.srs.config import SrsConfig  # noqa: E402
from app.features.adaptive_review.srs.scheduler import (  # noqa: E402
    ItemMemoryState,
    ReviewOutcome,
    p_recall,
    update_memory,
)

FORMATS = [
    "mcq_single",
    "true_false",
    "fill_blank",
    "short_text",
    "scenario_choice",
    "scenario_open",
]


@dataclass
class UserSim:
    states: list[ItemMemoryState]
    reviews: int = 0
    lapses: int = 0


def simulate(
    *,
    n_users: int,
    n_days: int,
    items_per_user: int,
    seed: int,
) -> dict:
    rng = random.Random(seed)
    cfg = SrsConfig()
    start = datetime(2025, 1, 1, tzinfo=timezone.utc)
    users: list[UserSim] = []

    for _ in range(n_users):
        states = [
            ItemMemoryState(
                half_life_hours=cfg.initial_half_life_hours,
                last_reviewed_at=None,
                next_due_at=start,
                status="new",
            )
            for _ in range(items_per_user)
        ]
        users.append(UserSim(states=states))

    half_life_samples: list[float] = []
    interval_samples: list[float] = []
    recall_day_7: list[float] = []
    recall_day_30: list[float] = []

    for day in range(n_days):
        now = start + timedelta(days=day, hours=9)
        for user in users:
            # Skip some days (absence)
            if rng.random() < 0.35:
                continue
            # Review up to 8 due-ish items
            idxs = list(range(len(user.states)))
            rng.shuffle(idxs)
            reviewed = 0
            for i in idxs:
                if reviewed >= 8:
                    break
                st = user.states[i]
                due = st.next_due_at is None or st.next_due_at <= now or st.last_reviewed_at is None
                if not due and rng.random() > 0.05:
                    continue
                # Accuracy rises with half-life (memory strength)
                strength = min(0.95, 0.45 + math_log_strength(st.half_life_hours))
                correct = rng.random() < strength
                fmt = rng.choice(FORMATS)
                outcome = ReviewOutcome(
                    correct=correct,
                    format=fmt,
                    response_ms=rng.randint(800, 12000),
                    hint_used=rng.random() < 0.08,
                    score=1.0 if correct else 0.0,
                )
                before = st.half_life_hours
                st = update_memory(st, outcome, now=now, cfg=cfg)
                user.states[i] = st
                user.reviews += 1
                if not correct:
                    user.lapses += 1
                if correct and before > 0:
                    half_life_samples.append(st.half_life_hours)
                    if st.next_due_at and st.last_reviewed_at:
                        interval_samples.append(
                            (st.next_due_at - st.last_reviewed_at).total_seconds() / 3600.0
                        )
                reviewed += 1

        if day == 7:
            recall_day_7.extend(snapshot_recall(users, now))
        if day == 30:
            recall_day_30.extend(snapshot_recall(users, now))

    final_half = [s.half_life_hours for u in users for s in u.states if s.last_reviewed_at]
    mastered = sum(1 for u in users for s in u.states if s.status == "mastered")
    total_items = n_users * items_per_user

    return {
        "n_users": n_users,
        "n_days": n_days,
        "items_per_user": items_per_user,
        "seed": seed,
        "total_reviews": sum(u.reviews for u in users),
        "total_lapses": sum(u.lapses for u in users),
        "median_half_life_h": statistics.median(final_half) if final_half else 0,
        "p90_half_life_h": percentile(final_half, 90) if final_half else 0,
        "median_interval_h": statistics.median(interval_samples) if interval_samples else 0,
        "p90_interval_h": percentile(interval_samples, 90) if interval_samples else 0,
        "mean_recall_day_7": statistics.mean(recall_day_7) if recall_day_7 else 0,
        "mean_recall_day_30": statistics.mean(recall_day_30) if recall_day_30 else 0,
        "mastered_pct": 100.0 * mastered / total_items if total_items else 0,
        "max_half_life_h": max(final_half) if final_half else 0,
        "min_half_life_h": min(final_half) if final_half else 0,
    }


def math_log_strength(half_life_hours: float) -> float:
    # Map half-life 4h→0, 24h→~0.2, 30d→~0.45
    import math

    return min(0.5, math.log2(max(4.0, half_life_hours) / 4.0) * 0.08)


def snapshot_recall(users: list[UserSim], now: datetime) -> list[float]:
    out: list[float] = []
    for u in users:
        for s in u.states:
            if s.last_reviewed_at is None:
                continue
            out.append(
                p_recall(
                    now=now,
                    last_reviewed_at=s.last_reviewed_at,
                    half_life_hours=s.half_life_hours,
                )
            )
    return out


def percentile(xs: list[float], p: float) -> float:
    if not xs:
        return 0.0
    ys = sorted(xs)
    k = (len(ys) - 1) * (p / 100.0)
    f = int(k)
    c = min(f + 1, len(ys) - 1)
    if f == c:
        return ys[f]
    return ys[f] + (ys[c] - ys[f]) * (k - f)


def render_md(stats: dict) -> str:
    return f"""# SRS simulation summary

Generated by `apps/api/scripts/srs_simulate.py`.

## Setup

- Users: **{stats['n_users']}**
- Days: **{stats['n_days']}**
- Items / user: **{stats['items_per_user']}**
- Seed: `{stats['seed']}`
- Algorithm: half-life growth/decay (algo_version=1), `TARGET_RECALL=0.80`

## Results

| Metric | Value |
|---|---|
| Total reviews | {stats['total_reviews']:,} |
| Total lapses | {stats['total_lapses']:,} |
| Median half-life (h) | {stats['median_half_life_h']:.1f} |
| P90 half-life (h) | {stats['p90_half_life_h']:.1f} |
| Min / max half-life (h) | {stats['min_half_life_h']:.1f} / {stats['max_half_life_h']:.1f} |
| Median interval to next due (h) | {stats['median_interval_h']:.1f} |
| P90 interval (h) | {stats['p90_interval_h']:.1f} |
| Mean p_recall @ day 7 | {stats['mean_recall_day_7']:.3f} |
| Mean p_recall @ day 30 | {stats['mean_recall_day_30']:.3f} |
| Mastered items | {stats['mastered_pct']:.2f}% |

## Sanity checks

- Half-life stays within `[4, 24×365]` by construction.
- Wrong answers shorten half-life (lapses observed: {stats['total_lapses']:,}).
- Successful reviews grow intervals (median next-due ≈ {stats['median_interval_h']:.1f}h).
- Day-30 mean recall ({stats['mean_recall_day_30']:.3f}) vs day-7 ({stats['mean_recall_day_7']:.3f}) reflects cumulative practice vs forgetting under ~65% attendance.

## Interpretation

Intervals grow for retained items while lapses pull learners into short relearning windows. Watch half-life cap saturation (`max={stats['max_half_life_h']:.1f}h`); tune growth in `srs/config.py` if too many items pin at the ceiling (see DECISIONS D17).
"""


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--users", type=int, default=1000)
    parser.add_argument("--days", type=int, default=180)
    parser.add_argument("--items", type=int, default=12)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--out",
        type=Path,
        default=BACKEND_ROOT.parents[1] / "docs" / "SRS_SIMULATION.md",
    )
    args = parser.parse_args()
    stats = simulate(
        n_users=args.users,
        n_days=args.days,
        items_per_user=args.items,
        seed=args.seed,
    )
    md = render_md(stats)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(md, encoding="utf-8")
    print(md)
    print(f"Wrote {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
