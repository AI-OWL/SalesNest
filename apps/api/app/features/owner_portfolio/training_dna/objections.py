"""Objection Bank from live Company Information objections + Hatch roleplay/quiz."""

from __future__ import annotations

from collections import defaultdict
from typing import Any
from uuid import UUID

from app.features.company_dna.schemas import _coerce_objections
from app.models.company_dna import CompanyDna
from app.models.organizations import Organization

from .algorithms import (
    count_weak_stores,
    frequency_trend_from_series,
    heatmap_cell_level,
    portfolio_avg,
    suggest_objection_action,
    trend_delta,
    trend_direction,
)
from .live import LiveLms, module_matches_text, weekly_avg, weekly_counts
from .types import HeatCellLevel


def _objection_names(dna_map: dict[UUID, CompanyDna]) -> list[str]:
    seen: dict[str, str] = {}
    for dna in dna_map.values():
        obs = _coerce_objections(dna.objections_profile)
        for item in obs:
            text = str(item.get("text") or "").strip()
            if not text:
                continue
            key = text.lower()
            seen.setdefault(key, text)
        legacy = (
            dna.ai_generated_objections if isinstance(dna.ai_generated_objections, list) else []
        )
        for item in legacy:
            if isinstance(item, dict):
                text = str(item.get("objection") or item.get("text") or "").strip()
            else:
                text = str(item).strip()
            if text:
                seen.setdefault(text.lower(), text)
    return sorted(seen.values(), key=lambda s: s.lower())


def _stable_obj_id(name: str) -> str:
    slug = "".join(ch.lower() if ch.isalnum() else "-" for ch in name).strip("-")
    return f"obj_{slug[:48] or 'untitled'}"


def _matching_module_ids(lms: LiveLms, name: str) -> list:
    return [m.id for m in lms.modules if module_matches_text(m, name)]


def build_objection_categories(
    *,
    units: list[Organization],
    dna_map: dict[UUID, CompanyDna] | None = None,
    lms: LiveLms | None = None,
    module_items: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    dna_map = dna_map or {}
    lms = lms or LiveLms()
    module_items = module_items or []
    names = _objection_names(dna_map)
    categories: list[dict[str, Any]] = []

    for name in names:
        oid = _stable_obj_id(name)
        match_ids = set(_matching_module_ids(lms, name))
        related_mods = [
            m
            for m in module_items
            if m.get("id") and any(str(mid) == str(m["id"]) for mid in match_ids)
        ]
        related_module_ids = [str(m["id"]) for m in related_mods[:3]]
        related_module_title = related_mods[0]["title"] if related_mods else None

        store_performance: list[dict[str, Any]] = []
        weak_reps: list[dict[str, Any]] = []
        rated_pass: list[float] = []
        portfolio_pairs: list[tuple] = []
        freq_dates: list = []

        for unit in units:
            rows = []
            for mid in match_ids:
                rows.extend(lms.progress_by_module_org.get((mid, unit.id), []))
            attempts = 0
            passed_scores: list[float] = []
            by_user: dict[UUID, list[float]] = defaultdict(list)
            for p in rows:
                attempts += int(p.milestone_call_attempts or 0) + int(
                    p.assessment_quiz_attempts or 0
                )
                score = None
                if p.milestone_call_passed is True:
                    score = 100.0
                elif p.milestone_call_passed is False:
                    score = 0.0
                elif p.milestone_call_score is not None:
                    score = float(p.milestone_call_score)
                elif p.assessment_quiz_score is not None:
                    score = float(p.assessment_quiz_score)
                dt = p.completed_at or p.updated_at or p.created_at
                if dt:
                    freq_dates.append(dt)
                if score is not None:
                    passed_scores.append(score)
                    if dt:
                        portfolio_pairs.append((dt, score))
                    uid = lms.enroll_user.get(p.enrollment_id)
                    if uid is not None:
                        by_user[uid].append(score)

            pass_rate = round(sum(passed_scores) / len(passed_scores), 1) if passed_scores else None
            level = heatmap_cell_level(pass_rate=pass_rate, attempt_volume=attempts)
            if level == HeatCellLevel.INSUFFICIENT.value:
                pass_rate_out = None
            else:
                pass_rate_out = pass_rate
                if pass_rate_out is not None:
                    rated_pass.append(pass_rate_out)

            store_pairs = []
            for p in rows:
                dt = p.completed_at or p.updated_at
                score = None
                if p.milestone_call_score is not None:
                    score = float(p.milestone_call_score)
                elif p.assessment_quiz_score is not None:
                    score = float(p.assessment_quiz_score)
                if dt is not None and score is not None:
                    store_pairs.append((dt, score))
            cell_trend = weekly_avg(store_pairs)

            store_performance.append(
                {
                    "store_id": str(unit.id),
                    "store_name": unit.name,
                    "pass_rate": pass_rate_out,
                    "attempt_volume": attempts,
                    "level": level,
                    "trend_90d": cell_trend,
                    "trend_delta": trend_delta(cell_trend) if cell_trend else 0.0,
                    "trend_direction": trend_direction(cell_trend) if cell_trend else "stable",
                }
            )

            if level in {HeatCellLevel.WEAK.value, HeatCellLevel.MODERATE.value}:
                for uid, scores in by_user.items():
                    avg = sum(scores) / len(scores)
                    if avg >= 70:
                        continue
                    prof = lms.profiles.get(uid)
                    weak_reps.append(
                        {
                            "store_id": str(unit.id),
                            "store_name": unit.name,
                            "rep_id": str(uid),
                            "rep_name": (prof.full_name if prof and prof.full_name else "Rep"),
                            "pass_rate": round(avg, 1),
                            "attempts": len(scores),
                        }
                    )

        portfolio_series = weekly_avg(portfolio_pairs)
        freq_series = weekly_counts(freq_dates)
        weak_n = count_weak_stores(store_performance)
        avg = portfolio_avg(rated_pass) if rated_pass else 0.0

        categories.append(
            {
                "id": oid,
                "name": name,
                "store_performance": store_performance,
                "portfolio_avg_pass_rate": avg,
                "portfolio_trend_90d": portfolio_series,
                "portfolio_trend_delta": trend_delta(portfolio_series) if portfolio_series else 0.0,
                "portfolio_trend_direction": (
                    trend_direction(portfolio_series) if portfolio_series else "stable"
                ),
                "frequency_trend": (
                    frequency_trend_from_series(freq_series) if freq_series else "stable"
                ),
                "frequency_data_90d": freq_series,
                "weak_store_count": weak_n,
                "weak_reps_per_store": sorted(
                    weak_reps, key=lambda r: (r["pass_rate"], -r["attempts"])
                ),
                "related_module_ids": related_module_ids,
                "related_module_title": related_module_title,
                "is_new": False,
            }
        )

    return categories


def build_heatmap(
    *,
    categories: list[dict[str, Any]],
    units: list[Organization],
) -> dict[str, Any]:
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
        "weakest_avg": weakest[0]["portfolio_avg_pass_rate"] if weakest else None,
        "market_signal_count": len(rising_freq_falling_pass),
        "market_signal_names": [c["name"] for c in rising_freq_falling_pass],
    }
