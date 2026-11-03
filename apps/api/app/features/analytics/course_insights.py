"""GET /api/analytics/course-insights — one learner, one enrollment, one range."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from statistics import median
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.database import get_db_session
from app.features.gamification.xp_ledger import coerce_user_uuid
from app.features.hatch_admin.analytics_range import AnalyticsWindow, resolve_analytics_window
from app.features.hatch_learning.data import HatchLearningData
from app.models import (
    HatchEnrollment,
    HatchModuleProgress,
    HatchQuizAttempt,
    HatchTimeEvent,
    SessionReportCard,
    SessionScore,
    TrainingSession,
    UserGamification,
)

READY = 70
ACTIVITIES = ("reading", "quiz", "voice", "practice")


def parse_insights_range(raw: Optional[str], range_days: Optional[int] = None) -> AnalyticsWindow:
    token = (raw or "").strip().lower()
    if token in {"all", "all-time"}:
        return resolve_analytics_window(3650)
    if token.endswith("d") and token[:-1].isdigit():
        return resolve_analytics_window(int(token[:-1]))
    return resolve_analytics_window(int(range_days or 14))


def _aware(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def _iso(value: Optional[datetime]) -> Optional[str]:
    dt = _aware(value)
    return dt.isoformat() if dt else None


def _day(value: datetime) -> str:
    return _aware(value).date().isoformat()


def _pct(value: Optional[float]) -> Optional[int]:
    if value is None:
        return None
    x = float(value)
    if 0 <= x <= 1:
        x *= 100
    return int(round(min(100, max(0, x))))


def _cohort_band(you: Optional[float], values: List[float], peers: int) -> Optional[Dict[str, Any]]:
    if not values:
        return None
    ranked = sorted(values)
    band: Dict[str, Any] = {
        "you": int(round(you)) if you is not None else None,
        "median": int(round(median(ranked))),
        "p75": None,
    }
    if peers >= 4:
        p75 = _percentile(ranked, 75)
        band["p75"] = int(round(p75)) if p75 is not None else None
    return band


def _percentile(sorted_vals: List[float], p: float) -> Optional[float]:
    if not sorted_vals:
        return None
    if len(sorted_vals) == 1:
        return float(sorted_vals[0])
    idx = min(len(sorted_vals) - 1, max(0, int(round((p / 100) * (len(sorted_vals) - 1)))))
    return float(sorted_vals[idx])


def build_course_insights(
    user_id: str,
    *,
    enrollment_id: Optional[UUID] = None,
    window: AnalyticsWindow,
) -> Dict[str, Any]:
    empty = {
        "enrollment_id": None,
        "course_id": None,
        "course_title": None,
        "range": {
            "start": window.start.isoformat(),
            "end": window.end.isoformat(),
            "days": window.days,
        },
        "tiles": {
            "certified": {"ready": 0, "total": 0},
            "time_learning": None,
            "best_voice": None,
            "quiz_scores": [],
        },
        "time_by_day": None,
        "time_by_module": None,
        "practice_calls": [],
        "module_finished": [],
        "cohort": None,
        "slowdown": None,
        "voice_checks": [],
        "pace": None,
        "journey": [],
        "streak": None,
        "facts": {
            "reading_share": None,
            "weak_voice": None,
            "days_active": 0,
            "days_in_range": window.days,
        },
    }

    start, end = window.start_dt, window.end_dt
    uid = coerce_user_uuid(user_id)
    with get_db_session() as db:
        learning = HatchLearningData(db)
        enrollment = learning.resolve_enrollment(
            str(uid),
            enrollment_id=enrollment_id,
            allow_ambiguous_primary=True,
        )
        if not enrollment:
            return empty

        enrolled_at = _aware(enrollment.enrolled_at or enrollment.created_at)
        if enrolled_at and enrolled_at.date() > window.start:
            start_d = enrolled_at.date()
            window = AnalyticsWindow(
                start=start_d,
                end=window.end,
                days=max(1, (window.end - start_d).days + 1),
            )
            empty["range"] = {
                "start": window.start.isoformat(),
                "end": window.end.isoformat(),
                "days": window.days,
            }
            empty["facts"]["days_in_range"] = window.days
        start, end = window.start_dt, window.end_dt

        learning.refresh_stale_completion(enrollment)
        modules = learning.get_course_modules(enrollment.course_id)
        catalog = list(modules)
        total_modules = len(catalog)
        progress_rows = (
            db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id == enrollment.id)
            .all()
        )
        progress_by_mid = {str(p.module_id): p for p in progress_rows}

        quiz_attempts = []
        if progress_rows:
            quiz_attempts = (
                db.query(HatchQuizAttempt)
                .filter(HatchQuizAttempt.module_progress_id.in_([p.id for p in progress_rows]))
                .all()
            )

        time_events: List[HatchTimeEvent] = []
        try:
            time_events = (
                db.query(HatchTimeEvent)
                .filter(
                    HatchTimeEvent.enrollment_id == enrollment.id,
                    HatchTimeEvent.occurred_at >= start,
                    HatchTimeEvent.occurred_at <= end,
                )
                .all()
            )
        except Exception:
            db.rollback()
            time_events = []

        voice_rows = (
            db.query(
                TrainingSession.id,
                TrainingSession.session_metadata,
                TrainingSession.completed_at,
                TrainingSession.created_at,
                SessionScore.overall_score,
                SessionReportCard.overall_score,
            )
            .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
            .outerjoin(SessionReportCard, SessionReportCard.session_id == TrainingSession.id)
            .filter(TrainingSession.user_id == uid)
            .all()
        )

        voice_by_module: Dict[str, float] = {}
        voice_session_by_module: Dict[str, str] = {}
        practice_calls: List[Dict[str, Any]] = []
        for sid, meta, completed_at, created_at, ss, rc in voice_rows:
            score = None
            for candidate in (ss, rc):
                if candidate is None:
                    continue
                try:
                    score = float(candidate)
                    break
                except (TypeError, ValueError):
                    continue
            when = _aware(completed_at or created_at)
            mode = meta.get("mode") if isinstance(meta, dict) else None
            mid = meta.get("module_id") if isinstance(meta, dict) else None
            score_pct = _pct(score) if score is not None else None
            if score_pct is not None and when and start <= when <= end:
                practice_calls.append(
                    {
                        "at": when.isoformat(),
                        "score": score_pct,
                        "session_id": str(sid),
                        "module_id": str(mid) if mid else None,
                        "mode": mode,
                    }
                )
            if (
                mode in {"hatch_module_assessment", "hatch_capstone"}
                and mid
                and score_pct is not None
            ):
                key = str(mid)
                prev = voice_by_module.get(key)
                if prev is None or score_pct > prev:
                    voice_by_module[key] = float(score_pct)
                    voice_session_by_module[key] = str(sid)

        quiz_scores: List[float] = []
        for attempt in quiz_attempts:
            pct = _pct(attempt.score)
            if pct is None:
                continue
            at = _aware(attempt.created_at)
            if at and not (start <= at <= end):
                continue
            quiz_scores.append(float(pct))
        for p in progress_rows:
            pct = _pct(p.assessment_quiz_score)
            if pct is not None:
                quiz_scores.append(float(pct))

        certified = 0
        voice_checks = []
        module_finished = []
        for mod in catalog:
            mid = str(mod.id)
            prog = progress_by_mid.get(mid)
            quiz = _pct(prog.assessment_quiz_score) if prog else None
            voice = voice_by_module.get(mid)
            if voice is None and prog and prog.milestone_call_score is not None:
                voice = _pct(prog.milestone_call_score)
            if quiz is not None and voice is not None and quiz >= READY and voice >= READY:
                certified += 1
            if voice is not None:
                voice_checks.append(
                    {
                        "module_id": mid,
                        "title": mod.title or "Module",
                        "score": int(round(voice)),
                        "session_id": voice_session_by_module.get(mid),
                        "points_short": max(0, READY - int(round(voice))),
                    }
                )
            if prog and prog.status == "completed" and prog.completed_at:
                at = _aware(prog.completed_at)
                if at and start <= at <= end:
                    module_finished.append(
                        {
                            "module_id": mid,
                            "title": mod.title or "Module",
                            "at": at.isoformat(),
                        }
                    )

        best_voice = max((v["score"] for v in voice_checks), default=None)

        day_buckets: Dict[str, Dict[str, int]] = defaultdict(lambda: {k: 0 for k in ACTIVITIES})
        for ev in time_events:
            if ev.activity_type not in ACTIVITIES:
                continue
            day_buckets[_day(ev.occurred_at)][ev.activity_type] += int(ev.seconds or 0)

        time_by_day = None
        if day_buckets:
            span_days = (window.end - window.start).days + 1
            if span_days > 45:
                time_by_day = [
                    {"date": key, **bucket} for key, bucket in sorted(day_buckets.items())
                ]
            else:
                cursor = window.start
                rows = []
                while cursor <= window.end:
                    key = cursor.isoformat()
                    bucket = day_buckets.get(key, {k: 0 for k in ACTIVITIES})
                    rows.append({"date": key, **bucket})
                    cursor += timedelta(days=1)
                time_by_day = rows

        event_seconds = sum(int(ev.seconds or 0) for ev in time_events)
        progress_seconds = sum(int(p.time_spent_seconds or 0) for p in progress_rows)
        seconds_total = event_seconds if event_seconds > 0 else progress_seconds
        active_days = {_day(ev.occurred_at) for ev in time_events}

        time_learning = None
        if seconds_total > 0:
            time_learning = {
                "seconds": seconds_total,
                "days_active": len(active_days),
                "days_in_range": window.days,
                "from_events": event_seconds > 0,
            }

        reading_share = None
        if time_events:
            by_type = defaultdict(int)
            for ev in time_events:
                by_type[ev.activity_type] += int(ev.seconds or 0)
            total = sum(by_type.values())
            if total > 0:
                reading_share = round(100 * by_type.get("reading", 0) / total)

        weak_voice = None
        below = [v for v in voice_checks if v["score"] < READY]
        if below:
            worst = min(below, key=lambda v: v["score"])
            weak_voice = {
                "title": worst["title"],
                "score": worst["score"],
                "module_id": worst["module_id"],
            }

        # Time by module vs cohort average (same course, same org)
        cohort_enrollments = (
            db.query(HatchEnrollment)
            .filter(
                HatchEnrollment.course_id == enrollment.course_id,
                HatchEnrollment.organization_id == enrollment.organization_id,
            )
            .all()
        )
        cohort_ids = [e.id for e in cohort_enrollments]
        cohort_progress = (
            db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id.in_(cohort_ids))
            .all()
            if cohort_ids
            else []
        )
        avg_time_by_mid: Dict[str, List[int]] = defaultdict(list)
        done_by_user: Dict[str, int] = defaultdict(int)
        time_by_user: Dict[str, int] = defaultdict(int)
        quiz_sum_by_user: Dict[str, List[float]] = defaultdict(list)
        voice_by_user: Dict[str, float] = {}
        enroll_user = {str(e.id): str(e.user_id) for e in cohort_enrollments}
        for e in cohort_enrollments:
            done_by_user.setdefault(str(e.user_id), 0)
            time_by_user.setdefault(str(e.user_id), 0)
        for p in cohort_progress:
            uid = enroll_user.get(str(p.enrollment_id))
            if not uid:
                continue
            secs = int(p.time_spent_seconds or 0)
            avg_time_by_mid[str(p.module_id)].append(secs)
            time_by_user[uid] += secs
            if p.status == "completed":
                done_by_user[uid] += 1
            q = _pct(p.assessment_quiz_score)
            if q is not None:
                quiz_sum_by_user[uid].append(float(q))
            v = _pct(p.milestone_call_score)
            if v is not None:
                prev = voice_by_user.get(uid)
                if prev is None or v > prev:
                    voice_by_user[uid] = float(v)

        you_by_mid: Dict[str, int] = defaultdict(int)
        for ev in time_events:
            if ev.module_id:
                you_by_mid[str(ev.module_id)] += int(ev.seconds or 0)

        time_by_module = []
        for mod in catalog:
            prog = progress_by_mid.get(str(mod.id))
            you = you_by_mid.get(str(mod.id)) or int((prog.time_spent_seconds or 0) if prog else 0)
            samples = avg_time_by_mid.get(str(mod.id)) or []
            avg = int(round(sum(samples) / len(samples))) if len(samples) >= 3 else None
            if you <= 0 and avg is None:
                continue
            time_by_module.append(
                {
                    "module_id": str(mod.id),
                    "title": mod.title or "Module",
                    "you_seconds": you,
                    "avg_seconds": avg,
                }
            )
        if not time_by_module:
            time_by_module = None

        cohort_payload = None
        you_done = sum(1 for p in progress_rows if p.status == "completed")
        you_time = int(time_learning["seconds"]) if time_learning else 0
        you_voice = best_voice
        peer_ids = list({str(e.user_id) for e in cohort_enrollments})
        you_key = str(uid)
        if len(peer_ids) >= 2:
            peer_uuids = [e.user_id for e in cohort_enrollments]
            try:
                peer_voice_rows = (
                    db.query(
                        TrainingSession.user_id,
                        TrainingSession.session_metadata,
                        SessionScore.overall_score,
                        SessionReportCard.overall_score,
                    )
                    .outerjoin(SessionScore, SessionScore.session_id == TrainingSession.id)
                    .outerjoin(
                        SessionReportCard, SessionReportCard.session_id == TrainingSession.id
                    )
                    .filter(TrainingSession.user_id.in_(peer_uuids))
                    .all()
                )
            except Exception:
                db.rollback()
                peer_voice_rows = []
            for puid, meta, ss, rc in peer_voice_rows:
                mode = meta.get("mode") if isinstance(meta, dict) else None
                if mode not in {"hatch_module_assessment", "hatch_capstone"}:
                    continue
                raw = None
                for candidate in (ss, rc):
                    if candidate is None:
                        continue
                    try:
                        raw = float(candidate)
                        break
                    except (TypeError, ValueError):
                        continue
                scored = _pct(raw)
                if scored is None:
                    continue
                key = str(puid)
                prev = voice_by_user.get(key)
                if prev is None or scored > prev:
                    voice_by_user[key] = float(scored)
            if you_voice is not None:
                prev = voice_by_user.get(you_key)
                if prev is None or you_voice > prev:
                    voice_by_user[you_key] = float(you_voice)

            quiz_avg = {k: sum(vs) / len(vs) for k, vs in quiz_sum_by_user.items() if vs}
            you_quiz = quiz_avg.get(you_key)
            n = len(peer_ids)
            you_time_peers = float(time_by_user.get(you_key, you_time))
            cohort_payload = {
                "size": n,
                "modules_done": _cohort_band(
                    float(you_done), [float(v) for v in done_by_user.values()], n
                ),
                "time_learning": _cohort_band(
                    you_time_peers, [float(v) for v in time_by_user.values()], n
                ),
                "best_voice": _cohort_band(
                    float(you_voice) if you_voice is not None else voice_by_user.get(you_key),
                    list(voice_by_user.values()),
                    n,
                ),
                "quiz_average": (
                    _cohort_band(you_quiz, list(quiz_avg.values()), n) if quiz_avg else None
                ),
            }

        in_progress = next(
            (
                mod
                for mod in catalog
                if (
                    progress_by_mid.get(str(mod.id))
                    and progress_by_mid[str(mod.id)].status == "in_progress"
                )
            ),
            None,
        )
        if in_progress is None:
            in_progress = next(
                (
                    mod
                    for mod in catalog
                    if (progress_by_mid.get(str(mod.id)) is None)
                    or progress_by_mid[str(mod.id)].status != "completed"
                ),
                None,
            )
        slowdown = None
        if in_progress:
            blocks = sorted(
                list(getattr(in_progress, "content_blocks", None) or []),
                key=lambda b: int(getattr(b, "order_index", 0) or 0),
            )
            prog = progress_by_mid.get(str(in_progress.id))
            done_ids = {str(x) for x in (getattr(prog, "content_blocks_completed", None) or [])}
            lesson_secs: Dict[str, int] = defaultdict(int)
            for ev in time_events:
                if str(ev.module_id) != str(in_progress.id) or not ev.block_id:
                    continue
                lesson_secs[str(ev.block_id)] += int(ev.seconds or 0)
            lessons = []
            for block in blocks:
                bid = str(block.id)
                remaining = bid not in done_ids
                lessons.append(
                    {
                        "id": bid,
                        "title": block.title or block.block_type or "Lesson",
                        "minutes": round(lesson_secs.get(bid, 0) / 60, 1),
                        "remaining": remaining,
                    }
                )
            timed = [l for l in lessons if l["minutes"] > 0]
            if timed:
                slowdown = {
                    "module_id": str(in_progress.id),
                    "title": in_progress.title or "Module",
                    "lessons": timed,
                }

        done_over_time = []
        running = 0
        finished_sorted = sorted(
            [
                _aware(p.completed_at)
                for p in progress_rows
                if p.status == "completed" and p.completed_at
            ],
            key=lambda d: d or datetime.min.replace(tzinfo=timezone.utc),
        )
        for at in finished_sorted:
            if not at:
                continue
            running += 1
            if start <= at <= end:
                done_over_time.append({"at": at.isoformat(), "count": running})

        target = _aware(getattr(enrollment, "target_finish_at", None))
        pace = None
        if total_modules:
            pace = {
                "done": done_over_time,
                "modules_done": you_done,
                "total_modules": total_modules,
                "target_date": target.date().isoformat() if target else None,
            }

        titles = {str(m.id): (m.title or "Module") for m in catalog}
        journey: List[Dict[str, Any]] = []
        for item in module_finished:
            journey.append(
                {"at": item["at"], "kind": "module_finished", "label": f"Finished {item['title']}"}
            )
        for attempt in quiz_attempts:
            pct = _pct(attempt.score)
            if pct is None:
                continue
            at = _aware(attempt.created_at)
            if at and start <= at <= end:
                journey.append(
                    {
                        "at": at.isoformat(),
                        "kind": "quiz",
                        "label": f"Quiz scored {pct}",
                    }
                )
        for call in practice_calls:
            title = titles.get(str(call.get("module_id") or ""), "")
            kind = (
                "voice_check"
                if call.get("mode") in {"hatch_module_assessment", "hatch_capstone"}
                else "practice"
            )
            noun = "Voice check" if kind == "voice_check" else "Practice call"
            suffix = f" on {title}" if title else ""
            journey.append(
                {
                    "at": call["at"],
                    "kind": kind,
                    "label": f"{noun}{suffix} scored {call['score']}",
                }
            )
        journey.sort(key=lambda r: r["at"], reverse=True)
        journey = journey[:8]

        streak = None
        g = db.query(UserGamification).filter(UserGamification.user_id == uid).first()
        if g and int(g.streak_current or 0) > 0:
            streak = int(g.streak_current)

        unique_quiz = []
        seen_q = set()
        for s in quiz_scores:
            key = round(s, 1)
            if key in seen_q:
                continue
            seen_q.add(key)
            unique_quiz.append(int(round(s)))

        return {
            "enrollment_id": str(enrollment.id),
            "course_id": str(enrollment.course_id),
            "course_title": enrollment.course.title if enrollment.course else None,
            "range": {
                "start": window.start.isoformat(),
                "end": window.end.isoformat(),
                "days": window.days,
            },
            "tiles": {
                "certified": {"ready": certified, "total": total_modules},
                "time_learning": time_learning,
                "best_voice": best_voice,
                "quiz_scores": unique_quiz,
            },
            "time_by_day": time_by_day,
            "time_by_module": time_by_module,
            "practice_calls": sorted(practice_calls, key=lambda r: r["at"]),
            "module_finished": sorted(module_finished, key=lambda r: r["at"]),
            "cohort": cohort_payload,
            "slowdown": slowdown,
            "voice_checks": voice_checks,
            "pace": pace,
            "journey": journey,
            "streak": streak,
            "facts": {
                "reading_share": reading_share,
                "weak_voice": weak_voice,
                "days_active": len(active_days),
                "days_in_range": window.days,
            },
        }
