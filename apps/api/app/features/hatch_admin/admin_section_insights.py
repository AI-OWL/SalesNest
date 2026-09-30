"""Admin analytics section insight cards (ported from frontend adminSectionInsights.ts)."""

from __future__ import annotations

import re
from typing import Any, Optional

from app.features.hatch_admin.admin_analytics_schemas import (
    ADMIN_EMPTY,
    AdminInsightHighlight,
    AdminSectionInsightResponse,
    AnalyticsTone,
    ManagerBriefResponse,
    TrafficTile,
)
from app.features.hatch_admin.manager_brief import build_manager_brief
from app.features.hatch_admin.monitoring_schemas import (
    CrmIntegrationsAnalyticsResponse,
    HeatmapCell,
    IntegrationConnectionRow,
    RepProgressSummary,
    VoiceLiveAnalyticsResponse,
)
from app.features.hatch_admin.onboarding_section_analytics import DNA_AREA_ORDER, DNA_GAP_THRESHOLD


def _truncate(s: str, max_len: int) -> str:
    if len(s) <= max_len:
        return s
    return f"{s[: max_len - 1]}…"


def _short_gap_tip(missing: list[Any] | None) -> str | None:
    """First missing item → short verb phrase (strip parentheticals / run-ons)."""
    if not missing:
        return None
    raw = str(missing[0] or "").strip()
    if not raw:
        return None
    cleaned = re.sub(r"\s*\([^)]*\)", "", raw)
    cleaned = cleaned.split(";")[0].split(".")[0].strip()
    if not cleaned:
        return None
    return _truncate(cleaned, 36)


def _fmt_int(n: int) -> str:
    return f"{n:,}"


def _find_tile(brief: ManagerBriefResponse, tile_id: str) -> Optional[TrafficTile]:
    for tile in brief.tiles:
        if tile.id == tile_id:
            return tile
    return None


def _traffic_to_analytics(tone: Optional[str]) -> AnalyticsTone:
    if tone == "yellow":
        return "amber"
    if tone in ("green", "amber", "red", "neutral", "info"):
        return tone  # type: ignore[return-value]
    return "neutral"


def build_team_insights(
    reps: list[RepProgressSummary],
    heatmap: list[HeatmapCell],
    period_caption: str,
    *,
    period_days: int = 7,
    windowed_call_avg: Optional[float] = None,
    windowed_call_by_rep: Optional[list[tuple[str, str, float]]] = None,
) -> AdminSectionInsightResponse:
    brief = build_manager_brief(
        reps,
        heatmap,
        period_days=period_days,
        period_caption=period_caption,
        windowed_call_avg=windowed_call_avg,
        windowed_call_by_rep=windowed_call_by_rep,
    )
    weakest = brief.skill_leak.weakest if brief.skill_leak else None
    lacking = brief.lacking_courses[0] if brief.lacking_courses else None

    at_risk_tile = _find_tile(brief, "at_risk")
    ready_tile = _find_tile(brief, "ready")
    live_score_tile = _find_tile(brief, "live_score")
    ramp_tile = _find_tile(brief, "ramp")

    highlights = [
        AdminInsightHighlight(
            label="Need attention",
            value=at_risk_tile.value if at_risk_tile else "0",
            tone="red" if (at_risk_tile and at_risk_tile.tone == "red") else "amber",
        ),
        AdminInsightHighlight(
            label="Certified",
            value=ready_tile.value if ready_tile else "0",
            tone="green",
        ),
        AdminInsightHighlight(
            label="Call score",
            value=live_score_tile.value if live_score_tile else ADMIN_EMPTY,
            tone=_traffic_to_analytics(live_score_tile.tone if live_score_tile else None),
        ),
        AdminInsightHighlight(
            label="New hires on plan",
            value=ramp_tile.value if ramp_tile else ADMIN_EMPTY,
            tone=_traffic_to_analytics(ramp_tile.tone if ramp_tile else None),
        ),
    ]

    actions: list[str] = []
    if brief.morning_queue:
        first = brief.morning_queue[0]
        actions.append(f"Start with {first.name}: {first.action}")
    if weakest and weakest.score < 70:
        actions.append(f"Assign drills on {weakest.name}, team avg {weakest.score}")
    if lacking:
        rep_word = "rep" if lacking.behind_count == 1 else "reps"
        actions.append(f"Review {lacking.module_title}: {lacking.behind_count} {rep_word} behind")
    if not actions:
        actions.append("Team is healthy. Spot check the roster or review skill profiles.")

    if at_risk_tile and at_risk_tile.tone == "red":
        tone: AnalyticsTone = "red"
    elif brief.morning_queue:
        tone = "amber"
    else:
        tone = "green"

    return AdminSectionInsightResponse(
        tone=tone,
        headline=brief.headline,
        summary=(
            f"{period_caption} · {len(reps)} enrolled · "
            f"{len(brief.morning_queue)} in coaching queue"
        ),
        highlights=highlights,
        actions=actions[:3],
    )


def build_courses_insights(
    heatmap: list[HeatmapCell],
    course_title: Optional[str] = None,
) -> AdminSectionInsightResponse:
    by_module: dict[str, dict[str, Any]] = {}

    for cell in heatmap:
        module_id = cell.module_id
        if not module_id:
            continue
        cur = by_module.get(module_id)
        if cur is None:
            cur = {
                "title": cell.module_title or "Module",
                "order": cell.order_index if isinstance(cell.order_index, int) else len(by_module),
                "assigned": 0,
                "started": 0,
                "passed": 0,
                "scores": [],
            }
            by_module[module_id] = cur
        cur["assigned"] += 1
        st = (cell.status or "").lower()
        if st in ("passed", "in_progress"):
            cur["started"] += 1
        if st == "passed":
            cur["passed"] += 1
        if cell.score is not None:
            try:
                score = float(cell.score)
                if score == score:  # finite
                    cur["scores"].append(score)
            except (TypeError, ValueError):
                pass

    modules = sorted(by_module.values(), key=lambda m: m["order"])
    pass_rates = [round((m["passed"] / m["assigned"]) * 100) for m in modules if m["assigned"]]
    avg_pass = round(sum(pass_rates) / len(pass_rates)) if pass_rates else None

    biggest_drop: Optional[dict[str, Any]] = None
    steps = [
        {
            "title": m["title"],
            "started_pct": round((m["started"] / m["assigned"]) * 100) if m["assigned"] else 0,
        }
        for m in modules
    ]
    for i in range(1, len(steps)):
        drop = steps[i - 1]["started_pct"] - steps[i]["started_pct"]
        if drop > 0 and (biggest_drop is None or drop > biggest_drop["drop"]):
            biggest_drop = {"title": steps[i]["title"], "drop": drop}

    weak_modules = sorted(
        [
            {
                "title": m["title"],
                "pass_rate": round((m["passed"] / m["assigned"]) * 100) if m["assigned"] else 0,
            }
            for m in modules
            if m["assigned"] and round((m["passed"] / m["assigned"]) * 100) < 70
        ],
        key=lambda m: m["pass_rate"],
    )

    program = course_title
    if not program:
        for cell in heatmap:
            if cell.course_title:
                program = cell.course_title
                break
    program = program or "Program"

    if weak_modules:
        n = len(weak_modules)
        lesson_word = "lesson" if n == 1 else "lessons"
        headline = (
            f"{n} {lesson_word} below 70% pass. "
            f"Start with {_truncate(weak_modules[0]['title'], 32)}."
        )
    elif biggest_drop:
        headline = (
            f"Biggest stall at {_truncate(biggest_drop['title'], 32)} "
            f"(−{biggest_drop['drop']}% reach)."
        )
    elif modules:
        headline = "Path looks healthy. No major stalls or weak lessons flagged."
    else:
        headline = "No lesson data yet. Publish a course and enroll reps."

    actions: list[str] = []
    if weak_modules:
        wm = weak_modules[0]
        actions.append(
            f"Rewrite or coach on {_truncate(wm['title'], 36)} ({wm['pass_rate']}% pass)"
        )
    if biggest_drop and (not weak_modules or biggest_drop["title"] != weak_modules[0]["title"]):
        actions.append(f"Investigate drop off before {_truncate(biggest_drop['title'], 36)}")
    if not actions and modules:
        actions.append(
            "Review time in lesson for friction. Long dwell times may mean unclear content."
        )
    if not actions:
        actions.append("Assign a course and enroll reps to populate the funnel.")

    if weak_modules:
        tone: AnalyticsTone = "red"
    elif biggest_drop:
        tone = "amber"
    elif modules:
        tone = "green"
    else:
        tone = "neutral"

    return AdminSectionInsightResponse(
        tone=tone,
        headline=headline,
        summary=f"{program} · {len(modules)} lessons · avg pass {avg_pass if avg_pass is not None else ADMIN_EMPTY}%",
        highlights=[
            AdminInsightHighlight(label="Lessons", value=str(len(modules))),
            AdminInsightHighlight(
                label="Avg pass",
                value=f"{avg_pass}%" if avg_pass is not None else ADMIN_EMPTY,
                tone="amber" if avg_pass is not None and avg_pass < 70 else "green",
            ),
            AdminInsightHighlight(
                label="Biggest stall",
                value=f"−{biggest_drop['drop']}%" if biggest_drop else ADMIN_EMPTY,
                tone="amber" if biggest_drop else "neutral",
            ),
            AdminInsightHighlight(
                label="Need rewrite",
                value=str(len(weak_modules)),
                tone="red" if weak_modules else "green",
            ),
        ],
        actions=actions[:3],
    )


def build_voice_insights(
    data: VoiceLiveAnalyticsResponse,
    period_caption: str,
) -> AdminSectionInsightResponse:
    completion_pct: Optional[int] = None
    if data.practice_sessions > 0:
        completion_pct = round((data.completed_sessions / data.practice_sessions) * 100)

    needs_coaching = data.needs_coaching_reps or 0
    top_gap = data.skill_gaps[0] if data.skill_gaps else None
    top_theme = data.focus_themes[0] if data.focus_themes else None

    if data.practice_sessions == 0:
        headline = (
            "No practice sessions in this window. " "Reps have not started training hub drills."
        )
    elif needs_coaching > 0:
        rep_word = "rep" if needs_coaching == 1 else "reps"
        headline = (
            f"{needs_coaching} {rep_word} averaging below 60. "
            "Prioritize coaching before live calls."
        )
    elif data.weakest_skill:
        score_part = (
            f" ({data.weakest_skill_score} avg)" if data.weakest_skill_score is not None else ""
        )
        headline = f"Team weakest on {data.weakest_skill}{score_part}."
    else:
        headline = "Practice volume is healthy and scores look solid across the team."

    actions: list[str] = []
    if needs_coaching > 0 and data.per_rep:
        scored = [r for r in data.per_rep if r.avg_score is not None]
        if scored:
            lowest = min(scored, key=lambda r: r.avg_score or 0)
            name = (lowest.full_name or "").strip() or "lowest scorer"
            actions.append(f"Coach {name}, avg {lowest.avg_score}, {lowest.session_count} sessions")
    if top_gap and top_gap.label:
        actions.append(
            f"Run team drill on {top_gap.label} (avg {top_gap.avg_score if top_gap.avg_score is not None else ADMIN_EMPTY})"
        )
    if top_theme and top_theme.label:
        actions.append(f'Address "{top_theme.label}", mentioned on {top_theme.count} report cards')
    if completion_pct is not None and completion_pct < 70:
        drop_bits = []
        if data.abandoned_sessions > 0:
            drop_bits.append(f"{data.abandoned_sessions} abandoned")
        if data.dropped_sessions > 0:
            rate = f" ({data.dropped_rate_pct}%)" if data.dropped_rate_pct is not None else ""
            drop_bits.append(f"{data.dropped_sessions} dropped{rate}")
        follow = ", ".join(drop_bits) if drop_bits else "incomplete sessions"
        actions.append(f"Completion is {completion_pct}%. Follow up on {follow}")
    if not actions:
        if data.practice_sessions == 0:
            actions.append("Assign voice or text practice from the training hub.")
        else:
            actions.append("Keep momentum. Review rep performance table for outliers.")

    if data.practice_sessions == 0:
        tone: AnalyticsTone = "neutral"
    elif needs_coaching > 0:
        tone = "red"
    elif (data.avg_session_score or 0) < 70:
        tone = "amber"
    else:
        tone = "green"

    avg_score = data.avg_session_score
    if avg_score is not None and avg_score < 60:
        avg_score_tone: AnalyticsTone = "red"
    elif avg_score is not None and avg_score < 80:
        avg_score_tone = "amber"
    else:
        avg_score_tone = "green"

    return AdminSectionInsightResponse(
        tone=tone,
        headline=headline,
        summary=(
            f"{period_caption} · {_fmt_int(data.practice_sessions)} sessions · "
            f"{data.voice_sessions} voice · {data.text_sessions} text"
        ),
        highlights=[
            AdminInsightHighlight(
                label="Sessions",
                value=_fmt_int(data.practice_sessions),
            ),
            AdminInsightHighlight(
                label="Avg score",
                value=str(avg_score) if avg_score is not None else ADMIN_EMPTY,
                tone=avg_score_tone,
            ),
            AdminInsightHighlight(
                label="Needs coaching",
                value=str(needs_coaching),
                tone="red" if needs_coaching > 0 else "green",
            ),
            AdminInsightHighlight(
                label="Completion",
                value=f"{completion_pct}%" if completion_pct is not None else ADMIN_EMPTY,
                tone="amber" if completion_pct is not None and completion_pct < 70 else "neutral",
            ),
        ],
        actions=actions[:3],
    )


def build_crm_insights(
    data: CrmIntegrationsAnalyticsResponse,
    period_caption: str,
) -> AdminSectionInsightResponse:
    error_connections: list[IntegrationConnectionRow] = []
    for c in data.connections:
        st = (c.status or "").lower()
        if st in ("error", "failed") or (c.last_sync_error or "").strip():
            error_connections.append(c)

    has_integrations = data.connected_crms > 0 or data.connected_workspaces > 0
    has_dna = data.deals_in_dna > 0 or data.objections_in_dna > 0

    if not has_integrations:
        headline = (
            "No integrations connected. "
            "Connect a CRM for Company Information or workspace tools for knowledge sync."
        )
    elif data.sync_errors > 0:
        err_word = "error" if data.sync_errors == 1 else "errors"
        headline = (
            f"{data.sync_errors} sync {err_word} in {period_caption.lower()}. "
            "Check connections below."
        )
    elif data.connected_crms > 0 and not has_dna:
        headline = (
            "CRM is connected but Company Information is empty. "
            "Run a deal sync from Settings → Integrations."
        )
    elif has_dna:
        headline = (
            f"Company Information enriched with {_fmt_int(data.deals_in_dna)} deals and "
            f"{_fmt_int(data.objections_in_dna)} objections from CRM."
        )
    else:
        headline = "Workspace integrations are connected. Sync activity looks healthy."

    actions: list[str] = []
    fi = data.field_intelligence
    has_field_objs = bool(fi and fi.objections)
    if error_connections:
        err_conn = error_connections[0]
        detail = _truncate(
            (err_conn.last_sync_error or err_conn.status or "").strip(),
            48,
        )
        actions.append(f"Fix {err_conn.provider}: {detail}")
    if data.connected_crms > 0 and not has_field_objs and not has_dna:
        actions.append(
            "No field objections mapped — run a CRM deal sync from Settings → Integrations"
        )
    elif data.connected_crms > 0 and not has_field_objs and has_dna:
        actions.append(
            "Deal counters exist but objection texts are missing — re-run CRM enrichment"
        )
    if fi and fi.objections:
        uncovered = [o for o in fi.objections if not o.scenario_exists]
        if uncovered:
            actions.append(
                f"Create a Training Hub scenario for “{_truncate(uncovered[0].text, 36)}”"
            )
    if data.sync_errors > 0 and not error_connections:
        actions.append("Review failed workspace sync runs in the connection status strip")
    if data.connected_crms == 0:
        actions.append(
            "Connect HubSpot or Salesforce to identify real-world training gaps from deals"
        )
    if not actions and has_dna:
        actions.append(
            "Open Field intelligence below — match CRM objections to Training Hub drills"
        )
    if not actions:
        actions.append("Connect Slack or Google Drive to ingest team knowledge into training")

    if not has_integrations:
        tone: AnalyticsTone = "neutral"
    elif data.sync_errors > 0:
        tone = "red"
    elif data.connected_crms > 0 and not has_dna and not has_field_objs:
        tone = "amber"
    else:
        tone = "green"

    return AdminSectionInsightResponse(
        tone=tone,
        headline=headline,
        summary=(
            f"{period_caption} · {data.connected_crms} CRM · "
            f"{data.connected_workspaces} workspace · "
            f"{_fmt_int(data.deals_in_dna)} deals in DNA"
        ),
        highlights=[
            AdminInsightHighlight(
                label="CRM",
                value=str(data.connected_crms),
                tone="green" if data.connected_crms > 0 else "neutral",
            ),
            AdminInsightHighlight(
                label="Deals in DNA",
                value=_fmt_int(data.deals_in_dna),
            ),
            AdminInsightHighlight(
                label="Field objections",
                value=str(len(fi.objections) if fi else data.objections_in_dna),
            ),
            AdminInsightHighlight(
                label="Sync errors",
                value=str(data.sync_errors),
                tone="red" if data.sync_errors > 0 else "green",
            ),
        ],
        actions=actions[:3],
    )


def build_onboarding_insights(
    gaps: Optional[dict[str, Any]],
    readiness: Optional[dict[str, Any]],
) -> AdminSectionInsightResponse:
    overall = float((gaps or {}).get("overall") or (readiness or {}).get("dna_pct") or 0)
    gap_items = list((gaps or {}).get("gaps") or [])
    ready = bool((readiness or {}).get("ready"))
    remaining = int((gaps or {}).get("remaining") or 0)
    health_scores = (gaps or {}).get("health_scores") or {}
    thresholds = (readiness or {}).get("thresholds") or {}
    dna_min = int(thresholds.get("dna_pct_min") or 80)

    if gaps:
        on_track = sum(
            1
            for k in DNA_AREA_ORDER
            if round(float(health_scores.get(k) or 0)) >= DNA_GAP_THRESHOLD
        )
    else:
        on_track = 0

    worst_gap = min(gap_items, key=lambda g: g.get("score", 0)) if gap_items else None

    if not gaps:
        headline = "Complete Company Information to unlock area scores and gap analysis."
    elif not ready:
        headline = (
            f"Org not training ready. DNA at {round(overall)}%, "
            f"needs ≥ {dna_min}% plus a published course."
        )
    elif gap_items:
        n = len(gap_items)
        gap_word = "gap" if n == 1 else "gaps"
        if worst_gap:
            headline = (
                f"{n} DNA {gap_word}. "
                f"{worst_gap.get('label')} is weakest at {worst_gap.get('score')}%."
            )
        else:
            headline = f"{n} DNA {gap_word}. Review areas below."
    else:
        headline = f"DNA health is strong at {round(overall)}%. Org is ready for training."

    actions: list[str] = []
    if worst_gap:
        tip = _short_gap_tip(list(worst_gap.get("missing") or []))
        label = worst_gap.get("label") or "DNA"
        if tip:
            actions.append(f"Fix {label}: {tip}")
        else:
            actions.append(f"Fix {label} gaps")
    if not ready:
        actions.append("Publish a course and raise DNA completeness")
    if not actions:
        actions.append("Recheck after DNA or content updates")

    if not gaps:
        tone: AnalyticsTone = "neutral"
    elif not ready:
        tone = "amber"
    elif gap_items:
        tone = "amber"
    else:
        tone = "green"

    return AdminSectionInsightResponse(
        tone=tone,
        headline=headline,
        summary=f"Snapshot · {round(overall)}% overall · {on_track}/5 areas on track",
        highlights=[
            AdminInsightHighlight(
                label="DNA health",
                value=f"{round(overall)}%",
                tone="green" if overall >= 80 else "amber",
            ),
            AdminInsightHighlight(
                label="Gap areas",
                value=str(len(gap_items)),
                tone="amber" if gap_items else "green",
            ),
            AdminInsightHighlight(
                label="Org ready",
                value="Yes" if ready else "No",
                tone="green" if ready else "red",
            ),
            AdminInsightHighlight(
                label="Potential gain",
                value=f"+{remaining}%",
            ),
        ],
        actions=actions[:3],
    )
