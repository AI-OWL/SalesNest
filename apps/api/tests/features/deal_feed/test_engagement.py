"""Flock segment 03: Likes, threaded Replies, and Shares over HTTP.

Runs the real routes and service against an in-memory repository. The fake keeps the real
rules that live in SQL: one Like per person per target, one Share per person per Drop,
COUNT(*) at read time, and removed Replies shown only while something still hangs under them.
"""

from __future__ import annotations

import inspect
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from fastapi import FastAPI

from app.database import get_db
from app.features.auth.context import AuthContext, get_auth_context
from app.features.deal_feed import routes as feed_routes
from app.features.deal_feed import service as feed_service
from app.features.deal_feed.algorithms import clean_share_quote, reply_visible_to, self_mark_blocked
from app.features.deal_feed.service import DealFeedService
from app.models.deal_feed import FeedShare
from tests.features.deal_feed.asgi_client import AsgiClient

DEALER_A, DEALER_Z = uuid4(), uuid4()
API = "/api/feed"


class _World:
    def __init__(self) -> None:
        self.roles: dict[UUID, list[UUID]] = {}
        self.auth_roles: dict[UUID, str] = {}
        self.profiles: dict[UUID, SimpleNamespace] = {}
        self.posts: dict[UUID, SimpleNamespace] = {}
        self.comments: dict[UUID, SimpleNamespace] = {}
        self.likes: set[tuple[UUID, UUID | None, UUID | None]] = set()
        self.shares: dict[tuple[UUID, UUID], SimpleNamespace] = {}
        self.clock = datetime(2026, 10, 1, tzinfo=timezone.utc)

    def tick(self) -> datetime:
        self.clock += timedelta(seconds=1)
        return self.clock

    def person(self, *dealers: UUID, role: str = "salesrep") -> UUID:
        user_id = uuid4()
        self.profiles[user_id] = SimpleNamespace(
            id=user_id, full_name="Pat Rep", role=role, onboarding_data=None
        )
        self.roles[user_id] = list(dealers)
        self.auth_roles[user_id] = role
        return user_id

    def drop(self, author: UUID, dealer: UUID, status: str = "approved") -> UUID:
        post = SimpleNamespace(
            id=uuid4(),
            author_id=author,
            dealership_id=dealer,
            drop_type="win",
            sanitized_text="Held the trade.",
            win_tag="none",
            reply_audience="floor",
            safety_status=status,
            is_deleted=False,
            created_at=self.tick(),
        )
        self.posts[post.id] = post
        return post.id

    def reply(
        self, author: UUID, post_id: UUID, parent: UUID | None = None, status: str = "approved"
    ) -> UUID:
        comment = SimpleNamespace(
            id=uuid4(),
            post_id=post_id,
            parent_comment_id=parent,
            author_id=author,
            dealership_id=self.posts[post_id].dealership_id,
            raw_text="On it.",
            sanitized_text="On it.",
            safety_status=status,
            is_deleted=False,
            deleted_at=None,
            deleted_by=None,
            created_at=self.tick(),
        )
        self.comments[comment.id] = comment
        return comment.id


class _FakeRepo:
    def __init__(self, world: _World) -> None:
        self.w = world

    def tenant_ids_for(self, user_id):
        return list(self.w.roles.get(user_id, []))

    def profile(self, user_id):
        return self.w.profiles.get(user_id)

    def profiles_by_ids(self, ids):
        return {i: self.w.profiles[i] for i in ids if i in self.w.profiles}

    def xp_by_user_ids(self, _ids):
        return {}

    def orgs_by_ids(self, ids):
        return {i: SimpleNamespace(id=i, name="Dealer", parent_id=None) for i in ids}

    def company_names(self, _dealer):
        return []

    def followee_ids(self, _user):
        return []

    def engagement_dates(self, _user, _start):
        return set()

    def get_post(self, post_id):
        return self.w.posts.get(post_id)

    def get_comment(self, comment_id):
        return self.w.comments.get(comment_id)

    def media_for_posts(self, post_ids):
        return {post_id: [] for post_id in post_ids}

    def my_post_reactions(self, user_id, post_ids):
        found = {post_id: [] for post_id in post_ids}
        for liker, post_id, _comment in self.w.likes:
            if liker == user_id and post_id in found:
                found[post_id].append("like")
        return found

    def insert_comment(self, **kwargs):
        comment = SimpleNamespace(
            id=uuid4(),
            is_deleted=False,
            deleted_at=None,
            deleted_by=None,
            created_at=self.w.tick(),
            **kwargs,
        )
        self.w.comments[comment.id] = comment
        return comment

    def add_tags(self, **_kwargs):
        return None

    def list_comments(self, *, post_id, viewer_id, limit, **_kwargs):
        rows = [c for c in self.w.comments.values() if c.post_id == post_id]
        rows = [c for c in rows if c.safety_status == "approved" or c.author_id == viewer_id]
        parents = {c.parent_comment_id for c in self.w.comments.values()}
        rows = [c for c in rows if not c.is_deleted or c.id in parents]
        return sorted(rows, key=lambda c: c.created_at)[:limit]

    def soft_delete_comment(self, comment, actor_id, now):
        comment.is_deleted, comment.deleted_at, comment.deleted_by = True, now, actor_id

    def insert_like(self, *, user_id, post_id, comment_id):
        key = (user_id, post_id, comment_id)
        if key in self.w.likes:
            return False
        self.w.likes.add(key)
        return True

    def delete_like(self, *, user_id, post_id, comment_id):
        self.w.likes.discard((user_id, post_id, comment_id))

    def reaction_counts_for(self, post_ids, kinds):
        found = {post_id: {} for post_id in post_ids}
        if "like" in kinds:
            for _user, post_id, _comment in self.w.likes:
                if post_id in found:
                    found[post_id]["like"] = found[post_id].get("like", 0) + 1
        return found

    def reply_counts_for(self, post_ids):
        found: dict[UUID, int] = {}
        for c in self.w.comments.values():
            if c.post_id in post_ids and c.safety_status == "approved" and not c.is_deleted:
                found[c.post_id] = found.get(c.post_id, 0) + 1
        return found

    def comment_like_counts(self, comment_ids):
        found: dict[UUID, int] = {}
        for _user, _post, comment_id in self.w.likes:
            if comment_id in comment_ids:
                found[comment_id] = found.get(comment_id, 0) + 1
        return found

    def my_comment_likes(self, user_id, comment_ids):
        return {c for u, _p, c in self.w.likes if u == user_id and c in comment_ids}

    def insert_share(self, *, post_id, sharer_id, quote_comment):
        if (post_id, sharer_id) in self.w.shares:
            return False
        now = self.w.tick()
        self.w.shares[(post_id, sharer_id)] = SimpleNamespace(
            id=uuid4(),
            post_id=post_id,
            sharer_id=sharer_id,
            quote_comment=quote_comment,
            created_at=now,
            updated_at=now,
        )
        return True

    def get_share(self, post_id, sharer_id):
        return self.w.shares.get((post_id, sharer_id))

    def delete_share(self, post_id, sharer_id):
        self.w.shares.pop((post_id, sharer_id), None)

    def share_counts_for(self, post_ids):
        found: dict[UUID, int] = {}
        for post_id, _sharer in self.w.shares:
            if post_id in post_ids:
                found[post_id] = found.get(post_id, 0) + 1
        return found

    def my_shares(self, user_id, post_ids):
        return {p: row for (p, s), row in self.w.shares.items() if s == user_id and p in post_ids}

    def shares_by(self, *, sharer_id, dealership_ids, limit):
        pairs = []
        for (post_id, sharer), row in self.w.shares.items():
            post = self.w.posts[post_id]
            if (
                sharer == sharer_id
                and post.dealership_id in dealership_ids
                and post.safety_status == "approved"
            ):
                pairs.append((row, post))
        return pairs[:limit]

    def entity_tags_for_posts(self, post_ids):
        return {post_id: [] for post_id in post_ids}

    def followed_entities(self, _user):
        return []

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
        return None

    def rollback(self):
        return None


@pytest.fixture
def world(monkeypatch):
    w = _World()
    monkeypatch.setattr(feed_service, "DealFeedRepository", lambda _db: _FakeRepo(w))

    def _approve(comment_id):
        comment = w.comments.get(comment_id)
        if comment is not None and comment.safety_status == "pending":
            comment.safety_status = "approved"

    monkeypatch.setattr(feed_routes, "_classify_reply", _approve)
    return w


@pytest.fixture
def as_user(world):
    app = FastAPI()
    app.include_router(feed_routes.router, prefix=API)
    app.dependency_overrides[get_db] = lambda: None
    current: dict[str, UUID] = {}

    def _auth() -> AuthContext:
        user_id = current["id"]
        role = world.auth_roles[user_id]
        profile = SimpleNamespace(id=user_id, organization_id=None, role=role)
        return AuthContext(user_id=user_id, org_id=None, role=role, email="", profile=profile)

    app.dependency_overrides[get_auth_context] = _auth
    client = AsgiClient(app)

    def _login(user_id: UUID) -> AsgiClient:
        current["id"] = user_id
        return client

    return _login


def _like(client, kind: str, target) -> int:
    return client.post(
        f"{API}/likes", json={"likeable_type": kind, "likeable_id": str(target)}
    ).status_code


def _reply(client, post_id, text="On it.", parent=None):
    body = {"raw_text": text}
    if parent is not None:
        body["parent_comment_id"] = str(parent)
    return client.post(f"{API}/drops/{post_id}/replies", json=body)


def _thread(client, post_id) -> dict:
    response = client.get(f"{API}/drops/{post_id}")
    assert response.status_code == 200
    return response.json()


@pytest.fixture
def floor(world):
    """Staff A and B on Dealer A, a stranger on Dealer Z, and one approved Drop on each."""
    a = world.person(DEALER_A)
    b = world.person(DEALER_A)
    z = world.person(DEALER_Z)
    return SimpleNamespace(
        a=a, b=b, z=z, drop_a=world.drop(b, DEALER_A), drop_z=world.drop(z, DEALER_Z)
    )


# Likes


def test_like_post_in_accessible_tenant_succeeds(world, as_user, floor):
    response = as_user(floor.a).post(
        f"{API}/likes", json={"likeable_type": "post", "likeable_id": str(floor.drop_a)}
    )
    assert response.status_code == 201
    assert response.json()["like_count"] == 1
    assert (floor.a, floor.drop_a, None) in world.likes


def test_duplicate_like_and_missing_unlike_are_idempotent(world, as_user, floor):
    client = as_user(floor.a)
    assert _like(client, "post", floor.drop_a) == 201
    assert _like(client, "post", floor.drop_a) == 201
    assert len(world.likes) == 1
    assert client.delete(f"{API}/likes/post/{floor.drop_a}").status_code == 204
    assert client.delete(f"{API}/likes/post/{floor.drop_a}").status_code == 204
    assert world.likes == set()


def test_self_like_allowed(world, as_user, floor):
    own = world.drop(floor.a, DEALER_A)
    assert _like(as_user(floor.a), "post", own) == 201
    reply = world.reply(floor.a, own)
    assert _like(as_user(floor.a), "comment", reply) == 201


def test_old_reaction_route_likes_the_same_way(world, as_user, floor):
    own = world.drop(floor.a, DEALER_A)
    client = as_user(floor.a)
    first = client.post(f"{API}/drops/{own}/reactions", json={"reaction_type": "like"})
    again = client.post(f"{API}/drops/{own}/reactions", json={"reaction_type": "like"})
    assert first.status_code == again.status_code == 200
    assert again.json()["reaction_counts"]["like"] == 1
    assert again.json()["my_reactions"] == ["like"]


def test_post_and_comment_likes_are_independent(world, as_user, floor):
    reply = world.reply(floor.b, floor.drop_a)
    client = as_user(floor.a)
    assert _like(client, "post", floor.drop_a) == 201
    assert _like(client, "comment", reply) == 201
    assert world.likes == {(floor.a, floor.drop_a, None), (floor.a, None, reply)}
    assert client.delete(f"{API}/likes/post/{floor.drop_a}").status_code == 204
    assert world.likes == {(floor.a, None, reply)}
    thread = _thread(client, floor.drop_a)
    assert thread["drop"]["reaction_counts"]["like"] == 0
    assert thread["replies"][0]["like_count"] == 1
    assert thread["replies"][0]["liked_by_me"] is True


def test_like_a_removed_or_unknown_reply_is_404(world, as_user, floor):
    reply = world.reply(floor.a, floor.drop_a)
    world.comments[reply].is_deleted = True
    client = as_user(floor.a)
    assert _like(client, "comment", reply) == 404
    assert _like(client, "comment", uuid4()) == 404
    assert _like(client, "post", uuid4()) == 404


def test_like_waits_until_the_drop_is_on_the_floor(world, as_user, floor):
    pending = world.drop(floor.a, DEALER_A, status="pending")
    assert _like(as_user(floor.a), "post", pending) == 400
    assert _like(as_user(floor.b), "post", pending) == 404


# Case E: every action on another tenant's Drop is 404, never 403.


def test_like_post_outside_accessible_tenants_returns_404(world, as_user, floor):
    response = as_user(floor.a).post(
        f"{API}/likes", json={"likeable_type": "post", "likeable_id": str(floor.drop_z)}
    )
    assert response.status_code == 404
    assert world.likes == set()


def test_every_action_on_an_inaccessible_drop_is_404(world, as_user, floor):
    reply_z = world.reply(floor.z, floor.drop_z)
    client = as_user(floor.a)
    assert _like(client, "comment", reply_z) == 404
    assert client.delete(f"{API}/likes/post/{floor.drop_z}").status_code == 404
    assert _reply(client, floor.drop_z).status_code == 404
    assert client.post(f"{API}/shares", json={"post_id": str(floor.drop_z)}).status_code == 404
    assert (
        client.patch(f"{API}/shares/{floor.drop_z}", json={"quote_comment": "x"}).status_code == 404
    )
    assert client.delete(f"{API}/shares/{floor.drop_z}").status_code == 404
    assert client.delete(f"{API}/drops/{floor.drop_z}/replies/{reply_z}").status_code == 404
    assert world.likes == set() and world.shares == {}
    assert world.comments[reply_z].is_deleted is False


def test_access_is_rechecked_on_every_action(world, as_user, floor):
    client = as_user(floor.a)
    assert _like(client, "post", floor.drop_a) == 201
    world.roles[floor.a] = [DEALER_Z]
    assert _reply(client, floor.drop_a).status_code == 404
    assert client.post(f"{API}/shares", json={"post_id": str(floor.drop_a)}).status_code == 404
    assert client.delete(f"{API}/likes/post/{floor.drop_a}").status_code == 404


# Replies


def test_comment_on_inaccessible_post_returns_404(world, as_user, floor):
    assert _reply(as_user(floor.a), floor.drop_z, "test").status_code == 404


def test_nested_reply_to_comment(world, as_user, floor):
    top = world.reply(floor.b, floor.drop_a)
    response = _reply(as_user(floor.a), floor.drop_a, "replying", parent=top)
    assert response.status_code == 201
    assert response.json()["parent_comment_id"] == str(top)


def test_three_level_thread_and_deeper_chains_store_every_link(world, as_user, floor):
    user_c = world.person(DEALER_A)
    level_1 = _reply(as_user(floor.a), floor.drop_a, "A").json()["id"]
    level_2 = _reply(as_user(floor.b), floor.drop_a, "B", parent=level_1).json()["id"]
    level_3 = _reply(as_user(user_c), floor.drop_a, "C", parent=level_2).json()["id"]
    assert world.comments[UUID(level_3)].parent_comment_id == UUID(level_2)
    assert world.comments[UUID(level_2)].parent_comment_id == UUID(level_1)
    parent = level_3
    for depth in range(10):
        parent = _reply(as_user(floor.a), floor.drop_a, f"deep {depth}", parent=parent).json()["id"]
    replies = _thread(as_user(floor.a), floor.drop_a)["replies"]
    assert len(replies) == 13
    assert _thread(as_user(floor.a), floor.drop_a)["drop"]["reply_count"] == 13


def test_reply_parent_from_another_drop_is_rejected(world, as_user, floor):
    other_drop = world.drop(floor.b, DEALER_A)
    foreign_parent = world.reply(floor.b, other_drop)
    response = _reply(as_user(floor.a), floor.drop_a, parent=foreign_parent)
    assert response.status_code == 400
    assert _reply(as_user(floor.a), floor.drop_a, parent=uuid4()).status_code == 400


def test_reply_cannot_hang_under_a_removed_reply(world, as_user, floor):
    parent = world.reply(floor.b, floor.drop_a)
    world.comments[parent].is_deleted = True
    assert _reply(as_user(floor.a), floor.drop_a, parent=parent).status_code == 400


def test_soft_delete_preserves_child_replies(world, as_user, floor):
    parent = world.reply(floor.a, floor.drop_a)
    child_1 = world.reply(floor.b, floor.drop_a, parent=parent)
    child_2 = world.reply(floor.b, floor.drop_a, parent=parent)
    client = as_user(floor.a)
    assert client.delete(f"{API}/drops/{floor.drop_a}/replies/{parent}").status_code == 200
    assert parent in world.comments
    assert world.comments[parent].is_deleted is True
    assert world.comments[child_1].parent_comment_id == parent
    assert world.comments[child_2].parent_comment_id == parent
    thread = _thread(client, floor.drop_a)
    by_id = {row["id"]: row for row in thread["replies"]}
    placeholder = by_id[str(parent)]
    assert placeholder["is_deleted"] is True
    assert (
        placeholder["text"] == ""
        and placeholder["author_id"] is None
        and placeholder["author_name"] == ""
    )
    assert by_id[str(child_1)]["parent_comment_id"] == str(parent)
    assert thread["drop"]["reply_count"] == 2


def test_removed_leaf_reply_drops_out_of_the_thread(world, as_user, floor):
    leaf = world.reply(floor.a, floor.drop_a)
    client = as_user(floor.a)
    assert client.delete(f"{API}/drops/{floor.drop_a}/replies/{leaf}").status_code == 200
    assert client.delete(f"{API}/drops/{floor.drop_a}/replies/{leaf}").status_code == 200
    assert _thread(client, floor.drop_a)["replies"] == []
    assert leaf in world.comments


def test_cannot_delete_someone_elses_comment(world, as_user, floor):
    theirs = world.reply(floor.b, floor.drop_a)
    response = as_user(floor.a).delete(f"{API}/drops/{floor.drop_a}/replies/{theirs}")
    assert response.status_code == 403
    assert world.comments[theirs].is_deleted is False


def test_manager_takedown_is_also_a_soft_delete(world, as_user, floor):
    manager = world.person(DEALER_A, role="owner")
    theirs = world.reply(floor.b, floor.drop_a)
    child = world.reply(floor.a, floor.drop_a, parent=theirs)
    assert (
        as_user(manager).delete(f"{API}/drops/{floor.drop_a}/replies/{theirs}").status_code == 200
    )
    assert world.comments[theirs].is_deleted is True
    assert world.comments[theirs].deleted_by == manager
    assert world.comments[child].parent_comment_id == theirs


def test_only_the_author_sees_a_delete_option(world, as_user, floor):
    world.reply(floor.b, floor.drop_a)
    replies = _thread(as_user(floor.a), floor.drop_a)["replies"]
    assert replies[0]["can_delete"] is False
    replies = _thread(as_user(floor.b), floor.drop_a)["replies"]
    assert replies[0]["can_delete"] is True


# Shares


def test_share_post_succeeds_and_is_idempotent(world, as_user, floor):
    client = as_user(floor.a)
    first = client.post(
        f"{API}/shares", json={"post_id": str(floor.drop_a), "quote_comment": "Watch this desk"}
    )
    assert first.status_code == 201
    second = client.post(
        f"{API}/shares", json={"post_id": str(floor.drop_a), "quote_comment": "A new note"}
    )
    assert second.status_code == 201
    assert len(world.shares) == 1
    assert second.json()["quote_comment"] == "Watch this desk"
    assert second.json()["share_count"] == 1


def test_share_inaccessible_post_returns_404(world, as_user, floor):
    response = as_user(floor.a).post(f"{API}/shares", json={"post_id": str(floor.drop_z)})
    assert response.status_code == 404


def test_editing_the_quote_is_an_update_not_a_new_share(world, as_user, floor):
    client = as_user(floor.a)
    assert (
        client.patch(f"{API}/shares/{floor.drop_a}", json={"quote_comment": "early"}).status_code
        == 404
    )
    assert client.post(f"{API}/shares", json={"post_id": str(floor.drop_a)}).status_code == 201
    updated = client.patch(
        f"{API}/shares/{floor.drop_a}", json={"quote_comment": "  Reach me at pat@x.com  "}
    )
    assert updated.status_code == 200
    assert "pat@x.com" not in updated.json()["quote_comment"]
    assert len(world.shares) == 1
    cleared = client.patch(f"{API}/shares/{floor.drop_a}", json={"quote_comment": "   "})
    assert cleared.json()["quote_comment"] is None
    too_long = client.post(
        f"{API}/shares", json={"post_id": str(floor.drop_a), "quote_comment": "x" * 501}
    )
    assert too_long.status_code == 422


def test_unshare_is_idempotent(world, as_user, floor):
    client = as_user(floor.a)
    assert client.delete(f"{API}/shares/{floor.drop_a}").status_code == 204
    assert client.post(f"{API}/shares", json={"post_id": str(floor.drop_a)}).status_code == 201
    assert client.delete(f"{API}/shares/{floor.drop_a}").status_code == 204
    assert world.shares == {}


def test_share_is_a_pointer_not_a_copy():
    columns = set(FeedShare.__table__.columns.keys())
    assert columns == {"id", "post_id", "sharer_id", "quote_comment", "created_at", "updated_at"}
    assert {c.name for c in FeedShare.__table__.constraints if c.name} >= {
        "one_share_per_user_per_post"
    }


def test_a_profile_lists_only_shares_the_viewer_can_already_read(world, as_user, floor):
    both = world.person(DEALER_A, DEALER_Z)
    client = as_user(both)
    assert client.post(f"{API}/shares", json={"post_id": str(floor.drop_a)}).status_code == 201
    assert client.post(f"{API}/shares", json={"post_id": str(floor.drop_z)}).status_code == 201
    mine = client.get(f"{API}/users/{both}/shares").json()["items"]
    assert {item["drop"]["id"] for item in mine} == {str(floor.drop_a), str(floor.drop_z)}
    seen_by_a = as_user(floor.a).get(f"{API}/users/{both}/shares").json()["items"]
    assert [item["drop"]["id"] for item in seen_by_a] == [str(floor.drop_a)]
    assert seen_by_a[0]["drop"]["share_count"] == 1


# Counts and the single gate


def test_counts_are_read_from_rows(world, as_user, floor):
    world.reply(floor.a, floor.drop_a)
    world.reply(floor.b, floor.drop_a, status="pending")
    as_user(floor.a).post(f"{API}/shares", json={"post_id": str(floor.drop_a)})
    _like(as_user(floor.a), "post", floor.drop_a)
    _like(as_user(floor.b), "post", floor.drop_a)
    drop = _thread(as_user(floor.a), floor.drop_a)["drop"]
    assert drop["reaction_counts"]["like"] == 2
    assert drop["reply_count"] == 1
    assert drop["share_count"] == 1
    assert drop["shared_by_me"] is True


def test_no_denormalized_counter_is_written():
    source = inspect.getsource(feed_service)
    assert "reply_count = " not in source.replace("reply_count=0", "")
    assert "adjust_reaction_count" not in source
    assert "post.reaction_counts" not in source


def test_engagement_paths_share_one_visibility_gate():
    gate = inspect.getsource(DealFeedService._assert_can_view_post)
    assert "readable_ids" in gate and "404" in gate
    comment_gate = inspect.getsource(DealFeedService._assert_can_view_comment)
    assert "_assert_can_view_post" in comment_gate
    like_gate = inspect.getsource(DealFeedService._likeable_target)
    assert "_assert_can_view_post" in like_gate and "_assert_can_view_comment" in like_gate
    for method in ("like", "unlike"):
        assert "_likeable_target" in inspect.getsource(getattr(DealFeedService, method))
    for method in ("add_reply", "delete_reply", "share", "update_share_quote", "unshare"):
        source = inspect.getsource(getattr(DealFeedService, method))
        assert "_assert_can_view_post" in source, method
        assert "readable_ids" not in source, method


def test_pure_engagement_rules():
    actor, other = uuid4(), uuid4()
    assert self_mark_blocked("like", actor, actor) is False
    assert self_mark_blocked("fire", actor, actor) is True
    assert reply_visible_to(
        safety_status="approved", author_id=other, viewer_id=actor, is_deleted=False
    )
    assert reply_visible_to(
        safety_status="pending", author_id=actor, viewer_id=actor, is_deleted=False
    )
    assert not reply_visible_to(
        safety_status="pending", author_id=other, viewer_id=actor, is_deleted=False
    )
    assert not reply_visible_to(
        safety_status="approved", author_id=actor, viewer_id=actor, is_deleted=True
    )
    assert clean_share_quote(None) is None
    assert clean_share_quote("   ") is None
    assert clean_share_quote("  hi ") == "hi"
    with pytest.raises(ValueError):
        clean_share_quote("x" * 501)


def test_migration_is_additive_and_keeps_threads_intact():
    sql = (Path(__file__).resolve().parents[3] / "migrations" / "flock_engagement.sql").read_text()
    assert "is_deleted BOOLEAN NOT NULL DEFAULT FALSE" in sql
    assert "ON DELETE SET NULL" in sql
    assert "one_share_per_user_per_post UNIQUE (post_id, sharer_id)" in sql
    assert "NOT VALID" in sql
    assert "DROP TABLE" not in sql.split("BEGIN;", 1)[1]
