"""Practice Desk rules, including every edge case in the spec's section 9.

The desk runs against an in-memory store and a fake Open House port that still uses the real
decide_from_snapshot / apply_status rules, so a pasted link can never be what marks a listing active.
"""

from __future__ import annotations

import asyncio
import inspect
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest

from app.features.auth.context import AuthContext
from app.features.client_compat.notification_feed import INBOX_KEY
from app.features.open_house.schemas import DimensionScoreOut, PracticeOut, ScoreOut
from app.features.open_house.verification import (
    apply_status,
    decide_from_snapshot,
    resolve_practice_mode,
    to_result,
)
from app.features.practice_desk import ai
from app.features.practice_desk import ingestion as ingestion_module
from app.features.practice_desk.catalog import (
    FETCH_FAILED_MESSAGE,
    NO_MLS_MESSAGE,
    STATUS_CHANGED_DURING_SESSION,
    next_session_status,
    status_pill,
)
from app.features.practice_desk.errors import PracticeDeskError
from app.features.practice_desk.extraction import grounded_facts, normalize_address, page_for
from app.features.practice_desk.ingestion import IngestionRouter, IngestPorts, SessionInput
from app.features.practice_desk.nudge import compute_nudge
from app.features.practice_desk.schemas import (
    AssignBody,
    PatchSessionBody,
    SessionInputBody,
    ShareBody,
    VoiceSessionBody,
)
from app.features.practice_desk.service import PracticeDeskService
from app.features.provenance.grounding import NOT_VERIFIED
from app.models.open_house import Listing, ListingFact
from app.models.practice_desk import (
    PracticeDeskAssignment,
    PracticeDeskAssignmentCompletion,
    PracticeDeskMessage,
    PracticeDeskSession,
    PracticeDeskShare,
    RepGroup,
)
from app.models.profiles import Profile
from app.models.training_sessions import TrainingSession

ORG = uuid4()
OTHER_ORG = uuid4()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def run(coro):
    return asyncio.run(coro)


class FakeStore:
    """Only what the desk touches. Shapes match PracticeDeskRepository."""

    def __init__(self) -> None:
        self.sessions: dict[UUID, PracticeDeskSession] = {}
        self.listings: dict[UUID, Listing] = {}
        self.fact_rows: dict[UUID, dict[str, ListingFact]] = {}
        self.message_rows: list[PracticeDeskMessage] = []
        self.files: dict[UUID, SimpleNamespace] = {}
        self.assignment_rows: dict[UUID, PracticeDeskAssignment] = {}
        self.completion_rows: list[PracticeDeskAssignmentCompletion] = []
        self.share_rows: list[PracticeDeskShare] = []
        self.group_rows: dict[UUID, RepGroup] = {}
        self.members: dict[UUID, list[UUID]] = {}
        self.people: dict[UUID, Profile] = {}
        self.training: dict[UUID, TrainingSession] = {}
        self.locks: list[str] = []
        self.commits = 0

    def commit(self) -> None:
        self.commits += 1

    def rollback(self) -> None:
        pass

    def add(self, row) -> None:
        if getattr(row, "id", None) is None:
            row.id = uuid4()
        for attr in ("created_at", "updated_at"):
            if hasattr(type(row), attr) and getattr(row, attr, None) is None:
                setattr(row, attr, _now())
        if isinstance(row, PracticeDeskSession):
            row.ingest_state = row.ingest_state or {}
            row.title_source = row.title_source or "auto"
            self.sessions[row.id] = row
        elif isinstance(row, Listing):
            self.listings[row.id] = row
        elif isinstance(row, ListingFact):
            self.fact_rows.setdefault(row.listing_id, {})[row.field_key] = row
        elif isinstance(row, PracticeDeskMessage):
            self.message_rows.append(row)
        elif isinstance(row, PracticeDeskAssignment):
            self.assignment_rows[row.id] = row
        elif isinstance(row, PracticeDeskAssignmentCompletion):
            self.completion_rows.append(row)
        elif isinstance(row, PracticeDeskShare):
            self.share_rows.append(row)
        elif isinstance(row, RepGroup):
            self.group_rows[row.id] = row

    # sessions
    def session(self, session_id):
        return self.sessions.get(session_id)

    def sessions_for_listing(self, listing_id):
        return [row for row in self.sessions.values() if row.linked_domain_entity_id == listing_id]

    def owner_session_for_listing(self, owner_id, listing_id):
        rows = [
            row
            for row in self.sessions.values()
            if row.owner_id == owner_id and row.linked_domain_entity_id == listing_id
        ]
        return rows[0] if rows else None

    def messages(self, session_id):
        return [row for row in self.message_rows if row.session_id == session_id]

    def add_message(self, session_id, role, stage, content):
        row = PracticeDeskMessage(session_id=session_id, role=role, stage=stage, content=content)
        self.add(row)
        return row

    def is_shared_with(self, session_id, user_id, org_id):
        return any(
            row.session_id == session_id
            and row.org_id == org_id
            and row.shared_with in (None, user_id)
            for row in self.share_rows
        )

    def share_exists(self, session_id, shared_with):
        return any(
            row.session_id == session_id and row.shared_with == shared_with
            for row in self.share_rows
        )

    def file(self, file_id):
        return self.files.get(file_id)

    def folder(self, _folder_id):
        return None

    # listings
    def listing(self, listing_id):
        return self.listings.get(listing_id)

    def lock_listing_key(self, org_id, key):
        self.locks.append(f"{org_id}:{key}")

    def match_listing(self, org_id, *, mls_id, address_key):
        for row in self.listings.values():
            if row.org_id != org_id:
                continue
            if mls_id and (row.mls_id or "").lower() == mls_id.lower():
                return row
        for row in self.listings.values():
            if row.org_id == org_id and address_key and row.address_key == address_key:
                return row
        return None

    def facts(self, listing_id):
        return list(self.fact_rows.get(listing_id, {}).values())

    def fact_by_key(self, listing_id, key):
        return self.fact_rows.get(listing_id, {}).get(key)

    # practice
    def training_session(self, training_id):
        return self.training.get(training_id)

    def training_sessions(self, listing_id, user_id):
        return [
            row
            for row in self.training.values()
            if row.listing_id == listing_id and row.user_id == user_id
        ]

    # people, groups, assignments
    def profile(self, user_id):
        return self.people.get(user_id)

    def profiles(self, ids):
        return {i: self.people[i] for i in ids if i in self.people}

    def roster(self, org_id):
        return [row for row in self.people.values() if row.organization_id == org_id]

    def group(self, group_id):
        return self.group_rows.get(group_id)

    def group_member_ids(self, group_id):
        return list(self.members.get(group_id, []))

    def assignment(self, assignment_id):
        return self.assignment_rows.get(assignment_id)

    def completions(self, assignment_id):
        return [row for row in self.completion_rows if row.assignment_id == assignment_id]

    def open_completions(self, rep_id, listing_id, started_at):
        out = []
        for row in self.completion_rows:
            assignment = self.assignment_rows[row.assignment_id]
            if row.rep_id != rep_id or assignment.listing_id != listing_id:
                continue
            if started_at is not None and assignment.created_at > started_at:
                continue
            out.append((row, assignment))
        return out

    def overdue_assignments(self, now, org_id):
        return [
            row
            for row in self.assignment_rows.values()
            if row.due_at and row.due_at < now and row.overdue_notified_at is None
        ]


class FakeOpenHouse:
    """Same status rules as OpenHouseService: only the feed dict can make a listing active."""

    def __init__(self, store: FakeStore, feed: dict[str, tuple[str, bool]] | None = None):
        self.store = store
        self.feed = feed or {}
        self.checkpoints: list[str] = []
        self.brief_versions: dict[UUID, int] = {}
        self.repo = SimpleNamespace(briefs=lambda _listing_id: [], scenario=lambda _id: None)

    async def verify_listing_status(self, listing, *, checkpoint):
        self.checkpoints.append(checkpoint)
        entry = self.feed.get(listing.mls_id or "")
        snapshot = (
            SimpleNamespace(status=entry[0], open_house_authorized=entry[1], raw={}, facts=[])
            if entry
            else None
        )
        decision = decide_from_snapshot(snapshot)
        apply_status(listing, decision, actor_id=None, reason=None)
        return to_result(decision)

    async def refresh_brief(self, listing, *, fresh):
        version = self.brief_versions.get(listing.id, 0) + 1
        self.brief_versions[listing.id] = version
        return SimpleNamespace(version=version, status="fresh" if fresh else "stale")

    async def start_practice(self, auth, body, *, return_path=None, extra_metadata=None):
        listing = self.store.listing(body.listing_id)
        result = await self.verify_listing_status(listing, checkpoint="before_session")
        mode, label = resolve_practice_mode(body.mode, result)
        training = TrainingSession(
            id=uuid4(),
            user_id=auth.user_id,
            session_type="voice",
            status="in_progress",
            listing_id=listing.id,
            open_house_mode=mode,
            started_at=_now(),
            session_metadata={
                "listing_status_at_start": listing.status,
                "eligible_at_start": result.eligible,
                "historical_label": label,
                **(extra_metadata or {}),
            },
        )
        self.store.training[training.id] = training
        return PracticeOut(
            session_id=training.id,
            listing_id=listing.id,
            mode=mode,
            mode_label=label,
            archetype=body.archetype,
            brief_version_used=1,
            training_path=(return_path or "").format(listing_id=listing.id, session_id=training.id),
        )

    async def score_session(self, auth, training_id):
        training = self.store.training[training_id]
        scores = {
            "accuracy": 80,
            "discovery": 70,
            "walkthrough": 75,
            "objections": 60,
            "feedback": 70,
            "client_relationship": 85,
        }
        training.open_house_scores = {"scores": scores}
        training.open_house_weakest_dimension = "objections"
        training.status = "completed"
        return ScoreOut(
            session_id=training.id,
            mode=training.open_house_mode,
            mode_label=None,
            archetype="price_vs_size",
            scores=[
                DimensionScoreOut(dimension=k, score=v, evidence="", improvement="")
                for k, v in scores.items()
            ],
            weakest_dimension="objections",
            retry_scenario_id=uuid4(),
            transcript=[],
        )

    async def scenarios(self, auth, listing_id, archetype):
        return SimpleNamespace(scenarios=[])


def _profile(store: FakeStore, name: str, role: str = "salesrep", org: UUID = ORG) -> Profile:
    profile = Profile(
        id=uuid4(), full_name=name, email=f"{name.lower()}@x.test", role=role, organization_id=org
    )
    profile.onboarding_data = {}
    store.people[profile.id] = profile
    return profile


def _auth(profile: Profile) -> AuthContext:
    return AuthContext(
        user_id=profile.id,
        org_id=profile.organization_id,
        role=profile.role,
        email=profile.email,
        profile=profile,
    )


def _ports(
    page: str | None = None, *, listing: bool = True, candidates=None, title: str | None = None
):
    async def fetch(_url):
        return (page, "Read example.test.") if page else ("", "The page responded with 404.")

    async def classify(url, _text):
        return ai.Classification(
            listing, "listing_aggregator" if listing else "other", "test", "model"
        )

    async def extract(text, _hint):
        return candidates if candidates is not None else ai.fallback_candidates(text)

    async def make_title(_summary):
        return title

    return IngestPorts(fetch_page=fetch, classify=classify, extract=extract, title=make_title)


def _desk(store, feed=None):
    open_house = FakeOpenHouse(store, feed)
    return PracticeDeskService(None, open_house=open_house, repo=store), open_house


def _ingest(store, open_house, session_id, payload, ports):
    run(IngestionRouter(store, open_house, ports).run(session_id, payload))


def _create(service, auth, raw, input_type="text"):
    return service.create_session(auth, SessionInputBody(raw_input=raw, input_type=input_type))


LISTING_PAGE = (
    "142 Oak Street, Austin TX. MLS# ATX12345. Status: Active. Open house Saturday. "
    "Listed at $410,000. 3 beds 2 baths 1,850 sqft. Built in 1998."
)


# --- Core invariants ---------------------------------------------------------------


def test_pasted_listing_link_never_marks_listing_active():
    store = FakeStore()
    service, open_house = _desk(store)
    rep = _profile(store, "Dana")
    out = _create(service, _auth(rep), "https://www.zillow.com/homedetails/142-oak", "url")
    _ingest(
        store,
        open_house,
        out.id,
        SessionInput("url", "https://www.zillow.com/homedetails/142-oak"),
        _ports(LISTING_PAGE),
    )

    session = store.session(out.id)
    listing = store.listing(session.linked_domain_entity_id)
    assert listing.status == "unknown"
    assert listing.open_house_authorized is False
    assert session.status == "historical"
    assert status_pill(session.status, listing.status) == "Unverified"
    detail = service.detail(_auth(rep), out.id)
    assert detail.verify_message == NO_MLS_MESSAGE
    sources = {row.source for row in store.facts(listing.id)}
    assert sources == {"agent_note"}
    assert "status" not in {row.field_key for row in store.facts(listing.id)}

    source = inspect.getsource(ingestion_module)
    assert "apply_status" not in source
    assert "open_house_authorized=True" not in source.replace(" ", "")
    assert "verify_listing_status" in source


def test_feed_confirmation_is_the_only_path_to_ready():
    store = FakeStore()
    service, open_house = _desk(store, feed={"ATX12345": ("active", True)})
    rep = _profile(store, "Dana")
    out = _create(service, _auth(rep), "https://www.zillow.com/x", "url")
    _ingest(
        store,
        open_house,
        out.id,
        SessionInput("url", "https://www.zillow.com/x"),
        _ports(LISTING_PAGE),
    )
    session = store.session(out.id)
    assert session.status == "ready"
    assert status_pill(session.status, "active") == "Active"
    assert "upload" in open_house.checkpoints


def test_link_with_a_note_uses_both_on_one_listing():
    store = FakeStore()
    service, open_house = _desk(store, feed={"ATX12345": ("active", True)})
    rep = _profile(store, "Dana")
    raw = "https://www.redfin.com/home/9 — seller confirmed MLS# ATX12345 this morning"
    page = "142 Oak Street, Austin TX. 3 beds 2 baths."
    out = _create(service, _auth(rep), raw, "url")
    _ingest(store, open_house, out.id, SessionInput("url", raw), _ports(page))
    session = store.session(out.id)
    listing = store.listing(session.linked_domain_entity_id)
    assert len(store.listings) == 1
    assert listing.mls_id == "ATX12345"
    assert listing.address.startswith("142 Oak Street")
    assert store.fact_by_key(listing.id, "mls_id").source_detail == "Your note"
    assert store.fact_by_key(listing.id, "beds").source_detail == "Listing page · redfin.com"
    assert session.status == "ready"


def test_auto_title_never_overwrites_a_manual_rename():
    store = FakeStore()
    service, open_house = _desk(store)
    rep = _profile(store, "Dana")
    out = _create(service, _auth(rep), LISTING_PAGE)
    service.patch(_auth(rep), out.id, PatchSessionBody(title="My Oak St prep"))
    _ingest(
        store,
        open_house,
        out.id,
        SessionInput("text", LISTING_PAGE),
        _ports(title="142 Oak St — 3bd"),
    )
    assert store.session(out.id).title == "My Oak St prep"
    assert store.session(out.id).title_source == "user"

    other = _create(service, _auth(rep), LISTING_PAGE)
    _ingest(
        store,
        open_house,
        other.id,
        SessionInput("text", LISTING_PAGE),
        _ports(title="142 Oak St — 3bd"),
    )
    assert store.session(other.id).title == "142 Oak St — 3bd"


def test_delete_is_an_archive_that_keeps_history():
    store = FakeStore()
    service, open_house = _desk(store, feed={"ATX12345": ("active", True)})
    rep = _profile(store, "Dana")
    out = _create(service, _auth(rep), LISTING_PAGE)
    _ingest(store, open_house, out.id, SessionInput("text", LISTING_PAGE), _ports())
    practice = run(
        service.voice_session(_auth(rep), out.id, VoiceSessionBody(archetype="price_vs_size"))
    )
    run(service.score(_auth(rep), out.id, practice.session_id))
    service.archive(_auth(rep), out.id)
    assert store.session(out.id).archived_at is not None
    assert practice.session_id in store.training
    assert store.training[practice.session_id].open_house_scores
    assert service.history(_auth(rep), out.id).items[0].overall_score is not None
    archive_source = inspect.getsource(PracticeDeskService.archive)
    assert ".delete(" not in archive_source


def test_missing_facts_render_literally_and_ungrounded_values_are_dropped():
    store = FakeStore()
    service, open_house = _desk(store)
    rep = _profile(store, "Dana")
    text = "142 Oak Street. 3 beds. Great for retirees."
    invented = [
        {"field_group": "property", "field_key": "beds", "value": "3", "evidence": "3 beds"},
        {
            "field_group": "property",
            "field_key": "hoa_fee",
            "value": "$250",
            "evidence": "HOA $250",
        },
        {
            "field_group": "agent_notes",
            "field_key": "buyer",
            "value": "retirees",
            "evidence": "Great for retirees",
        },
    ]
    out = _create(service, _auth(rep), text)
    _ingest(store, open_house, out.id, SessionInput("text", text), _ports(candidates=invented))
    facts = service.facts(_auth(rep), out.id)
    values = {field.field_key: field for group in facts.groups for field in group.fields}
    assert values["beds"].value == "3"
    assert values["beds"].source_detail == "Your note"
    assert values["hoa_fee"].value == NOT_VERIFIED
    assert values["list_price"].value == NOT_VERIFIED
    assert "buyer" not in values


def test_file_facts_cite_file_and_page():
    source = "Cover page\fRoof replaced 2019. HOA fee $120 monthly."
    kept = grounded_facts(
        [
            {
                "field_group": "property",
                "field_key": "roof_age",
                "value": "2019",
                "evidence": "Roof replaced 2019",
            }
        ],
        source,
        source_label="flyer.pdf",
    )
    assert kept[0].source_detail == "flyer.pdf · p.2"
    assert page_for(source, "nothing here") is None


# --- Section 9 edge cases --------------------------------------------------------


def test_edge_dead_link_keeps_session_in_draft_with_guidance():
    store = FakeStore()
    service, open_house = _desk(store)
    rep = _profile(store, "Dana")
    out = _create(service, _auth(rep), "https://example.test/login-wall", "url")
    _ingest(
        store,
        open_house,
        out.id,
        SessionInput("url", "https://example.test/login-wall"),
        _ports(page=None),
    )
    session = store.session(out.id)
    assert session.status == "draft"
    assert session.linked_domain_entity_id is None
    assert service.facts(_auth(rep), out.id).ingest.error == FETCH_FAILED_MESSAGE
    assert open_house.checkpoints == []


def test_edge_non_listing_url_is_supporting_text_only():
    store = FakeStore()
    service, open_house = _desk(store)
    rep = _profile(store, "Dana")
    article = "City council approves new park budget of $2,000,000 near Oak Street. 3 beds in nearby homes."
    out = _create(service, _auth(rep), "https://news.example.test/park", "url")
    _ingest(
        store,
        open_house,
        out.id,
        SessionInput("url", "https://news.example.test/park"),
        _ports(article, listing=False),
    )
    session = store.session(out.id)
    listing = store.listing(session.linked_domain_entity_id)
    rows = store.facts(listing.id)
    assert [row.field_group for row in rows] == ["agent_notes"]
    assert rows[0].visibility == "internal_only"
    assert listing.status == "unknown"
    facts = service.facts(_auth(rep), out.id)
    property_values = [
        field.value
        for group in facts.groups
        if group.field_group == "property"
        for field in group.fields
    ]
    assert set(property_values) == {NOT_VERIFIED}
    assert facts.supporting_notes and "news.example.test" in facts.supporting_notes[0].source_detail
    kinds = [m.content.get("kind") for m in store.messages(out.id)]
    assert "classification" in kinds


def test_edge_status_change_during_voice_session_is_flagged_after_not_killed():
    store = FakeStore()
    feed = {"ATX12345": ("active", True)}
    service, open_house = _desk(store, feed)
    rep = _profile(store, "Dana")
    out = _create(service, _auth(rep), LISTING_PAGE)
    _ingest(store, open_house, out.id, SessionInput("text", LISTING_PAGE), _ports())
    practice = run(
        service.voice_session(_auth(rep), out.id, VoiceSessionBody(archetype="price_vs_size"))
    )
    assert practice.mode == "live_open_house"
    assert (
        f"/practice-desk/{out.id}?tab=history&scored={practice.session_id}"
        == practice.training_path
    )

    feed["ATX12345"] = ("contingent", False)
    assert store.training[practice.session_id].status == "in_progress"

    scored = run(service.score(_auth(rep), out.id, practice.session_id))
    assert scored.status_changed_during_session is True
    assert scored.status_note == STATUS_CHANGED_DURING_SESSION
    assert store.training[practice.session_id].status == "completed"
    assert store.training[practice.session_id].open_house_scores
    assert store.session(out.id).status == "stale"
    assert "after_session" in open_house.checkpoints

    again = run(service.score(_auth(rep), out.id, practice.session_id))
    assert again.status_changed_during_session is True

    nxt = run(
        service.voice_session(_auth(rep), out.id, VoiceSessionBody(archetype="price_vs_size"))
    )
    assert nxt.mode == "historical_practice"


def test_edge_archiving_assigned_session_keeps_completion_visible():
    store = FakeStore()
    feed = {"ATX12345": ("active", True)}
    service, open_house = _desk(store, feed)
    manager = _profile(store, "Morgan", role="admin")
    mike = _profile(store, "Mike")
    out = _create(service, _auth(manager), LISTING_PAGE)
    _ingest(store, open_house, out.id, SessionInput("text", LISTING_PAGE), _ports())
    group = RepGroup(org_id=ORG, name="New Hires - Q4")
    store.add(group)
    store.members[group.id] = [mike.id]
    assignment = service.assign(_auth(manager), out.id, AssignBody(group_id=group.id))

    rep_session_id = assignment.completions[0].rep_session_id
    practice = run(
        service.voice_session(
            _auth(mike), rep_session_id, VoiceSessionBody(archetype="has_other_agent")
        )
    )
    run(service.score(_auth(mike), rep_session_id, practice.session_id))
    service.archive(_auth(mike), rep_session_id)

    roster = service.assignment_detail(_auth(manager), assignment.id)
    row = roster.completions[0]
    assert row.rep_name == "Mike"
    assert row.status == "completed"
    assert row.best_score is not None
    assert row.rep_session_archived is True

    service.restore(_auth(manager), rep_session_id)
    assert store.session(rep_session_id).archived_at is None


def test_edge_same_address_from_two_reps_shares_one_listing():
    store = FakeStore()
    service, open_house = _desk(store)
    rep_a = _profile(store, "Ana")
    rep_b = _profile(store, "Ben")
    a = _create(service, _auth(rep_a), "142 Oak Street, Austin. 3 beds.")
    _ingest(
        store, open_house, a.id, SessionInput("text", "142 Oak Street, Austin. 3 beds."), _ports()
    )
    b = _create(service, _auth(rep_b), "142 oak st. austin — 2 baths")
    _ingest(
        store,
        open_house,
        b.id,
        SessionInput("text", "142 oak st. austin — 2 baths"),
        _ports(
            candidates=[
                {
                    "field_group": "identity",
                    "field_key": "address",
                    "value": "142 oak st. austin",
                    "evidence": "142 oak st. austin",
                }
            ]
        ),
    )
    assert len(store.listings) == 1
    assert (
        store.session(a.id).linked_domain_entity_id == store.session(b.id).linked_domain_entity_id
    )
    assert a.id != b.id
    assert store.locks
    assert normalize_address("142 Oak Street, Austin") == normalize_address("142 oak st. austin")


def test_edge_assignment_survives_listing_going_stale():
    store = FakeStore()
    feed = {"ATX12345": ("active", True)}
    service, open_house = _desk(store, feed)
    manager = _profile(store, "Morgan", role="owner")
    mike = _profile(store, "Mike")
    dana = _profile(store, "Dana")
    out = _create(service, _auth(manager), LISTING_PAGE)
    _ingest(store, open_house, out.id, SessionInput("text", LISTING_PAGE), _ports())
    group = RepGroup(org_id=ORG, name="New Hires - Q4")
    store.add(group)
    store.members[group.id] = [mike.id, dana.id]
    assignment = service.assign(
        _auth(manager), out.id, AssignBody(group_id=group.id, due_at=_now() + timedelta(days=3))
    )

    feed["ATX12345"] = ("contingent", False)
    run(service.verify(_auth(manager), out.id))

    roster = service.assignment_detail(_auth(manager), assignment.id)
    assert len(roster.completions) == 2
    assert roster.practice_mode_note and "Historical" in roster.practice_mode_note
    mike_session = next(row.rep_session_id for row in roster.completions if row.rep_name == "Mike")
    assert store.session(mike_session).status == "stale"
    scenarios = run(service.scenarios(_auth(mike), mike_session))
    assert scenarios.live_allowed is False
    assert "Historical" in (scenarios.mode_message or "")
    practice = run(
        service.voice_session(
            _auth(mike), mike_session, VoiceSessionBody(archetype="price_vs_size")
        )
    )
    assert practice.mode == "historical_practice"


# --- Assignment, sharing, permissions -------------------------------------------------


def test_completion_is_tracked_per_rep_and_manager_notice_is_batched():
    store = FakeStore()
    service, open_house = _desk(store, feed={"ATX12345": ("active", True)})
    manager = _profile(store, "Morgan", role="admin")
    mike = _profile(store, "Mike")
    dana = _profile(store, "Dana")
    lee = _profile(store, "Lee")
    out = _create(service, _auth(manager), LISTING_PAGE)
    _ingest(store, open_house, out.id, SessionInput("text", LISTING_PAGE), _ports())
    group = RepGroup(org_id=ORG, name="Floor")
    store.add(group)
    store.members[group.id] = [mike.id, dana.id, lee.id]
    assignment = service.assign(_auth(manager), out.id, AssignBody(group_id=group.id))
    assert all(row.status == "not_started" for row in assignment.completions)
    created = [
        i
        for i in mike.onboarding_data[INBOX_KEY]["pushed_items"]
        if i["type"] == "assignment.created"
    ]
    assert created and created[0]["action_url"] == f"/open-house/{assignment.listing.id}/practice"

    sessions = {row.rep_name: row.rep_session_id for row in assignment.completions}
    for person in (mike, dana):
        practice = run(
            service.voice_session(
                _auth(person), sessions[person.full_name], VoiceSessionBody(archetype="surprise")
            )
        )
        run(service.score(_auth(person), sessions[person.full_name], practice.session_id))

    roster = {
        row.rep_name: row
        for row in service.assignment_detail(_auth(manager), assignment.id).completions
    }
    assert roster["Mike"].status == "completed" and roster["Mike"].best_score == 73
    assert roster["Dana"].status == "completed"
    assert roster["Lee"].status == "not_started" and roster["Lee"].best_score is None

    done = [
        i
        for i in manager.onboarding_data[INBOX_KEY]["pushed_items"]
        if i["type"] == "assignment.completed"
    ]
    assert len(done) == 1
    assert "Mike" in done[0]["body"] and "Dana" in done[0]["body"]


def test_overdue_assignment_notifies_manager_with_names():
    store = FakeStore()
    service, open_house = _desk(store, feed={"ATX12345": ("active", True)})
    manager = _profile(store, "Morgan", role="admin")
    mike = _profile(store, "Mike")
    out = _create(service, _auth(manager), LISTING_PAGE)
    _ingest(store, open_house, out.id, SessionInput("text", LISTING_PAGE), _ports())
    group = RepGroup(org_id=ORG, name="Floor")
    store.add(group)
    store.members[group.id] = [mike.id]
    assignment = service.assign(
        _auth(manager), out.id, AssignBody(group_id=group.id, due_at=_now() - timedelta(hours=1))
    )
    assert service.sweep(_auth(manager)) == {"overdue_notified": 1}
    assert service.sweep(_auth(manager)) == {"overdue_notified": 0}
    notes = [
        i
        for i in manager.onboarding_data[INBOX_KEY]["pushed_items"]
        if i["type"] == "assignment.overdue"
    ]
    assert "Mike" in notes[0]["body"]
    assert service.assignment_detail(_auth(manager), assignment.id).overdue is True


def test_share_and_assign_have_distinct_permission_checks():
    store = FakeStore()
    service, open_house = _desk(store)
    rep = _profile(store, "Dana")
    teammate = _profile(store, "Mike")
    stranger = _profile(store, "Sam")
    outsider = _profile(store, "Olive", org=OTHER_ORG)
    out = _create(service, _auth(rep), LISTING_PAGE)
    _ingest(store, open_house, out.id, SessionInput("text", LISTING_PAGE), _ports())

    with pytest.raises(PracticeDeskError) as denied:
        service.assign(_auth(rep), out.id, AssignBody(group_id=uuid4()))
    assert denied.value.status_code == 403
    with pytest.raises(PracticeDeskError):
        service.share(_auth(rep), out.id, ShareBody(mode="teammate", target_ids=[outsider.id]))
    with pytest.raises(PracticeDeskError):
        service.detail(_auth(stranger), out.id)

    shared = service.share(_auth(rep), out.id, ShareBody(mode="teammate", target_ids=[teammate.id]))
    assert shared.link == f"/practice-desk/{out.id}"
    assert service.detail(_auth(teammate), out.id).permissions.can_edit is False
    with pytest.raises(PracticeDeskError):
        service.detail(_auth(stranger), out.id)
    with pytest.raises(PracticeDeskError):
        service.detail(_auth(outsider), out.id)
    with pytest.raises(PracticeDeskError):
        run(
            service.voice_session(
                _auth(teammate), out.id, VoiceSessionBody(archetype="price_vs_size")
            )
        )

    mine = service.fork(_auth(teammate), out.id)
    assert mine.id != out.id
    assert (
        store.session(mine.id).linked_domain_entity_id
        == store.session(out.id).linked_domain_entity_id
    )


# --- Pure rules ----------------------------------------------------------------------


def test_session_status_mapping():
    assert next_session_status("draft", eligible=True) == "ready"
    assert next_session_status("draft", eligible=False) == "historical"
    assert next_session_status("ready", eligible=False) == "stale"
    assert next_session_status("stale", eligible=True) == "ready"
    assert next_session_status("historical", eligible=False) == "historical"
    assert status_pill("verifying", None) == "Draft"
    assert status_pill("historical", "pending") == "Historical"


def test_nudge_prefers_the_highest_value_missing_input():
    empty = compute_nudge([], inputs_seen=set())
    assert empty.action == "mls_id"
    no_mls = compute_nudge([], inputs_seen={"mls_id"})
    assert no_mls.action == "url"
    assert "website URL" in no_mls.message
    from app.features.open_house.catalog import CANONICAL_FIELDS

    full = [
        SimpleNamespace(field_key=key, field_value="x1", source="mls_feed")
        for _g, key, _l in CANONICAL_FIELDS
    ]
    assert compute_nudge(full, inputs_seen=set()) is None


def test_llm_calls_are_scoped_and_degrade_without_a_key(monkeypatch, caplog):
    monkeypatch.setattr(ai.settings, "OPENAI_API_KEY", "")
    caplog.set_level("INFO")
    result = run(ai.classify_input_source("https://www.redfin.com/home/1", "page"))
    assert result.is_listing_link is True and result.decided_by == "host_rule"
    other = run(ai.classify_input_source("https://news.example.test/a", "page"))
    assert other.is_listing_link is False
    assert run(ai.generate_session_title("beds: 3")) is None
    assert "practice_desk.llm purpose=classify_input_source outcome=skipped" in caplog.text
    for name in ("classify.j2", "extract.j2", "title.j2"):
        assert (Path(ai.__file__).resolve().parents[2] / "prompts/practice_desk" / name).exists()


def test_title_rejects_invented_numbers(monkeypatch):
    monkeypatch.setattr(ai.settings, "OPENAI_API_KEY", "k")

    async def fake(*_args, **_kwargs):
        return {"title": "142 Oak St — 5bd Open House"}

    monkeypatch.setattr(ai, "openai_chat_json", fake)
    assert run(ai.generate_session_title("address: 142 Oak St\nbeds: 3")) is None


def test_migration_extends_open_house_instead_of_duplicating():
    sql = Path(__file__).resolve().parents[3].joinpath("migrations/practice_desk.sql").read_text()
    for table in (
        "practice_desk_sessions",
        "practice_desk_folders",
        "practice_desk_messages",
        "practice_desk_assignments",
        "practice_desk_assignment_completions",
        "rep_groups",
    ):
        assert f"CREATE TABLE IF NOT EXISTS {table}" in sql
    assert "ALTER TABLE listing_facts ADD COLUMN IF NOT EXISTS source_detail" in sql
    assert "archived_at TIMESTAMPTZ" in sql
    assert "UNIQUE (assignment_id, rep_id)" in sql
    assert "CREATE TABLE IF NOT EXISTS listings" not in sql
    assert "CREATE TABLE IF NOT EXISTS listing_facts" not in sql
