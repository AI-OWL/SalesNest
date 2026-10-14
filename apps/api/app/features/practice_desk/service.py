"""Practice Desk orchestration. Listing status, briefs, scenarios, and scores stay in OpenHouseService."""

from __future__ import annotations

import logging
import random
from datetime import datetime, timezone
from typing import Any, Optional
from urllib.parse import urlparse
from uuid import UUID

from sqlalchemy.orm.attributes import flag_modified

from app.features.auth.context import AuthContext
from app.features.open_house.catalog import ARCHETYPE_LIBRARY, ARCHETYPES, DECLINE_ARCHETYPES
from app.features.open_house.errors import OpenHouseError
from app.features.open_house.facts import present_fields
from app.features.open_house.notifications import deliver
from app.features.open_house.scenarios import require_archetype
from app.features.open_house.schemas import FieldOut, PracticeBody, PracticeOut
from app.features.open_house.service import OpenHouseService
from app.models.practice_desk import (
    PracticeDeskAssignment,
    PracticeDeskAssignmentCompletion,
    PracticeDeskFile,
    PracticeDeskFolder,
    PracticeDeskSession,
    PracticeDeskShare,
    RepGroup,
)

from . import schemas
from .catalog import STATUS_CHANGED_DURING_SESSION, SURPRISE_ARCHETYPE, status_pill, verify_message
from .errors import PracticeDeskError
from .ingestion import SessionInput
from .nudge import compute_nudge
from .repository import PracticeDeskRepository
from .sync import listing_eligible, reconcile, sync_listing_sessions

logger = logging.getLogger(__name__)

_GROUP_LABELS = {
    "identity": "Identity",
    "property": "Property",
    "area": "Area",
    "agent_notes": "Agent notes",
}
_HISTORICAL_NOTE = "This listing is no longer Active — practicing in Historical mode."


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _name(profile: Any) -> str:
    if profile is None:
        return "Teammate"
    return (
        getattr(profile, "full_name", None) or getattr(profile, "email", None) or "Teammate"
    ).strip()


def desk_href(listing_id: Optional[UUID]) -> str:
    """Practice Desk has no page of its own; desk work happens on the listing's Open House practice."""
    return f"/open-house/{listing_id}/practice" if listing_id else "/open-house"


def overall_score(scores: dict) -> Optional[int]:
    values = []
    for value in (scores or {}).values():
        try:
            values.append(int(value))
        except (TypeError, ValueError):
            continue
    if not values:
        return None
    return round(sum(values) / len(values))


def stale_notifier(repo: Any, listing: Any):
    """Tell other desk owners on this listing. The listing creator is already told by Open House."""

    def notify(session) -> None:
        if (
            session.owner_id == getattr(listing, "created_by", None)
            or session.archived_at is not None
        ):
            return
        deliver(
            repo.profile(session.owner_id),
            "listing.status_changed",
            action_url=desk_href(session.linked_domain_entity_id),
            action_label="Practice desk",
        )

    return notify


def provisional_title(body: schemas.SessionInputBody, file_name: Optional[str]) -> str:
    if body.input_type == "url":
        try:
            host = (urlparse(body.raw_input.strip()).hostname or "").removeprefix("www.")
        except ValueError:
            host = ""
        return f"Link · {host}" if host else "New session"
    if body.input_type == "file_ref":
        return (file_name or "Uploaded file")[:60]
    first = next((line.strip() for line in body.raw_input.splitlines() if line.strip()), "")
    return first[:60] or "New session"


class PracticeDeskService:
    def __init__(self, db, *, open_house: Any = None, repo: Any = None):
        self.repo = repo or PracticeDeskRepository(db)
        self.open_house = open_house or OpenHouseService(db)

    # Create and add input -------------------------------------------------------

    def create_session(
        self, auth: AuthContext, body: schemas.SessionInputBody
    ) -> schemas.SessionOut:
        self._require_org(auth)
        file_name = self._check_file(auth, body)
        session = PracticeDeskSession(
            owner_id=auth.user_id,
            org_id=auth.org_id,
            title=provisional_title(body, file_name),
            title_source="auto",
            domain_type="real_estate_listing",
            status="draft",
            ingest_state={"running": True, "steps": [], "error": None},
        )
        self.repo.add(session)
        self._record_input(session, body, file_name)
        self.repo.commit()
        return self._session_out(session, None, auth)

    def add_input(
        self, auth: AuthContext, session_id: UUID, body: schemas.SessionInputBody
    ) -> schemas.SessionOut:
        session = self._owned(auth, session_id)
        if session.archived_at is not None:
            raise PracticeDeskError(409, "Restore this session before adding to it.")
        if (session.ingest_state or {}).get("running"):
            raise PracticeDeskError(409, "Still reading the last input. Try again in a moment.")
        file_name = self._check_file(auth, body)
        self._record_input(session, body, file_name)
        session.ingest_state = {**(session.ingest_state or {}), "running": True, "error": None}
        session.updated_at = _now()
        self.repo.commit()
        return self._session_out(session, self._listing_for(session), auth)

    @staticmethod
    def ingestion_payload(body: schemas.SessionInputBody) -> SessionInput:
        return SessionInput(
            input_type=body.input_type,
            raw_input=body.raw_input.strip(),
            attached_file_id=body.attached_file_id,
            hinted_field_group=body.hinted_field_group,
        )

    def upload_file(
        self, auth: AuthContext, file_name: str, text: str, content_type: str
    ) -> schemas.FileOut:
        self._require_org(auth)
        if not text.strip():
            raise PracticeDeskError(
                422, "Could not read that file. Use a PDF, Word document, or text file."
            )
        row = PracticeDeskFile(
            owner_id=auth.user_id,
            org_id=auth.org_id,
            file_name=file_name[:200],
            content_type=content_type[:120] if content_type else None,
            text_content=text[:60_000],
        )
        self.repo.add(row)
        self.repo.commit()
        return schemas.FileOut(id=row.id, file_name=row.file_name, chars=len(row.text_content))

    # Library -----------------------------------------------------------------

    def library(
        self, auth: AuthContext, *, folder_id: Optional[UUID], search: Optional[str], archived: bool
    ) -> schemas.LibraryOut:
        self._require_org(auth)
        owned = self.repo.owned_sessions(
            auth.user_id, folder_id=folder_id, search=search, archived=archived
        )
        shared = [] if archived or folder_id else self.repo.shared_with(auth.user_id, auth.org_id)
        changed = False
        out_owned, out_shared = [], []
        for bucket, target in ((owned, out_owned), (shared, out_shared)):
            for session in bucket:
                listing = self._listing_for(session)
                changed = reconcile(session, listing) or changed
                target.append(self._session_out(session, listing, auth))
        if changed:
            self.repo.commit()
        return schemas.LibraryOut(
            sessions=out_owned,
            shared=out_shared,
            folders=[
                schemas.FolderOut(id=row.id, name=row.name, created_at=row.created_at)
                for row in self.repo.folders(auth.user_id)
            ],
        )

    def detail(self, auth: AuthContext, session_id: UUID) -> schemas.SessionDetailOut:
        session = self._viewable(auth, session_id)
        listing = self._listing_for(session)
        if reconcile(session, listing):
            self.repo.commit()
        messages = self.repo.messages(session.id)
        nudge = self._nudge(listing, messages)
        return schemas.SessionDetailOut(
            session=self._session_out(session, listing, auth),
            listing=self._listing_summary(listing) if listing else None,
            ingest=self._ingest(session),
            nudge=nudge,
            messages=[
                schemas.MessageOut(
                    id=row.id,
                    role=row.role,
                    stage=row.stage,
                    content=row.content or {},
                    created_at=row.created_at,
                )
                for row in messages
            ],
            permissions=schemas.PermissionsOut(
                can_edit=session.owner_id == auth.user_id,
                can_assign=self._is_manager(auth) and session.org_id == auth.org_id,
                can_override=bool(auth.is_admin or auth.is_owner),
            ),
            verify_message=(
                verify_message(listing.status, listing_eligible(listing), self._reason(listing))
                if listing
                else None
            ),
        )

    def patch(
        self, auth: AuthContext, session_id: UUID, body: schemas.PatchSessionBody
    ) -> schemas.SessionOut:
        session = self._owned(auth, session_id)
        fields = body.model_fields_set
        if "title" in fields:
            title = (body.title or "").strip()
            if not title:
                raise PracticeDeskError(422, "A session needs a title.")
            session.title = title[:120]
            session.title_source = "user"
        if "folder_id" in fields:
            if body.folder_id is None:
                session.folder_id = None
            else:
                folder = self.repo.folder(body.folder_id)
                if folder is None or folder.owner_id != auth.user_id:
                    raise PracticeDeskError(404, "Folder not found.")
                session.folder_id = folder.id
        session.updated_at = _now()
        self.repo.commit()
        return self._session_out(session, self._listing_for(session), auth)

    def archive(self, auth: AuthContext, session_id: UUID) -> schemas.SessionOut:
        """Hide the chat. Scored training_sessions, listings, and assignment completions are untouched."""
        session = self._owned(auth, session_id)
        if session.archived_at is None:
            session.archived_at = _now()
        self.repo.commit()
        return self._session_out(session, self._listing_for(session), auth)

    def restore(self, auth: AuthContext, session_id: UUID) -> schemas.SessionOut:
        session = self._session(session_id)
        is_owner = session.owner_id == auth.user_id
        is_org_manager = self._is_manager(auth) and session.org_id == auth.org_id
        if not (is_owner or is_org_manager):
            raise PracticeDeskError(404, "Session not found.")
        session.archived_at = None
        session.updated_at = _now()
        self.repo.commit()
        return self._session_out(session, self._listing_for(session), auth)

    # Folders -----------------------------------------------------------------

    def create_folder(self, auth: AuthContext, body: schemas.FolderBody) -> schemas.FolderOut:
        self._require_org(auth)
        name = body.name.strip()
        if not name:
            raise PracticeDeskError(422, "A folder needs a name.")
        row = PracticeDeskFolder(owner_id=auth.user_id, org_id=auth.org_id, name=name[:48])
        self.repo.add(row)
        self.repo.commit()
        return schemas.FolderOut(id=row.id, name=row.name, created_at=row.created_at)

    def rename_folder(
        self, auth: AuthContext, folder_id: UUID, body: schemas.FolderBody
    ) -> schemas.FolderOut:
        row = self._folder(auth, folder_id)
        name = body.name.strip()
        if not name:
            raise PracticeDeskError(422, "A folder needs a name.")
        row.name = name[:48]
        self.repo.commit()
        return schemas.FolderOut(id=row.id, name=row.name, created_at=row.created_at)

    def delete_folder(self, auth: AuthContext, folder_id: UUID) -> None:
        """Sessions inside move back to Recents. Nothing is archived or deleted with the folder."""
        row = self._folder(auth, folder_id)
        self.repo.delete_folder(row)
        self.repo.commit()

    # Share, fork, assign -----------------------------------------------------

    def share(
        self, auth: AuthContext, session_id: UUID, body: schemas.ShareBody
    ) -> schemas.ShareOut:
        if body.mode == "assign":
            if len(body.target_ids) != 1:
                raise PracticeDeskError(422, "Pick one group to assign.")
            assignment = self.assign(
                auth,
                session_id,
                schemas.AssignBody(group_id=body.target_ids[0], due_at=body.due_at),
            )
            return schemas.ShareOut(mode="assign", assignment_id=assignment.id)
        session = self._viewable(auth, session_id)
        if not (session.owner_id == auth.user_id or self._is_manager(auth)):
            raise PracticeDeskError(403, "Only the owner can share this session.")
        targets: list[Optional[UUID]] = list(dict.fromkeys(body.target_ids)) or [None]
        people = self.repo.profiles([target for target in targets if target is not None])
        for target in targets:
            if target is None:
                continue
            profile = people.get(target)
            if profile is None or profile.organization_id != session.org_id:
                raise PracticeDeskError(
                    422, "You can only share with teammates in your dealership."
                )
        for target in targets:
            if target == session.owner_id or self.repo.share_exists(session.id, target):
                continue
            self.repo.add(
                PracticeDeskShare(
                    session_id=session.id,
                    org_id=session.org_id,
                    shared_by=auth.user_id,
                    shared_with=target,
                )
            )
        self.repo.commit()
        return schemas.ShareOut(
            mode="teammate",
            link=f"/practice-desk/{session.id}",
            shared_with=[target for target in targets if target is not None],
        )

    def fork(self, auth: AuthContext, session_id: UUID) -> schemas.SessionOut:
        """Teammate's own chat on the same listing. Verified data stays shared, history stays separate."""
        source = self._viewable(auth, session_id)
        if source.owner_id == auth.user_id:
            return self._session_out(source, self._listing_for(source), auth)
        mine = self._rep_session(auth.user_id, source)
        self.repo.commit()
        return self._session_out(mine, self._listing_for(mine), auth)

    def assign(
        self, auth: AuthContext, session_id: UUID, body: schemas.AssignBody
    ) -> schemas.AssignmentOut:
        self._require_manager(auth)
        session = self._session(session_id)
        if session.org_id != auth.org_id:
            raise PracticeDeskError(404, "Session not found.")
        if session.linked_domain_entity_id is None:
            raise PracticeDeskError(
                409, "Wait until the facts are read before assigning this session."
            )
        group = self.repo.group(body.group_id)
        if group is None or group.org_id != auth.org_id:
            raise PracticeDeskError(404, "Group not found.")
        members = self.repo.group_member_ids(group.id)
        if not members:
            raise PracticeDeskError(422, "That group has no reps yet.")
        assignment = PracticeDeskAssignment(
            session_id=session.id,
            org_id=session.org_id,
            listing_id=session.linked_domain_entity_id,
            assigned_by=auth.user_id,
            assigned_to_group_id=group.id,
            due_at=body.due_at,
        )
        self.repo.add(assignment)
        people = self.repo.profiles(members)
        due = f", due {body.due_at.strftime('%b %d')}" if body.due_at else ""
        for rep_id in members:
            rep_session = (
                session if rep_id == session.owner_id else self._rep_session(rep_id, session)
            )
            self.repo.add(
                PracticeDeskAssignmentCompletion(
                    assignment_id=assignment.id,
                    rep_id=rep_id,
                    rep_session_id=rep_session.id,
                    status="not_started",
                )
            )
            deliver(
                people.get(rep_id),
                "assignment.created",
                action_url=desk_href(assignment.listing_id),
                action_label="Practice desk",
                body=f"{_name(auth.profile)} assigned “{session.title}”{due}.",
            )
        self.repo.commit()
        return self._assignment_out(assignment)

    # Stage panels ------------------------------------------------------------

    def facts(self, auth: AuthContext, session_id: UUID) -> schemas.FactsOut:
        session = self._viewable(auth, session_id)
        listing = self._listing_for(session)
        rows = self.repo.facts(listing.id) if listing else []
        groups: dict[str, list[FieldOut]] = {key: [] for key in _GROUP_LABELS}
        notes: list[schemas.SupportingNoteOut] = []
        for field in present_fields(rows):
            if field.visibility == "internal_only":
                notes.append(
                    schemas.SupportingNoteOut(
                        field_key=field.field_key,
                        value=field.value,
                        source_detail=field.source_detail,
                    )
                )
                continue
            groups.setdefault(field.field_group, []).append(
                FieldOut(
                    field_group=field.field_group,
                    field_key=field.field_key,
                    label=field.label,
                    value=field.value,
                    source=field.source,
                    verified_at=field.verified_at,
                    visibility=field.visibility,
                    source_detail=field.source_detail,
                )
            )
        return schemas.FactsOut(
            session_id=session.id,
            listing_id=listing.id if listing else None,
            groups=[
                schemas.FactGroupOut(
                    field_group=key, label=_GROUP_LABELS.get(key, key.title()), fields=fields
                )
                for key, fields in groups.items()
            ],
            supporting_notes=notes,
            ingest=self._ingest(session),
            nudge=self._nudge(listing, self.repo.messages(session.id)),
        )

    async def verify(self, auth: AuthContext, session_id: UUID) -> schemas.DeskVerifyOut:
        session = self._viewable(auth, session_id)
        listing = self._require_listing(session)
        result = await self.open_house.verify_listing_status(listing, checkpoint="on_demand")
        self._sync(listing)
        message = verify_message(listing.status, result.eligible, result.reason)
        self.repo.add_message(
            session.id,
            "system_stage_result",
            "verify",
            {
                "status": listing.status,
                "eligible": result.eligible,
                "reason": result.reason,
                "message": message,
            },
        )
        self.repo.commit()
        return schemas.DeskVerifyOut(
            listing=self._listing_summary(listing),
            eligible=result.eligible,
            reason=result.reason,
            message=message,
            session_status=session.status,
            status_pill=status_pill(session.status, listing.status),
        )

    def acknowledge_stale(self, auth: AuthContext, session_id: UUID) -> schemas.SessionOut:
        session = self._owned(auth, session_id)
        if session.status == "stale":
            session.status = "historical"
            self.repo.commit()
        return self._session_out(session, self._listing_for(session), auth)

    async def brief(
        self, auth: AuthContext, session_id: UUID, *, regenerate: bool = False
    ) -> schemas.DeskBriefOut:
        session = self._viewable(auth, session_id)
        listing = self._require_listing(session)
        try:
            if regenerate:
                brief = await self.open_house.regenerate_brief(auth, listing.id)
            else:
                brief = await self.open_house.get_brief(auth, listing.id, event_ready=True)
        except OpenHouseError as exc:
            raise PracticeDeskError(exc.status_code, exc.detail) from exc
        self._sync(listing)
        self.repo.commit()
        versions = [
            schemas.BriefVersionOut(
                version=row.version, status=row.status, generated_at=row.generated_at
            )
            for row in self.open_house.repo.briefs(listing.id)
        ]
        return schemas.DeskBriefOut(brief=brief, versions=versions)

    async def scenarios(self, auth: AuthContext, session_id: UUID) -> schemas.DeskScenariosOut:
        session = self._viewable(auth, session_id)
        listing = self._require_listing(session)
        existing = await self.open_house.scenarios(auth, listing.id, None)
        live = listing_eligible(listing)
        return schemas.DeskScenariosOut(
            archetypes=[
                schemas.ArchetypeOut(
                    archetype=key,
                    label=key.replace("_", " ").capitalize(),
                    surface_concern=str(ARCHETYPE_LIBRARY[key]["surface_concern"]),
                    respects_decline=key in DECLINE_ARCHETYPES,
                )
                for key in ARCHETYPES
            ],
            scenarios=existing.scenarios[:20],
            live_allowed=live,
            mode_message=(
                None
                if live
                else (
                    _HISTORICAL_NOTE
                    if session.status == "stale"
                    else verify_message(listing.status, False, self._reason(listing))
                )
            ),
        )

    async def voice_session(
        self, auth: AuthContext, session_id: UUID, body: schemas.VoiceSessionBody
    ) -> PracticeOut:
        session = self._viewable(auth, session_id)
        if session.owner_id != auth.user_id:
            raise PracticeDeskError(403, "Save this session to your desk before practicing it.")
        listing = self._require_listing(session)
        archetype = (
            random.choice(ARCHETYPES) if body.archetype == SURPRISE_ARCHETYPE else body.archetype
        )
        try:
            require_archetype(archetype)
            practice = await self.open_house.start_practice(
                auth,
                PracticeBody(listing_id=listing.id, archetype=archetype, mode=body.mode),
                return_path=f"/practice-desk/{session.id}?tab=history&scored={{session_id}}",
                extra_metadata={"desk_session_id": str(session.id)},
            )
        except OpenHouseError as exc:
            raise PracticeDeskError(exc.status_code, exc.detail) from exc
        self._sync(listing)
        for completion, _assignment in self.repo.open_completions(auth.user_id, listing.id, None):
            if completion.status == "not_started":
                completion.status = "in_progress"
        self.repo.add_message(
            session.id,
            "system_stage_result",
            "practice",
            {
                "training_session_id": str(practice.session_id),
                "archetype": archetype,
                "mode": practice.mode,
            },
        )
        session.updated_at = _now()
        self.repo.commit()
        return practice

    async def score(
        self, auth: AuthContext, session_id: UUID, training_id: UUID
    ) -> schemas.DeskScoreOut:
        """Score once. A status change during the call is flagged after, never mid-call."""
        session = self._owned(auth, session_id)
        listing = self._require_listing(session)
        training = self.repo.training_session(training_id)
        if (
            training is None
            or training.user_id != auth.user_id
            or training.listing_id != listing.id
        ):
            raise PracticeDeskError(404, "Practice call not found for this session.")
        try:
            report = await self.open_house.score_session(auth, training_id)
        except OpenHouseError as exc:
            raise PracticeDeskError(exc.status_code, exc.detail) from exc
        meta = (
            dict(training.session_metadata) if isinstance(training.session_metadata, dict) else {}
        )
        if not meta.get("status_checked_after"):
            result = await self.open_house.verify_listing_status(
                listing, checkpoint="after_session"
            )
            changed = False
            if "listing_status_at_start" in meta:
                changed = meta.get("listing_status_at_start") != listing.status or bool(
                    meta.get("eligible_at_start")
                ) != bool(result.eligible)
            meta.update(
                {
                    "status_checked_after": True,
                    "status_changed_during_session": changed,
                    "listing_status_after": listing.status,
                }
            )
            training.session_metadata = meta
            flag_modified(training, "session_metadata")
            self._sync(listing)
        changed = bool(meta.get("status_changed_during_session"))
        overall = overall_score({row.dimension: row.score for row in report.scores}) or 0
        self._complete_assignments(auth, listing.id, _aware(training.started_at), overall)
        self.repo.add_message(
            session.id,
            "system_stage_result",
            "history",
            {
                "training_session_id": str(training_id),
                "overall_score": overall,
                "status_changed": changed,
            },
        )
        session.updated_at = _now()
        self.repo.commit()
        return schemas.DeskScoreOut(
            report=report,
            overall_score=overall,
            status_changed_during_session=changed,
            status_note=STATUS_CHANGED_DURING_SESSION if changed else None,
        )

    def history(self, auth: AuthContext, session_id: UUID) -> schemas.HistoryOut:
        session = self._viewable(auth, session_id)
        listing = self._listing_for(session)
        if listing is None:
            return schemas.HistoryOut(items=[])
        items = []
        for row in self.repo.training_sessions(listing.id, auth.user_id):
            meta = row.session_metadata if isinstance(row.session_metadata, dict) else {}
            stored = row.open_house_scores if isinstance(row.open_house_scores, dict) else {}
            scores = {
                str(k): int(v)
                for k, v in (stored.get("scores") or {}).items()
                if isinstance(v, (int, float))
            }
            scenario = (
                self.open_house.repo.scenario(row.open_house_scenario_id)
                if row.open_house_scenario_id
                else None
            )
            items.append(
                schemas.HistoryItemOut(
                    session_id=row.id,
                    started_at=row.started_at,
                    status=row.status,
                    archetype=scenario.archetype if scenario else meta.get("scenario_title"),
                    mode=row.open_house_mode,
                    mode_label=(
                        meta.get("historical_label")
                        if row.open_house_mode == "historical_practice"
                        else None
                    ),
                    overall_score=overall_score(scores),
                    scores=scores,
                    weakest_dimension=row.open_house_weakest_dimension,
                    status_changed_during_session=bool(meta.get("status_changed_during_session")),
                )
            )
        return schemas.HistoryOut(items=items)

    # Assignments and groups --------------------------------------------------

    def assignments(self, auth: AuthContext) -> schemas.AssignmentListOut:
        self._require_org(auth)
        managed = []
        if self._is_manager(auth):
            managed = [
                self._assignment_out(row) for row in self.repo.assignments_for_org(auth.org_id)
            ]
        mine = []
        for completion in self.repo.completions_for_rep(auth.user_id):
            mine.append(self._completion_out(completion, {auth.user_id: auth.profile}))
        return schemas.AssignmentListOut(managed=managed, mine=mine)

    def assignment_detail(self, auth: AuthContext, assignment_id: UUID) -> schemas.AssignmentOut:
        assignment = self.repo.assignment(assignment_id)
        if assignment is None or assignment.org_id != auth.org_id:
            raise PracticeDeskError(404, "Assignment not found.")
        if not (self._is_manager(auth) or assignment.assigned_by == auth.user_id):
            raise PracticeDeskError(403, "Only the assigning manager can view this roster.")
        if self._notify_overdue(assignment):
            self.repo.commit()
        return self._assignment_out(assignment)

    def groups(self, auth: AuthContext) -> schemas.GroupListOut:
        self._require_manager(auth)
        return schemas.GroupListOut(
            groups=[self._group_out(row) for row in self.repo.groups(auth.org_id)],
            roster=[
                schemas.RosterMemberOut(
                    id=row.id, name=_name(row), role=str(row.role or "salesrep")
                )
                for row in self.repo.roster(auth.org_id)
            ],
        )

    def create_group(self, auth: AuthContext, body: schemas.GroupBody) -> schemas.GroupOut:
        self._require_manager(auth)
        members = self._roster_ids(auth, body.member_ids)
        group = RepGroup(org_id=auth.org_id, name=body.name.strip()[:80], created_by=auth.user_id)
        self.repo.add(group)
        self.repo.replace_group_members(group.id, members)
        self.repo.commit()
        return self._group_out(group)

    def set_group_members(
        self, auth: AuthContext, group_id: UUID, body: schemas.GroupMembersBody
    ) -> schemas.GroupOut:
        self._require_manager(auth)
        group = self.repo.group(group_id)
        if group is None or group.org_id != auth.org_id:
            raise PracticeDeskError(404, "Group not found.")
        self.repo.replace_group_members(group.id, self._roster_ids(auth, body.member_ids))
        self.repo.commit()
        return self._group_out(group)

    def sweep(self, auth: AuthContext) -> dict[str, int]:
        """Cron entry point: overdue notices. Status rechecks run through /open-house/recheck-due."""
        if not (self._is_manager(auth) or auth.is_platform_admin):
            raise PracticeDeskError(403, "Only an admin can run the practice desk sweep.")
        org = None if auth.is_platform_admin else auth.org_id
        notified = sum(
            1 for row in self.repo.overdue_assignments(_now(), org) if self._notify_overdue(row)
        )
        self.repo.commit()
        return {"overdue_notified": notified}

    # Internals ---------------------------------------------------------------

    def _record_input(
        self, session: PracticeDeskSession, body: schemas.SessionInputBody, file_name: Optional[str]
    ) -> None:
        self.repo.add_message(
            session.id,
            "user_input",
            "library",
            {
                "input_type": body.input_type,
                "raw_input": body.raw_input.strip()[:4000],
                "file_id": str(body.attached_file_id) if body.attached_file_id else None,
                "file_name": file_name,
                "hinted_field_group": body.hinted_field_group,
            },
        )

    def _check_file(self, auth: AuthContext, body: schemas.SessionInputBody) -> Optional[str]:
        if body.input_type != "file_ref":
            return None
        row = self.repo.file(body.attached_file_id)
        if row is None or row.owner_id != auth.user_id:
            raise PracticeDeskError(404, "That file is no longer available. Upload it again.")
        return row.file_name

    def _rep_session(self, rep_id: UUID, source: PracticeDeskSession) -> PracticeDeskSession:
        existing = (
            self.repo.owner_session_for_listing(rep_id, source.linked_domain_entity_id)
            if (source.linked_domain_entity_id)
            else None
        )
        if existing is not None:
            return existing
        row = PracticeDeskSession(
            owner_id=rep_id,
            org_id=source.org_id,
            title=source.title,
            title_source="auto",
            domain_type=source.domain_type,
            status=source.status if source.status not in ("verifying",) else "draft",
            linked_domain_entity_id=source.linked_domain_entity_id,
            ingest_state={"running": False, "steps": [], "error": None},
            forked_from_session_id=source.id,
        )
        self.repo.add(row)
        return row

    def _complete_assignments(
        self, auth: AuthContext, listing_id: UUID, started_at, overall: int
    ) -> None:
        for completion, assignment in self.repo.open_completions(
            auth.user_id, listing_id, started_at
        ):
            completion.best_score = max(completion.best_score or 0, overall)
            if completion.status == "completed":
                continue
            completion.status = "completed"
            completion.completed_at = _now()
            source = self.repo.session(assignment.session_id)
            deliver(
                self.repo.profile(assignment.assigned_by),
                "assignment.completed",
                action_url=desk_href(assignment.listing_id),
                action_label="Assignment",
                body=f"{_name(auth.profile)} completed “{source.title if source else 'a session'}” ({overall}).",
            )

    def _notify_overdue(self, assignment: PracticeDeskAssignment) -> bool:
        due = _aware(assignment.due_at)
        if due is None or due >= _now() or assignment.overdue_notified_at is not None:
            return False
        open_rows = [
            row for row in self.repo.completions(assignment.id) if row.status != "completed"
        ]
        if not open_rows:
            return False
        people = self.repo.profiles([row.rep_id for row in open_rows])
        names = ", ".join(_name(people.get(row.rep_id)) for row in open_rows[:6])
        source = self.repo.session(assignment.session_id)
        deliver(
            self.repo.profile(assignment.assigned_by),
            "assignment.overdue",
            action_url=desk_href(assignment.listing_id),
            action_label="Assignment",
            body=f"“{source.title if source else 'Assignment'}” is past due. Not finished: {names}.",
        )
        assignment.overdue_notified_at = _now()
        return True

    def _sync(self, listing) -> None:
        sync_listing_sessions(
            self.repo.sessions_for_listing(listing.id),
            listing,
            on_stale=stale_notifier(self.repo, listing),
        )

    def _nudge(self, listing, messages) -> Optional[schemas.NudgeOut]:
        if listing is None:
            return None
        seen: set[str] = set()
        for row in messages:
            kind = (row.content or {}).get("input_type") if row.role == "user_input" else None
            if kind == "url":
                seen.add("url")
            elif kind == "file_ref":
                seen.add("file")
        if listing.mls_id:
            seen.add("mls_id")
        nudge = compute_nudge(self.repo.facts(listing.id), inputs_seen=seen)
        if nudge is None:
            return None
        return schemas.NudgeOut(message=nudge.message, pct=nudge.pct, action=nudge.action)

    @staticmethod
    def _reason(listing) -> str:
        if listing.status == "active" and not listing.open_house_authorized:
            return "open_house_not_authorized"
        return "eligible" if listing_eligible(listing) else f"status_is_{listing.status}"

    @staticmethod
    def _ingest(session) -> schemas.IngestStateOut:
        state = session.ingest_state if isinstance(session.ingest_state, dict) else {}
        return schemas.IngestStateOut(
            running=bool(state.get("running")),
            error=state.get("error"),
            steps=[
                schemas.IngestStepOut(**step)
                for step in state.get("steps") or []
                if isinstance(step, dict)
            ],
        )

    def _assignment_out(self, assignment: PracticeDeskAssignment) -> schemas.AssignmentOut:
        source = self.repo.session(assignment.session_id)
        group = self.repo.group(assignment.assigned_to_group_id)
        listing = self.repo.listing(assignment.listing_id) if assignment.listing_id else None
        completions = self.repo.completions(assignment.id)
        people = self.repo.profiles([row.rep_id for row in completions] + [assignment.assigned_by])
        due = _aware(assignment.due_at)
        overdue = bool(
            due and due < _now() and any(row.status != "completed" for row in completions)
        )
        return schemas.AssignmentOut(
            id=assignment.id,
            session_id=assignment.session_id,
            session_title=(source.title if source else None) or "Practice session",
            group_id=assignment.assigned_to_group_id,
            group_name=group.name if group else "Group",
            assigned_by=assignment.assigned_by,
            assigned_by_name=_name(people.get(assignment.assigned_by)),
            due_at=assignment.due_at,
            overdue=overdue,
            created_at=assignment.created_at,
            listing=self._listing_summary(listing) if listing else None,
            practice_mode_note=(
                None if (listing is None or listing_eligible(listing)) else _HISTORICAL_NOTE
            ),
            completions=sorted(
                (self._completion_out(row, people) for row in completions),
                key=lambda row: (row.status != "completed", row.rep_name.lower()),
            ),
        )

    def _completion_out(
        self, row: PracticeDeskAssignmentCompletion, people: dict
    ) -> schemas.CompletionOut:
        rep_session = self.repo.session(row.rep_session_id) if row.rep_session_id else None
        return schemas.CompletionOut(
            rep_id=row.rep_id,
            rep_name=_name(people.get(row.rep_id)),
            status=row.status,
            best_score=row.best_score,
            completed_at=row.completed_at,
            rep_session_id=row.rep_session_id,
            rep_session_archived=bool(rep_session and rep_session.archived_at),
        )

    def _group_out(self, group: RepGroup) -> schemas.GroupOut:
        return schemas.GroupOut(
            id=group.id, name=group.name, member_ids=self.repo.group_member_ids(group.id)
        )

    def _roster_ids(self, auth: AuthContext, member_ids: list[UUID]) -> list[UUID]:
        allowed = {row.id for row in self.repo.roster(auth.org_id)}
        unknown = [member for member in member_ids if member not in allowed]
        if unknown:
            raise PracticeDeskError(422, "Every group member must be on your dealership roster.")
        return list(dict.fromkeys(member_ids))

    def _session_out(
        self, session, listing, auth: AuthContext, owner_name: Optional[str] = None
    ) -> schemas.SessionOut:
        return schemas.SessionOut(
            id=session.id,
            title=session.title or "New session",
            title_source=session.title_source or "auto",
            domain_type=session.domain_type,
            status=session.status,
            status_pill=status_pill(session.status, listing.status if listing else None),
            status_detail=session.status_detail,
            folder_id=session.folder_id,
            linked_domain_entity_id=session.linked_domain_entity_id,
            owner_id=session.owner_id,
            owner_name=owner_name
            or (
                None
                if session.owner_id == auth.user_id
                else _name(self.repo.profile(session.owner_id))
            ),
            is_owner=session.owner_id == auth.user_id,
            created_at=session.created_at,
            updated_at=session.updated_at,
            archived_at=session.archived_at,
        )

    @staticmethod
    def _listing_summary(listing) -> schemas.ListingSummaryOut:
        return schemas.ListingSummaryOut(
            id=listing.id,
            address=listing.address,
            mls_id=listing.mls_id,
            status=listing.status,
            open_house_authorized=bool(listing.open_house_authorized),
            eligible=listing_eligible(listing),
            last_verified_at=listing.last_verified_at,
            verification_source=listing.verification_source,
        )

    def _listing_for(self, session):
        if session.domain_type != "real_estate_listing" or not session.linked_domain_entity_id:
            return None
        return self.repo.listing(session.linked_domain_entity_id)

    def _require_listing(self, session):
        listing = self._listing_for(session)
        if listing is None:
            raise PracticeDeskError(
                409, "This session has no listing yet. Add a link, a note, or a file first."
            )
        return listing

    def _session(self, session_id: UUID) -> PracticeDeskSession:
        session = self.repo.session(session_id)
        if session is None:
            raise PracticeDeskError(404, "Session not found.")
        return session

    def _owned(self, auth: AuthContext, session_id: UUID) -> PracticeDeskSession:
        session = self._session(session_id)
        if session.owner_id != auth.user_id:
            raise PracticeDeskError(404, "Session not found.")
        return session

    def _viewable(self, auth: AuthContext, session_id: UUID) -> PracticeDeskSession:
        session = self._session(session_id)
        if session.owner_id == auth.user_id:
            return session
        if auth.org_id is None or session.org_id != auth.org_id:
            raise PracticeDeskError(404, "Session not found.")
        if self._is_manager(auth) or self.repo.is_shared_with(
            session.id, auth.user_id, auth.org_id
        ):
            return session
        raise PracticeDeskError(404, "Session not found.")

    def _folder(self, auth: AuthContext, folder_id: UUID) -> PracticeDeskFolder:
        row = self.repo.folder(folder_id)
        if row is None or row.owner_id != auth.user_id:
            raise PracticeDeskError(404, "Folder not found.")
        return row

    @staticmethod
    def _is_manager(auth: AuthContext) -> bool:
        return bool(auth.is_admin or auth.is_owner)

    def _require_manager(self, auth: AuthContext) -> None:
        self._require_org(auth)
        if not self._is_manager(auth):
            raise PracticeDeskError(403, "Only a manager or owner can assign practice.")

    @staticmethod
    def _require_org(auth: AuthContext) -> None:
        if auth.org_id is None:
            raise PracticeDeskError(409, "Join a dealership before using the practice desk.")
