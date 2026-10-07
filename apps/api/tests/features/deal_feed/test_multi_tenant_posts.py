"""Flock multi-dealer visibility and rich Drops.

Case D (no dealer assigned) must see nothing, never everything. Case E (a client naming a
dealer it does not sit on) must never write a Drop. Both run through the real service with a
fake repository so the checks cannot be skipped by a query filter that only looks right.
"""

from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from pydantic import ValidationError

from app.features.auth.context import AuthContext
from app.features.deal_feed.algorithms import (
    FeedScope,
    WriteTargetError,
    needs_assignment,
    resolve_feed_scope,
    resolve_write_target,
    shared_dealers,
)
from app.features.deal_feed.errors import DealFeedError
from app.features.deal_feed.repository import DealFeedRepository
from app.features.deal_feed.schemas import CreateDropBody
from app.features.deal_feed.service import DealFeedService


class _FakeRepo:
    """Only what the scope and write paths touch. Anything else raises loudly."""

    def __init__(self, tenants: dict[UUID, list[UUID]], names: dict[UUID, str] | None = None):
        self.tenants = tenants
        self.names = names or {}
        self.list_calls: list[tuple[UUID, ...]] = []
        self.inserted: list[dict] = []
        self.media_rows: list[tuple[UUID, list[dict]]] = []
        self.commits = 0

    def tenant_ids_for(self, user_id: UUID) -> list[UUID]:
        return list(self.tenants.get(user_id, []))

    def orgs_by_ids(self, ids):
        return {i: SimpleNamespace(id=i, name=self.names.get(i, "Rooftop")) for i in ids}

    def list_posts(self, *, dealership_ids, **_kwargs):
        self.list_calls.append(tuple(dealership_ids))
        return []

    def lead_in_dealership(self, *_args):
        return None

    def company_names(self, _dealership_id):
        return []

    def profiles_on_floor(self, _ids, _dealership_id):
        return []

    def insert_post(self, **kwargs):
        self.inserted.append(kwargs)
        return SimpleNamespace(id=uuid4(), is_deleted=False, **kwargs)

    def insert_media(self, post_id, items):
        self.media_rows.append((post_id, items))

    def add_tags(self, **_kwargs):
        return None

    def insert_entity_tags(self, _post_id, _tags):
        return None

    def mentions_for_posts(self, _post_ids):
        return {}

    def mentions_for_comments(self, _comment_ids):
        return {}

    def lock_and_count_recent_posts(self, _author_id, _since):
        return 0

    def trending_hashtags(self, **_kwargs):
        return []

    def insert_hashtags(self, _post_id, _tags):
        return None

    def insert_notification(self, **_kwargs):
        return True

    def members_of_dealer(self, _user_ids, _dealership_id):
        return set()

    def commit(self):
        self.commits += 1

    def rollback(self):
        return None


def _auth(user_id: UUID, role: str) -> AuthContext:
    profile = SimpleNamespace(id=user_id, organization_id=None, role=role)
    return AuthContext(user_id=user_id, org_id=None, role=role, email="", profile=profile)


def _service(repo: _FakeRepo) -> DealFeedService:
    service = DealFeedService(db=None)
    service.repo = repo
    service._maybe_streak = lambda *_args: None
    service._present_drop = lambda post, _auth: post
    return service


def _drop(**overrides) -> CreateDropBody:
    return CreateDropBody(raw_text="Held the trade and closed it.", drop_type="win", **overrides)


def test_scope_is_exactly_the_assigned_dealers_and_empty_means_nothing():
    a, b, c = uuid4(), uuid4(), uuid4()
    empty = resolve_feed_scope([])
    assert empty.readable_ids == ()
    assert empty.write_id is None
    assert empty.cross_dealership is False
    assert needs_assignment(empty) is True
    single = resolve_feed_scope([a])
    assert single.readable_ids == (a,)
    assert single.write_id == a
    assert single.cross_dealership is False
    merged = resolve_feed_scope([c, a, b, a])
    assert set(merged.readable_ids) == {a, b, c}
    assert len(merged.readable_ids) == 3
    assert merged.write_id is None
    assert merged.cross_dealership is True
    assert shared_dealers(merged, [b, uuid4()]) == (b,)


def test_write_target_only_accepts_a_dealer_the_session_already_has():
    a, b, foreign = uuid4(), uuid4(), uuid4()
    with pytest.raises(WriteTargetError) as unassigned:
        resolve_write_target(FeedScope((), None, False), None)
    assert unassigned.value.reason == "unassigned"
    with pytest.raises(WriteTargetError) as named_while_unassigned:
        resolve_write_target(FeedScope((), None, False), foreign)
    assert named_while_unassigned.value.reason == "unassigned"
    single = resolve_feed_scope([a])
    assert resolve_write_target(single, None) == a
    assert resolve_write_target(single, a) == a
    with pytest.raises(WriteTargetError) as cross:
        resolve_write_target(single, foreign)
    assert cross.value.reason == "foreign"
    merged = resolve_feed_scope([a, b])
    with pytest.raises(WriteTargetError) as ambiguous:
        resolve_write_target(merged, None)
    assert ambiguous.value.reason == "choose"
    assert resolve_write_target(merged, b) == b


def test_case_d_unassigned_user_gets_an_empty_feed_never_every_dealer():
    user = uuid4()
    repo = _FakeRepo({user: []})
    page = _service(repo).list_drops(
        _auth(user, "salesrep"), cursor=None, limit=20, author_id=None, view="floor"
    )
    assert page.drops == []
    assert page.needs_assignment is True
    assert page.can_write is False
    assert page.dealers == []
    assert page.cross_dealership is False
    assert repo.list_calls == [()]
    # The real query short-circuits on an empty set before it can build an unfiltered query.
    real = DealFeedRepository(db=None)
    assert (
        real.list_posts(
            dealership_ids=(),
            viewer_id=user,
            author_id=None,
            author_ids=None,
            reacted_by=None,
            reaction_types=None,
            cursor_time=None,
            cursor_id=None,
            limit=20,
        )
        == []
    )


@pytest.mark.parametrize("role", ["salesrep", "admin", "owner", "salesnest-admin"])
def test_case_d_holds_for_every_role(role):
    user = uuid4()
    repo = _FakeRepo({user: []})
    page = _service(repo).list_drops(
        _auth(user, role), cursor=None, limit=20, author_id=None, view="floor"
    )
    assert page.drops == []
    assert repo.list_calls == [()]


def test_case_d_unassigned_user_cannot_drop_or_upload():
    user = uuid4()
    service = _service(_FakeRepo({user: []}))
    with pytest.raises(DealFeedError) as blocked:
        service.create_drop(_auth(user, "salesrep"), _drop())
    assert blocked.value.status_code == 403
    assert "assigned" in blocked.value.detail
    with pytest.raises(DealFeedError) as upload:
        service.issue_upload(_auth(user, "salesrep"), "image", "image/png")
    assert upload.value.status_code == 403
    assert service.repo.inserted == []


def test_case_e_staff_cannot_drop_on_a_dealer_outside_user_tenant_roles():
    user, dealer_a, dealer_b = uuid4(), uuid4(), uuid4()
    repo = _FakeRepo({user: [dealer_a]})
    service = _service(repo)
    with pytest.raises(DealFeedError) as denied:
        service.create_drop(_auth(user, "salesrep"), _drop(dealership_id=dealer_b))
    assert denied.value.status_code == 403
    with pytest.raises(DealFeedError) as upload:
        service.issue_upload(_auth(user, "salesrep"), "image", "image/png", dealer_b)
    assert upload.value.status_code == 403
    assert repo.inserted == []
    assert repo.commits == 0


def test_case_e_holds_even_for_an_owner_role():
    user, dealer_a, foreign = uuid4(), uuid4(), uuid4()
    repo = _FakeRepo({user: [dealer_a]})
    with pytest.raises(DealFeedError) as denied:
        _service(repo).create_drop(_auth(user, "owner"), _drop(dealership_id=foreign))
    assert denied.value.status_code == 403
    assert repo.inserted == []


def test_case_a_staff_drops_on_their_one_dealer_without_choosing():
    user, dealer = uuid4(), uuid4()
    repo = _FakeRepo({user: [dealer]}, {dealer: "Downtown Motors - Pune"})
    service = _service(repo)
    service.create_drop(_auth(user, "salesrep"), _drop())
    assert repo.inserted[0]["dealership_id"] == dealer
    assert repo.inserted[0]["author_id"] == user
    assert repo.commits == 1
    page = service.list_drops(
        _auth(user, "salesrep"), cursor=None, limit=20, author_id=None, view="floor"
    )
    assert page.cross_dealership is False
    assert page.writing_on == "Downtown Motors - Pune"
    assert repo.list_calls[-1] == (dealer,)


def test_case_b_manager_sees_all_three_dealers_and_must_pick_one_to_drop():
    user = uuid4()
    dealers = [uuid4(), uuid4(), uuid4()]
    names = {dealers[0]: "Dealer A", dealers[1]: "Dealer B", dealers[2]: "Dealer C"}
    repo = _FakeRepo({user: dealers}, names)
    service = _service(repo)
    page = service.list_drops(
        _auth(user, "admin"), cursor=None, limit=20, author_id=None, view="floor"
    )
    assert set(repo.list_calls[-1]) == set(dealers)
    assert page.cross_dealership is True
    assert page.writing_on is None
    assert {dealer.name for dealer in page.dealers} == {"Dealer A", "Dealer B", "Dealer C"}
    with pytest.raises(DealFeedError) as ambiguous:
        service.create_drop(_auth(user, "admin"), _drop())
    assert ambiguous.value.status_code == 400
    service.create_drop(_auth(user, "admin"), _drop(dealership_id=dealers[1]))
    assert repo.inserted[-1]["dealership_id"] == dealers[1]


def test_dealer_changes_mid_session_apply_on_the_next_request():
    user, first, second = uuid4(), uuid4(), uuid4()
    repo = _FakeRepo({user: [first, second]})
    service = _service(repo)
    auth = _auth(user, "admin")
    assert set(service.scope_for(auth).readable_ids) == {first, second}
    repo.tenants[user] = [first]
    assert service.scope_for(auth).readable_ids == (first,)
    with pytest.raises(DealFeedError):
        service.create_drop(auth, _drop(dealership_id=second))
    repo.tenants[user] = []
    page = service.list_drops(auth, cursor=None, limit=20, author_id=None, view="floor")
    assert page.drops == []
    assert repo.list_calls[-1] == ()


def test_drop_text_and_media_are_validated_before_the_database():
    with pytest.raises(ValidationError):
        CreateDropBody(raw_text="   \n\t ", drop_type="win")
    with pytest.raises(ValidationError):
        CreateDropBody(raw_text="", drop_type="win")
    with pytest.raises(ValidationError):
        CreateDropBody(raw_text="x" * 10001, drop_type="win")
    assert len(CreateDropBody(raw_text="x" * 10000, drop_type="win").raw_text) == 10000
    one = {"type": "image", "url": "/api/feed/media/x/y.png"}
    with pytest.raises(ValidationError):
        CreateDropBody(raw_text="ok", drop_type="win", media=[one] * 11)
    with pytest.raises(ValidationError):
        CreateDropBody(raw_text="ok", drop_type="win", media=[{**one, "caption": "c" * 501}])
    body = CreateDropBody(
        raw_text="Two walkarounds.",
        drop_type="win",
        media=[
            {"type": "video", "url": "/v1.mp4", "duration_sec": 30, "caption": "Front"},
            {"type": "video", "url": "/v2.mp4", "duration_sec": 40, "caption": "Interior"},
            one,
        ],
    )
    assert [item.caption for item in body.media] == ["Front", "Interior", None]


def test_drop_insert_is_one_transaction_and_media_rows_keep_their_order():
    user, dealer = uuid4(), uuid4()
    repo = _FakeRepo({user: [dealer]})
    service = _service(repo)
    rows = [
        {"media_type": "video", "storage_url": "/a.mp4", "caption": "Front", "order_index": 0},
        {"media_type": "video", "storage_url": "/b.mp4", "caption": "Back", "order_index": 1},
    ]
    service.media = SimpleNamespace(prepare_attachments=lambda _dealer, _items: rows)
    service.create_drop(_auth(user, "salesrep"), _drop())
    assert repo.inserted[0]["media"] == []
    assert repo.media_rows[0][1] == rows
    assert repo.commits == 1


def test_migration_keeps_the_staff_rule_and_fails_closed_on_the_placeholder():
    sql = (
        Path(__file__).resolve().parents[3] / "migrations" / "flock_multi_tenant_posts.sql"
    ).read_text(encoding="utf-8")
    assert "uq_user_tenant_roles_one_staff" in sql
    assert "role IN ('staff', 'manager', 'owner')" in sql
    assert "media_type IN ('image', 'video')" in sql
    assert "a0000000-0000-0000-0000-000000000001" in sql
    assert "char_length(raw_text) <= 10000" in sql
