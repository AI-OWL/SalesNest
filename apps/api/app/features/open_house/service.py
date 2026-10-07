"""Open House Practice orchestration. Live mode always rechecks the MLS feed."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from urllib.parse import quote
from uuid import UUID

from app.core.config import settings
from app.features.auth.context import AuthContext
from app.features.auth.role_model import is_admin_role, is_owner_role
from app.features.hatch_ai.llm import openai_chat_json
from app.features.provenance.eligibility import verification_is_current
from app.models.open_house import (
    Listing,
    ListingBrief,
    ListingFact,
    OpenHouseScenario,
    RealVisitorNote,
)
from app.models.training_sessions import TrainingSession
from app.prompts.loader import render_prompt

from . import schemas
from .briefing import compose_brief
from .catalog import AGENT_FACT_SOURCES, FACT_GROUPS
from .consent import ConsentRequired, consent_allows_enrollment
from .errors import OpenHouseError
from .facts import freeze_facts, present_fields, questions_to_verify
from .feed import FeedFact, MlsFeed, SettingsMlsFeed
from .notifications import deliver
from .repository import OpenHouseRepository
from .scenarios import build_scenario, paired_archetype, require_archetype
from .scoring import score_transcript, scoring_prompt
from .verification import (
    VerificationResult,
    admin_override_decision,
    apply_status,
    assert_live_allowed,
    decide_from_snapshot,
    due_for_recheck,
    prep_nudge_due,
    resolve_practice_mode,
    to_result,
)
from .voice_prompt import visitor_instructions

logger = logging.getLogger(__name__)

_HISTORICAL_LABEL = "Historical practice. This source is not cleared for a live session."


class OpenHouseService:
    def __init__(self, db, feed: MlsFeed | None = None):
        self.repo = OpenHouseRepository(db)
        self.feed = feed or SettingsMlsFeed()

    async def verify_listing_status(
        self, listing: Listing, *, checkpoint: str
    ) -> VerificationResult:
        """Single status check. Callers pass which checkpoint they are. The feed is always read."""
        logger.info("open house verify listing=%s checkpoint=%s", listing.id, checkpoint)
        snapshot = await self.feed.fetch(listing.mls_id, listing.feed_source)
        decision = decide_from_snapshot(snapshot)
        previous = listing.status
        apply_status(listing, decision, actor_id=None, reason=None)
        if snapshot is not None and decision.status != "unknown":
            self._upsert_feed_facts(listing.id, snapshot.facts)
        self.repo.record_status(
            listing,
            previous=previous,
            eligible=decision.eligible,
            reason=decision.reason,
            actor_id=None,
        )
        if not decision.eligible:
            self._mark_stale_and_notify(listing, previous_status=previous)
        return to_result(decision)

    async def create_listing(
        self, auth: AuthContext, body: schemas.CreateListingBody
    ) -> schemas.VerificationOut:
        self._require_org(auth)
        listing = Listing(
            org_id=auth.org_id,
            created_by=auth.user_id,
            address=body.address.strip(),
            mls_id=(body.mls_id or "").strip() or None,
            feed_source=(body.feed_source or "").strip() or None,
            status="unknown",
            open_house_authorized=False,
            verification_source="mls_feed",
            upcoming_open_house_at=body.upcoming_open_house_at,
        )
        self.repo.add(listing)
        result = await self.verify_listing_status(listing, checkpoint="upload")
        self.repo.commit()
        return self._verification_out(listing, result)

    async def verify(self, auth: AuthContext, listing_id: UUID) -> schemas.VerificationOut:
        listing = self._listing(auth, listing_id)
        result = await self.verify_listing_status(listing, checkpoint="on_demand")
        self.repo.commit()
        return self._verification_out(listing, result)

    def get_listing(self, auth: AuthContext, listing_id: UUID) -> schemas.ListingOut:
        return self._listing_out(self._listing(auth, listing_id))

    def list_listings(self, auth: AuthContext) -> schemas.ListingListOut:
        self._require_org(auth)
        return schemas.ListingListOut(
            listings=[self._listing_out(row) for row in self.repo.list_listings(auth.org_id)]
        )

    def add_fact(
        self, auth: AuthContext, listing_id: UUID, body: schemas.FactBody
    ) -> schemas.ListingOut:
        """Supporting input only. This method does not assign listing status or authorization."""
        listing = self._listing(auth, listing_id)
        if body.source not in AGENT_FACT_SOURCES:
            raise OpenHouseError(
                422, "Uploaded facts are agent notes. They do not verify the listing."
            )
        if body.field_group not in FACT_GROUPS:
            raise OpenHouseError(422, "That fact group is not supported.")
        if body.visibility not in ("internal_only", "brief_visible"):
            raise OpenHouseError(422, "Visibility must be internal_only or brief_visible.")
        existing = self.repo.fact_by_key(listing.id, body.field_key.strip())
        if existing is None:
            existing = ListingFact(
                listing_id=listing.id,
                field_group=body.field_group,
                field_key=body.field_key.strip(),
                field_value=body.field_value.strip(),
                source=body.source,
                uploaded_by=auth.user_id,
                visibility=body.visibility,
                verified_at=None,
            )
            self.repo.add(existing)
        else:
            existing.field_group = body.field_group
            existing.field_value = body.field_value.strip()
            existing.source = body.source
            existing.uploaded_by = auth.user_id
            existing.visibility = body.visibility
            existing.verified_at = None
        self.repo.commit()
        return self._listing_out(listing)

    async def admin_override(
        self, auth: AuthContext, listing_id: UUID, body: schemas.AdminOverrideBody
    ) -> schemas.VerificationOut:
        if not (auth.is_admin or auth.is_owner):
            raise OpenHouseError(403, "Only an admin can override listing status.")
        listing = self._listing(auth, listing_id)
        previous = listing.status
        decision = admin_override_decision(
            actor_id=auth.user_id,
            reason=body.reason,
            status=body.status,
            open_house_authorized=body.open_house_authorized,
        )
        apply_status(listing, decision, actor_id=auth.user_id, reason=body.reason)
        self.repo.record_status(
            listing,
            previous=previous,
            eligible=decision.eligible,
            reason=decision.reason,
            actor_id=auth.user_id,
        )
        if not decision.eligible:
            self._mark_stale_and_notify(listing, previous_status=previous)
        result = to_result(decision)
        self.repo.commit()
        return self._verification_out(listing, result)

    async def get_brief(
        self, auth: AuthContext, listing_id: UUID, *, event_ready: bool
    ) -> schemas.BriefOut:
        listing = self._listing(auth, listing_id)
        if event_ready:
            await self.verify_listing_status(listing, checkpoint="before_event_ready_brief")
        brief = self.repo.latest_brief(listing.id)
        if brief is None:
            brief = await self._write_brief(
                listing,
                fresh=bool(
                    event_ready and listing.status == "active" and listing.open_house_authorized
                ),
            )
        elif event_ready and not (listing.status == "active" and listing.open_house_authorized):
            self.repo.mark_briefs_stale(listing.id)
        self.repo.commit()
        return self._brief_out(listing, brief)

    async def regenerate_brief(self, auth: AuthContext, listing_id: UUID) -> schemas.BriefOut:
        listing = self._listing(auth, listing_id)
        result = await self.verify_listing_status(listing, checkpoint="before_event_ready_brief")
        brief = await self._write_brief(listing, fresh=result.eligible)
        self.repo.commit()
        return self._brief_out(listing, brief)

    async def scenarios(
        self, auth: AuthContext, listing_id: UUID, archetype: str | None
    ) -> schemas.ScenarioListOut:
        listing = self._listing(auth, listing_id)
        if archetype:
            require_archetype(archetype)
        rows = self.repo.scenarios(listing.id, archetype)
        if archetype and not rows:
            draft = build_scenario(
                archetype,
                self.repo.facts(listing.id),
                paired=paired_archetype(archetype, str(listing.id)),
            )
            phrasing = await self._scenario_phrasing(draft)
            if phrasing:
                draft = build_scenario(
                    archetype,
                    self.repo.facts(listing.id),
                    paired=draft.paired_archetype,
                    phrasing=phrasing,
                )
            row = self._save_scenario(listing.id, draft)
            self.repo.commit()
            rows = [row]
        return schemas.ScenarioListOut(scenarios=[self._scenario_out(row) for row in rows])

    async def refresh_brief(self, listing: Listing, *, fresh: bool) -> ListingBrief:
        """New brief version from the current facts. Earlier versions stay as history."""
        return await self._write_brief(listing, fresh=fresh)

    async def start_practice(
        self,
        auth: AuthContext,
        body: schemas.PracticeBody,
        *,
        return_path: str | None = None,
        extra_metadata: dict | None = None,
    ) -> schemas.PracticeOut:
        listing = self._listing(auth, body.listing_id)
        require_archetype(body.archetype)
        if body.mode not in ("live_open_house", "historical_practice"):
            raise OpenHouseError(422, "Mode must be live_open_house or historical_practice.")
        result = await self.verify_listing_status(listing, checkpoint="before_session")
        mode, label = resolve_practice_mode(body.mode, result)
        if mode == "live_open_house":
            assert_live_allowed(result)
        facts = self.repo.facts(listing.id)
        brief = self.repo.latest_brief(listing.id)
        if brief is None or (mode == "live_open_house" and brief.status != "fresh"):
            brief = await self._write_brief(listing, fresh=result.eligible)
        paired = paired_archetype(body.archetype, str(listing.id))
        draft = build_scenario(body.archetype, facts, paired=paired)
        scenario = self._save_scenario(listing.id, draft)
        instructions = visitor_instructions(
            visitor_goal=scenario.visitor_goal,
            surface_concern=scenario.surface_concern,
            hidden_priority=scenario.hidden_priority,
            boundaries=list(scenario.factual_answer_boundaries or []),
            snapshot_facts=list(brief.snapshot_listing_facts or []),
        )
        opening = (scenario.surface_concern or "I'm just starting to look.")[:160]
        session = TrainingSession(
            user_id=auth.user_id,
            session_type="voice",
            status="in_progress",
            listing_id=listing.id,
            brief_version_used=brief.version,
            open_house_scenario_id=scenario.id,
            open_house_mode=mode,
            session_metadata={
                "mode": "open_house",
                "open_house_mode": mode,
                "historical_label": label,
                "visitor_instructions": instructions,
                "prospect_name": "Visitor",
                "opening_line": opening,
                "call_direction": "inbound",
                "listing_id": str(listing.id),
                "scenario_id": str(scenario.id),
                "scenario_title": body.archetype.replace("_", " "),
                "listing_status_at_start": listing.status,
                "eligible_at_start": result.eligible,
                **(extra_metadata or {}),
            },
        )
        self.repo.add(session)
        target = (return_path or "/open-house/{listing_id}/results?session={session_id}").format(
            listing_id=listing.id, session_id=session.id
        )
        return_to = quote(target, safe="")
        self.repo.commit()
        return schemas.PracticeOut(
            session_id=session.id,
            listing_id=listing.id,
            mode=mode,
            mode_label=label,
            archetype=scenario.archetype,
            brief_version_used=brief.version,
            training_path=f"/training/{session.id}?mode=open_house&return_to={return_to}",
        )

    def list_sessions(self, auth: AuthContext, listing_id: UUID) -> schemas.SessionListOut:
        listing = self._listing(auth, listing_id)
        rows = []
        for session in self.repo.sessions_for_listing(listing.id, auth.user_id):
            scenario = (
                self.repo.scenario(session.open_house_scenario_id)
                if session.open_house_scenario_id
                else None
            )
            label = None
            meta = session.session_metadata if isinstance(session.session_metadata, dict) else {}
            if session.open_house_mode == "historical_practice":
                label = meta.get("historical_label") or _HISTORICAL_LABEL
            rows.append(
                schemas.SessionSummaryOut(
                    session_id=session.id,
                    mode=session.open_house_mode,
                    mode_label=label,
                    archetype=scenario.archetype if scenario else "price_vs_size",
                    weakest_dimension=session.open_house_weakest_dimension,
                    started_at=session.started_at,
                    status=session.status,
                )
            )
        return schemas.SessionListOut(sessions=rows)

    async def score_session(self, auth: AuthContext, session_id: UUID) -> schemas.ScoreOut:
        session = self._owned_session(auth, session_id)
        if session.open_house_scenario_id is None:
            raise OpenHouseError(404, "This practice session is not an open house call.")
        scenario = self.repo.scenario(session.open_house_scenario_id)
        if scenario is None:
            raise OpenHouseError(404, "The scenario for this call is missing.")
        turns = [(row.speaker, row.message) for row in self.repo.transcripts(session.id)]
        stored = session.open_house_scores if isinstance(session.open_house_scores, dict) else None
        if stored and session.open_house_weakest_dimension:
            return self._score_out_stored(session, scenario, stored, turns)
        model_scores = await self._model_scores(scenario, turns)
        draft = score_transcript(
            turns,
            archetype=scenario.archetype,
            paired=scenario.paired_archetype,
            hidden_priority=scenario.hidden_priority,
            model_scores=model_scores,
        )
        session.open_house_scores = {
            "scores": draft.scores,
            "evidence": draft.evidence,
            "improvements": draft.improvements,
        }
        session.open_house_weakest_dimension = draft.weakest_dimension
        session.status = "completed"
        session.completed_at = datetime.now(timezone.utc)
        retry = build_scenario(
            scenario.archetype,
            self.repo.facts(session.listing_id),
            paired=scenario.paired_archetype,
            focus_dimension=draft.weakest_dimension,
        )
        retry_row = self._save_scenario(session.listing_id, retry)
        profile = self.repo.profile(auth.user_id)
        deliver(
            profile,
            "practice.weakest_skill_retry_available",
            action_url=f"/open-house/{session.listing_id}/practice?archetype={scenario.archetype}",
        )
        self.repo.commit()
        return self._score_out(session, scenario, draft, retry_row.id, turns)

    def add_visitor_note(
        self, auth: AuthContext, listing_id: UUID, body: schemas.VisitorNoteBody
    ) -> schemas.VisitorNoteOut:
        listing = self._listing(auth, listing_id)
        if body.representation_status not in ("has_agent", "no_agent", "unknown"):
            raise OpenHouseError(422, "Representation status is has_agent, no_agent, or unknown.")
        if body.preferred_contact_method not in ("email", "call", "text", "none"):
            raise OpenHouseError(422, "Contact method is email, call, text, or none.")
        note = RealVisitorNote(
            listing_id=listing.id,
            agent_id=auth.user_id,
            visitor_priorities=body.visitor_priorities,
            liked_features=body.liked_features,
            concerns=body.concerns,
            property_fit_assessment=body.property_fit_assessment,
            questions_to_research=body.questions_to_research,
            representation_status=body.representation_status,
            preferred_contact_method=body.preferred_contact_method,
            consented_to_next_step=body.consented_to_next_step,
            consent_detail=body.consent_detail,
        )
        self.repo.add(note)
        self.repo.commit()
        return self._note_out(note)

    def list_visitor_notes(self, auth: AuthContext, listing_id: UUID) -> schemas.VisitorNoteListOut:
        listing = self._listing(auth, listing_id)
        return schemas.VisitorNoteListOut(
            notes=[self._note_out(row) for row in self.repo.visitor_notes(listing.id)]
        )

    def request_next_step(
        self, auth: AuthContext, listing_id: UUID, note_id: UUID, body: schemas.NextStepBody
    ) -> schemas.NextStepOut:
        """Explicit next step. Refuses CRM or marketing enrollment without logged consent."""
        listing = self._listing(auth, listing_id)
        note = self.repo.visitor_note(note_id)
        if note is None or note.listing_id != listing.id:
            raise OpenHouseError(404, "Visitor note not found.")
        if not consent_allows_enrollment(note.consented_to_next_step, note.consent_detail):
            raise ConsentRequired()
        row = self.repo.add_next_step(note, body.action.strip())
        self.repo.commit()
        return schemas.NextStepOut(
            id=row.id, note_id=note.id, action=row.action, consent_detail=row.consent_detail
        )

    async def recheck_due(self, auth: AuthContext) -> dict[str, int]:
        if not (auth.is_admin or auth.is_owner or auth.is_platform_admin):
            raise OpenHouseError(403, "Only an admin can run the listing recheck.")
        now = datetime.now(timezone.utc)
        interval = timedelta(hours=settings.OPEN_HOUSE_RECHECK_HOURS)
        window = timedelta(minutes=settings.OPEN_HOUSE_PREP_NUDGE_MINUTES)
        checked = 0
        nudged = 0
        for listing in self.repo.upcoming_listings(now):
            if auth.org_id and listing.org_id != auth.org_id and not auth.is_platform_admin:
                continue
            if due_for_recheck(
                last_verified_at=listing.last_verified_at,
                upcoming_open_house_at=listing.upcoming_open_house_at,
                now=now,
                interval=interval,
            ):
                await self.verify_listing_status(listing, checkpoint="scheduled_recheck")
                checked += 1
            if prep_nudge_due(
                upcoming_open_house_at=listing.upcoming_open_house_at,
                prep_notified_at=listing.prep_notified_at,
                now=now,
                window=window,
            ):
                profile = self.repo.profile(listing.created_by) if listing.created_by else None
                attachment = None
                try:
                    from app.features.pulse.nudge import attachment_for_prep

                    attachment = attachment_for_prep(
                        self.repo.db, organization_id=listing.org_id, notes=listing.address or ""
                    )
                except Exception:
                    logger.exception("pulse prep line skipped")
                deliver(
                    profile,
                    "open_house.upcoming_prep",
                    action_url=f"/open-house/{listing.id}/brief",
                    attachment=attachment,
                )
                listing.prep_notified_at = now
                nudged += 1
        self.repo.commit()
        return {"checked": checked, "nudged": nudged}

    def _mark_stale_and_notify(self, listing: Listing, *, previous_status: str | None) -> None:
        changed = self.repo.mark_briefs_stale(listing.id)
        if previous_status != listing.status:
            for profile in self._status_recipients(listing):
                deliver(
                    profile, "listing.status_changed", action_url=f"/open-house/{listing.id}/brief"
                )
        if changed and listing.created_by:
            deliver(
                self.repo.profile(listing.created_by),
                "brief.marked_stale",
                action_url=f"/open-house/{listing.id}/brief",
            )

    def _status_recipients(self, listing: Listing) -> list:
        found = []
        for profile in self.repo.org_profiles(listing.org_id):
            if (
                profile.id == listing.created_by
                or is_admin_role(profile.role)
                or is_owner_role(profile.role)
            ):
                found.append(profile)
        return found

    def _upsert_feed_facts(self, listing_id: UUID, facts: list[FeedFact]) -> None:
        now = datetime.now(timezone.utc)
        for fact in facts:
            existing = self.repo.fact_by_key(listing_id, fact.field_key)
            if existing is not None and existing.source in AGENT_FACT_SOURCES:
                continue
            if existing is None:
                self.repo.add(
                    ListingFact(
                        listing_id=listing_id,
                        field_group=fact.field_group,
                        field_key=fact.field_key,
                        field_value=fact.field_value,
                        source="mls_feed",
                        source_detail="MLS feed",
                        verified_at=now,
                        visibility="brief_visible",
                    )
                )
            else:
                existing.field_group = fact.field_group
                existing.field_value = fact.field_value
                existing.source = "mls_feed"
                existing.source_detail = "MLS feed"
                existing.verified_at = now

    async def _write_brief(self, listing: Listing, *, fresh: bool) -> ListingBrief:
        rows = self.repo.facts(listing.id)
        draft = await compose_brief(rows, llm=self._brief_llm if settings.OPENAI_API_KEY else None)
        previous = self.repo.latest_brief(listing.id)
        version = (previous.version + 1) if previous else 1
        self.repo.mark_briefs_stale(listing.id)
        brief = ListingBrief(
            listing_id=listing.id,
            version=version,
            status="fresh" if fresh else "stale",
            snapshot_listing_facts=freeze_facts(rows),
            property_overview_text=draft.property_overview,
            area_overview_text=draft.area_overview,
            buyer_needs_text=draft.buyer_needs,
            questions_to_verify=draft.questions_to_verify or questions_to_verify(rows),
        )
        self.repo.add(brief)
        return brief

    async def _brief_llm(self, facts: list[dict], missing: list[str], problems: list[str]) -> dict:
        system = render_prompt("open_house/brief.j2")
        user = (
            f"Facts:\n{facts}\nMissing fields to list, without inventing values:\n{missing}\n"
            f"Prior problems to correct:\n{problems}"
        )
        return await openai_chat_json(system, user, temperature=0.1)

    async def _scenario_phrasing(self, draft) -> dict[str, str] | None:
        if not settings.OPENAI_API_KEY:
            return None
        system = render_prompt("open_house/scenario.j2")
        user = (
            f"Archetype: {draft.archetype}\n"
            f"Boundaries:\n{draft.factual_answer_boundaries}\n"
            f"Starting goal: {draft.visitor_goal}\n"
            f"Starting concern: {draft.surface_concern}"
        )
        try:
            payload = await openai_chat_json(system, user, temperature=0.4)
        except Exception:
            logger.exception("open house scenario phrasing failed")
            return None
        if not isinstance(payload, dict):
            return None
        return {
            "visitor_goal": str(payload.get("visitor_goal") or ""),
            "surface_concern": str(payload.get("surface_concern") or ""),
        }

    async def _model_scores(
        self, scenario: OpenHouseScenario, turns: list[tuple[str, str]]
    ) -> dict[str, int] | None:
        if not settings.OPENAI_API_KEY:
            return None
        system = scoring_prompt(scenario.archetype, scenario.paired_archetype)
        transcript = "\n".join(f"{speaker}: {text}" for speaker, text in turns)
        user = (
            f"Archetype: {scenario.archetype}\n"
            f"Hidden priority: {scenario.hidden_priority}\n"
            f"Acceptable next steps: {list(scenario.acceptable_next_steps or [])}\n"
            f"Transcript:\n{transcript}"
        )
        try:
            payload = await openai_chat_json(system, user, temperature=0.1)
        except Exception:
            logger.exception("open house scoring model failed")
            return None
        raw = payload.get("scores") if isinstance(payload, dict) else None
        if not isinstance(raw, dict):
            return None
        parsed: dict[str, int] = {}
        for key, value in raw.items():
            try:
                parsed[str(key)] = int(value)
            except (TypeError, ValueError):
                continue
        return parsed

    def _save_scenario(self, listing_id: UUID, draft) -> OpenHouseScenario:
        row = OpenHouseScenario(
            listing_id=listing_id,
            archetype=draft.archetype,
            paired_archetype=draft.paired_archetype,
            focus_dimension=draft.focus_dimension,
            visitor_goal=draft.visitor_goal,
            surface_concern=draft.surface_concern,
            hidden_priority=draft.hidden_priority,
            factual_answer_boundaries=draft.factual_answer_boundaries,
            acceptable_next_steps=draft.acceptable_next_steps,
        )
        self.repo.add(row)
        return row

    def _listing(self, auth: AuthContext, listing_id: UUID) -> Listing:
        self._require_org(auth)
        listing = self.repo.listing(listing_id, auth.org_id)
        if listing is None:
            raise OpenHouseError(404, "Listing not found.")
        return listing

    def _owned_session(self, auth: AuthContext, session_id: UUID) -> TrainingSession:
        session = self.repo.session(session_id)
        if session is None or session.user_id != auth.user_id:
            raise OpenHouseError(404, "Practice session not found.")
        return session

    def _require_org(self, auth: AuthContext) -> None:
        if auth.org_id is None:
            raise OpenHouseError(409, "Join a brokerage before opening a listing.")

    def _listing_out(self, listing: Listing) -> schemas.ListingOut:
        now = datetime.now(timezone.utc)
        current = verification_is_current(
            listing.last_verified_at,
            now,
            timedelta(hours=settings.OPEN_HOUSE_RECHECK_HOURS),
        )
        eligible = listing.status == "active" and bool(listing.open_house_authorized)
        action = None
        if listing.status == "unknown":
            action = "Ask an agent or admin to verify this listing in the MLS directly."
        elif not eligible:
            action = "Live practice is blocked until a feed confirms this source. Historical practice is available."
        return schemas.ListingOut(
            id=listing.id,
            address=listing.address,
            mls_id=listing.mls_id,
            feed_source=listing.feed_source,
            status=listing.status,
            open_house_authorized=bool(listing.open_house_authorized),
            last_verified_at=listing.last_verified_at,
            verification_source=listing.verification_source,
            verification_current=current,
            eligible_on_last_check=eligible and current,
            action_required=action,
            upcoming_open_house_at=listing.upcoming_open_house_at,
            fields=[
                schemas.FieldOut(
                    field_group=field.field_group,
                    field_key=field.field_key,
                    label=field.label,
                    value=field.value,
                    source=field.source,
                    verified_at=field.verified_at,
                    visibility=field.visibility,
                    source_detail=field.source_detail,
                )
                for field in present_fields(self.repo.facts(listing.id))
            ],
        )

    def _verification_out(
        self, listing: Listing, result: VerificationResult
    ) -> schemas.VerificationOut:
        return schemas.VerificationOut(
            eligible=result.eligible,
            reason=result.reason,
            action_required=result.action_required,
            status=result.status,
            open_house_authorized=result.open_house_authorized,
            verified_at=result.verified_at,
            listing=self._listing_out(listing),
        )

    def _brief_out(self, listing: Listing, brief: ListingBrief) -> schemas.BriefOut:
        return schemas.BriefOut(
            id=brief.id,
            listing_id=listing.id,
            version=brief.version,
            status=brief.status,
            generated_at=brief.generated_at,
            property_overview=brief.property_overview_text,
            area_overview=brief.area_overview_text,
            buyer_needs=brief.buyer_needs_text,
            questions_to_verify=list(brief.questions_to_verify or []),
            fields=self._listing_out(listing).fields,
            listing=self._listing_out(listing),
        )

    def _scenario_out(self, row: OpenHouseScenario) -> schemas.ScenarioOut:
        return schemas.ScenarioOut(
            id=row.id,
            listing_id=row.listing_id,
            archetype=row.archetype,
            paired_archetype=row.paired_archetype,
            focus_dimension=row.focus_dimension,
            visitor_goal=row.visitor_goal,
            surface_concern=row.surface_concern,
            factual_answer_boundaries=list(row.factual_answer_boundaries or []),
            acceptable_next_steps=list(row.acceptable_next_steps or []),
            generated_at=row.generated_at,
        )

    def _note_out(self, note: RealVisitorNote) -> schemas.VisitorNoteOut:
        return schemas.VisitorNoteOut(
            id=note.id,
            listing_id=note.listing_id,
            agent_id=note.agent_id,
            visitor_priorities=note.visitor_priorities,
            liked_features=note.liked_features,
            concerns=note.concerns,
            property_fit_assessment=note.property_fit_assessment,
            questions_to_research=note.questions_to_research,
            representation_status=note.representation_status,
            preferred_contact_method=note.preferred_contact_method,
            consented_to_next_step=note.consented_to_next_step,
            consent_detail=note.consent_detail,
            created_at=note.created_at,
        )

    def _score_out_stored(self, session, scenario, stored: dict, turns) -> schemas.ScoreOut:
        scores = stored.get("scores") if isinstance(stored.get("scores"), dict) else {}
        evidence = stored.get("evidence") if isinstance(stored.get("evidence"), dict) else {}
        improvements = (
            stored.get("improvements") if isinstance(stored.get("improvements"), dict) else {}
        )
        draft_scores = []
        for dimension, value in scores.items():
            draft_scores.append(
                schemas.DimensionScoreOut(
                    dimension=str(dimension),
                    score=int(value),
                    evidence=str(evidence.get(dimension) or ""),
                    improvement=str(improvements.get(dimension) or ""),
                )
            )
        meta = session.session_metadata if isinstance(session.session_metadata, dict) else {}
        label = (
            meta.get("historical_label")
            if session.open_house_mode == "historical_practice"
            else None
        )
        return schemas.ScoreOut(
            session_id=session.id,
            mode=session.open_house_mode,
            mode_label=label,
            archetype=scenario.archetype,
            scores=draft_scores,
            weakest_dimension=session.open_house_weakest_dimension,
            retry_scenario_id=scenario.id,
            transcript=[{"speaker": speaker, "text": text} for speaker, text in turns],
        )

    def _score_out(self, session, scenario, draft, retry_id: UUID, turns) -> schemas.ScoreOut:
        meta = session.session_metadata if isinstance(session.session_metadata, dict) else {}
        label = (
            meta.get("historical_label")
            if session.open_house_mode == "historical_practice"
            else None
        )
        return schemas.ScoreOut(
            session_id=session.id,
            mode=session.open_house_mode,
            mode_label=label,
            archetype=scenario.archetype,
            scores=[
                schemas.DimensionScoreOut(
                    dimension=dimension,
                    score=draft.scores[dimension],
                    evidence=draft.evidence.get(dimension) or "",
                    improvement=draft.improvements[dimension],
                )
                for dimension in draft.scores
            ],
            weakest_dimension=draft.weakest_dimension,
            retry_scenario_id=retry_id,
            transcript=[{"speaker": speaker, "text": text} for speaker, text in turns],
        )
