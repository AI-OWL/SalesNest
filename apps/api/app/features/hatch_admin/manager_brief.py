"""Manager standup brief — traffic lights, morning queue, snapshot stats."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Mapping, Optional, Union

from app.features.hatch_admin.admin_analytics_schemas import (
    BriefPerson,
    LackingCourseRow,
    ManagerBriefResponse,
    MorningQueueRow,
    RampBucket,
    RampRow,
    RampStage,
    RepTrendRow,
    SkillBar,
    SkillBarDetail,
    SkillBarRep,
    SkillLeakBlock,
    SnapshotSeriesPoint,
    SnapshotStat,
    TrafficTile,
    TrafficTone,
)

RepLike = Union[Mapping[str, Any], Any]
HeatmapLike = Union[Mapping[str, Any], Any]


def _get(obj: RepLike, key: str, default: Any = None) -> Any:
    if isinstance(obj, Mapping):
        return obj.get(key, default)
    return getattr(obj, key, default)


def _user_id(obj: RepLike) -> str:
    return str(_get(obj, "user_id", ""))


def _parse_dt(value: Any) -> Optional[datetime]:
    if value is None:
        return None
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value
    if isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed
    return None


def _rep_name(r: RepLike) -> str:
    full_name = (_get(r, "full_name") or "").strip()
    if full_name:
        return full_name
    email = _get(r, "email") or ""
    local = email.split("@")[0].strip() if email else ""
    return local or "Rep"


def _days_since(iso: Any) -> Optional[int]:
    dt = _parse_dt(iso)
    if dt is None:
        return None
    now = datetime.now(timezone.utc)
    delta_ms = (now - dt.astimezone(timezone.utc)).total_seconds() * 1000
    return max(0, int(delta_ms // 86_400_000))


def _is_graduated(r: RepLike) -> bool:
    status = (_get(r, "enrollment_status") or "").lower()
    return status == "graduated" or bool(_get(r, "graduated_at"))


def _is_idle(r: RepLike, days: int) -> bool:
    d = _days_since(_get(r, "last_active_at"))
    if d is None:
        return True
    return d >= days


def _stuck_cells_for(user_id: str, heatmap: list[HeatmapLike]) -> list[HeatmapLike]:
    stuck: list[HeatmapLike] = []
    for h in heatmap:
        if str(_get(h, "user_id", "")) != user_id:
            continue
        status = (_get(h, "status") or "").lower()
        health = (_get(h, "workspace_health_status") or "").lower()
        if status in ("failed", "in_progress") or health in ("behind", "at_risk"):
            stuck.append(h)
    return stuck


def _stage_for(r: RepLike, heatmap: list[HeatmapLike]) -> RampStage:
    if _is_graduated(r):
        return "Certified" if _is_idle(r, 7) else "Live"

    uid = _user_id(r)
    cells = [h for h in heatmap if str(_get(h, "user_id", "")) == uid]
    any_voice = (
        any(_get(c, "end_of_module_voice_enabled") for c in cells)
        or (_get(r, "voice_practice_pending") or 0) > 0
    )
    any_quiz = any((_get(c, "format") or "") in ("quiz", "milestone") for c in cells)
    started = any(
        (_get(c, "status") or "").lower() in ("in_progress", "passed", "failed") for c in cells
    )
    progress = _get(r, "progress_percent") or 0

    if any_voice or any((_get(c, "format") or "") == "live_sim" for c in cells):
        return "Practice"
    if any_quiz or progress >= 25:
        return "Know"
    if started or progress > 0:
        return "Watch"
    return "Watch"


def _push_queue(
    queue: list[MorningQueueRow],
    at_risk: list[BriefPerson],
    row: MorningQueueRow,
    mark_risk: bool,
) -> None:
    queue.append(row)
    if mark_risk:
        at_risk.append(BriefPerson(user_id=row.user_id, name=row.name, why=row.why))


def _format_locale_date(iso: Any) -> str:
    dt = _parse_dt(iso)
    if dt is None:
        return "Active"
    return dt.astimezone(timezone.utc).strftime("%m/%d/%Y")


def _ramp_days(r: RepLike) -> Optional[int]:
    """Days from enrolled_at to graduated_at (or last_active when graduated)."""
    start = _parse_dt(_get(r, "enrolled_at"))
    if start is None:
        return None
    end = _parse_dt(_get(r, "graduated_at")) or _parse_dt(_get(r, "last_active_at"))
    if end is None:
        return None
    delta_ms = (
        end.astimezone(timezone.utc) - start.astimezone(timezone.utc)
    ).total_seconds() * 1000
    return max(0, int(delta_ms // 86_400_000))


def _ramp_distribution(reps: list[RepLike]) -> list[RampBucket]:
    buckets = [
        ("0-7d", 0, 7),
        ("8-14d", 8, 14),
        ("15-30d", 15, 30),
        ("31-45d", 31, 45),
        ("46d+", 46, None),
    ]
    counts = {label: 0 for label, _, _ in buckets}
    for r in reps:
        if not _is_graduated(r):
            continue
        days = _ramp_days(r)
        if days is None:
            continue
        for label, lo, hi in buckets:
            if hi is None:
                if days >= lo:
                    counts[label] += 1
                    break
            elif lo <= days <= hi:
                counts[label] += 1
                break
    return [RampBucket(label=label, count=counts[label]) for label, _, _ in buckets]


def _skill_details_from_samples(
    samples: list[tuple[str, str, str, float]],
) -> list[SkillBarDetail]:
    """(title, user_id, name, score) → weakest objections first."""
    by_title: dict[str, dict[str, Any]] = {}
    for title, uid, name, score in samples:
        label = (title or "").strip() or "Untitled objection"
        bucket = by_title.setdefault(label, {"scores": [], "people": {}})
        bucket["scores"].append(float(score))
        prev = bucket["people"].get(uid)
        if prev is None or score < prev["score"]:
            bucket["people"][uid] = {"name": name or "Rep", "score": round(float(score))}
    rows: list[SkillBarDetail] = []
    for title, bucket in by_title.items():
        scores = bucket["scores"]
        if not scores:
            continue
        rows.append(
            SkillBarDetail(
                module_title=title,
                avg_score=round(sum(scores) / len(scores)),
                sample_count=len(scores),
                kind="objection",
                weakest_reps=[
                    SkillBarRep(name=p["name"], score=int(p["score"]))
                    for p in sorted(bucket["people"].values(), key=lambda x: x["score"])[:4]
                ],
            )
        )
    rows.sort(key=lambda d: d.avg_score)
    return rows


def build_manager_brief(
    reps_input: list[RepLike],
    heatmap: list[HeatmapLike],
    *,
    period_days: int = 7,
    period_caption: str = "Last 7 days",
    windowed_call_avg: Optional[float] = None,
    windowed_call_by_rep: Optional[list[tuple[str, str, float]]] = None,
    rep_trends: Optional[list[RepTrendRow]] = None,
    objection_samples: Optional[list[tuple[str, str, str, float]]] = None,
    hub_skill_samples: Optional[list[tuple[str, str, str, str, float]]] = None,
) -> ManagerBriefResponse:
    # Upstream queries have been observed returning more than one row for the
    # same rep (e.g. a join fan-out). Dedupe once at the entry point.
    reps = list({_user_id(r): r for r in reps_input}.values())
    idle_threshold = max(1, int(period_days or 7))

    enrolled = len(reps)
    certified = [r for r in reps if _is_graduated(r)]
    assigned = enrolled

    at_risk: list[BriefPerson] = []
    queue: list[MorningQueueRow] = []

    for r in reps:
        name = _rep_name(r)
        uid = _user_id(r)
        idle_days = _days_since(_get(r, "last_active_at"))
        stuck = _stuck_cells_for(uid, heatmap)
        score = _get(r, "avg_score") or 0
        enrolled_days = _days_since(_get(r, "enrolled_at")) or 0
        voice_pending = _get(r, "voice_practice_pending") or 0

        if not _is_graduated(r) and stuck:
            cell = stuck[0]
            quiet = f" · quiet {idle_days}d" if idle_days is not None and idle_days > 0 else ""
            module_title = _get(cell, "module_title") or ""
            _push_queue(
                queue,
                at_risk,
                MorningQueueRow(
                    user_id=uid,
                    name=name,
                    why=f"Stuck on {module_title}{quiet}",
                    action=f"Unblock {module_title}",
                    due="Today",
                    severity=80 + len(stuck),
                    priority="unblock",
                ),
                True,
            )
        elif _is_graduated(r) and _is_idle(r, idle_threshold):
            _push_queue(
                queue,
                at_risk,
                MorningQueueRow(
                    user_id=uid,
                    name=name,
                    why=(
                        f"Certified, no practice in "
                        f"{idle_days if idle_days is not None else idle_threshold} days"
                    ),
                    action="Assign 2 objection drills",
                    due="Today",
                    severity=70,
                    priority="practice",
                ),
                True,
            )
        elif (
            not _is_graduated(r)
            and enrolled_days >= 10
            and (_get(r, "completed_modules") or 0) == 0
        ):
            _push_queue(
                queue,
                at_risk,
                MorningQueueRow(
                    user_id=uid,
                    name=name,
                    why=f"New hire · day {enrolled_days} · no first mock",
                    action="Get first scored mock done",
                    due="Today",
                    severity=90,
                    priority="talk",
                ),
                True,
            )
        elif score > 0 and score < 55:
            _push_queue(
                queue,
                at_risk,
                MorningQueueRow(
                    user_id=uid,
                    name=name,
                    why=f"Call score {round(score)}, too low to go live",
                    action="Ride along on next close",
                    due="Today",
                    severity=85,
                    priority="talk",
                ),
                True,
            )
        elif voice_pending > 0 and _is_idle(r, min(5, idle_threshold)):
            drill_word = "drill" if voice_pending == 1 else "drills"
            _push_queue(
                queue,
                at_risk,
                MorningQueueRow(
                    user_id=uid,
                    name=name,
                    why=f"{voice_pending} assigned {drill_word} still open",
                    action="Follow up on assigned practice",
                    due="Today",
                    severity=60,
                    priority="practice",
                ),
                True,
            )

    unique_risk = list({p.user_id: p for p in at_risk}.values())
    morning_queue = sorted(
        list({q.user_id: q for q in queue}.values()),
        key=lambda q: q.severity,
        reverse=True,
    )[:8]

    if windowed_call_avg is not None:
        live_score = round(windowed_call_avg)
        live_hint = period_caption
        live_people = [
            BriefPerson(user_id=uid, name=name, why=f"Score {round(avg)}")
            for uid, name, avg in (windowed_call_by_rep or [])
            if avg < 70
        ]
    else:
        scored = [(_get(r, "avg_score") or 0) for r in reps]
        scored = [s for s in scored if s > 0]
        live_score = round(sum(scored) / len(scored)) if scored else 0
        live_hint = "All time"
        live_people = [
            BriefPerson(
                user_id=_user_id(r),
                name=_rep_name(r),
                why=f"Score {round(_get(r, 'avg_score') or 0)}",
            )
            for r in reps
            if (_get(r, "avg_score") or 0) > 0 and (_get(r, "avg_score") or 0) < 70
        ]
    live_tone: TrafficTone = (
        "neutral"
        if live_score == 0
        else "green" if live_score >= 70 else "yellow" if live_score >= 55 else "red"
    )

    new_hires = [
        r for r in reps if not _is_graduated(r) and (_days_since(_get(r, "enrolled_at")) or 0) <= 45
    ]
    ramp_rows: list[RampRow] = []
    for r in new_hires:
        day = _days_since(_get(r, "enrolled_at")) or 0
        stage = _stage_for(r, heatmap)
        progress = _get(r, "progress_percent") or 0
        expected = min(100, (day / 30) * 100)
        on_plan = (
            stage in ("Certified", "Live")
            or progress >= expected - 15
            or (day <= 7 and progress >= 0)
        )
        if day <= 4:
            on_plan = True
        ramp_rows.append(
            RampRow(
                user_id=_user_id(r),
                name=_rep_name(r),
                day=day,
                stage=stage,
                on_plan=on_plan,
            )
        )

    on_plan_count = sum(1 for row in ramp_rows if row.on_plan)
    ramp_pct = round((on_plan_count / len(ramp_rows)) * 100) if ramp_rows else 100
    ramp_tone: TrafficTone = (
        "neutral"
        if not ramp_rows
        else "green" if ramp_pct >= 80 else "yellow" if ramp_pct >= 60 else "red"
    )

    coaching_open = [
        r
        for r in reps
        if (_get(r, "voice_practice_pending") or 0) > 0 or _stuck_cells_for(_user_id(r), heatmap)
    ]
    coaching_done = sum(1 for r in coaching_open if not _is_idle(r, idle_threshold))
    coaching_ignored = [r for r in coaching_open if _is_idle(r, idle_threshold)]
    coaching_tone: TrafficTone = (
        "green" if not coaching_open else "yellow" if not coaching_ignored else "red"
    )

    ready_value = "0" if assigned == 0 else f"{len(certified)} / {assigned}"
    ready_tone: TrafficTone = "neutral" if assigned == 0 else "green" if certified else "yellow"

    risk_tone: TrafficTone = (
        "green" if not unique_risk else "yellow" if len(unique_risk) <= 2 else "red"
    )

    practiced_week = [r for r in reps if not _is_idle(r, idle_threshold)]
    certified_idle = [r for r in certified if _is_idle(r, idle_threshold)]
    open_drill_people = [r for r in reps if (_get(r, "voice_practice_pending") or 0) > 0]
    open_drill_count = sum(_get(r, "voice_practice_pending") or 0 for r in open_drill_people)

    fail_attempts: dict[str, dict[str, Any]] = {}
    for h in heatmap:
        failed = (_get(h, "status") or "").lower() == "failed"
        attempts = _get(h, "voice_practice_attempts") or 0
        if not failed and attempts < 3:
            continue
        uid = str(_get(h, "user_id", ""))
        module_id = str(_get(h, "module_id", ""))
        key = f"{uid}:{module_id}"
        prev = fail_attempts.get(key)
        next_attempts = max(attempts, 1 if failed else 0, (prev or {}).get("attempts", 0))
        fail_attempts[key] = {
            "name": _get(h, "rep_name") or "Rep",
            "title": _get(h, "module_title") or "",
            "attempts": next_attempts,
        }

    repeat_misses = sorted(
        fail_attempts.items(),
        key=lambda item: item[1]["attempts"],
        reverse=True,
    )
    repeat_misses = [(k, v) for k, v in repeat_misses if v["attempts"] >= 3]
    repeat_miss_people = [
        BriefPerson(
            user_id=key.split(":")[0],
            name=row["name"],
            why=f"{row['title']} · {row['attempts']} attempts",
        )
        for key, row in repeat_misses
    ]

    by_format: dict[str, dict[str, Any]] = {}
    for h in heatmap:
        score_val = _get(h, "score")
        if score_val is None:
            continue
        try:
            score_num = float(score_val)
        except (TypeError, ValueError):
            continue
        if score_num != score_num:  # NaN
            continue
        fmt = _get(h, "format") or ""
        if fmt == "live_sim":
            key = "Objections"
        elif fmt == "quiz":
            key = "Product knowledge"
        elif fmt == "milestone":
            key = "Closing"
        else:
            key = "Discovery"
        bucket = by_format.setdefault(key, {"scores": [], "by_module": {}})
        bucket["scores"].append(score_num)
        title = (str(_get(h, "module_title") or "") or "Untitled").strip() or "Untitled"
        mod = bucket["by_module"].setdefault(title, {"scores": [], "people": {}})
        mod["scores"].append(score_num)
        uid = str(_get(h, "user_id", ""))
        prev = mod["people"].get(uid)
        if prev is None or score_num < prev["score"]:
            mod["people"][uid] = {
                "name": _get(h, "rep_name") or "Rep",
                "score": round(score_num),
            }

    allowed_users = {_user_id(r) for r in reps}
    hub_rows = [s for s in (hub_skill_samples or []) if not allowed_users or s[2] in allowed_users]
    for skill, title, uid, name, score in hub_rows:
        bucket = by_format.setdefault(skill, {"scores": [], "by_module": {}, "hub_by_title": {}})
        bucket["scores"].append(float(score))
        hub_map = bucket.setdefault("hub_by_title", {})
        row = hub_map.setdefault(title, {"scores": [], "people": {}})
        row["scores"].append(float(score))
        prev = row["people"].get(uid)
        if prev is None or score < prev["score"]:
            row["people"][uid] = {"name": name or "Rep", "score": round(float(score))}

    objection_details = _skill_details_from_samples(
        [s for s in (objection_samples or []) if not allowed_users or s[1] in allowed_users]
    )

    def _module_details(bucket: dict[str, Any]) -> list[SkillBarDetail]:
        rows: list[SkillBarDetail] = []
        for title, mod in bucket.get("by_module", {}).items():
            scores = mod["scores"]
            if not scores:
                continue
            rows.append(
                SkillBarDetail(
                    module_title=title,
                    avg_score=round(sum(scores) / len(scores)),
                    sample_count=len(scores),
                    kind="module",
                    weakest_reps=[
                        SkillBarRep(name=p["name"], score=int(p["score"]))
                        for p in sorted(mod["people"].values(), key=lambda x: x["score"])[:4]
                    ],
                )
            )
        rows.sort(key=lambda d: d.avg_score)
        return rows

    def _hub_details(bucket: dict[str, Any]) -> list[SkillBarDetail]:
        rows: list[SkillBarDetail] = []
        for title, mod in (bucket.get("hub_by_title") or {}).items():
            scores = mod["scores"]
            if not scores:
                continue
            rows.append(
                SkillBarDetail(
                    module_title=title,
                    avg_score=round(sum(scores) / len(scores)),
                    sample_count=len(scores),
                    kind="hub",
                    weakest_reps=[
                        SkillBarRep(name=p["name"], score=int(p["score"]))
                        for p in sorted(mod["people"].values(), key=lambda x: x["score"])[:4]
                    ],
                )
            )
        rows.sort(key=lambda d: d.avg_score)
        return rows

    def _compose_details(name: str, bucket: dict[str, Any]) -> list[SkillBarDetail]:
        hubs = _hub_details(bucket)
        mods = _module_details(bucket)
        objs: list[SkillBarDetail] = []
        if name == "Objections":
            hub_titles = {d.module_title.lower() for d in hubs}
            objs = [d for d in objection_details if d.module_title.lower() not in hub_titles]
        return [*objs, *hubs, *mods]

    skill_bars: list[SkillBar] = sorted(
        (
            SkillBar(
                name=name,
                score=round(sum(bucket["scores"]) / len(bucket["scores"])),
                details=_compose_details(name, bucket),
            )
            for name, bucket in by_format.items()
            if bucket.get("scores")
        ),
        key=lambda bar: bar.score,
        reverse=True,
    )
    if objection_details and not any(bar.name == "Objections" for bar in skill_bars):
        obj_scores = [d.avg_score for d in objection_details]
        skill_bars.append(
            SkillBar(
                name="Objections",
                score=round(sum(obj_scores) / len(obj_scores)),
                details=objection_details,
            )
        )
        skill_bars.sort(key=lambda bar: bar.score, reverse=True)

    skill_leak: Optional[SkillLeakBlock] = None
    if skill_bars:
        strongest = skill_bars[0]
        weakest = skill_bars[-1]
        # Only fill typical when 3+ distinct scored categories exist — otherwise
        # the middle index collides with strongest (e.g. duplicate "Closing").
        ok: Optional[SkillBar] = (
            skill_bars[(len(skill_bars) - 1) // 2] if len(skill_bars) >= 3 else None
        )
        week_scoped = idle_threshold <= 7 and "7" in period_caption
        if len(skill_bars) == 1:
            sentence = f"Only scored skill so far is {strongest.name} at {strongest.score} (Training Hub + modules)."
        elif weakest.score < 70:
            sentence = (
                f"Fix {weakest.name} first ({weakest.score}). "
                f"{strongest.name} is fine ({strongest.score}). "
                f"Averages mix Training Hub calls and Hatch modules."
            )
        elif week_scoped:
            sentence = f"No leak this week. Weakest is {weakest.name} at {weakest.score}."
        else:
            sentence = (
                f"No leak in {period_caption.lower()}. "
                f"Weakest is {weakest.name} at {weakest.score}."
            )
        skill_leak = SkillLeakBlock(
            sentence=sentence,
            strongest=strongest,
            ok=ok,
            weakest=weakest,
        )

    behind_by_module: dict[str, dict[str, Any]] = {}
    for h in heatmap:
        status = (_get(h, "status") or "").lower()
        health = (_get(h, "workspace_health_status") or "").lower()
        if not (status in ("failed", "not_started") or health == "behind"):
            continue
        module_id = str(_get(h, "module_id", ""))
        row = behind_by_module.setdefault(
            module_id,
            {"module_title": _get(h, "module_title") or "", "people": {}},
        )
        row["people"][str(_get(h, "user_id", ""))] = _get(h, "rep_name") or "Rep"

    lacking_courses = sorted(
        (
            LackingCourseRow(
                module_title=m["module_title"],
                behind_count=len(m["people"]),
                people=[
                    BriefPerson(user_id=uid, name=name, why=m["module_title"])
                    for uid, name in list(m["people"].items())[:6]
                ],
            )
            for m in behind_by_module.values()
        ),
        key=lambda row: row.behind_count,
        reverse=True,
    )[:6]

    first_need = morning_queue[0] if morning_queue else None
    if not unique_risk:
        headline = "Nobody needs you this morning. The team is healthy."
    elif first_need:
        people_word = "person needs" if len(unique_risk) == 1 else "people need"
        headline = f"{len(unique_risk)} {people_word} you today. Start with {first_need.name}."
    else:
        people_word = "person needs" if len(unique_risk) == 1 else "people need"
        headline = f"{len(unique_risk)} {people_word} you today."

    practiced_label = "Practiced this week" if idle_threshold == 7 else "Practiced in range"
    practiced_hint = (
        "Anyone active in the last 7 days" if idle_threshold == 7 else "Active in selected period"
    )

    snapshot: list[SnapshotStat] = [
        SnapshotStat(
            id="practiced",
            label=practiced_label,
            value=str(len(practiced_week)),
            tone=(
                "green"
                if len(practiced_week) >= max(1, -(-enrolled * 6 // 10))  # ceil(enrolled * 0.6)
                else "yellow"
            ),
            hint=practiced_hint,
            people=[
                BriefPerson(
                    user_id=_user_id(r),
                    name=_rep_name(r),
                    why=(
                        _format_locale_date(_get(r, "last_active_at"))
                        if _get(r, "last_active_at")
                        else "Active"
                    ),
                )
                for r in practiced_week
            ],
            series=sorted(
                (
                    SnapshotSeriesPoint(
                        label=_rep_name(r),
                        value=max(
                            1,
                            idle_threshold
                            - min(
                                idle_threshold,
                                _days_since(_get(r, "last_active_at")) or (idle_threshold - 1),
                            ),
                        ),
                        display=(
                            "active today"
                            if (_days_since(_get(r, "last_active_at")) or idle_threshold) <= 0
                            else f"active {_days_since(_get(r, 'last_active_at'))}d ago"
                        ),
                    )
                    for r in practiced_week
                ),
                key=lambda point: point.value,
                reverse=True,
            ),
            series_caption="One bar per rep. Taller means practiced more recently",
        ),
        SnapshotStat(
            id="idle_certified",
            label="Certified, idle",
            value=str(len(certified_idle)),
            tone="green" if not certified_idle else "yellow" if len(certified_idle) <= 2 else "red",
            hint="Ready to sell, but not practicing",
            people=[
                BriefPerson(
                    user_id=_user_id(r),
                    name=_rep_name(r),
                    why=f"Quiet {(_days_since(_get(r, 'last_active_at')) or idle_threshold)}+ days",
                )
                for r in certified_idle
            ],
            series=sorted(
                (
                    SnapshotSeriesPoint(
                        label=_rep_name(r),
                        value=_days_since(_get(r, "last_active_at")) or idle_threshold,
                        display=f"{_days_since(_get(r, 'last_active_at')) or idle_threshold}d quiet",
                    )
                    for r in certified_idle
                ),
                key=lambda point: point.value,
                reverse=True,
            ),
            series_caption="One bar per rep. Taller means quiet for longer",
        ),
        SnapshotStat(
            id="drills",
            label="Open drills",
            value=str(open_drill_count),
            tone="green" if open_drill_count == 0 else "yellow" if open_drill_count <= 3 else "red",
            hint="Assigned practice still waiting",
            people=[
                BriefPerson(
                    user_id=_user_id(r),
                    name=_rep_name(r),
                    why=f"{_get(r, 'voice_practice_pending')} open",
                )
                for r in open_drill_people
            ],
            series=sorted(
                (
                    SnapshotSeriesPoint(
                        label=_rep_name(r),
                        value=_get(r, "voice_practice_pending") or 0,
                        display=f"{_get(r, 'voice_practice_pending') or 0} open",
                    )
                    for r in open_drill_people
                ),
                key=lambda point: point.value,
                reverse=True,
            ),
            series_caption="One bar per rep. Taller means more drills waiting",
        ),
        SnapshotStat(
            id="repeat",
            label="Same miss, 3+ times",
            value=str(len(repeat_miss_people)),
            tone="green" if not repeat_miss_people else "red",
            hint="Practicing the wrong thing",
            people=repeat_miss_people,
            series=[
                SnapshotSeriesPoint(
                    label=row["name"],
                    value=row["attempts"],
                    display=f"{row['attempts']} attempts · {row['title']}",
                )
                for _, row in repeat_misses
            ],
            series_caption="One bar per stuck module. Taller means more failed attempts",
        ),
    ]

    tiles: list[TrafficTile] = [
        TrafficTile(
            id="ready",
            label="Can go live",
            value=ready_value,
            tone=ready_tone,
            hint="Certified / assigned",
            action_hint="Who can take live accounts",
            people=[
                BriefPerson(user_id=_user_id(r), name=_rep_name(r), why="Certified")
                for r in certified
            ],
        ),
        TrafficTile(
            id="at_risk",
            label="Need you today",
            value=str(len(unique_risk)),
            tone=risk_tone,
            hint="Risk, not average",
            action_hint="Talk to these people first",
            people=unique_risk,
        ),
        TrafficTile(
            id="live_score",
            label="Call score",
            value=str(live_score) if live_score > 0 else "0",
            tone=live_tone,
            hint=live_hint,
            action_hint="Training % lies. Calls do not.",
            people=live_people,
        ),
        TrafficTile(
            id="ramp",
            label="New hires on plan",
            value=f"{ramp_pct}%" if ramp_rows else "0%",
            tone=ramp_tone,
            hint=f"{on_plan_count} of {len(ramp_rows)}" if ramp_rows else "No new hires",
            action_hint="Pipeline of future producers",
            people=[
                BriefPerson(
                    user_id=row.user_id,
                    name=row.name,
                    why=f"Day {row.day} · {row.stage}",
                )
                for row in ramp_rows
                if not row.on_plan
            ],
        ),
        TrafficTile(
            id="coaching",
            label="Did the work?",
            value="Clear" if not coaching_open else f"{coaching_done}/{len(coaching_open)}",
            tone=coaching_tone,
            hint="Assigned vs ignored",
            action_hint="Coaching from last week",
            people=[
                BriefPerson(
                    user_id=_user_id(r),
                    name=_rep_name(r),
                    why=f"Ignored {idle_threshold}+ days",
                )
                for r in coaching_ignored
            ],
        ),
    ]

    ramp_rows.sort(key=lambda row: (row.on_plan, -row.day))

    return ManagerBriefResponse(
        headline=headline,
        tiles=tiles,
        snapshot=snapshot,
        morning_queue=morning_queue,
        skill_leak=skill_leak,
        ramp=ramp_rows,
        lacking_courses=lacking_courses,
        rep_trends=list(rep_trends or []),
        ramp_distribution=_ramp_distribution(reps),
    )
