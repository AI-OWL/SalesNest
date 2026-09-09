"""Generate Objection Bank / Fingerprint Pinpoint heatmap data."""

from __future__ import annotations

import hashlib
from typing import Any

from app.models.organizations import Organization

from .algorithms import (
    count_weak_stores,
    frequency_trend_from_series,
    heatmap_cell_level,
    portfolio_avg,
    spark_series,
    suggest_objection_action,
    trend_delta,
    trend_direction,
)
from .types import HeatCellLevel


def _stable_id(*parts: str) -> str:
    raw = "|".join(parts)
    return "obj_" + hashlib.sha256(raw.encode()).hexdigest()[:16]


def _seed(s: str) -> int:
    return int(hashlib.sha256(s.encode()).hexdigest()[:8], 16)


_OBJECTION_SEED: list[dict[str, Any]] = [
    {"name": "Price", "base": 64, "freq_base": 40, "freq_rising": False},
    {"name": "Financing Rate", "base": 48, "freq_base": 55, "freq_rising": True},
    {"name": "Trade-in Value", "base": 58, "freq_base": 35, "freq_rising": False},
    {"name": "Competitor Comparison", "base": 52, "freq_base": 42, "freq_rising": True},
    {"name": "Timing/Urgency", "base": 71, "freq_base": 28, "freq_rising": False},
    {"name": "Product Knowledge", "base": 66, "freq_base": 22, "freq_rising": False, "new": True},
]


_REP_NAMES = [
    "Avery Kim",
    "Blake Torres",
    "Cameron Ng",
    "Dana Brooks",
    "Ellis Hart",
    "Finley Cruz",
    "Gray Sullivan",
    "Harper Diaz",
]


def build_objection_categories(
    *,
    units: list[Organization],
) -> list[dict[str, Any]]:
    categories: list[dict[str, Any]] = []
    n_stores = len(units) or 1

    for seed in _OBJECTION_SEED:
        oid = _stable_id("obj", seed["name"])
        h = _seed(oid)
        base = float(seed["base"])
        is_new = bool(seed.get("new"))

        store_performance: list[dict[str, Any]] = []
        weak_reps: list[dict[str, Any]] = []
        rated_pass: list[float] = []

        for idx, unit in enumerate(units):
            uh = _seed(f"{oid}|{unit.id}")
            if is_new and idx > 0:
                attempts = uh % 5  # mostly insufficient
            else:
                attempts = 6 + (uh % 28)

            # Spread weakness: Financing Rate weak at many stores
            if seed["name"] == "Financing Rate" and idx < max(3, n_stores // 2 + 1):
                pass_rate = base - 8 - (uh % 10)
            elif seed["name"] == "Competitor Comparison" and idx % 2 == 0:
                pass_rate = base - 6 - (uh % 8)
            else:
                pass_rate = base + ((uh % 25) - 10)

            pass_rate = max(25.0, min(95.0, pass_rate))
            level = heatmap_cell_level(pass_rate=pass_rate, attempt_volume=attempts)
            cell_trend = spark_series(uh, pass_rate, n=10)
            if level == HeatCellLevel.INSUFFICIENT.value:
                pass_rate_out = None
            else:
                pass_rate_out = round(pass_rate, 1)
                rated_pass.append(pass_rate_out)

            store_performance.append(
                {
                    "store_id": str(unit.id),
                    "store_name": unit.name,
                    "pass_rate": pass_rate_out,
                    "attempt_volume": attempts,
                    "level": level,
                    "trend_90d": cell_trend,
                    "trend_delta": trend_delta(cell_trend),
                    "trend_direction": trend_direction(cell_trend),
                }
            )

            # Weak reps for this store × category
            if level in {HeatCellLevel.WEAK.value, HeatCellLevel.MODERATE.value}:
                rep_n = 2 + (uh % 3)
                for r in range(rep_n):
                    rh = _seed(f"{oid}|{unit.id}|rep|{r}")
                    rep_pass = max(20.0, (pass_rate_out or pass_rate) - 5 - (rh % 15))
                    weak_reps.append(
                        {
                            "store_id": str(unit.id),
                            "store_name": unit.name,
                            "rep_id": f"rep_{rh % 10000}",
                            "rep_name": _REP_NAMES[rh % len(_REP_NAMES)],
                            "pass_rate": round(rep_pass, 1),
                            "attempts": 3 + (rh % 12),
                        }
                    )

        portfolio_series = spark_series(h, base, n=12)
        # Amplify falling signal for Financing Rate (market shift story)
        if seed["name"] == "Financing Rate":
            portfolio_series = [
                round(max(35.0, v - i * 1.2), 1) for i, v in enumerate(portfolio_series)
            ]
        freq_base = float(seed["freq_base"])
        freq_series = spark_series(h ^ 0x1111, freq_base, n=12, lo=10.0, hi=90.0)
        if seed.get("freq_rising"):
            freq_series = [round(min(90.0, v + i * 1.5), 1) for i, v in enumerate(freq_series)]

        weak_n = count_weak_stores(store_performance)
        avg = portfolio_avg(rated_pass) if rated_pass else 0.0

        related_module_id = None
        related_module_title = None
        # Stable link into module ids from modules.py naming
        from .modules import _stable_id as mod_id  # local alias

        module_title_map = {
            "Financing Rate": "Financing Objections — Rate Reframe",
            "Trade-in Value": "Trade-in Value Conversations",
            "Price": "Price — Out the Door Clarity",
            "Competitor Comparison": "Competitor Comparison — Regional Volume Dealer",
            "Timing/Urgency": "Timing & Urgency — Partner Alignment",
            "Product Knowledge": "EV Range Myths — Lab vs Real World",
        }
        if seed["name"] in module_title_map:
            related_module_title = module_title_map[seed["name"]]
            related_module_id = mod_id(related_module_title)

        categories.append(
            {
                "id": oid,
                "name": seed["name"],
                "store_performance": store_performance,
                "portfolio_avg_pass_rate": avg,
                "portfolio_trend_90d": portfolio_series,
                "portfolio_trend_delta": trend_delta(portfolio_series),
                "portfolio_trend_direction": trend_direction(portfolio_series),
                "frequency_trend": frequency_trend_from_series(freq_series),
                "frequency_data_90d": freq_series,
                "weak_store_count": weak_n,
                "weak_reps_per_store": sorted(
                    weak_reps, key=lambda r: (r["pass_rate"], -r["attempts"])
                ),
                "related_module_ids": [related_module_id] if related_module_id else [],
                "related_module_title": related_module_title,
                "is_new": is_new,
            }
        )

    return categories


def build_heatmap(
    *,
    categories: list[dict[str, Any]],
    units: list[Organization],
) -> dict[str, Any]:
    """Matrix + row/column summaries for the primary visual."""
    stores = [
        {
            "id": str(u.id),
            "name": u.name,
            "brand": getattr(u, "brand", None),
            "region": getattr(u, "location_region", None),
        }
        for u in units
    ]
    rows = []
    for cat in categories:
        cells = []
        by_store = {s["store_id"]: s for s in cat["store_performance"]}
        for u in units:
            sid = str(u.id)
            sp = by_store.get(sid) or {
                "pass_rate": None,
                "attempt_volume": 0,
                "level": HeatCellLevel.INSUFFICIENT.value,
                "trend_90d": [],
                "trend_delta": 0,
                "trend_direction": "stable",
            }
            cells.append(
                {
                    "store_id": sid,
                    "objection_category_id": cat["id"],
                    "pass_rate": sp.get("pass_rate"),
                    "attempt_volume": sp.get("attempt_volume", 0),
                    "level": sp.get("level"),
                    "trend_delta": sp.get("trend_delta", 0),
                    "trend_direction": sp.get("trend_direction", "stable"),
                }
            )
        rows.append(
            {
                "objection_category_id": cat["id"],
                "name": cat["name"],
                "cells": cells,
                "portfolio_avg_pass_rate": cat["portfolio_avg_pass_rate"],
                "portfolio_trend_direction": cat["portfolio_trend_direction"],
                "portfolio_trend_delta": cat["portfolio_trend_delta"],
                "portfolio_trend_90d": cat["portfolio_trend_90d"],
                "frequency_trend": cat["frequency_trend"],
                "weak_store_count": cat["weak_store_count"],
            }
        )

    # Column summaries: store overall objection average
    col_summary = []
    for u in units:
        sid = str(u.id)
        rates = []
        for cat in categories:
            for sp in cat["store_performance"]:
                if sp["store_id"] == sid and sp.get("pass_rate") is not None:
                    rates.append(float(sp["pass_rate"]))
        col_summary.append(
            {
                "store_id": sid,
                "avg_pass_rate": portfolio_avg(rates) if rates else None,
            }
        )

    return {
        "stores": stores,
        "rows": rows,
        "column_summary": col_summary,
    }


def cell_detail(
    *,
    categories: list[dict[str, Any]],
    category_id: str,
    store_id: str,
) -> dict[str, Any] | None:
    cat = next((c for c in categories if c["id"] == category_id), None)
    if not cat:
        return None
    sp = next((s for s in cat["store_performance"] if s["store_id"] == store_id), None)
    if not sp:
        return None

    weak_reps = [r for r in cat["weak_reps_per_store"] if r["store_id"] == store_id]
    weak_reps = sorted(weak_reps, key=lambda r: r["pass_rate"])

    action = suggest_objection_action(
        weak_store_count=int(cat["weak_store_count"]),
        total_stores=len(cat["store_performance"]),
        store_pass_rate=sp.get("pass_rate"),
        store_level=str(sp.get("level")),
        weak_rep_count=len(weak_reps),
    )

    return {
        "objection_category_id": category_id,
        "objection_name": cat["name"],
        "store_id": store_id,
        "store_name": sp.get("store_name"),
        "pass_rate": sp.get("pass_rate"),
        "attempt_volume": sp.get("attempt_volume"),
        "level": sp.get("level"),
        "cell_trend_90d": sp.get("trend_90d") or [],
        "cell_trend_delta": sp.get("trend_delta"),
        "cell_trend_direction": sp.get("trend_direction"),
        "frequency_trend": cat["frequency_trend"],
        "frequency_data_90d": cat["frequency_data_90d"],
        "weak_reps": weak_reps,
        "related_module_ids": cat.get("related_module_ids") or [],
        "related_module_title": cat.get("related_module_title"),
        "weak_store_count": cat["weak_store_count"],
        "suggested_action": action,
    }


def objections_summary(categories: list[dict[str, Any]]) -> dict[str, Any]:
    weakest = sorted(
        categories,
        key=lambda c: (c["portfolio_avg_pass_rate"], -c["weak_store_count"]),
    )
    rising_freq_falling_pass = [
        c
        for c in categories
        if c["frequency_trend"] == "rising" and c["portfolio_trend_direction"] == "falling"
    ]
    return {
        "category_count": len(categories),
        "weakest_name": weakest[0]["name"] if weakest else None,
        "weakest_avg": weakest[0]["portfolio_avg_pass_rate"] if weakest else 0,
        "market_signal_count": len(rising_freq_falling_pass),
        "market_signal_names": [c["name"] for c in rising_freq_falling_pass],
    }
