"""Manager view of captured calls, deal risk derived from them, and sidebar counts."""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from app.call_capture.analysis.coaching_analytics import LEGACY_MAP, dimension_scores_from_analysis
from app.call_capture.analysis.speaker_roles import is_rep_speaker
from app.core.database import get_db_session
from app.features.analytics_v2.metrics import as_utc, mean_or_none
from app.features.analytics_v2.overview_kpis import (
    CALL_RISK_SCORE,
    LOW_SCORE,
    WINDOW_DAYS,
    Call,
    Period,
    _coaching,
    _dict,
    _list,
    _round,
    analyzed_calls_query,
    call_flag_reason,
    call_overall,
    is_analyzed,
    load_activity,
    load_reps,
    unreviewed_calls,
)
from app.features.analytics_v2.scope import AnalyticsScope, resolve_scope
from app.features.morning_huddle import service as huddle
from app.features.morning_huddle.scenarios import call_spec
from app.features.morning_huddle.schemas import AssignmentOut
from app.models.call_capture import UnifiedSession
from app.models.morning_huddle import RoleplayAssignment
from app.models.playground_scenario_assignments import PlaygroundScenarioAssignment
from app.models.playground_scenarios import PlaygroundScenario
from app.models.training_sessions import TrainingSession

from .schemas import (
    CallDetailOut,
    CallListOut,
    CallRowOut,
    DealListOut,
    DealOut,
    ExcerptOut,
    NavCountsOut,
    QuoteOut,
    RubricOut,
    TimelineStepOut,
)

COLD_AFTER = timedelta(days=5)
MAX_DEALS = 50
_EPOCH = datetime(2000, 1, 1, tzinfo=timezone.utc)
_SOURCES = {
    "google_meet": "Google Meet",
    "zoom": "Zoom",
    "webex": "Webex",
    "twilio_voice": "Phone",
    "whatsapp": "WhatsApp",
    "teams": "Microsoft Teams",
    "microsoft_teams": "Microsoft Teams",
    "ringcentral": "RingCentral",
    "callrail": "CallRail",
}
_RUBRIC = {
    "discovery": "Discovery quality",
    "talk_listen": "Talk / listen ratio",
    "objection_handling": "Objection handling",
    "pitch_clarity": "Product pitch clarity",
    "closing": "Closing / next steps",
    "filler_words": "Filler words",
}
_GENERIC_CLIENT = re.compile(r"^(unknown|client|customer|prospect|guest|caller|n/?a)\b", re.I)


# --- pure helpers ---


def _text(value: Any, limit: int = 600) -> Optional[str]:
    if not isinstance(value, str):
        return None
    return " ".join(value.split())[:limit] or None


def _texts(value: Any) -> list[str]:
    return [t for t in map(_text, _list(value)) if t]


def _dicts(value: Any) -> list[dict]:
    return [v for v in _list(value) if isinstance(v, dict)]


def source_label(provider: Optional[str], channel: Optional[str]) -> str:
    raw = (provider or channel or "call").strip().lower()
    return _SOURCES.get(raw) or raw.replace("_", " ").replace("-", " ").title()


def score_of(analysis: dict) -> Optional[int]:
    return call_overall(analysis) or _round(
        mean_or_none(list(dimension_scores_from_analysis(analysis).values()))
    )


def outcome_of(analysis: dict) -> str:
    raw = _dict(analysis.get("meeting_summary")).get("call_outcome") or _coaching(analysis).get(
        "call_outcome"
    )
    return str(raw or "unclear").strip().lower()


def objections_of(analysis: dict) -> list[tuple[str, Optional[bool]]]:
    """Raised objections, unresolved ones first."""
    out = []
    for o in _dicts(_dict(_coaching(analysis).get("objection_handling")).get("objections")):
        text = _text(o.get("objection"), 300)
        if text:
            won = o.get("overcome")
            out.append((text, won if isinstance(won, bool) else None))
    return sorted(out, key=lambda o: o[1] is True)


def tone_of(score: Optional[float]) -> str:
    if score is None:
        return "mixed"
    return "good" if score >= 75 else "poor" if score < CALL_RISK_SCORE else "mixed"


def call_tone(call: Call) -> str:
    outcome = outcome_of(call.analysis)
    if outcome in ("won", "advanced"):
        return "good"
    if outcome == "lost" or call_flag_reason(call):
        return "poor"
    return "mixed" if outcome == "stalled" else tone_of(score_of(call.analysis))


def deal_status(call: Call, now: datetime) -> Optional[str]:
    """None once the deal is closed."""
    outcome = outcome_of(call.analysis)
    if outcome in ("won", "lost"):
        return None
    score = score_of(call.analysis)
    if call_flag_reason(call) or (score is not None and score < CALL_RISK_SCORE):
        return "at_risk"
    if outcome == "stalled" or now - call.at >= COLD_AFTER:
        return "going_cold"
    if outcome == "advanced":
        return "on_track"
    unresolved = any(won is False for _, won in objections_of(call.analysis))
    return "at_risk" if unresolved and (score or 0) < LOW_SCORE else "on_track"


def delivery_of(analysis: dict) -> tuple[Optional[str], Optional[int]]:
    dims = dimension_scores_from_analysis(analysis)
    parts = [(k, dims[k]) for k in ("filler_words", "talk_listen") if k in dims]
    if not parts:
        return None, None
    key, low = min(parts, key=lambda p: p[1])
    avg = _round(sum(v for _, v in parts) / len(parts))
    if low < LOW_SCORE:
        return ("Frequent fillers" if key == "filler_words" else "Talking too much"), avg
    return ("Clear and balanced" if avg >= 80 else "Steady"), avg


def _norm(text: str) -> str:
    return " ".join(re.findall(r"[a-z0-9']+", text.lower()))


def _find_line(lines: list[dict], quote: str) -> Optional[int]:
    """Index of the transcript line that contains (or is contained in) the quote."""
    q = _norm(quote)
    if len(q) < 8:
        return None
    for i, line in enumerate(lines):
        t = line["norm"]
        if q in t or (len(t) >= 20 and t in q):
            return i
    words = set(q.split())
    best, hit = 0.0, None
    for i, line in enumerate(lines):
        overlap = len(words & line["words"]) / len(words)
        if overlap > best:
            best, hit = overlap, i
    return hit if best >= 0.7 else None


def transcript_lines(transcript: Any, analysis: dict, rep_name: str) -> list[dict]:
    labels = [str(x) for x in _list(analysis.get("rep_speaker_labels"))]
    named = {
        str(p.get("name") or "").strip().lower(): str(p.get("role") or "").lower()
        for p in _dicts(_dict(analysis.get("meeting_summary")).get("participants"))
    }
    out = []
    for chunk in _dicts(transcript):
        text = _text(chunk.get("text"), 1200)
        if not text:
            continue
        speaker = str(chunk.get("speaker") or "")
        role = named.get(speaker.strip().lower())
        if role in ("rep", "client", "other"):
            who = {"rep": "rep", "client": "customer"}.get(role, "other")
        else:
            is_rep = is_rep_speaker(speaker, rep_name=rep_name, rep_speaker_labels=labels)
            who = "rep" if is_rep else "customer"
        norm = _norm(text)
        out.append(
            {
                "speaker": who,
                "text": text,
                "norm": norm,
                "words": set(norm.split()),
            }
        )
    return out


def excerpts_of(call: Call, lines: list[dict], tactical: Any) -> list[ExcerptOut]:
    notes = [
        (_text(t.get("passage")), _text(t.get("issue")), _text(t.get("better_approach")), True)
        for t in _dicts(tactical)
    ]
    notes += [
        (_text(m.get("quote")), _text(m.get("coaching_note")), None, False)
        for m in _dicts(_coaching(call.analysis).get("key_moments"))
        if m.get("type") == "miss"
    ]
    out: list[ExcerptOut] = []
    used: set[int] = set()
    known = any(line["speaker"] == "rep" for line in lines)
    for quote, note, better, by_rep in [n for n in notes if n[0]][:3]:
        i = _find_line(lines, quote)
        if i is None:
            out.append(ExcerptOut(speaker="rep", text=quote, note=note, better=better))
            continue
        if i in used:
            continue
        # Corrections always quote the rep, even when speaker labels don't match their name.
        who = "customer" if not by_rep and known and lines[i]["speaker"] == "customer" else "rep"
        if who == "rep" and known and i and i - 1 not in used:
            prev = lines[i - 1]
            if prev["speaker"] == "customer" and len(prev["words"]) >= 4:
                out.append(ExcerptOut(speaker="customer", text=prev["text"]))
                used.add(i - 1)
        used.add(i)
        out.append(ExcerptOut(speaker=who, text=lines[i]["text"], note=note, better=better))
    return out


def buyer_quotes(call: Call, lines: list[dict], source: str) -> list[QuoteOut]:
    """Only words the buyer actually said on the transcript."""
    if not any(line["speaker"] == "rep" for line in lines):
        return []  # can't tell the buyer from the rep
    buyer = [line for line in lines if line["speaker"] == "customer"]
    replies = {
        _text(o.get("objection"), 300): _text(o.get("rep_response"))
        for o in _dicts(_dict(_coaching(call.analysis).get("objection_handling")).get("objections"))
    }
    out, used = [], set()

    def add(line, won):
        if line["text"] not in used:
            used.add(line["text"])
            out.append(QuoteOut(text=line["text"][:400], source=source, at=call.at, overcome=won))

    for text, won in objections_of(call.analysis):
        i = _find_line(buyer, text)
        if i is not None:
            add(buyer[i], won)
            continue
        # Objections are often paraphrased; the buyer's words sit just before the rep's reply.
        j = _find_line(lines, replies.get(text) or "")
        if j and lines[j]["speaker"] == "rep":
            prev = lines[j - 1]
            if prev["speaker"] == "customer" and len(prev["words"]) >= 4:
                add(prev, won)
    for m in _dicts(_coaching(call.analysis).get("key_moments")):
        i = _find_line(buyer, _text(m.get("quote")) or "")
        if i is not None:
            add(buyer[i], None)
    return out[:3]


def _fallback_assessment(call: Call, status: str) -> str:
    missed = next((t for t, won in objections_of(call.analysis) if won is False), None)
    if missed and status != "on_track":
        return f"Unresolved objection: {missed}"
    summary = _text(_coaching(call.analysis).get("summary"))
    if summary:
        return summary
    reason = call_flag_reason(call)
    if reason:
        return f"The latest call was flagged: {reason}."
    return {
        "at_risk": "The latest call scored low.",
        "going_cold": "This deal has lost momentum since the latest call.",
    }.get(status, "The latest call kept this deal moving.")


def timeline_of(calls: list[Call], sources: dict) -> list[TimelineStepOut]:
    if len(calls) > 1:
        return [
            TimelineStepOut(label=sources.get(c.session_id, "Call"), tone=call_tone(c), at=c.at)
            for c in calls[-5:]
        ]
    tones = {"win": "good", "tip": "mixed", "miss": "poor"}
    return [
        TimelineStepOut(label=label, tone=tones.get(m.get("type"), "mixed"))
        for m in _dicts(_coaching(calls[0].analysis).get("key_moments"))[:5]
        if (label := _text(m.get("label"), 60))
    ]


def warmup_prompt(call: Call, assessment: str, next_step: Optional[str]) -> str:
    parts = [
        "This is a short 2 minute warmup before a real follow up with a buyer. "
        "Play that buyer and get straight to their main concern.",
        f"Where the deal stands: {assessment}",
    ]
    raised = [t for t, _ in objections_of(call.analysis)][:3]
    if raised:
        parts.append("Concerns the buyer raised before: " + " | ".join(raised))
    if next_step:
        parts.append(f"The salesperson is trying to: {next_step}")
    return "\n".join(parts)[:1900]


def group_deals(calls: list[Call], now: datetime) -> list[tuple[str, str, list[Call]]]:
    """(key, status, calls oldest first) for each open deal, riskiest first."""
    groups: dict[str, list[Call]] = defaultdict(list)
    for c in sorted(calls, key=lambda c: c.at):
        name = _norm(c.client_name or "")
        known = name and not _GENERIC_CLIENT.match(name)
        groups[f"{c.user_id}:{name}" if known else str(c.session_id)].append(c)
    order = ("at_risk", "going_cold", "on_track")
    deals = [(k, s, cs) for k, cs in groups.items() if (s := deal_status(cs[-1], now))]
    deals.sort(key=lambda d: d[2][-1].at, reverse=True)
    return sorted(deals, key=lambda d: order.index(d[1]))


# --- data access ---


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _scope(db: Session, auth, team_id: Optional[UUID] = None) -> AnalyticsScope:
    return resolve_scope(db, auth, scope_type="team" if team_id else "location", scope_id=team_id)


def _load(db, scope, reps, since, until=None, session_id=None):
    """Analyzed calls (newest first) plus {session_id: (source, duration)}."""
    q = analyzed_calls_query(db, scope, since, until)
    if session_id:
        q = q.filter(UnifiedSession.id == session_id)
    q = q.add_columns(
        UnifiedSession.provider,
        UnifiedSession.channel,
        UnifiedSession.started_at,
        UnifiedSession.ended_at,
    )
    calls, meta = [], {}
    for sid, uid, client, analysis, flagged, at, name, provider, channel, start, end in q:
        if not is_analyzed(analysis):
            continue
        rep = reps[uid].name if uid in reps else (name or "").strip() or "Rep"
        calls.append(Call(sid, rep, _text(client, 255), as_utc(at), analysis, bool(flagged), uid))
        seconds = int((end - start).total_seconds()) if start and end and end > start else None
        meta[sid] = (source_label(provider, channel), seconds)
    calls.sort(key=lambda c: c.at, reverse=True)

    flagged_ids = [c.session_id for c in calls if call_flag_reason(c)]
    if flagged_ids:
        try:
            with db.begin_nested():
                open_ids = {
                    sid
                    for (sid,) in unreviewed_calls(analyzed_calls_query(db, scope, since, until))
                    .with_entities(UnifiedSession.id)
                    .filter(UnifiedSession.id.in_(flagged_ids))
                }
            for c in calls:
                c.reviewed = bool(call_flag_reason(c)) and c.session_id not in open_ids
        except ProgrammingError:  # morning huddle tables not migrated yet
            pass
    return calls, meta


def _assigned(db, org_id: UUID, ids: list[UUID]) -> dict[UUID, UUID]:
    if not ids:
        return {}
    key = PlaygroundScenario.brief["huddle_key"].astext
    rows = (
        db.query(key, PlaygroundScenario.id)
        .join(
            PlaygroundScenarioAssignment,
            PlaygroundScenarioAssignment.scenario_id == PlaygroundScenario.id,
        )
        .filter(
            PlaygroundScenario.organization_id == org_id,
            PlaygroundScenario.is_active.is_(True),
            key.in_([f"call:{i}" for i in ids]),
        )
    )
    return {UUID(k.removeprefix("call:")): sid for k, sid in rows}


def _row(call: Call, meta: dict, assigned: dict) -> dict:
    source, seconds = meta[call.session_id]
    delivery, delivery_score = delivery_of(call.analysis)
    objection, overcome = next(iter(objections_of(call.analysis)), (None, None))
    return dict(
        session_id=call.session_id,
        client_name=call.client_name,
        rep_id=call.user_id,
        rep_name=call.rep_name,
        source=source,
        occurred_at=call.at,
        duration_seconds=seconds,
        score=score_of(call.analysis),
        delivery=delivery,
        delivery_score=delivery_score,
        objection=objection,
        objection_overcome=overcome,
        flag_reason=call_flag_reason(call),
        reviewed=call.reviewed,
        assigned_scenario_id=assigned.get(call.session_id),
    )


def _needs_review(call: Call) -> bool:
    return not call.reviewed and bool(call_flag_reason(call))


def _reps(db, scope) -> dict:
    return {r.user_id: r for r in load_reps(db, scope)}


def _one(db, scope, reps, session_id: UUID):
    calls, meta = _load(db, scope, reps, _EPOCH, session_id=session_id)
    if not calls:
        raise LookupError("Call not found")
    return calls[0], meta


def _transcripts(db, ids: list[UUID]) -> dict:
    if not ids:
        return {}
    rows = db.query(
        UnifiedSession.id,
        UnifiedSession.corrected_transcript,
        UnifiedSession.raw_transcript,
        UnifiedSession.tactical_corrections,
    ).filter(UnifiedSession.id.in_(ids))
    return {sid: (t or raw, fixes) for sid, t, raw, fixes in rows}


# --- use cases ---


def list_calls(
    auth, team_id: Optional[UUID], flagged: bool, page: int, size: int, period: Optional[Period]
) -> CallListOut:
    now = _now()
    since, until = (
        (period.start, period.end) if period else (now - timedelta(days=WINDOW_DAYS), None)
    )
    with get_db_session() as db:
        scope = _scope(db, auth, team_id)
        reps = _reps(db, scope)
        calls, meta = _load(db, scope, reps, since, until)
        open_calls = [c for c in calls if _needs_review(c)]
        items, page = huddle.paginate(open_calls if flagged else calls, page, size)
        assigned = _assigned(db, scope.org_id, [c.session_id for c in items])
        # load_activity only keeps samples inside a period, so give it one.
        window = period or Period(since.date(), now.date(), since, now, timezone.utc)
        *_, samples = load_activity(db, scope, list(reps.values()), now, since, window)
    practice = [s.overall for s in samples if not s.real_call and s.overall is not None]
    real = [s for s in (score_of(c.analysis) for c in calls) if s is not None]
    return CallListOut(
        items=[CallRowOut(**_row(c, meta, assigned)) for c in items],
        page=page,
        page_size=size,
        total=len(open_calls if flagged else calls),
        flagged_count=len(open_calls),
        avg_practice=_round(mean_or_none(practice)),
        avg_call=_round(mean_or_none(real)),
    )


def get_call(auth, session_id: UUID) -> CallDetailOut:
    with get_db_session() as db:
        scope = _scope(db, auth)
        reps = _reps(db, scope)
        call, meta = _one(db, scope, reps, session_id)
        assigned = _assigned(db, scope.org_id, [session_id])
        transcript, fixes = _transcripts(db, [session_id])[session_id]
    coaching = _coaching(call.analysis)
    admin = _dict(call.analysis.get("admin_coaching"))
    raw = {
        LEGACY_MAP.get(str(d.get("key") or "").strip().lower()): d
        for d in _dicts(coaching.get("dimension_scores"))
    }
    dims = dimension_scores_from_analysis(call.analysis)
    missed = next((t for t, won in objections_of(call.analysis) if won is not True), None)
    gaps = _texts(coaching.get("improvements"))
    return CallDetailOut(
        **_row(call, meta, assigned),
        summary=_text(admin.get("summary")) or _text(coaching.get("summary")),
        focus=missed or (gaps[0] if gaps else None),
        rubric=[
            RubricOut(
                key=k,
                label=_text(raw.get(k, {}).get("label"), 80) or label,
                score=dims[k],
                insight=_text(raw.get(k, {}).get("insight"), 300),
            )
            for k, label in _RUBRIC.items()
            if k in dims
        ],
        excerpts=excerpts_of(
            call, transcript_lines(transcript, call.analysis, call.rep_name), fixes
        ),
        can_assign=call.user_id in reps,
    )


def assign_roleplay(auth, session_id: UUID) -> AssignmentOut:
    def resolve(db, scope, reps, now):
        call, _ = _one(db, scope, reps, session_id)
        if call.user_id not in reps:
            raise ValueError("This call doesn't belong to an active rep.")
        spec = call_spec(
            session_id,
            call.analysis,
            dimension_scores_from_analysis(call.analysis),
            huddle._dna(db, scope.org_id),
        )
        reason = call_flag_reason(call)
        after = (lambda _: huddle._mark_reviewed(db, scope, call, reason, now)) if reason else None
        return spec, [call.user_id], after

    return huddle._run_assignment(auth, None, "call_capture", resolve)


def review_call(auth, session_id: UUID) -> None:
    with get_db_session() as db:
        scope = _scope(db, auth)
        call, _ = _one(db, scope, _reps(db, scope), session_id)
        reason = call_flag_reason(call)
        if not reason:
            raise ValueError("This call isn't flagged.")
        huddle._mark_reviewed(db, scope, call, reason, _now())


def list_deals(auth) -> DealListOut:
    now = _now()
    with get_db_session() as db:
        scope = _scope(db, auth)
        reps = _reps(db, scope)
        calls, meta = _load(db, scope, reps, now - timedelta(days=WINDOW_DAYS))
        deals = group_deals(calls, now)[:MAX_DEALS]
        latest_ids = [cs[-1].session_id for _, _, cs in deals]
        assigned = _assigned(db, scope.org_id, latest_ids)
        transcripts = _transcripts(db, [c.session_id for _, _, cs in deals for c in cs[-3:]])
    sources = {sid: m[0] for sid, m in meta.items()}

    items = []
    for key, status, cs in deals:
        last = cs[-1]
        admin = _dict(last.analysis.get("admin_coaching"))
        meeting = _dict(last.analysis.get("meeting_summary"))
        coaching = _coaching(last.analysis)
        assessment = (
            _text(admin.get("deal_read"))
            or _text(meeting.get("summary"))
            or _fallback_assessment(last, status)
        )
        steps = _texts(coaching.get("next_steps")) or _texts(
            admin.get("recommended_manager_actions")
        )
        quotes: list[QuoteOut] = []
        for c in reversed(cs[-3:]):
            lines = transcript_lines(
                transcripts.get(c.session_id, ([], []))[0], c.analysis, c.rep_name
            )
            quotes += buyer_quotes(c, lines, sources[c.session_id])
        topics = _texts(meeting.get("key_topics"))
        items.append(
            DealOut(
                id=key,
                session_id=last.session_id,
                client_name=last.client_name or "Unnamed customer",
                topic=", ".join(topics[:2]) or None,
                rep_name=last.rep_name,
                status=status,
                last_contact_at=last.at,
                call_count=len(cs),
                score=score_of(last.analysis),
                assessment=assessment,
                next_step=steps[0] if steps else None,
                timeline=timeline_of(cs, sources),
                quotes=quotes[:4],
                warmup_prompt=warmup_prompt(last, assessment, steps[0] if steps else None),
                can_assign=last.user_id in reps,
                assigned_scenario_id=assigned.get(last.session_id),
            )
        )
    return DealListOut(items=items, window_days=WINDOW_DAYS)


def overdue_scenario_ids(
    db, org_id: UUID, rep_ids: list[UUID], now: Optional[datetime] = None
) -> set[UUID]:
    """Scenarios with at least one rep who is past due and hasn't practiced since."""
    now = now or _now()
    if not rep_ids:
        return set()
    try:
        with db.begin_nested():
            rows = (
                db.query(
                    RoleplayAssignment.scenario_id,
                    RoleplayAssignment.rep_id,
                    RoleplayAssignment.created_at,
                )
                .join(PlaygroundScenario, PlaygroundScenario.id == RoleplayAssignment.scenario_id)
                .filter(
                    RoleplayAssignment.rooftop_id == org_id,
                    RoleplayAssignment.rep_id.in_(rep_ids),
                    RoleplayAssignment.status != "completed",
                    RoleplayAssignment.due_date < now,
                    RoleplayAssignment.due_date >= now - timedelta(days=WINDOW_DAYS),
                    PlaygroundScenario.is_active.is_(True),
                )
                .all()
            )
    except ProgrammingError:
        return set()
    if not rows:
        return set()
    sid = TrainingSession.session_metadata["scenario_id"].astext
    at = func.coalesce(TrainingSession.completed_at, TrainingSession.started_at)
    done = {
        (s, uid): as_utc(last)
        for s, uid, last in db.query(sid, TrainingSession.user_id, func.max(at))
        .filter(
            TrainingSession.user_id.in_({r[1] for r in rows}),
            TrainingSession.status == "completed",
            sid.in_({str(r[0]) for r in rows}),
        )
        .group_by(sid, TrainingSession.user_id)
        if last
    }
    return {
        s
        for s, uid, created in rows
        if (str(s), uid) not in done or done[(str(s), uid)] < as_utc(created)
    }


def nav_counts(auth) -> NavCountsOut:
    now = _now()
    with get_db_session() as db:
        scope = _scope(db, auth)
        reps = _reps(db, scope)
        calls, _ = _load(db, scope, reps, now - timedelta(days=WINDOW_DAYS))
        return NavCountsOut(
            flagged_calls=sum(_needs_review(c) for c in calls),
            deals_at_risk=sum(s == "at_risk" for _, s, _ in group_deals(calls, now)),
            overdue_roleplays=len(overdue_scenario_ids(db, scope.org_id, list(reps), now)),
        )
