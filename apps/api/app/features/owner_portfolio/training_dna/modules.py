"""Generate Hatch Module Library with multi-store performance flags."""

from __future__ import annotations

import hashlib
from datetime import timedelta
from typing import Any

from app.features.owner_portfolio.schemas import StoreRowOut
from app.models.organizations import Organization

from .algorithms import (
    evaluate_module_flag,
    evaluate_module_gathering,
    evaluate_module_unadopted,
    is_recently_updated,
    portfolio_avg,
    spark_series,
    trend_delta,
    utcnow,
)


def _stable_id(*parts: str) -> str:
    raw = "|".join(parts)
    return "mod_" + hashlib.sha256(raw.encode()).hexdigest()[:16]


def _seed(s: str) -> int:
    return int(hashlib.sha256(s.encode()).hexdigest()[:8], 16)


_MODULE_SEED: list[dict[str, Any]] = [
    {
        "title": "Financing Objections — Rate Reframe",
        "tags": {
            "objection_type": "Financing Rate",
            "product_line": "Finance",
            "onboarding_stage": "Module 4",
        },
        "related_objection": "Financing Rate",
        "days_published": 120,
        "days_updated": 40,
        "base_pass": 48,
        "force_multi_weak": True,
        "content_preview": (
            "Practice reframing APR anxiety into payment + term comparisons. "
            "Includes quiz on disclosure rules and a voice roleplay against a rate-sensitive buyer."
        ),
    },
    {
        "title": "Trade-in Value Conversations",
        "tags": {
            "objection_type": "Trade-in Value",
            "product_line": "Used",
            "onboarding_stage": "Module 5",
        },
        "related_objection": "Trade-in Value",
        "days_published": 90,
        "days_updated": 12,
        "base_pass": 62,
        "force_multi_weak": False,
        "content_preview": (
            "Show comps, rebuild value, and navigate disappointment without discounting the unit."
        ),
    },
    {
        "title": "Price — Out the Door Clarity",
        "tags": {
            "objection_type": "Price",
            "product_line": "New",
            "onboarding_stage": "Module 3",
        },
        "related_objection": "Price",
        "days_published": 200,
        "days_updated": 5,
        "base_pass": 71,
        "force_multi_weak": False,
        "content_preview": "Separate fees, incentives, and trade before negotiating sticker.",
    },
    {
        "title": "Competitor Comparison — Regional Volume Dealer",
        "tags": {
            "objection_type": "Competitor Comparison",
            "product_line": "New",
            "onboarding_stage": "Module 6",
        },
        "related_objection": "Competitor Comparison",
        "days_published": 75,
        "days_updated": 55,
        "base_pass": 51,
        "force_multi_weak": True,
        "content_preview": (
            "Differentiate on CSI and delivery experience when buyers quote a volume dealer's price."
        ),
    },
    {
        "title": "Timing & Urgency — Partner Alignment",
        "tags": {
            "objection_type": "Timing/Urgency",
            "product_line": "All",
            "onboarding_stage": "Module 2",
        },
        "related_objection": "Timing/Urgency",
        "days_published": 60,
        "days_updated": 18,
        "base_pass": 68,
        "force_multi_weak": False,
        "content_preview": "Diagnose the real blocker before offering a follow-up appointment.",
    },
    {
        "title": "New Hire Onboarding — Day-1 Floor Walk",
        "tags": {
            "objection_type": "Onboarding",
            "product_line": "All",
            "onboarding_stage": "Module 1",
        },
        "related_objection": None,
        "days_published": 30,
        "days_updated": 30,
        "base_pass": 80,
        "force_multi_weak": False,
        "content_preview": "Orientation checklist, lot walk, and first customer greeting scripts.",
    },
    {
        "title": "EV Range Myths — Lab vs Real World",
        "tags": {
            "objection_type": "Product Knowledge",
            "product_line": "EV",
            "onboarding_stage": "Module 7",
        },
        "related_objection": "Product Knowledge",
        "days_published": 45,
        "days_updated": 45,
        "base_pass": 58,
        "force_multi_weak": False,
        "unadopted": True,
        "content_preview": "Correct range claims and charging language for EV shoppers.",
    },
    {
        "title": "Luxury Persona — Soft Close Practice",
        "tags": {
            "objection_type": "Persona Adaptation",
            "product_line": "Luxury",
            "onboarding_stage": "Module 8",
        },
        "related_objection": None,
        "days_published": 14,
        "days_updated": 3,
        "base_pass": 74,
        "force_multi_weak": False,
        "low_volume": True,
        "content_preview": "Roleplay exclusivity language without discounting.",
    },
]


def build_modules(
    *,
    units: list[Organization],
    stores: list[StoreRowOut],
) -> list[dict[str, Any]]:
    now = utcnow()
    store_by_id = {str(s.dealership_id): s for s in stores}
    modules: list[dict[str, Any]] = []

    for seed in _MODULE_SEED:
        mid = _stable_id(seed["title"])
        published_at = now - timedelta(days=int(seed["days_published"]))
        last_updated_at = now - timedelta(days=int(seed["days_updated"]))
        h = _seed(mid)
        base_pass = float(seed["base_pass"])

        store_perf: list[dict[str, Any]] = []
        adoption: list[dict[str, Any]] = []
        pass_rates: list[float] = []
        quiz_scores: list[float] = []
        completions_list: list[float] = []
        total_completions = 0

        for idx, unit in enumerate(units):
            uh = _seed(f"{mid}|{unit.id}")
            store_row = store_by_id.get(str(unit.id))
            store_completion = (
                float(store_row.module_completion_pct)
                if store_row is not None
                else 55.0 + (uh % 30)
            )

            unadopted = bool(seed.get("unadopted"))
            is_active = not unadopted and ((uh % 9) != 0 or len(units) <= 2)
            if unadopted:
                is_active = False

            # Force multi-store weakness for content-problem demos
            if seed.get("force_multi_weak") and idx < min(4, len(units)):
                pass_rate = base_pass - 5 - (uh % 8)
            elif seed.get("force_multi_weak") and idx == 0:
                pass_rate = base_pass - 10
            else:
                pass_rate = base_pass + ((uh % 21) - 8)

            pass_rate = max(28.0, min(96.0, pass_rate))
            quiz = max(40.0, min(98.0, pass_rate + ((uh % 11) - 4)))
            completions = 0 if not is_active else (5 + (uh % 40))
            if seed.get("low_volume"):
                completions = min(completions, 8)

            total_completions += completions
            if is_active:
                pass_rates.append(pass_rate)
                quiz_scores.append(quiz)
                completions_list.append(store_completion)

            store_perf.append(
                {
                    "store_id": str(unit.id),
                    "store_name": unit.name,
                    "completion_rate": round(store_completion, 1) if is_active else 0.0,
                    "quiz_score": round(quiz, 1) if is_active else 0.0,
                    "roleplay_pass_rate": round(pass_rate, 1) if is_active else 0.0,
                    "completions": completions,
                    "is_active": is_active,
                }
            )
            adoption.append(
                {
                    "store_id": str(unit.id),
                    "store_name": unit.name,
                    "is_active": is_active,
                }
            )

        adoption_count = sum(1 for a in adoption if a["is_active"])
        avg_completion = portfolio_avg(completions_list) if completions_list else 0.0
        avg_quiz = portfolio_avg(quiz_scores) if quiz_scores else 0.0
        avg_pass = portfolio_avg(pass_rates) if pass_rates else 0.0

        hist = spark_series(h, avg_pass or base_pass, n=10)
        completion_trend = trend_delta(spark_series(h ^ 0xABCDEF, avg_completion or 50.0, n=8))

        flagged, flag_reason = evaluate_module_flag(store_performance=store_perf)
        gathering, gathering_reason = evaluate_module_gathering(total_completions=total_completions)
        unadopted_flag, unadopted_reason = evaluate_module_unadopted(
            published_at=published_at,
            adoption_count=adoption_count,
            now=now,
        )

        modules.append(
            {
                "id": mid,
                "title": seed["title"],
                "tags": seed["tags"],
                "content_preview": seed["content_preview"],
                "completion_rate": avg_completion,
                "completion_trend": completion_trend,
                "avg_quiz_score": avg_quiz,
                "avg_roleplay_pass_rate": avg_pass,
                "pass_rate_history": hist,
                "store_adoption": adoption,
                "adoption_count": adoption_count,
                "store_count": len(units),
                "store_performance": store_perf,
                "flagged_for_review": flagged,
                "flag_reason": flag_reason,
                "gathering_data": gathering and not unadopted_flag,
                "gathering_reason": gathering_reason if gathering and not unadopted_flag else None,
                "unadopted": unadopted_flag,
                "unadopted_reason": unadopted_reason,
                "related_objection_category_id": (
                    _stable_id("obj", seed["related_objection"])
                    if seed.get("related_objection")
                    else None
                ),
                "related_objection_name": seed.get("related_objection"),
                "published_at": published_at.isoformat(),
                "last_updated_at": last_updated_at.isoformat(),
                "recently_updated": is_recently_updated(last_updated_at, now=now),
                "total_completions": total_completions,
            }
        )

    return modules


def modules_summary(modules: list[dict[str, Any]]) -> dict[str, Any]:
    flagged = sum(1 for m in modules if m.get("flagged_for_review") or m.get("unadopted"))
    completions = [float(m.get("completion_rate") or 0) for m in modules if not m.get("unadopted")]
    passes = [
        float(m.get("avg_roleplay_pass_rate") or 0)
        for m in modules
        if not m.get("unadopted") and not m.get("gathering_data")
    ]
    return {
        "total_modules": len(modules),
        "flagged_count": flagged,
        "avg_completion_rate": portfolio_avg(completions),
        "avg_roleplay_pass_rate": portfolio_avg(passes),
    }
