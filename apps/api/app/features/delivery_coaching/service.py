"""
Record delivery skill flags and pick the sentence a rep sees.

Personalized wording follows DELIVERY_COACHING_PERSONALIZATION_ENABLED.
That flag stays off until legal review. Skill flags still record either way.
"""

from __future__ import annotations

from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.config import settings
from app.features.auth.context import AuthContext
from app.features.auth.role_model import normalize_role

from .algorithms import (
    CallDeliveryFacts,
    StyleSnapshot,
    build_style,
    confidence_level,
    contains_banned_term,
    delivery_skill_score,
    facts_from_turns,
    manager_skill_line,
    owner_pattern_line,
    pace_sentence,
    select_message,
    skill_flags,
)
from .repository import DeliveryCoachingRepository
from .schemas import (
    HelpfulResponse,
    ManagerPersonRow,
    ManagerSessionResponse,
    NotMeResponse,
    OwnerSessionResponse,
    RepCoachingResponse,
    TeamCoachingResponse,
)

RECENT_CALLS = 6
ORG_CALL_WINDOW = 40


class DeliveryCoachingService:
    def __init__(self, db: Session):
        self.repo = DeliveryCoachingRepository(db)

    def session_view(self, auth: AuthContext, session_id: UUID):
        session, profile = self._authorized_session(auth, session_id)
        if profile.organization_id is None:
            raise HTTPException(status_code=409, detail="This rep is not on a team yet.")
        recorded = self._record(session, profile)
        if auth.user_id == session.user_id and not auth.is_admin and not auth.is_owner:
            return self._rep_response(recorded)
        if auth.is_owner and auth.user_id != session.user_id:
            return self._owner_response(recorded)
        if auth.user_id == session.user_id:
            return self._rep_response(recorded)
        return self._manager_response(profile, recorded)

    def rep_skill_view(self, auth: AuthContext, rep_id: UUID) -> ManagerSessionResponse:
        if auth.is_owner:
            raise HTTPException(status_code=403, detail="Open team patterns for a company view.")
        if not auth.is_admin:
            raise HTTPException(status_code=403, detail="Only a manager can open this.")
        profile = self.repo.profile(rep_id)
        if profile is None or profile.organization_id != auth.org_id:
            raise HTTPException(status_code=404, detail="Rep not found on this team.")
        return self._manager_from_history(profile)

    def team_view(self, auth: AuthContext) -> TeamCoachingResponse:
        if not (auth.is_admin or auth.is_owner):
            raise HTTPException(status_code=403, detail="Only a manager or owner can open this.")
        if auth.org_id is None:
            raise HTTPException(status_code=409, detail="No team is selected.")
        patterns = self._org_patterns(auth.org_id)
        if auth.is_owner:
            return TeamCoachingResponse(audience="owner", patterns=patterns, people=None)
        people = []
        for profile in self.repo.org_reps(auth.org_id):
            if normalize_role(profile.role) != "salesrep":
                continue
            row = self._manager_from_history(profile)
            if row.summary:
                people.append(
                    ManagerPersonRow(rep_id=profile.id, name=row.rep_name, summary=row.summary)
                )
        return TeamCoachingResponse(audience="admin", patterns=patterns, people=people)

    def mark_helpful(self, auth: AuthContext, session_id: UUID, helpful: bool) -> HelpfulResponse:
        session, _profile = self._authorized_session(auth, session_id)
        if session.user_id != auth.user_id:
            raise HTTPException(
                status_code=403, detail="Only the rep on this call can mark the tip."
            )
        row = self.repo.set_helpful(session_id, helpful)
        if row is None:
            raise HTTPException(status_code=404, detail="No tip was shown for this call.")
        return HelpfulResponse(helpful=helpful)

    def mark_not_me(self, auth: AuthContext) -> NotMeResponse:
        row = self.repo.style_row(auth.user_id)
        if row is None or not row.sample_count:
            raise HTTPException(status_code=404, detail="Nothing to correct yet.")
        self.repo.save_style(
            auth.user_id,
            baseline_wpm=row.baseline_wpm,
            baseline_pitch_range=row.baseline_pitch_range,
            baseline_energy_level=row.baseline_energy_level,
            baseline_pause_tendency=row.baseline_pause_tendency,
            sample_count=row.sample_count,
            confidence_level="low",
            disputed_at_sample_count=row.sample_count,
            recent_samples=list(row.recent_samples or []),
        )
        return NotMeResponse(recorded=True)

    def _authorized_session(self, auth: AuthContext, session_id: UUID):
        session = self.repo.session(session_id)
        if session is None:
            raise HTTPException(status_code=404, detail="Call not found.")
        profile = self.repo.profile(session.user_id)
        if profile is None:
            raise HTTPException(status_code=404, detail="Rep not found.")
        if auth.user_id == session.user_id:
            return session, profile
        if (
            (auth.is_admin or auth.is_owner)
            and auth.org_id
            and profile.organization_id == auth.org_id
        ):
            return session, profile
        raise HTTPException(status_code=403, detail="You cannot open this call.")

    def _record(self, session, profile) -> dict:
        turns = _turns(self.repo.transcripts(session.id))
        duration = float(session.duration_seconds or 0)
        if duration <= 0 and turns:
            last = turns[-1].get("timestamp_seconds")
            duration = float(last or 0)
        facts = facts_from_turns(turns, duration)
        style_row = self.repo.style_row(session.user_id)
        samples = list(style_row.recent_samples or []) if style_row else []
        known = {item.get("session_id") for item in samples}
        sample_count = style_row.sample_count if style_row else 0
        disputed = style_row.disputed_at_sample_count if style_row else None
        entry = _sample_entry(session.id, facts)
        if str(session.id) not in known:
            sample_count += 1
        samples = [item for item in samples if item.get("session_id") != str(session.id)]
        samples.append(entry)
        samples = samples[-15:]
        window = build_style([_facts_from_sample(item) for item in samples], disputed_at=disputed)
        snapshot = StyleSnapshot(
            baseline_wpm=window.baseline_wpm,
            baseline_pitch_range=window.baseline_pitch_range,
            baseline_energy_level=window.baseline_energy_level,
            baseline_pause_tendency=window.baseline_pause_tendency,
            sample_count=sample_count,
            confidence_level=confidence_level(sample_count, disputed_at=disputed),
        )
        saved = self.repo.save_style(
            session.user_id,
            baseline_wpm=snapshot.baseline_wpm,
            baseline_pitch_range=snapshot.baseline_pitch_range,
            baseline_energy_level=snapshot.baseline_energy_level,
            baseline_pause_tendency=snapshot.baseline_pause_tendency,
            sample_count=sample_count,
            confidence_level=snapshot.confidence_level,
            disputed_at_sample_count=disputed,
            recent_samples=samples,
        )
        flags = skill_flags(facts)
        self.repo.replace_skill_events(
            session.user_id,
            profile.organization_id,
            session.id,
            [
                {
                    "event_type": flag.event_type,
                    "severity_or_value": flag.severity_or_value,
                    "timestamp_in_call": duration or None,
                    "deal_id": session.lead_id,
                }
                for flag in flags
            ],
        )
        choice = select_message(
            flags,
            snapshot,
            personalization_enabled=bool(settings.DELIVERY_COACHING_PERSONALIZATION_ENABLED),
        )
        prior = self.repo.prior_open_message(session.user_id, session.id)
        if prior is not None and prior.event_type:
            still_there = any(flag.event_type == prior.event_type for flag in flags)
            self.repo.set_followup(prior, improved=not still_there)
        message = None
        if choice is not None:
            if contains_banned_term(choice.message):
                raise HTTPException(
                    status_code=500, detail="Coaching copy failed a language check."
                )
            message = self.repo.save_message(
                rep_id=session.user_id,
                organization_id=profile.organization_id,
                session_id=session.id,
                template_id=choice.template_id,
                style_tag_used=choice.style_tag_used,
                message_text=choice.message,
                event_type=choice.event_type,
            )
        return {
            "flags": flags,
            "snapshot": snapshot,
            "message": message,
            "disputed_at": saved.disputed_at_sample_count,
            "score": delivery_skill_score(flags),
        }

    def _rep_response(self, recorded: dict) -> RepCoachingResponse:
        message = recorded["message"]
        snapshot: StyleSnapshot = recorded["snapshot"]
        disputed_at = recorded["disputed_at"]
        hiding = (
            disputed_at is not None
            and snapshot.confidence_level == "low"
            and snapshot.sample_count >= disputed_at
        )
        note = None if hiding else pace_sentence(snapshot)
        if note and contains_banned_term(note):
            note = None
        return RepCoachingResponse(
            message=message.message_text if message else None,
            message_id=message.id if message else None,
            helpful=message.rep_marked_helpful if message else None,
            pace_note=note,
            can_say_not_me=note is not None,
            delivery_score=recorded["score"],
        )

    def _manager_response(self, profile, recorded: dict) -> ManagerSessionResponse:
        return _manager_payload(profile, recorded["flags"], recorded["message"], recent_calls=1)

    def _owner_response(self, recorded: dict) -> OwnerSessionResponse:
        flags = recorded["flags"]
        if not flags:
            return OwnerSessionResponse(patterns=[])
        kinds = []
        seen = set()
        for flag in flags:
            if flag.event_type in seen:
                continue
            seen.add(flag.event_type)
            kinds.append(owner_pattern_line(flag.event_type, 1, 1))
        return OwnerSessionResponse(patterns=kinds)

    def _manager_from_history(self, profile) -> ManagerSessionResponse:
        session_ids = self.repo.recent_completed_ids(profile.id, RECENT_CALLS)
        events = self.repo.events_for_sessions(session_ids)
        by_type: dict[str, set] = {}
        for event in events:
            by_type.setdefault(event.event_type, set()).add(event.session_id)
        if not by_type or not session_ids:
            return ManagerSessionResponse(
                rep_name=_display_name(profile), summary=None, tip_shown=None
            )
        event_type, flagged = max(by_type.items(), key=lambda item: len(item[1]))
        latest = self.repo.message_for_session(session_ids[0]) if session_ids else None
        tip = None
        if (
            latest is not None
            and latest.style_tag_used == "universal"
            and latest.event_type == event_type
        ):
            tip = latest.message_text
        name = _display_name(profile)
        summary = manager_skill_line(
            name, event_type, len(flagged), len(session_ids), already_told=tip is not None
        )
        return ManagerSessionResponse(
            rep_name=name,
            summary=summary,
            tip_shown=tip,
            flagged_events=sorted(by_type),
        )

    def _org_patterns(self, organization_id: UUID) -> list[str]:
        session_ids = self.repo.recent_org_session_ids(organization_id, ORG_CALL_WINDOW)
        events = self.repo.events_for_sessions(session_ids)
        by_type: dict[str, set] = {}
        for event in events:
            by_type.setdefault(event.event_type, set()).add(event.session_id)
        total = len(session_ids)
        lines = [
            owner_pattern_line(event_type, len(sessions), total)
            for event_type, sessions in sorted(by_type.items())
        ]
        return [line for line in lines if not contains_banned_term(line)]


def _manager_payload(profile, flags, message, recent_calls: int) -> ManagerSessionResponse:
    name = _display_name(profile)
    if not flags:
        return ManagerSessionResponse(
            rep_name=name, summary=None, tip_shown=None, flagged_events=[]
        )
    event_type = flags[0].event_type
    if message is not None and message.event_type:
        event_type = message.event_type
    tip = None
    if message is not None and message.style_tag_used == "universal":
        tip = message.message_text
    summary = manager_skill_line(
        name,
        event_type,
        1,
        recent_calls,
        already_told=tip is not None,
    )
    return ManagerSessionResponse(
        rep_name=name,
        summary=summary,
        tip_shown=tip,
        flagged_events=[flag.event_type for flag in flags],
    )


def _display_name(profile) -> str:
    full = (profile.full_name or "").strip()
    if full:
        return full.split()[0]
    email = (profile.email or "").split("@")[0]
    return email or "This rep"


def _turns(rows) -> list[dict]:
    if not rows:
        return []
    start = rows[0].timestamp
    turns = []
    for row in rows:
        seconds = None
        if start is not None and row.timestamp is not None:
            seconds = (row.timestamp - start).total_seconds()
        turns.append(
            {
                "speaker": row.speaker,
                "message": row.message,
                "metadata": row.transcript_metadata or {},
                "timestamp_seconds": seconds,
            }
        )
    return turns


def _sample_entry(session_id: UUID, facts: CallDeliveryFacts) -> dict:
    return {
        "session_id": str(session_id),
        "duration_seconds": facts.duration_seconds,
        "word_count": facts.word_count,
        "filler_count": facts.filler_count,
        "interruption_count": facts.interruption_count,
        "trailing_volume": facts.trailing_volume,
        "pitch_range": facts.pitch_range,
        "volume_variance": facts.volume_variance,
        "pause_after_question_seconds": facts.pause_after_question_seconds,
    }


def _facts_from_sample(item: dict) -> CallDeliveryFacts:
    return CallDeliveryFacts(
        duration_seconds=float(item.get("duration_seconds") or 0),
        word_count=int(item.get("word_count") or 0),
        filler_count=int(item.get("filler_count") or 0),
        interruption_count=int(item.get("interruption_count") or 0),
        trailing_volume=item.get("trailing_volume"),
        pitch_range=item.get("pitch_range"),
        volume_variance=item.get("volume_variance"),
        pause_after_question_seconds=item.get("pause_after_question_seconds"),
    )
