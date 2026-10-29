"""Flock segment 02: Track (follow) people, companies, and domains over HTTP.

Runs the real routes and service against an in-memory repository. The fake list_posts keeps
the real query's order: dealer scope first, then the Track filter, so the Following view can
only narrow what the dealer scope already allows.
"""

from __future__ import annotations

from datetime import datetime, timezone
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from fastapi import FastAPI

from app.database import get_db
from app.features.auth.context import AuthContext, get_auth_context
from app.features.deal_feed import routes as feed_routes
from app.features.deal_feed import service as feed_service
from app.features.deal_feed.algorithms import (
    dealer_groups,
    follow_block_reason,
    highest_tenant_role,
    normalize_follow_entity_id,
    rank_suggestions,
)
from tests.features.deal_feed.asgi_client import AsgiClient

GROUP_1, GROUP_2 = uuid4(), uuid4()
DEALER_A, DEALER_B, DEALER_C, DEALER_Z = uuid4(), uuid4(), uuid4(), uuid4()
DEALER_X = uuid4()
PARENTS = {
    DEALER_A: GROUP_1,
    DEALER_B: GROUP_1,
    DEALER_C: GROUP_1,
    DEALER_Z: GROUP_1,
    DEALER_X: GROUP_2,
}


class _World:
    def __init__(self) -> None:
        self.roles: dict[UUID, list[tuple[UUID, str]]] = {}
        self.profiles: dict[UUID, SimpleNamespace] = {}
        self.follows: dict[tuple[UUID, str, str], datetime] = {}
        self.posts: list[SimpleNamespace] = []
        self.list_calls: list[dict] = []

    def person(self, *assignments: tuple[UUID, str]) -> UUID:
        user_id = uuid4()
        self.profiles[user_id] = SimpleNamespace(
            id=user_id, full_name="Pat Rep", role="salesrep", onboarding_data=None
        )
        self.roles[user_id] = list(assignments)
        return user_id

    def drop_by(self, author: UUID, dealer: UUID) -> UUID:
        post = SimpleNamespace(
            id=uuid4(),
            author_id=author,
            dealership_id=dealer,
            drop_type="win",
            sanitized_text="Held the trade.",
            win_tag="none",
            reply_audience="floor",
            safety_status="approved",
            is_deleted=False,
            created_at=datetime.now(timezone.utc),
        )
        self.posts.append(post)
        return post.id


class _FakeRepo:
    def __init__(self, world: _World) -> None:
        self.w = world

    def profile(self, user_id):
        return self.w.profiles.get(user_id)

    def tenant_roles_for(self, user_id):
        return list(self.w.roles.get(user_id, []))

    def tenant_ids_for(self, user_id):
        return [tenant for tenant, _ in self.w.roles.get(user_id, [])]

    def parents_of(self, ids):
        return {i: PARENTS.get(i) for i in ids}

    def insert_follow(self, follower_id, entity_type, entity_id):
        self.w.follows.setdefault((follower_id, entity_type, entity_id), datetime.now(timezone.utc))

    def get_follow(self, follower_id, entity_type, entity_id):
        created = self.w.follows.get((follower_id, entity_type, entity_id))
        if created is None:
            return None
        return SimpleNamespace(entity_type=entity_type, entity_id=entity_id, created_at=created)

    def follow_exists(self, follower_id, entity_type, entity_id):
        return (follower_id, entity_type, entity_id) in self.w.follows

    def delete_follow(self, follower_id, entity_type, entity_id):
        self.w.follows.pop((follower_id, entity_type, entity_id), None)

    def follows_of(self, follower_id):
        return [
            SimpleNamespace(entity_type=t, entity_id=e, created_at=c)
            for (f, t, e), c in self.w.follows.items()
            if f == follower_id
        ]

    def followee_ids(self, follower_id):
        return [UUID(e) for (f, t, e) in self.w.follows if f == follower_id and t == "user"]

    def list_posts(self, *, dealership_ids, author_ids, limit, **_kwargs):
        self.w.list_calls.append(
            {"dealership_ids": tuple(dealership_ids), "author_ids": author_ids}
        )
        if not dealership_ids:
            return []
        rows = [post for post in self.w.posts if post.dealership_id in dealership_ids]
        if author_ids is not None:
            rows = [post for post in rows if post.author_id in author_ids]
        return rows[:limit]

    def orgs_by_ids(self, ids):
        return {
            i: SimpleNamespace(id=i, name=f"Dealer {str(i)[:4]}", parent_id=PARENTS.get(i))
            for i in ids
        }

    def profiles_by_ids(self, ids):
        return {i: self.w.profiles[i] for i in ids if i in self.w.profiles}

    def my_post_reactions(self, _user, post_ids):
        return {post_id: [] for post_id in post_ids}

    def xp_by_user_ids(self, _ids):
        return {}

    def media_for_posts(self, post_ids):
        return {post_id: [] for post_id in post_ids}

    def reaction_counts_for(self, post_ids, _kinds):
        return {post_id: {} for post_id in post_ids}

    def reply_counts_for(self, _post_ids):
        return {}

    def share_counts_for(self, _post_ids):
        return {}

    def my_shares(self, _user, _post_ids):
        return {}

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

    def teammates(self, dealership_ids):
        return [
            self.w.profiles[user_id]
            for user_id, roles in self.w.roles.items()
            if any(tenant in dealership_ids for tenant, _ in roles)
        ]

    def recent_drop_counts(self, dealership_ids, since):
        counts: dict[UUID, int] = {}
        for post in self.w.posts:
            if post.dealership_id in dealership_ids and post.created_at >= since:
                counts[post.author_id] = counts.get(post.author_id, 0) + 1
        return counts

    def commit(self):
        return None

    def rollback(self):
        return None


@pytest.fixture
def world(monkeypatch):
    w = _World()
    monkeypatch.setattr(feed_service, "DealFeedRepository", lambda _db: _FakeRepo(w))
    return w


@pytest.fixture
def as_user(world):
    app = FastAPI()
    app.include_router(feed_routes.router, prefix="/api/feed")
    app.dependency_overrides[get_db] = lambda: None
    current: dict[str, UUID] = {}

    def _auth() -> AuthContext:
        user_id = current["id"]
        profile = SimpleNamespace(id=user_id, organization_id=None, role="salesrep")
        return AuthContext(user_id=user_id, org_id=None, role="salesrep", email="", profile=profile)

    app.dependency_overrides[get_auth_context] = _auth
    client = AsgiClient(app)

    def _login(user_id: UUID) -> AsgiClient:
        current["id"] = user_id
        return client

    return _login


def _follow(client: AsgiClient, entity_type: str, entity_id) -> int:
    return client.post(
        "/api/feed/follows", json={"entity_type": entity_type, "entity_id": str(entity_id)}
    ).status_code


def test_follow_colleague_same_tenant_succeeds(world, as_user):
    staff_a = world.person((DEALER_A, "staff"))
    staff_b = world.person((DEALER_A, "staff"))
    assert _follow(as_user(staff_a), "user", staff_b) == 201
    assert (staff_a, "user", str(staff_b)) in world.follows


def test_follow_colleague_different_tenant_rejected(world, as_user):
    staff_a = world.person((DEALER_A, "staff"))
    staff_c = world.person((DEALER_B, "staff"))
    response = as_user(staff_a).post(
        "/api/feed/follows", json={"entity_type": "user", "entity_id": str(staff_c)}
    )
    assert response.status_code == 403
    assert "share a dealer" in response.json()["detail"]
    assert world.follows == {}


def test_follow_company_or_domain_has_no_tenant_restriction(world, as_user):
    unassigned = world.person()
    client = as_user(unassigned)
    assert _follow(client, "company", "  Tata   MOTORS ") == 201
    assert _follow(client, "domain", "Commercial Vehicles") == 201
    assert (unassigned, "company", "tata motors") in world.follows
    listed = client.get("/api/feed/follows").json()["follows"]
    assert {(row["entity_type"], row["entity_id"]) for row in listed} == {
        ("company", "tata motors"),
        ("domain", "commercial vehicles"),
    }


def test_self_follow_rejected(world, as_user):
    staff_a = world.person((DEALER_A, "staff"))
    assert _follow(as_user(staff_a), "user", staff_a) == 400
    manager = world.person((DEALER_A, "manager"))
    assert _follow(as_user(manager), "user", manager) == 400
    assert world.follows == {}


def test_duplicate_follow_is_idempotent(world, as_user):
    staff_a = world.person((DEALER_A, "staff"))
    staff_b = world.person((DEALER_A, "staff"))
    client = as_user(staff_a)
    assert _follow(client, "user", staff_b) == 201
    first = world.follows[(staff_a, "user", str(staff_b))]
    assert _follow(client, "user", str(staff_b).upper()) == 201
    assert len(world.follows) == 1
    assert world.follows[(staff_a, "user", str(staff_b))] == first
    assert _follow(client, "company", "Acme") == 201
    assert _follow(client, "company", "ACME") == 201
    assert len(world.follows) == 2


def test_unfollow_not_followed_is_idempotent(world, as_user):
    staff_a = world.person((DEALER_A, "staff"))
    staff_b = world.person((DEALER_A, "staff"))
    client = as_user(staff_a)
    assert client.delete(f"/api/feed/follows/user/{staff_b}").status_code == 204
    assert client.delete("/api/feed/follows/company/never-tracked").status_code == 204
    assert _follow(client, "user", staff_b) == 201
    assert client.delete(f"/api/feed/follows/user/{staff_b}").status_code == 204
    assert world.follows == {}


def test_manager_can_follow_colleague_in_any_managed_tenant(world, as_user):
    manager = world.person((DEALER_A, "manager"), (DEALER_B, "manager"), (DEALER_C, "manager"))
    staff_in_b = world.person((DEALER_B, "staff"))
    assert _follow(as_user(manager), "user", staff_in_b) == 201


def test_manager_can_follow_user_with_zero_shared_tenants_in_the_group(world, as_user):
    manager = world.person((DEALER_A, "manager"), (DEALER_B, "manager"), (DEALER_C, "manager"))
    staff_in_z = world.person((DEALER_Z, "staff"))
    assert _follow(as_user(manager), "user", staff_in_z) == 201


def test_owner_can_follow_user_with_zero_shared_tenants_in_the_group(world, as_user):
    owner = world.person((DEALER_A, "owner"))
    staff_in_z = world.person((DEALER_Z, "staff"))
    assert _follow(as_user(owner), "user", staff_in_z) == 201


@pytest.mark.parametrize("role", ["manager", "owner"])
def test_manager_and_owner_cannot_follow_into_another_customers_group(world, as_user, role):
    leader = world.person((DEALER_A, role))
    other_customer = world.person((DEALER_X, "staff"))
    response = as_user(leader).post(
        "/api/feed/follows", json={"entity_type": "user", "entity_id": str(other_customer)}
    )
    assert response.status_code == 403
    assert world.follows == {}


def test_staff_still_restricted_despite_manager_exemption_existing(world, as_user):
    staff_a = world.person((DEALER_A, "staff"))
    staff_in_z = world.person((DEALER_Z, "staff"))
    assert _follow(as_user(staff_a), "user", staff_in_z) == 403


def test_highest_role_anywhere_decides_the_exemption(world, as_user):
    mixed = world.person((DEALER_A, "staff"), (DEALER_B, "manager"))
    staff_in_z = world.person((DEALER_Z, "staff"))
    assert _follow(as_user(mixed), "user", staff_in_z) == 201


def test_unassigned_user_cannot_follow_a_person(world, as_user):
    unassigned = world.person()
    staff_a = world.person((DEALER_A, "staff"))
    assert _follow(as_user(unassigned), "user", staff_a) == 403


def test_unknown_or_malformed_person_is_rejected(world, as_user):
    manager = world.person((DEALER_A, "manager"))
    client = as_user(manager)
    assert _follow(client, "user", uuid4()) == 404
    assert _follow(client, "user", "not-a-uuid") == 400
    assert _follow(client, "team", "anything") == 422
    assert _follow(client, "company", "   ") == 400


def test_manager_following_unrelated_user_does_not_grant_post_visibility(world, as_user):
    manager = world.person((DEALER_A, "manager"), (DEALER_B, "manager"), (DEALER_C, "manager"))
    staff_in_z = world.person((DEALER_Z, "staff"))
    staff_in_a = world.person((DEALER_A, "staff"))
    hidden = world.drop_by(staff_in_z, DEALER_Z)
    visible = world.drop_by(staff_in_a, DEALER_A)
    client = as_user(manager)
    assert _follow(client, "user", staff_in_z) == 201
    assert _follow(client, "user", staff_in_a) == 201
    for view in ("tracking", "floor"):
        ids = {drop["id"] for drop in client.get(f"/api/feed/drops?view={view}").json()["drops"]}
        assert str(hidden) not in ids
        assert str(visible) in ids
    tracking_call = world.list_calls[0]
    assert set(tracking_call["dealership_ids"]) == {DEALER_A, DEALER_B, DEALER_C}
    assert set(tracking_call["author_ids"]) == {staff_in_z, staff_in_a}


def test_following_view_fails_closed_for_an_unassigned_user(world, as_user):
    unassigned = world.person()
    staff_a = world.person((DEALER_A, "staff"))
    world.drop_by(staff_a, DEALER_A)
    world.follows[(unassigned, "user", str(staff_a))] = datetime.now(timezone.utc)
    page = as_user(unassigned).get("/api/feed/drops?view=tracking").json()
    assert page["drops"] == []
    assert world.list_calls[-1]["dealership_ids"] == ()


def test_removed_dealer_hides_drops_but_keeps_the_track(world, as_user):
    manager = world.person((DEALER_A, "manager"), (DEALER_B, "manager"))
    staff_in_b = world.person((DEALER_B, "staff"))
    drop = world.drop_by(staff_in_b, DEALER_B)
    client = as_user(manager)
    assert _follow(client, "user", staff_in_b) == 201
    assert str(drop) in {
        d["id"] for d in client.get("/api/feed/drops?view=tracking").json()["drops"]
    }
    world.roles[manager] = [(DEALER_A, "manager")]
    assert client.get("/api/feed/drops?view=tracking").json()["drops"] == []
    assert (manager, "user", str(staff_in_b)) in world.follows


def test_legacy_track_routes_use_the_same_rules(world, as_user):
    staff_a = world.person((DEALER_A, "staff"))
    staff_b = world.person((DEALER_A, "staff"))
    staff_c = world.person((DEALER_B, "staff"))
    client = as_user(staff_a)
    assert client.post(f"/api/feed/users/{staff_b}/track").status_code == 200
    assert client.post(f"/api/feed/users/{staff_c}/track").status_code == 403
    assert client.delete(f"/api/feed/users/{staff_b}/track").status_code == 200
    assert world.follows == {}


def test_who_to_follow_skips_self_tracked_and_other_floors_busiest_first(world, as_user):
    me = world.person((DEALER_A, "staff"))
    quiet = world.person((DEALER_A, "staff"))
    busy = world.person((DEALER_A, "staff"))
    tracked = world.person((DEALER_A, "staff"))
    elsewhere = world.person((DEALER_B, "staff"))
    world.drop_by(busy, DEALER_A)
    world.drop_by(busy, DEALER_A)
    world.drop_by(elsewhere, DEALER_B)
    client = as_user(me)
    assert _follow(client, "user", tracked) == 201

    people = client.get("/api/feed/people/suggested?limit=5").json()["people"]
    assert [person["id"] for person in people] == [str(busy), str(quiet)]
    assert [person["recent_drops"] for person in people] == [2, 0]
    for person in people:
        assert _follow(client, "user", person["id"]) == 201
    assert client.get("/api/feed/people/suggested").json()["people"] == []
    tracked_ids = {
        person["id"] for person in client.get("/api/feed/people/tracked").json()["teammates"]
    }
    assert tracked_ids == {str(tracked), str(busy), str(quiet)}
    assert as_user(elsewhere).get("/api/feed/people/tracked").json()["teammates"] == []


def test_rank_suggestions_keeps_caller_order_on_ties_and_caps():
    viewer, a, b, c = uuid4(), uuid4(), uuid4(), uuid4()
    ranked = rank_suggestions(
        [viewer, a, b, c, a], viewer_id=viewer, followed_ids=[], recent_drops={c: 1}, limit=2
    )
    assert ranked == [c, a]
    assert rank_suggestions([a], viewer_id=viewer, followed_ids=[a], recent_drops={}, limit=3) == []


def test_pure_follow_rules():
    assert highest_tenant_role([]) == "staff"
    assert highest_tenant_role(["staff", "manager"]) == "manager"
    assert highest_tenant_role(["manager", "owner", "staff"]) == "owner"
    assert highest_tenant_role(["superuser"]) == "staff"
    assert normalize_follow_entity_id("user", str(DEALER_A).upper()) == str(DEALER_A)
    assert normalize_follow_entity_id("domain", " EV   Trucks ") == "ev trucks"
    with pytest.raises(ValueError):
        normalize_follow_entity_id("company", "x" * 201)
    assert dealer_groups({DEALER_A: GROUP_1, DEALER_X: None}) == {GROUP_1, DEALER_X}
    actor, target = uuid4(), uuid4()
    assert (
        follow_block_reason(
            actor_id=actor,
            target_id=target,
            highest_role="staff",
            actor_tenant_ids=[DEALER_A],
            target_tenant_ids=[DEALER_A],
            actor_group_ids=[],
            target_group_ids=[],
        )
        is None
    )
    assert (
        follow_block_reason(
            actor_id=actor,
            target_id=target,
            highest_role="staff",
            actor_tenant_ids=[DEALER_A],
            target_tenant_ids=[DEALER_B],
            actor_group_ids=[GROUP_1],
            target_group_ids=[GROUP_1],
        )[0]
        == 403
    )
