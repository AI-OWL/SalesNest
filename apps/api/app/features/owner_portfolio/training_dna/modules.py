"""Hatch Module Library from live courses, modules, and progress."""

from __future__ import annotations

from typing import Any

from app.models.organizations import Organization

from .algorithms import (
    evaluate_module_flag,
    evaluate_module_gathering,
    evaluate_module_unadopted,
    is_recently_updated,
    portfolio_avg,
    trend_delta,
    utcnow,
)
from .live import LiveLms, aware, module_preview, module_tags, weekly_avg


def _pass_rate(rows) -> float | None:
    scored = []
    for p in rows:
        if p.milestone_call_passed is True:
            scored.append(100.0)
        elif p.milestone_call_passed is False:
            scored.append(0.0)
        elif p.milestone_call_score is not None:
            scored.append(float(p.milestone_call_score))
        elif p.assessment_quiz_passed is True:
            scored.append(100.0)
        elif p.assessment_quiz_passed is False:
            scored.append(0.0)
        elif p.assessment_quiz_score is not None:
            scored.append(float(p.assessment_quiz_score))
    if not scored:
        return None
    return round(sum(scored) / len(scored), 1)


def _quiz_avg(rows) -> float | None:
    vals = [float(p.assessment_quiz_score) for p in rows if p.assessment_quiz_score is not None]
    if not vals:
        return None
    return round(sum(vals) / len(vals), 1)


def _completion_rate(rows) -> float:
    if not rows:
        return 0.0
    done = sum(1 for p in rows if (p.status or "") == "completed")
    return round(done / len(rows) * 100.0, 1)


def build_modules(
    *,
    units: list[Organization],
    lms: LiveLms | None = None,
    stores=None,
) -> list[dict[str, Any]]:
    _ = stores
    now = utcnow()
    lms = lms or LiveLms()
    modules: list[dict[str, Any]] = []

    for mod in lms.modules:
        course = lms.courses.get(mod.course_id)
        published_at = aware(getattr(course, "published_at", None) or mod.created_at) or now
        last_updated_at = aware(mod.updated_at or published_at) or now
        tags = module_tags(mod)

        store_perf: list[dict[str, Any]] = []
        adoption: list[dict[str, Any]] = []
        pass_rates: list[float] = []
        quiz_scores: list[float] = []
        completions_list: list[float] = []
        total_completions = 0
        hist_pairs: list[tuple] = []

        for unit in units:
            rows = lms.progress_by_module_org.get((mod.id, unit.id), [])
            is_active = bool(rows)
            completions = sum(1 for p in rows if (p.status or "") == "completed")
            total_completions += completions
            completion_rate = _completion_rate(rows)
            quiz = _quiz_avg(rows)
            pass_rate = _pass_rate(rows)
            if is_active and pass_rate is not None:
                pass_rates.append(pass_rate)
            if is_active and quiz is not None:
                quiz_scores.append(quiz)
            if is_active:
                completions_list.append(completion_rate)
            for p in rows:
                if p.milestone_call_score is not None and (p.completed_at or p.updated_at):
                    hist_pairs.append(
                        (p.completed_at or p.updated_at, float(p.milestone_call_score))
                    )
                elif p.assessment_quiz_score is not None and (p.completed_at or p.updated_at):
                    hist_pairs.append(
                        (p.completed_at or p.updated_at, float(p.assessment_quiz_score))
                    )
            store_perf.append(
                {
                    "store_id": str(unit.id),
                    "store_name": unit.name,
                    "completion_rate": completion_rate if is_active else 0.0,
                    "quiz_score": quiz or 0.0,
                    "roleplay_pass_rate": pass_rate or 0.0,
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
        hist = weekly_avg(hist_pairs, n=10, now=now)

        flagged, flag_reason = evaluate_module_flag(store_performance=store_perf)
        gathering, gathering_reason = evaluate_module_gathering(total_completions=total_completions)
        unadopted_flag, unadopted_reason = evaluate_module_unadopted(
            published_at=published_at,
            adoption_count=adoption_count,
            now=now,
        )

        related_name = tags.get("objection_type")
        modules.append(
            {
                "id": str(mod.id),
                "title": mod.title or "Untitled module",
                "tags": tags,
                "content_preview": module_preview(mod),
                "completion_rate": avg_completion,
                "completion_trend": trend_delta(hist) if hist else 0.0,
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
                "related_objection_category_id": None,
                "related_objection_name": related_name,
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
