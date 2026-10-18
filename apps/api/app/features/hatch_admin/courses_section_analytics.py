"""Courses section aggregation for admin analytics (ported from frontend)."""

from __future__ import annotations

from collections import defaultdict
from typing import Any, Optional

from app.features.hatch_admin.admin_analytics_schemas import (
    CourseOptionRow,
    CourseSummaryResponse,
    LessonCardRow,
    LessonHealth,
    ModuleDropoffRow,
    ModuleTimeOutlierRow,
    RepCourseRowResponse,
    RepCourseStatus,
)
from app.features.hatch_admin.monitoring_schemas import (
    HeatmapCell,
    ModuleAttemptsToPassResponse,
    ModuleTimeSpentResponse,
    RepProgressSummary,
)

MODULE_PASS_SCORE_THRESHOLD = 70


def _cell_get(cell: Any, key: str, default: Any = None) -> Any:
    if isinstance(cell, dict):
        return cell.get(key, default)
    return getattr(cell, key, default)


def _rep_get(rep: Any, key: str, default: Any = None) -> Any:
    if isinstance(rep, dict):
        return rep.get(key, default)
    return getattr(rep, key, default)


def list_courses_from_heatmap(
    heatmap: list[Any],
    cohorts: Optional[list[dict[str, Any]]] = None,
) -> list[CourseOptionRow]:
    cohort_names = {str(c.get("id")): str(c.get("name") or "") for c in (cohorts or [])}
    by_course: dict[str, dict[str, Any]] = {}

    for cell in heatmap:
        cid = str(_cell_get(cell, "course_id") or "").strip() or "_default"
        cur = by_course.get(cid) or {
            "title": str(
                _cell_get(cell, "course_title") or cohort_names.get(cid) or "Program"
            ).strip(),
            "modules": set(),
        }
        mid = _cell_get(cell, "module_id")
        if mid:
            cur["modules"].add(str(mid))
        title = str(_cell_get(cell, "course_title") or "").strip()
        if title:
            cur["title"] = title
        elif cohort_names.get(cid):
            cur["title"] = cohort_names[cid]
        by_course[cid] = cur

    return sorted(
        [
            CourseOptionRow(id=cid, title=meta["title"], lesson_count=len(meta["modules"]))
            for cid, meta in by_course.items()
        ],
        key=lambda c: c.title.lower(),
    )


def filter_heatmap_by_course(heatmap: list[Any], course_id: str) -> list[Any]:
    if not any(_cell_get(c, "course_id") for c in heatmap):
        return heatmap
    return [
        c
        for c in heatmap
        if (str(_cell_get(c, "course_id") or "").strip() or "_default") == course_id
    ]


def filter_reps_by_course(reps: list[Any], course_id: str) -> list[Any]:
    if not any(_rep_get(r, "course_id") for r in reps):
        return reps
    return [r for r in reps if str(_rep_get(r, "course_id") or "") == course_id]


def _aggregate_throughput(heatmap: list[Any]) -> list[dict[str, Any]]:
    by_module: dict[str, dict[str, Any]] = {}
    seen_order = 0

    for cell in heatmap:
        mid = str(_cell_get(cell, "module_id") or "")
        if not mid:
            continue
        title = str(_cell_get(cell, "module_title") or "Module").strip() or "Module"
        order = _cell_get(cell, "order_index")
        if not isinstance(order, int):
            order = seen_order
            seen_order += 1

        cur = by_module.get(mid) or {
            "module_id": mid,
            "title": title,
            "format": _cell_get(cell, "format"),
            "order_index": order,
            "passed": 0,
            "in_progress": 0,
            "assigned": 0,
            "score_sum": 0.0,
            "score_n": 0,
        }
        cur["title"] = title
        if _cell_get(cell, "format") and not cur["format"]:
            cur["format"] = _cell_get(cell, "format")
        if isinstance(_cell_get(cell, "order_index"), int):
            cur["order_index"] = _cell_get(cell, "order_index")

        st = str(_cell_get(cell, "status") or "").lower()
        cur["assigned"] += 1
        score = _cell_get(cell, "score")
        if st == "passed":
            cur["passed"] += 1
            if isinstance(score, (int, float)):
                cur["score_sum"] += float(score)
                cur["score_n"] += 1
        elif st == "in_progress":
            cur["in_progress"] += 1
        elif st == "failed" and isinstance(score, (int, float)):
            cur["score_sum"] += float(score)
            cur["score_n"] += 1

        by_module[mid] = cur

    rows = []
    for cur in by_module.values():
        assigned = cur["assigned"]
        pass_rate = round((cur["passed"] / assigned) * 100) if assigned else None
        avg_score = round(cur["score_sum"] / cur["score_n"]) if cur["score_n"] else None
        rows.append({**cur, "pass_rate": pass_rate, "avg_score": avg_score})
    rows.sort(key=lambda r: r["order_index"])
    return rows


def build_course_summary(heatmap: list[Any], reps: list[Any]) -> CourseSummaryResponse:
    course_ids = {
        str(_cell_get(c, "course_id") or "").strip()
        for c in heatmap
        if str(_cell_get(c, "course_id") or "").strip()
    }
    if len(course_ids) > 1:
        course_title = "All programs"
    else:
        course_title = (
            next(
                (
                    str(_cell_get(c, "course_title") or "").strip()
                    for c in heatmap
                    if _cell_get(c, "course_title")
                ),
                "Program",
            )
            or "Program"
        )
    module_ids = {str(_cell_get(c, "module_id")) for c in heatmap if _cell_get(c, "module_id")}
    throughput = _aggregate_throughput(heatmap)
    pass_rates = [r["pass_rate"] for r in throughput if r["pass_rate"] is not None]
    avg_pass = round(sum(pass_rates) / len(pass_rates)) if pass_rates else None

    rep_ids = {str(_cell_get(c, "user_id")) for c in heatmap}
    enrolled = len(reps) if reps else len(rep_ids)

    if reps:
        progress_vals = [float(_rep_get(r, "progress_percent") or 0) for r in reps]
    else:
        progress_vals = []
        for uid in rep_ids:
            cells = [c for c in heatmap if str(_cell_get(c, "user_id")) == uid]
            passed = sum(1 for c in cells if str(_cell_get(c, "status") or "").lower() == "passed")
            total = len(module_ids) or len(cells)
            progress_vals.append(round((passed / total) * 100) if total else 0)

    avg_progress = round(sum(progress_vals) / len(progress_vals)) if progress_vals else 0
    graduated = sum(
        1
        for r in reps
        if str(_rep_get(r, "enrollment_status") or "").lower() == "graduated"
        or _rep_get(r, "graduated_at")
    )
    completion_pct = round((graduated / enrolled) * 100) if enrolled else avg_progress

    rep_rows = build_rep_course_rows(heatmap, reps)
    stuck = sum(1 for r in rep_rows if r.status == "stuck")
    weakest = sorted(
        (r for r in throughput if r["pass_rate"] is not None), key=lambda x: x["pass_rate"]
    )
    friction = weakest[0]["title"] if weakest and (weakest[0]["pass_rate"] or 100) < 70 else None

    return CourseSummaryResponse(
        course_title=course_title,
        lesson_count=len(module_ids),
        enrolled_reps=enrolled,
        avg_progress_pct=avg_progress,
        course_completion_pct=completion_pct,
        avg_pass_rate=avg_pass,
        stuck_reps=stuck,
        friction_lesson=friction,
    )


def build_lesson_cards(
    heatmap: list[Any],
    time_data: Optional[ModuleTimeSpentResponse] = None,
    attempts_data: Optional[ModuleAttemptsToPassResponse] = None,
) -> list[LessonCardRow]:
    time_map = {m.module_id: m for m in (time_data.modules if time_data else [])}
    attempts_map = {m.module_id: m for m in (attempts_data.modules if attempts_data else [])}
    throughput = _aggregate_throughput(heatmap)
    cards: list[LessonCardRow] = []

    for row in throughput:
        mid = row["module_id"]
        time_row = time_map.get(mid)
        att_row = attempts_map.get(mid)
        override = next(
            (
                _cell_get(c, "workspace_health_status")
                for c in heatmap
                if str(_cell_get(c, "module_id")) == mid and _cell_get(c, "workspace_health_status")
            ),
            None,
        )
        health: LessonHealth = "on_track"
        if override == "at_risk":
            health = "at_risk"
        elif override == "behind":
            health = "behind"
        elif row["pass_rate"] is not None and row["pass_rate"] < 70:
            health = "at_risk"

        cards.append(
            LessonCardRow(
                module_id=mid,
                order=int(row["order_index"]),
                title=row["title"],
                format=row.get("format"),
                assigned=row["assigned"],
                passed=row["passed"],
                in_progress=row["in_progress"],
                pass_rate=row["pass_rate"],
                avg_score=row["avg_score"],
                avg_attempts=att_row.avg_attempts if att_row else None,
                avg_minutes=round(time_row.avg_seconds / 60) if time_row else None,
                longer_than_usual=bool(time_row.longer_than_usual) if time_row else False,
                health=health,
            )
        )
    return cards


def build_dropoff_by_module(heatmap: list[Any]) -> list[ModuleDropoffRow]:
    """Dropoff between consecutive lessons: started(N) vs passed(N-1)."""
    throughput = _aggregate_throughput(heatmap)
    if not throughput:
        return []

    rows: list[ModuleDropoffRow] = []
    for i, cur in enumerate(throughput):
        started = int(cur["passed"]) + int(cur["in_progress"])
        passed = int(cur["passed"])
        dropoff_pct: Optional[float] = None
        if i > 0:
            prev_passed = int(throughput[i - 1]["passed"])
            if prev_passed > 0:
                dropoff_pct = round(max(0.0, (1 - (started / prev_passed)) * 100), 1)
            elif started == 0:
                dropoff_pct = 0.0
        rows.append(
            ModuleDropoffRow(
                module_id=cur["module_id"],
                title=cur["title"],
                order=int(cur["order_index"]),
                started=started,
                passed=passed,
                dropoff_pct=dropoff_pct,
            )
        )
    return rows


def build_time_outliers(
    lessons: list[LessonCardRow],
    time_data: Optional[ModuleTimeSpentResponse] = None,
) -> list[ModuleTimeOutlierRow]:
    """Flag lessons where avg time is >1.5x org median (or expected from org avg)."""
    minutes = [
        float(l.avg_minutes) for l in lessons if l.avg_minutes is not None and l.avg_minutes > 0
    ]
    if not minutes and time_data and time_data.org_avg_seconds:
        expected = round(float(time_data.org_avg_seconds) / 60, 1)
    elif minutes:
        ordered = sorted(minutes)
        mid = len(ordered) // 2
        expected = (
            ordered[mid]
            if len(ordered) % 2 == 1
            else round((ordered[mid - 1] + ordered[mid]) / 2, 1)
        )
    else:
        return []

    if expected <= 0:
        return []

    outliers: list[ModuleTimeOutlierRow] = []
    for lesson in lessons:
        if lesson.avg_minutes is None or lesson.avg_minutes <= 0:
            continue
        avg_m = float(lesson.avg_minutes)
        ratio = round(avg_m / expected, 2)
        if ratio > 1.5 or lesson.longer_than_usual:
            outliers.append(
                ModuleTimeOutlierRow(
                    module_id=lesson.module_id,
                    title=lesson.title,
                    avg_minutes=avg_m,
                    expected_minutes=expected,
                    ratio=ratio,
                )
            )
    outliers.sort(key=lambda r: r.ratio, reverse=True)
    return outliers


def _rep_display_name(rep: Any, fallback: str = "Rep") -> str:
    name = str(_rep_get(rep, "full_name") or "").strip()
    if name:
        return name
    email = str(_rep_get(rep, "email") or "")
    if email and "@" in email:
        return email.split("@")[0].strip() or fallback
    return fallback


def build_rep_course_rows(heatmap: list[Any], reps: list[Any]) -> list[RepCourseRowResponse]:
    module_order: dict[str, int] = {}
    for i, cell in enumerate(heatmap):
        mid = str(_cell_get(cell, "module_id") or "")
        if mid and mid not in module_order:
            order = _cell_get(cell, "order_index")
            module_order[mid] = int(order) if isinstance(order, int) else i

    sorted_modules = sorted(module_order.keys(), key=lambda m: module_order[m])
    total_modules = len(sorted_modules)
    rep_map = {str(_rep_get(r, "user_id")): r for r in reps}
    user_ids: set[str] = set(rep_map.keys())
    for cell in heatmap:
        user_ids.add(str(_cell_get(cell, "user_id")))

    rows: list[RepCourseRowResponse] = []
    for user_id in user_ids:
        rep = rep_map.get(user_id)
        cells = [c for c in heatmap if str(_cell_get(c, "user_id")) == user_id]
        name = (
            _rep_display_name(rep)
            if rep
            else (str(_cell_get(cells[0], "rep_name") or "").strip() if cells else "Rep") or "Rep"
        )

        passed_modules = sum(
            1 for c in cells if str(_cell_get(c, "status") or "").lower() == "passed"
        )
        in_progress = [
            c for c in cells if str(_cell_get(c, "status") or "").lower() == "in_progress"
        ]
        stuck_cells = [
            c
            for c in cells
            if str(_cell_get(c, "status") or "").lower() == "failed"
            or str(_cell_get(c, "workspace_health_status") or "").lower() in ("behind", "at_risk")
            or (
                _cell_get(c, "score") is not None
                and float(_cell_get(c, "score")) < MODULE_PASS_SCORE_THRESHOLD
                and str(_cell_get(c, "status") or "").lower() != "not_started"
            )
        ]

        current_module: Optional[str] = None
        for mod_id in sorted_modules:
            cell = next((c for c in cells if str(_cell_get(c, "module_id")) == mod_id), None)
            st = str(_cell_get(cell, "status") or "").lower() if cell else "not_started"
            if not cell or st in ("not_started", "in_progress"):
                current_module = (
                    str(_cell_get(cell, "module_title") or "")
                    if cell
                    else next(
                        (
                            str(_cell_get(c, "module_title") or "")
                            for c in heatmap
                            if str(_cell_get(c, "module_id")) == mod_id
                        ),
                        None,
                    )
                )
                break
        if not current_module and in_progress:
            current_module = str(_cell_get(in_progress[0], "module_title") or "")

        enrollment = str(_rep_get(rep, "enrollment_status") or "").lower() if rep else ""
        status: RepCourseStatus = "on_track"
        if enrollment == "graduated" or (rep and _rep_get(rep, "graduated_at")):
            status = "certified"
        elif stuck_cells:
            status = "stuck"
        elif passed_modules == 0 and float(_rep_get(rep, "progress_percent") or 0) == 0:
            status = "not_started"

        scored = [
            float(_cell_get(c, "score"))
            for c in cells
            if isinstance(_cell_get(c, "score"), (int, float)) and float(_cell_get(c, "score")) > 0
        ]
        rep_avg = _rep_get(rep, "avg_score") if rep else None
        avg_score = (
            round(float(rep_avg))
            if rep_avg is not None and float(rep_avg) > 0
            else (round(sum(scored) / len(scored)) if scored else None)
        )

        progress = (
            float(_rep_get(rep, "progress_percent") or 0)
            if rep
            else (round((passed_modules / total_modules) * 100) if total_modules else 0)
        )

        rows.append(
            RepCourseRowResponse(
                user_id=user_id,
                name=name,
                progress_pct=int(progress),
                completed_modules=(
                    int(_rep_get(rep, "completed_modules") or passed_modules)
                    if rep
                    else passed_modules
                ),
                total_modules=(
                    int(_rep_get(rep, "total_modules") or total_modules) if rep else total_modules
                ),
                passed_modules=passed_modules,
                avg_score=avg_score,
                current_module=current_module,
                status=status,
                last_active=(
                    str(_rep_get(rep, "last_active_at") or "")
                    if rep and _rep_get(rep, "last_active_at")
                    else None
                ),
            )
        )

    def rank(s: RepCourseStatus) -> int:
        return {"stuck": 0, "not_started": 1, "on_track": 2, "certified": 3}[s]

    rows.sort(key=lambda r: (rank(r.status), r.progress_pct))
    return rows
