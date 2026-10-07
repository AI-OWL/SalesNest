"""Flock segment 04: Timeline, Search, and Trends over HTTP.

Runs the real routes and service against an in-memory repository. The fake keeps the order
the SQL uses: dealer scope first, then the view, text match, or GROUP BY.
"""

from __future__ import annotations

import inspect
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import quote
from uuid import UUID, uuid4

import pytest
from fastapi import FastAPI

from app.database import get_db
from app.features.auth.context import AuthContext, get_auth_context
from app.features.deal_feed import routes as feed_routes
from app.features.deal_feed import service as feed_service
from app.features.deal_feed.algorithms import (
    EntityTagError,
    clamp_trend_hours,
    clean_entity_tags,
    search_needle,
)
from app.features.deal_feed.service import DealFeedService
from app.models.deal_feed import FeedPost
from tests.features.deal_feed.asgi_client import AsgiClient

DEALER_A, DEALER_B, DEALER_C = uuid4(), uuid4(), uuid4()
API = "/api/feed"
NOW = datetime.now(timezone.utc)


class _World:
    def __init__(self) -> None:
        self.roles: dict[UUID, list[UUID]] = {}
        self.profiles: dict[UUID, SimpleNamespace] = {}
        self.posts: dict[UUID, SimpleNamespace] = {}
        self.tags: dict[UUID, list[tuple[str, str]]] = {}
        self.follows: set[tuple[UUID, str, str]] = set()
        self.client_names: dict[UUID, list[str]] = {}
        self.search_calls: list[tuple] = []
        self.trend_calls: list[tuple] = []

    def person(self, *dealers: UUID) -> UUID:
        user_id = uuid4()
        self.profiles[user_id] = SimpleNamespace(
            id=user_id, full_name="Pat Rep", role="salesrep", onboarding_data=None
        )
        self.roles[user_id] = list(dealers)
        return user_id

    def drop(
        self,
        author: UUID,
        dealer: UUID,
        text: str = "Held the trade.",
        *,
        tags: list[tuple[str, str]] | None = None,
        status: str = "approved",
        at: datetime | None = None,
        raw: str | None = None,
    ) -> UUID:
        post = SimpleNamespace(
            id=uuid4(),
            author_id=author,
            dealership_id=dealer,
            drop_type="win",
            raw_text=raw or text,
            sanitized_text=text,
            win_tag="none",
            reply_audience="floor",
            safety_status=status,
            is_deleted=False,
            created_at=at or NOW - timedelta(minutes=len(self.posts) + 1),
        )
        self.posts[post.id] = post
        self.tags[post.id] = list(tags or [])
        return post.id


def _newest_first(rows):
    return sorted(rows, key=lambda p: (p.created_at, p.id), reverse=True)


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
        return {i: SimpleNamespace(id=i, name=f"Dealer {str(i)[:4]}", parent_id=None) for i in ids}

    def company_names(self, dealer):
        return list(self.w.client_names.get(dealer, []))

    def engagement_dates(self, _user, _start):
        return set()

    def followee_ids(self, follower_id):
        return [UUID(e) for (f, t, e) in self.w.follows if f == follower_id and t == "user"]

    def followed_entities(self, follower_id):
        return [(t, e) for (f, t, e) in self.w.follows if f == follower_id and t != "user"]

    def list_posts(
        self,
        *,
        dealership_ids,
        viewer_id,
        author_ids,
        followed_entities=None,
        cursor_time,
        cursor_id,
        limit,
        **_kw,
    ):
        if not dealership_ids:
            return []
        rows = [p for p in self.w.posts.values() if p.dealership_id in dealership_ids]
        rows = [p for p in rows if p.safety_status == "approved" or p.author_id == viewer_id]
        if author_ids is not None or followed_entities is not None:
            wanted = set(followed_entities or [])
            rows = [
                p
                for p in rows
                if p.author_id in set(author_ids or [])
                or wanted.intersection(self.w.tags.get(p.id, []))
            ]
        if cursor_time is not None:
            rows = [p for p in rows if (p.created_at, p.id) < (cursor_time, cursor_id)]
        return _newest_first(rows)[:limit]

    def search_posts(self, *, dealership_ids, viewer_id, needle, limit):
        self.w.search_calls.append((tuple(dealership_ids), needle))
        if not dealership_ids or not needle:
            return []
        terms = needle.lower().split()
        hits = []
        for p in self.w.posts.values():
            if p.dealership_id not in dealership_ids:
                continue
            if p.safety_status != "approved" and p.author_id != viewer_id:
                continue
            words = p.sanitized_text.lower().replace(".", " ").split()
            if all(term in words for term in terms):
                hits.append((sum(words.count(term) for term in terms), p))
        hits.sort(key=lambda pair: (pair[0], pair[1].created_at), reverse=True)
        return [p for _rank, p in hits][:limit]

    def trending_entities(self, *, dealership_ids, since, limit):
        self.w.trend_calls.append((tuple(dealership_ids), since))
        if not dealership_ids:
            return []
        counts: dict[tuple[str, str], int] = {}
        for p in self.w.posts.values():
            if (
                p.dealership_id in dealership_ids
                and p.safety_status == "approved"
                and p.created_at >= since
            ):
                for tag in set(self.w.tags.get(p.id, [])):
                    counts[tag] = counts.get(tag, 0) + 1
        ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0][1]))
        return [(t, e, n) for (t, e), n in ranked[:limit]]

    def insert_post(self, **kwargs):
        post = SimpleNamespace(
            id=uuid4(), is_deleted=False, created_at=datetime.now(timezone.utc), **kwargs
        )
        self.w.posts[post.id] = post
        self.w.tags[post.id] = []
        return post

    def insert_media(self, _post_id, _items):
        return None

    def add_tags(self, **_kwargs):
        return None

    def insert_entity_tags(self, post_id, tags):
        self.w.tags[post_id] = list(tags)

    def entity_tags_for_posts(self, post_ids):
        return {post_id: list(self.w.tags.get(post_id, [])) for post_id in post_ids}

    def my_post_reactions(self, _user, post_ids):
        return {post_id: [] for post_id in post_ids}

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
    monkeypatch.setattr(feed_routes, "_classify_drop", lambda _post_id: None)
    return w


@pytest.fixture
def as_user(world):
    app = FastAPI()
    app.include_router(feed_routes.router, prefix=API)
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


def _ids(page: dict) -> list[str]:
    return [drop["id"] for drop in page["drops"]]


# Part A: Timeline


def test_timeline_returns_only_accessible_tenants(world, as_user):
    manager = world.person(DEALER_A, DEALER_B)
    in_a = world.drop(world.person(DEALER_A), DEALER_A)
    in_b = world.drop(world.person(DEALER_B), DEALER_B)
    in_c = world.drop(world.person(DEALER_C), DEALER_C)
    page = as_user(manager).get(f"{API}/timeline").json()
    assert set(_ids(page)) == {str(in_a), str(in_b)}
    assert str(in_c) not in _ids(page)
    assert page["cross_dealership"] is True
    assert {drop["dealership_name"] for drop in page["drops"]} == {
        f"Dealer {str(DEALER_A)[:4]}",
        f"Dealer {str(DEALER_B)[:4]}",
    }


def test_following_filter_still_respects_tenant_boundary(world, as_user):
    manager = world.person(DEALER_A)
    outsider = world.person(DEALER_C)
    colleague = world.person(DEALER_A)
    world.follows |= {(manager, "user", str(outsider)), (manager, "user", str(colleague))}
    hidden = world.drop(outsider, DEALER_C)
    shown = world.drop(colleague, DEALER_A)
    world.drop(world.person(DEALER_A), DEALER_A)
    page = as_user(manager).get(f"{API}/timeline?following_only=true").json()
    assert _ids(page) == [str(shown)]
    assert str(hidden) not in _ids(page)
    assert str(outsider) not in [drop["author_id"] for drop in page["drops"]]


def test_following_includes_tracked_companies_inside_the_tenant_only(world, as_user):
    viewer = world.person(DEALER_A)
    world.follows.add((viewer, "company", "tata motors"))
    tagged_here = world.drop(world.person(DEALER_A), DEALER_A, tags=[("company", "tata motors")])
    world.drop(world.person(DEALER_C), DEALER_C, tags=[("company", "tata motors")])
    world.drop(world.person(DEALER_A), DEALER_A, tags=[("company", "mahindra")])
    page = as_user(viewer).get(f"{API}/timeline?following_only=true").json()
    assert _ids(page) == [str(tagged_here)]
    assert page["drops"][0]["entity_tags"] == [
        {"entity_type": "company", "entity_id": "tata motors"}
    ]


def test_cursor_pagination_no_duplicates_with_concurrent_inserts(world, as_user):
    staff = world.person(DEALER_A)
    other = world.person(DEALER_A)
    seeded = [world.drop(other, DEALER_A, f"Drop {i}") for i in range(8)]
    client = as_user(staff)
    page1 = client.get(f"{API}/timeline?limit=5").json()
    assert page1["has_more"] is True
    newest = world.drop(other, DEALER_A, "Landed between page loads", at=datetime.now(timezone.utc))
    page2 = client.get(f"{API}/timeline?limit=5&cursor={quote(page1['next_cursor'])}").json()
    assert set(_ids(page1)).isdisjoint(_ids(page2))
    assert set(_ids(page1)) | set(_ids(page2)) == {str(i) for i in seeded}
    assert str(newest) not in _ids(page2)
    assert page2["has_more"] is False and page2["next_cursor"] is None


def test_drops_sharing_a_timestamp_are_not_skipped_at_a_page_edge(world, as_user):
    staff = world.person(DEALER_A)
    same = NOW - timedelta(hours=1)
    seeded = {str(world.drop(staff, DEALER_A, f"Tie {i}", at=same)) for i in range(5)}
    client = as_user(staff)
    seen: list[str] = []
    cursor = None
    while True:
        url = f"{API}/timeline?limit=2" + (f"&cursor={quote(cursor)}" if cursor else "")
        page = client.get(url).json()
        seen += _ids(page)
        cursor = page["next_cursor"]
        if not page["has_more"]:
            break
    assert sorted(seen) == sorted(seeded)
    assert len(seen) == len(set(seen))


def test_unassigned_user_gets_an_empty_timeline(world, as_user):
    nobody = world.person()
    world.drop(world.person(DEALER_A), DEALER_A)
    for url in (f"{API}/timeline", f"{API}/timeline?following_only=true"):
        page = as_user(nobody).get(url).json()
        assert (
            page["drops"] == [] and page["has_more"] is False and page["needs_assignment"] is True
        )


# Part B: Search


def test_search_finds_matching_content(world, as_user):
    staff = world.person(DEALER_A)
    match = world.drop(
        world.person(DEALER_A), DEALER_A, "Margin pressure on the used lot this week."
    )
    world.drop(world.person(DEALER_A), DEALER_A, "Closed a lease.")
    response = as_user(staff).get(f"{API}/search?q=margin pressure")
    assert response.status_code == 200
    assert _ids(response.json()) == [str(match)]


def test_search_respects_tenant_boundary(world, as_user):
    staff = world.person(DEALER_A)
    elsewhere = world.drop(world.person(DEALER_C), DEALER_C, "Margin pressure everywhere.")
    page = as_user(staff).get(f"{API}/search?q=margin pressure").json()
    assert str(elsewhere) not in _ids(page)
    assert world.search_calls[-1][0] == (DEALER_A,)


def test_search_ranks_by_relevance_and_hides_others_pending_drops(world, as_user):
    staff = world.person(DEALER_A)
    peer = world.person(DEALER_A)
    once = world.drop(peer, DEALER_A, "Margin talk.", at=NOW - timedelta(minutes=1))
    twice = world.drop(peer, DEALER_A, "Margin margin margin.", at=NOW - timedelta(days=2))
    world.drop(peer, DEALER_A, "Margin under review.", status="pending")
    mine_pending = world.drop(staff, DEALER_A, "My margin note.", status="pending")
    ids = _ids(as_user(staff).get(f"{API}/search?q=margin").json())
    assert ids.index(str(twice)) < ids.index(str(once))
    assert set(ids) == {str(once), str(twice), str(mine_pending)}


def test_blank_search_returns_nothing(world, as_user):
    staff = world.person(DEALER_A)
    world.drop(staff, DEALER_A, "Margin.")
    page = as_user(staff).get(f"{API}/search?q=%20%20").json()
    assert page == {"query": "", "drops": []}


def test_search_only_ever_indexes_scrubbed_text():
    computed = FeedPost.__table__.c.search_vector.computed.sqltext.text
    assert "sanitized_text" in computed and "raw_text" not in computed
    sql = (
        Path(__file__).resolve().parents[3] / "migrations" / "flock_timeline_search_trends.sql"
    ).read_text()
    generated = sql.split("GENERATED ALWAYS AS", 1)[1].split(";", 1)[0]
    assert "sanitized_text" in generated and "raw_text" not in generated
    assert "USING GIN (search_vector)" in sql


# Part C: Trends


def test_trends_ranks_by_mention_count(world, as_user):
    staff = world.person(DEALER_A)
    peer = world.person(DEALER_A)
    for _ in range(3):
        world.drop(peer, DEALER_A, tags=[("company", "tata motors")])
    world.drop(peer, DEALER_A, tags=[("domain", "ev trucks")])
    trends = as_user(staff).get(f"{API}/trends").json()["trends"]
    assert trends[0] == {"entity_type": "company", "entity_id": "tata motors", "mention_count": 3}
    assert trends[0]["mention_count"] >= trends[1]["mention_count"]


def test_trends_excludes_posts_outside_time_window(world, as_user):
    staff = world.person(DEALER_A)
    world.drop(
        world.person(DEALER_A),
        DEALER_A,
        tags=[("company", "old news")],
        at=NOW - timedelta(days=90),
    )
    world.drop(
        world.person(DEALER_A), DEALER_A, tags=[("company", "fresh")], at=NOW - timedelta(hours=2)
    )
    body = as_user(staff).get(f"{API}/trends?hours=48").json()
    assert body["hours"] == 48
    assert [t["entity_id"] for t in body["trends"]] == ["fresh"]


def test_trends_respects_tenant_boundary(world, as_user):
    staff = world.person(DEALER_A)
    elsewhere = world.person(DEALER_C)
    for _ in range(100):
        world.drop(elsewhere, DEALER_C, tags=[("company", "loud elsewhere")])
    world.drop(world.person(DEALER_A), DEALER_A, tags=[("company", "quiet here")])
    trends = as_user(staff).get(f"{API}/trends").json()["trends"]
    assert [t["entity_id"] for t in trends] == ["quiet here"]


def test_trends_skip_drops_still_in_review_and_bad_windows_are_rejected(world, as_user):
    staff = world.person(DEALER_A)
    world.drop(staff, DEALER_A, tags=[("company", "held back")], status="pending")
    client = as_user(staff)
    assert client.get(f"{API}/trends").json()["trends"] == []
    assert client.get(f"{API}/trends?hours=0").status_code == 422
    assert client.get(f"{API}/trends?hours=500").status_code == 422


# Case 3: losing a dealer shrinks all three on the very next request.


def test_removing_a_tenant_shrinks_timeline_search_and_trends_immediately(world, as_user):
    manager = world.person(DEALER_A, DEALER_B)
    peer_b = world.person(DEALER_B)
    world.follows.add((manager, "user", str(peer_b)))
    in_a = world.drop(world.person(DEALER_A), DEALER_A, "Margin in A.", tags=[("company", "alpha")])
    in_b = world.drop(peer_b, DEALER_B, "Margin in B.", tags=[("company", "bravo")])
    client = as_user(manager)

    def snapshot():
        return (
            set(_ids(client.get(f"{API}/timeline").json())),
            set(_ids(client.get(f"{API}/timeline?following_only=true").json())),
            set(_ids(client.get(f"{API}/search?q=margin").json())),
            {t["entity_id"] for t in client.get(f"{API}/trends").json()["trends"]},
        )

    assert snapshot() == (
        {str(in_a), str(in_b)},
        {str(in_b)},
        {str(in_a), str(in_b)},
        {"alpha", "bravo"},
    )
    world.roles[manager] = [DEALER_A]
    assert snapshot() == ({str(in_a)}, set(), {str(in_a)}, {"alpha"})
    world.roles[manager] = []
    assert snapshot() == (set(), set(), set(), set())


# Tagging Drops


def test_drop_tags_are_normalized_capped_and_never_a_client_name(world, as_user):
    staff = world.person(DEALER_A)
    world.client_names[DEALER_A] = ["Acme Fleet Services"]
    client = as_user(staff)
    body = {"raw_text": "Big week.", "drop_type": "win"}
    ok = client.post(
        f"{API}/drops",
        json={
            **body,
            "entity_tags": [
                {"entity_type": "company", "entity_id": "  Tata   MOTORS "},
                {"entity_type": "company", "entity_id": "tata motors"},
                {"entity_type": "domain", "entity_id": "EV Trucks"},
            ],
        },
    )
    assert ok.status_code == 201
    assert ok.json()["entity_tags"] == [
        {"entity_type": "company", "entity_id": "tata motors"},
        {"entity_type": "domain", "entity_id": "ev trucks"},
    ]
    client_tag = client.post(
        f"{API}/drops",
        json={
            **body,
            "entity_tags": [{"entity_type": "company", "entity_id": "acme fleet services inc"}],
        },
    )
    assert client_tag.status_code == 400
    four = [{"entity_type": "domain", "entity_id": f"d{i}"} for i in range(4)]
    assert client.post(f"{API}/drops", json={**body, "entity_tags": four}).status_code == 422
    user_tag = client.post(
        f"{API}/drops", json={**body, "entity_tags": [{"entity_type": "user", "entity_id": "x"}]}
    )
    assert user_tag.status_code == 422


def test_pure_rules():
    assert clean_entity_tags([("company", " A  B ")], []) == [("company", "a b")]
    with pytest.raises(EntityTagError) as blocked:
        clean_entity_tags([("company", "The Acme Group")], ["acme"])
    assert blocked.value.reason == "client"
    assert clean_entity_tags([("company", "acmetech")], ["acme"]) == [("company", "acmetech")]
    with pytest.raises(EntityTagError):
        clean_entity_tags([("domain", f"d{i}") for i in range(4)], [])
    assert clamp_trend_hours(None) == 48
    assert clamp_trend_hours(0) == 1
    assert clamp_trend_hours(10_000) == 168
    assert search_needle("  margin \n pressure ") == "margin pressure"
    assert len(search_needle("x" * 900)) == 200


def test_every_read_path_starts_from_the_fresh_dealer_scope():
    for method in ("list_drops", "search", "trends"):
        source = inspect.getsource(getattr(DealFeedService, method))
        assert "self.scope_for(auth)" in source, method
        assert "scope.readable_ids" in source, method
    timeline_src = inspect.getsource(feed_routes.timeline)
    assert "list_drops" in timeline_src
