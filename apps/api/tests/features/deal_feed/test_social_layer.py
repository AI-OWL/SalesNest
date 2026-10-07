"""Flock segment 05: notifications, mentions, For You, hubs, hashtags, reports, rate limit.

Real routes and service against an in-memory repository. The fake applies the same filters the
SQL does (dealer scope, approved or own, not removed) so boundary tests mean something; a few
tests at the bottom compile the real queries with the Postgres dialect.
"""

from __future__ import annotations

import inspect
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from fastapi import FastAPI
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import Query, Session

from app.database import get_db
from app.features.auth.context import AuthContext, get_auth_context
from app.features.client_compat.notification_feed import notification_visible_for_role
from app.features.deal_feed import notifications as feed_notifications
from app.features.deal_feed import routes as feed_routes
from app.features.deal_feed import service as feed_service
from app.features.deal_feed.algorithms import (
    FOR_YOU_LIKE_WEIGHT,
    FOR_YOU_RECENCY_PER_HOUR,
    FOR_YOU_REPLY_WEIGHT,
    FOR_YOU_SHARE_WEIGHT,
    FOR_YOU_TRACKED_BOOST,
    FOR_YOU_TREND_BOOST,
    POST_RATE_LIMIT,
    extract_hashtags,
    extract_mention_handles,
    for_you_score,
    normalize_hub_entity,
    reply_recipients,
)
from app.features.deal_feed.repository import DealFeedRepository
from app.features.deal_feed.service import DealFeedService
from tests.features.deal_feed.asgi_client import AsgiClient

API = "/api/feed"
GROUP_1, GROUP_2 = uuid4(), uuid4()
DEALER_A, DEALER_B, DEALER_Z = uuid4(), uuid4(), uuid4()
PARENTS = {DEALER_A: GROUP_1, DEALER_B: GROUP_1, DEALER_Z: GROUP_2}
APPROVED = {"recommended_status": "approved", "reason": "", "tone_classification": "ok"}


class _World:
    def __init__(self) -> None:
        self.roles: dict[UUID, list[tuple[UUID, str]]] = {}
        self.auth_roles: dict[UUID, str] = {}
        self.profiles: dict[UUID, SimpleNamespace] = {}
        self.posts: dict[UUID, SimpleNamespace] = {}
        self.comments: dict[UUID, SimpleNamespace] = {}
        self.likes: set[tuple[UUID, UUID | None, UUID | None]] = set()
        self.shares: set[tuple[UUID, UUID]] = set()
        self.follows: set[tuple[UUID, str, str]] = set()
        self.mentions: list[tuple[UUID | None, UUID | None, UUID]] = []
        self.entity_tags: dict[UUID, list[tuple[str, str]]] = {}
        self.hashtags: dict[UUID, list[str]] = {}
        self.notifications: list[SimpleNamespace] = []
        self.reports: list[SimpleNamespace] = []
        self.client_names: dict[UUID, list[str]] = {}
        self.clock = datetime.now(timezone.utc) - timedelta(days=1)

    def tick(self) -> datetime:
        self.clock += timedelta(seconds=1)
        return self.clock

    def person(
        self,
        *dealers: UUID,
        role: str = "staff",
        handle: str | None = None,
        auth_role: str = "salesrep",
    ) -> UUID:
        user_id = uuid4()
        self.profiles[user_id] = SimpleNamespace(
            id=user_id,
            full_name=f"Pat {str(user_id)[:4]}",
            role=auth_role,
            onboarding_data=None,
            handle=handle or f"u{str(user_id)[:8]}",
        )
        self.roles[user_id] = [(dealer, role) for dealer in dealers]
        self.auth_roles[user_id] = auth_role
        return user_id

    def handle(self, user_id: UUID) -> str:
        return self.profiles[user_id].handle

    def drop(
        self,
        author: UUID,
        dealer: UUID,
        text: str = "Held the trade.",
        *,
        status: str = "approved",
        at: datetime | None = None,
        tags: list[tuple[str, str]] | None = None,
        hashtags: list[str] | None = None,
    ) -> UUID:
        post = SimpleNamespace(
            id=uuid4(),
            author_id=author,
            dealership_id=dealer,
            drop_type="win",
            raw_text=text,
            sanitized_text=text,
            win_tag="none",
            reply_audience="floor",
            safety_status=status,
            published_at=None,
            is_deleted=False,
            deleted_at=None,
            deleted_by=None,
            created_at=at or self.tick(),
        )
        self.posts[post.id] = post
        self.entity_tags[post.id] = list(tags or [])
        self.hashtags[post.id] = list(hashtags or [])
        return post.id

    def reply(self, author: UUID, post_id: UUID, parent: UUID | None = None) -> UUID:
        comment = SimpleNamespace(
            id=uuid4(),
            post_id=post_id,
            parent_comment_id=parent,
            author_id=author,
            dealership_id=self.posts[post_id].dealership_id,
            raw_text="On it.",
            sanitized_text="On it.",
            safety_status="approved",
            is_deleted=False,
            deleted_at=None,
            deleted_by=None,
            created_at=self.tick(),
        )
        self.comments[comment.id] = comment
        return comment.id

    def notes_for(self, user_id: UUID) -> list[SimpleNamespace]:
        return [n for n in self.notifications if n.recipient_id == user_id]

    def mentioned_on_post(self, post_id) -> set[UUID]:
        return {user for p, _c, user in self.mentions if p == UUID(str(post_id))}


def _visible(world: _World, p, dealership_ids, viewer_id) -> bool:
    return (
        p.dealership_id in dealership_ids
        and not p.is_deleted
        and (p.safety_status == "approved" or p.author_id == viewer_id)
    )


class _FakeRepo:
    def __init__(self, world: _World) -> None:
        self.w = world

    # people and dealers
    def tenant_ids_for(self, user_id):
        return [dealer for dealer, _role in self.w.roles.get(user_id, [])]

    def tenant_roles_for(self, user_id):
        return list(self.w.roles.get(user_id, []))

    def parents_of(self, dealers):
        return {dealer: PARENTS.get(dealer) for dealer in dealers}

    def members_of_dealer(self, user_ids, dealer):
        return {u for u in user_ids if dealer in self.tenant_ids_for(u)}

    def profile(self, user_id):
        return self.w.profiles.get(user_id)

    def profiles_by_ids(self, ids):
        return {i: self.w.profiles[i] for i in ids if i in self.w.profiles}

    def profiles_by_handles(self, handles):
        return [p for p in self.w.profiles.values() if p.handle in handles]

    def orgs_by_ids(self, ids):
        return {
            i: SimpleNamespace(id=i, name=f"Dealer {str(i)[:4]}", parent_id=PARENTS.get(i))
            for i in ids
        }

    def xp_by_user_ids(self, _ids):
        return {}

    def company_names(self, dealer):
        return list(self.w.client_names.get(dealer, []))

    def engagement_dates(self, _user, _start):
        return set()

    def followee_ids(self, follower):
        return [UUID(e) for (f, t, e) in self.w.follows if f == follower and t == "user"]

    def followed_entities(self, follower):
        return [(t, e) for (f, t, e) in self.w.follows if f == follower and t != "user"]

    def followers(self, _followee, _dealer):
        return []

    def follow_exists(self, follower, entity_type, entity_id):
        return (follower, entity_type, entity_id) in self.w.follows

    def get_follow(self, follower, entity_type, entity_id):
        if (follower, entity_type, entity_id) in self.w.follows:
            return SimpleNamespace(created_at=datetime.now(timezone.utc))
        return None

    def insert_follow(self, follower, entity_type, entity_id):
        key = (follower, entity_type, entity_id)
        new = key not in self.w.follows
        self.w.follows.add(key)
        return new

    # Drops
    def lock_and_count_recent_posts(self, author_id, since):
        return sum(
            1 for p in self.w.posts.values() if p.author_id == author_id and p.created_at >= since
        )

    def insert_post(self, **kwargs):
        post = SimpleNamespace(
            id=uuid4(),
            is_deleted=False,
            deleted_at=None,
            deleted_by=None,
            published_at=None,
            created_at=datetime.now(timezone.utc),
            **kwargs,
        )
        self.w.posts[post.id] = post
        self.w.entity_tags[post.id] = []
        self.w.hashtags[post.id] = []
        return post

    def insert_media(self, _post_id, _items):
        return None

    def add_tags(self, *, post_id, comment_id, user_ids):
        for user_id in user_ids:
            self.w.mentions.append((post_id, comment_id, user_id))

    def tags_for_post(self, post_id):
        return [SimpleNamespace(tagged_user_id=u) for p, _c, u in self.w.mentions if p == post_id]

    def tags_for_comment(self, comment_id):
        return [
            SimpleNamespace(tagged_user_id=u) for _p, c, u in self.w.mentions if c == comment_id
        ]

    def insert_entity_tags(self, post_id, tags):
        self.w.entity_tags[post_id] = list(tags)

    def insert_hashtags(self, post_id, tags):
        self.w.hashtags[post_id] = list(tags)

    def get_post(self, post_id):
        return self.w.posts.get(post_id)

    def get_comment(self, comment_id):
        return self.w.comments.get(comment_id)

    def media_for_posts(self, post_ids):
        return {p: [] for p in post_ids}

    def add_safety_log(self, *_args):
        return None

    def list_posts(
        self,
        *,
        dealership_ids,
        viewer_id,
        author_id=None,
        author_ids=None,
        tagged_entity=None,
        hashtag=None,
        cursor_time=None,
        cursor_id=None,
        limit,
        **_kw,
    ):
        rows = [p for p in self.w.posts.values() if _visible(self.w, p, dealership_ids, viewer_id)]
        if author_id is not None:
            rows = [p for p in rows if p.author_id == author_id]
        if tagged_entity is not None:
            rows = [p for p in rows if tagged_entity in self.w.entity_tags.get(p.id, [])]
        if hashtag is not None:
            rows = [p for p in rows if hashtag in self.w.hashtags.get(p.id, [])]
        if cursor_time is not None:
            rows = [p for p in rows if (p.created_at, p.id) < (cursor_time, cursor_id)]
        return sorted(rows, key=lambda p: (p.created_at, p.id), reverse=True)[:limit]

    def hub_mention_count(self, *, dealership_ids, entity_type, entity_id, since):
        def tagged(p):
            if entity_type == "hashtag":
                return entity_id in self.w.hashtags.get(p.id, [])
            return (entity_type, entity_id) in self.w.entity_tags.get(p.id, [])

        return sum(
            1
            for p in self.w.posts.values()
            if p.dealership_id in dealership_ids
            and p.safety_status == "approved"
            and not p.is_deleted
            and p.created_at >= since
            and tagged(p)
        )

    def trending_entities(self, *, dealership_ids, since, limit):
        counts: dict[tuple[str, str], int] = {}
        for p in self.w.posts.values():
            if (
                p.dealership_id in dealership_ids
                and p.safety_status == "approved"
                and not p.is_deleted
                and p.created_at >= since
            ):
                for tag in set(self.w.entity_tags.get(p.id, [])):
                    counts[tag] = counts.get(tag, 0) + 1
        ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0][1]))
        return [(t, e, n) for (t, e), n in ranked[:limit]]

    def trending_hashtags(self, *, dealership_ids, since, limit):
        counts: dict[str, int] = {}
        for p in self.w.posts.values():
            if (
                p.dealership_id in dealership_ids
                and p.safety_status == "approved"
                and not p.is_deleted
                and p.created_at >= since
            ):
                for tag in set(self.w.hashtags.get(p.id, [])):
                    counts[tag] = counts.get(tag, 0) + 1
        return sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:limit]

    def for_you_posts(
        self, *, dealership_ids, now, since, followee_ids, followed_entities, trending, limit
    ):
        self.w.for_you_call = (
            tuple(dealership_ids),
            list(followee_ids),
            list(followed_entities),
            list(trending),
        )
        rows = [
            p
            for p in self.w.posts.values()
            if p.dealership_id in dealership_ids
            and p.safety_status == "approved"
            and not p.is_deleted
            and p.created_at >= since
        ]

        def score(p):
            tags = set(self.w.entity_tags.get(p.id, []))
            return for_you_score(
                age_hours=(now - p.created_at).total_seconds() / 3600,
                likes=sum(1 for (_u, post, _c) in self.w.likes if post == p.id),
                replies=sum(
                    1 for c in self.w.comments.values() if c.post_id == p.id and not c.is_deleted
                ),
                shares=sum(1 for (post, _s) in self.w.shares if post == p.id),
                tracked=p.author_id in followee_ids or bool(tags & set(followed_entities)),
                trending=bool(tags & set(trending)),
            )

        return sorted(rows, key=lambda p: (score(p), p.created_at, p.id), reverse=True)[:limit]

    def soft_delete_post(self, post, actor_id, now):
        post.is_deleted, post.deleted_at, post.deleted_by = True, now, actor_id

    def soft_delete_comment(self, comment, actor_id, now):
        comment.is_deleted, comment.deleted_at, comment.deleted_by = True, now, actor_id

    def posts_by_ids(self, ids):
        return {i: self.w.posts[i] for i in ids if i in self.w.posts}

    def comments_by_ids(self, ids):
        return {i: self.w.comments[i] for i in ids if i in self.w.comments}

    # presentation
    def my_post_reactions(self, _user, post_ids):
        return {p: [] for p in post_ids}

    def reaction_counts_for(self, post_ids, _kinds):
        return {
            p: {"like": sum(1 for (_u, post, _c) in self.w.likes if post == p)} for p in post_ids
        }

    def reply_counts_for(self, _ids):
        return {}

    def share_counts_for(self, post_ids):
        return {p: sum(1 for (post, _s) in self.w.shares if post == p) for p in post_ids}

    def my_shares(self, _user, _ids):
        return {}

    def entity_tags_for_posts(self, post_ids):
        return {p: list(self.w.entity_tags.get(p, [])) for p in post_ids}

    def mentions_for_posts(self, post_ids):
        return {
            p: [(u, self.w.profiles[u].handle) for (mp, _c, u) in self.w.mentions if mp == p]
            for p in post_ids
        }

    def mentions_for_comments(self, ids):
        return {
            c: [(u, self.w.profiles[u].handle) for (_p, mc, u) in self.w.mentions if mc == c]
            for c in ids
        }

    def comment_like_counts(self, _ids):
        return {}

    def my_comment_likes(self, _user, _ids):
        return set()

    # engagement
    def insert_like(self, *, user_id, post_id, comment_id):
        key = (user_id, post_id, comment_id)
        new = key not in self.w.likes
        self.w.likes.add(key)
        return new

    def delete_like(self, *, user_id, post_id, comment_id):
        self.w.likes.discard((user_id, post_id, comment_id))

    def insert_share(self, *, post_id, sharer_id, quote_comment):
        key = (post_id, sharer_id)
        new = key not in self.w.shares
        self.w.shares.add(key)
        return new

    def get_share(self, post_id, sharer_id):
        if (post_id, sharer_id) not in self.w.shares:
            return None
        now = datetime.now(timezone.utc)
        return SimpleNamespace(
            post_id=post_id, sharer_id=sharer_id, quote_comment=None, created_at=now, updated_at=now
        )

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

    # notifications: the partial unique index means one unread row per (recipient, actor, type, target)
    def insert_notification(
        self, *, recipient_id, actor_id, notif_type, target_type, target_id, post_id
    ):
        assert recipient_id != actor_id, "notifications_not_self would reject this row"
        for n in self.w.notifications:
            if (n.recipient_id, n.actor_id, n.notif_type, n.target_type, n.target_id) == (
                recipient_id,
                actor_id,
                notif_type,
                target_type,
                target_id,
            ) and not n.is_read:
                return False
        self.w.notifications.append(
            SimpleNamespace(
                id=uuid4(),
                recipient_id=recipient_id,
                actor_id=actor_id,
                notif_type=notif_type,
                target_type=target_type,
                target_id=target_id,
                post_id=post_id,
                is_read=False,
                created_at=self.w.tick(),
            )
        )
        return True

    def notifications_for(self, recipient_id, limit):
        rows = [n for n in self.w.notifications if n.recipient_id == recipient_id]
        return sorted(rows, key=lambda n: n.created_at, reverse=True)[:limit]

    def unread_notification_count(self, recipient_id):
        return sum(
            1 for n in self.w.notifications if n.recipient_id == recipient_id and not n.is_read
        )

    def mark_notification_read(self, recipient_id, notif_id):
        for n in self.w.notifications:
            if n.id == notif_id and n.recipient_id == recipient_id:
                n.is_read = True

    def mark_all_notifications_read(self, recipient_id):
        for n in self.w.notifications:
            if n.recipient_id == recipient_id:
                n.is_read = True

    def delete_notification(self, recipient_id, notif_id):
        self.w.notifications = [
            n
            for n in self.w.notifications
            if not (n.id == notif_id and n.recipient_id == recipient_id)
        ]

    # reports
    def insert_report(self, *, reporter_id, target_type, post_id, comment_id, reason):
        if self.open_report(reporter_id, post_id, comment_id) is not None:
            return False
        self.w.reports.append(
            SimpleNamespace(
                id=uuid4(),
                reporter_id=reporter_id,
                target_type=target_type,
                post_id=post_id,
                comment_id=comment_id,
                reason=reason,
                status="pending",
                reviewed_by=None,
                reviewed_at=None,
                created_at=self.w.tick(),
            )
        )
        return True

    def open_report(self, reporter_id, post_id, comment_id):
        for r in self.w.reports:
            if (r.reporter_id, r.post_id, r.comment_id, r.status) == (
                reporter_id,
                post_id,
                comment_id,
                "pending",
            ):
                return r
        return None

    def get_report(self, report_id):
        return next((r for r in self.w.reports if r.id == report_id), None)

    def list_reports(self, status, limit):
        return [r for r in self.w.reports if r.status == status][:limit]

    def close_reports_for(self, *, post_id, comment_id, status, reviewer_id, now):
        for r in self.w.reports:
            if r.post_id == post_id and r.comment_id == comment_id and r.status == "pending":
                r.status, r.reviewed_by, r.reviewed_at = status, reviewer_id, now

    def commit(self):
        return None

    def rollback(self):
        return None


@pytest.fixture
def world(monkeypatch):
    w = _World()
    monkeypatch.setattr(feed_service, "DealFeedRepository", lambda _db: _FakeRepo(w))
    monkeypatch.setattr(feed_service, "classify_text", lambda *_a, **_k: dict(APPROVED))
    monkeypatch.setattr(feed_routes, "_classify_drop", lambda _post_id: None)
    monkeypatch.setattr(feed_routes, "_classify_reply", lambda _comment_id: None)
    return w


@pytest.fixture
def as_user(world):
    app = FastAPI()
    app.include_router(feed_routes.router, prefix=API)
    app.dependency_overrides[get_db] = lambda: None
    current: dict[str, UUID] = {}

    def _auth() -> AuthContext:
        user_id = current["id"]
        role = world.auth_roles.get(user_id, "salesrep")
        profile = SimpleNamespace(id=user_id, organization_id=None, role=role)
        return AuthContext(user_id=user_id, org_id=None, role=role, email="", profile=profile)

    app.dependency_overrides[get_auth_context] = _auth
    client = AsgiClient(app)

    def _login(user_id: UUID) -> AsgiClient:
        current["id"] = user_id
        return client

    return _login


def _publish(world: _World, post_id) -> None:
    """What the background classifier does once a Drop clears review."""
    DealFeedService(None).apply_text_classification(UUID(str(post_id)))


def _publish_reply(world: _World, comment_id) -> None:
    DealFeedService(None).apply_reply_classification(UUID(str(comment_id)))


def _ids(page: dict) -> list[str]:
    return [drop["id"] for drop in page["drops"]]


# Part A: Notifications


def test_liking_someone_elses_post_notifies_them(world, as_user):
    staff_a = world.person(DEALER_A)
    staff_b = world.person(DEALER_A)
    post = world.drop(staff_b, DEALER_A)
    response = as_user(staff_a).post(
        f"{API}/likes", json={"likeable_type": "post", "likeable_id": str(post)}
    )
    assert response.status_code == 201
    notes = world.notes_for(staff_b)
    assert any(n.notif_type == "like" and n.actor_id == staff_a for n in notes)


def test_liking_your_own_post_does_not_notify_you(world, as_user):
    staff_a = world.person(DEALER_A)
    own = world.drop(staff_a, DEALER_A)
    as_user(staff_a).post(f"{API}/likes", json={"likeable_type": "post", "likeable_id": str(own)})
    assert world.notes_for(staff_a) == []


def test_like_unlike_like_leaves_one_unread_ping(world, as_user):
    liker, author = world.person(DEALER_A), world.person(DEALER_A)
    post = world.drop(author, DEALER_A)
    client = as_user(liker)
    body = {"likeable_type": "post", "likeable_id": str(post)}
    client.post(f"{API}/likes", json=body)
    client.post(f"{API}/likes", json=body)
    client.delete(f"{API}/likes/post/{post}")
    client.post(f"{API}/likes", json=body)
    assert len(world.notes_for(author)) == 1


def test_reply_like_notifies_the_reply_author_and_links_to_the_thread(world, as_user):
    liker, author = world.person(DEALER_A), world.person(DEALER_A)
    post = world.drop(world.person(DEALER_A), DEALER_A)
    reply = world.reply(author, post)
    as_user(liker).post(
        f"{API}/likes", json={"likeable_type": "comment", "likeable_id": str(reply)}
    )
    [note] = world.notes_for(author)
    assert (note.notif_type, note.target_type, note.target_id, note.post_id) == (
        "like",
        "comment",
        reply,
        post,
    )


def test_share_and_track_notify_once_and_never_yourself(world, as_user):
    author, sharer = world.person(DEALER_A), world.person(DEALER_A)
    post = world.drop(author, DEALER_A)
    client = as_user(sharer)
    client.post(f"{API}/shares", json={"post_id": str(post)})
    client.post(f"{API}/shares", json={"post_id": str(post)})
    client.post(f"{API}/follows", json={"entity_type": "user", "entity_id": str(author)})
    client.post(f"{API}/follows", json={"entity_type": "user", "entity_id": str(author)})
    client.post(f"{API}/follows", json={"entity_type": "company", "entity_id": "Tata Motors"})
    kinds = sorted(n.notif_type for n in world.notes_for(author))
    assert kinds == ["follow", "share"]
    as_user(author).post(f"{API}/shares", json={"post_id": str(post)})
    assert sorted(n.notif_type for n in world.notes_for(author)) == ["follow", "share"]


def test_reply_notifications_wait_for_review_and_pick_one_reason_per_person(world, as_user):
    drop_author = world.person(DEALER_A, handle="dana")
    parent_author = world.person(DEALER_A, handle="parker")
    replier = world.person(DEALER_A)
    post = world.drop(drop_author, DEALER_A)
    parent = world.reply(parent_author, post)
    response = as_user(replier).post(
        f"{API}/drops/{post}/replies",
        json={"raw_text": "@dana @parker on it", "parent_comment_id": str(parent)},
    )
    assert response.status_code == 201
    assert (
        world.notifications == []
    )  # still in review: nobody is pinged about something they cannot see
    _publish_reply(world, response.json()["id"])
    by_person = {n.recipient_id: n.notif_type for n in world.notifications}
    assert by_person == {drop_author: "mention", parent_author: "mention"}
    assert all(n.actor_id == replier for n in world.notifications)


def test_plain_reply_tells_the_drop_author_and_the_parent_author(world, as_user):
    drop_author, parent_author, replier = (
        world.person(DEALER_A),
        world.person(DEALER_A),
        world.person(DEALER_A),
    )
    post = world.drop(drop_author, DEALER_A)
    parent = world.reply(parent_author, post)
    reply = (
        as_user(replier)
        .post(
            f"{API}/drops/{post}/replies",
            json={"raw_text": "Same here.", "parent_comment_id": str(parent)},
        )
        .json()
    )
    _publish_reply(world, reply["id"])
    assert {n.recipient_id: n.notif_type for n in world.notifications} == {
        drop_author: "comment",
        parent_author: "reply",
    }


def test_nobody_who_lost_the_dealer_is_pinged(world, as_user):
    drop_author, replier = world.person(DEALER_A), world.person(DEALER_A)
    post = world.drop(drop_author, DEALER_A)
    reply = as_user(replier).post(f"{API}/drops/{post}/replies", json={"raw_text": "Nice."}).json()
    world.roles[drop_author] = [(DEALER_B, "staff")]
    _publish_reply(world, reply["id"])
    assert world.notifications == []


def test_notification_inbox_is_private_and_supports_read_and_read_all(world, as_user):
    me, other, actor = world.person(DEALER_A), world.person(DEALER_A), world.person(DEALER_A)
    mine_1, mine_2 = world.drop(me, DEALER_A), world.drop(me, DEALER_A)
    theirs = world.drop(other, DEALER_A)
    client = as_user(actor)
    for post in (mine_1, mine_2, theirs):
        client.post(f"{API}/likes", json={"likeable_type": "post", "likeable_id": str(post)})

    inbox = as_user(me).get(f"{API}/notifications").json()
    assert inbox["unread_count"] == 2
    assert {n["post_id"] for n in inbox["notifications"]} == {str(mine_1), str(mine_2)}
    first = inbox["notifications"][0]
    assert (
        first["title"].endswith("liked your Drop") and first["link"] == f"/flock/{first['post_id']}"
    )

    other_note = world.notes_for(other)[0].id
    assert as_user(me).post(f"{API}/notifications/{other_note}/read").status_code == 204
    assert world.notes_for(other)[0].is_read is False  # someone else's id is a silent no-op

    assert as_user(me).post(f"{API}/notifications/{first['id']}/read").status_code == 204
    assert as_user(me).get(f"{API}/notifications/unread-count").json() == {"count": 1}
    assert as_user(me).post(f"{API}/notifications/read-all").status_code == 204
    assert as_user(me).get(f"{API}/notifications/unread-count").json() == {"count": 0}
    assert as_user(other).get(f"{API}/notifications/unread-count").json() == {"count": 1}


def test_flock_rows_show_in_the_main_bell(world, monkeypatch):
    me, actor = world.person(DEALER_A), world.person(DEALER_A)
    post = world.drop(me, DEALER_A)
    repo = _FakeRepo(world)
    repo.insert_notification(
        recipient_id=me,
        actor_id=actor,
        notif_type="mention",
        target_type="post",
        target_id=post,
        post_id=post,
    )
    monkeypatch.setattr("app.features.deal_feed.repository.DealFeedRepository", lambda _db: repo)
    [item] = feed_notifications.flock_inbox_items(None, me)
    assert item["type"] == "flock.mention" and item["id"].startswith("flock:")
    assert item["action_url"] == f"/flock/{post}" and item["is_read"] is False
    for role in ("salesrep", "admin", "owner"):
        assert notification_visible_for_role(item["type"], role)
    assert feed_notifications.flock_mark_read(None, me, item["id"]) is True
    assert world.notes_for(me)[0].is_read is True
    assert feed_notifications.flock_mark_read(None, me, "streak_summary") is False


# Part B: Mentions


def test_staff_mentioning_same_tenant_colleague_creates_mention(world, as_user):
    staff_a = world.person(DEALER_A)
    colleague = world.person(DEALER_A, handle="bob")
    response = as_user(staff_a).post(
        f"{API}/drops", json={"raw_text": "worth discussing with @bob", "drop_type": "win"}
    )
    assert response.status_code == 201
    assert world.mentioned_on_post(response.json()["id"]) == {colleague}
    assert response.json()["mentions"] == [{"user_id": str(colleague), "handle": "bob"}]
    assert world.notifications == []  # the Drop is still in review
    _publish(world, response.json()["id"])
    assert [(n.recipient_id, n.notif_type) for n in world.notifications] == [(colleague, "mention")]


def test_staff_mentioning_other_tenant_colleague_is_silently_dropped(world, as_user):
    staff_a = world.person(DEALER_A)
    world.person(DEALER_Z, handle="carol")
    response = as_user(staff_a).post(
        f"{API}/drops", json={"raw_text": "cc @carol", "drop_type": "win"}
    )
    assert response.status_code == 201
    assert world.mentioned_on_post(response.json()["id"]) == set()
    _publish(world, response.json()["id"])
    assert world.notifications == []


def test_manager_mentions_follow_the_track_rule_and_must_reach_a_reader(world, as_user):
    """Deviation from the spec's "managers mention anyone": Segment 02 limits managers to their dealer
    group, and a mention is only real if the person can open the Drop."""
    manager = world.person(DEALER_A, role="manager")
    same_dealer = world.person(DEALER_A, handle="sam")
    same_group_other_dealer = world.person(DEALER_B, handle="gina")
    unrelated = world.person(DEALER_Z, handle="zed")
    response = as_user(manager).post(
        f"{API}/drops", json={"raw_text": "@sam @gina @zed take a look", "drop_type": "win"}
    )
    assert response.status_code == 201
    assert world.mentioned_on_post(response.json()["id"]) == {same_dealer}
    assert unrelated not in world.mentioned_on_post(response.json()["id"])
    assert same_group_other_dealer not in world.mentioned_on_post(response.json()["id"])


def test_unknown_self_and_email_handles_are_plain_text(world, as_user):
    me = world.person(DEALER_A, handle="me")
    world.person(DEALER_A, handle="acme")
    response = as_user(me).post(
        f"{API}/drops", json={"raw_text": "@me @ghost write to sales@acme.com", "drop_type": "win"}
    )
    assert response.status_code == 201
    assert world.mentioned_on_post(response.json()["id"]) == set()


def test_mention_parser():
    assert extract_mention_handles("hi @Bob and @bob, ping @sam_2!") == ["bob", "sam_2"]
    assert extract_mention_handles("mail bob@acme.com or x.@y") == []
    assert extract_mention_handles("@" + "a" * 31) == []
    assert len(extract_mention_handles(" ".join(f"@u{i}" for i in range(20)))) == 10
    staff, author, parent = uuid4(), uuid4(), uuid4()
    assert reply_recipients(
        actor_id=staff, post_author_id=author, parent_author_id=parent, mentioned_ids=[author]
    ) == [
        (author, "mention"),
        (parent, "reply"),
    ]
    assert (
        reply_recipients(
            actor_id=author, post_author_id=author, parent_author_id=None, mentioned_ids=[]
        )
        == []
    )


# Part C: For You


def test_for_you_ranks_by_score_not_recency(world, as_user):
    viewer = world.person(DEALER_A)
    fans = [world.person(DEALER_A) for _ in range(30)]
    older_hot = world.drop(
        world.person(DEALER_A), DEALER_A, at=datetime.now(timezone.utc) - timedelta(hours=5)
    )
    newer_quiet = world.drop(
        world.person(DEALER_A), DEALER_A, at=datetime.now(timezone.utc) - timedelta(minutes=5)
    )
    for fan in fans:
        world.likes.add((fan, older_hot, None))
    client = as_user(viewer)
    assert _ids(client.get(f"{API}/timeline").json()) == [str(newer_quiet), str(older_hot)]
    assert _ids(client.get(f"{API}/timeline/for-you").json()) == [str(older_hot), str(newer_quiet)]


def test_for_you_boosts_tracked_and_trending_and_stays_in_scope(world, as_user):
    viewer = world.person(DEALER_A, DEALER_B)
    tracked_author = world.person(DEALER_A)
    world.follows.add((viewer, "user", str(tracked_author)))
    now = datetime.now(timezone.utc)
    plain = world.drop(world.person(DEALER_A), DEALER_A, at=now - timedelta(minutes=1))
    tracked = world.drop(tracked_author, DEALER_A, at=now - timedelta(hours=10))
    trending = world.drop(
        world.person(DEALER_B),
        DEALER_B,
        tags=[("company", "tata motors")],
        at=now - timedelta(hours=8),
    )
    for _ in range(3):
        world.drop(
            world.person(DEALER_B),
            DEALER_B,
            tags=[("company", "tata motors")],
            at=now - timedelta(days=6),
        )
    world.drop(
        world.person(DEALER_B),
        DEALER_B,
        tags=[("company", "tata motors")],
        at=now - timedelta(hours=30),
    )
    outside = world.drop(world.person(DEALER_Z), DEALER_Z, at=now)
    pending = world.drop(world.person(DEALER_A), DEALER_A, status="pending", at=now)
    ids = _ids(as_user(viewer).get(f"{API}/timeline/for-you").json())
    assert str(outside) not in ids and str(pending) not in ids
    assert ids.index(str(tracked)) < ids.index(str(plain))
    assert ids.index(str(trending)) < ids.index(str(plain))
    scope, followees, _entities, trends = world.for_you_call
    assert set(scope) == {DEALER_A, DEALER_B} and followees == [tracked_author]
    assert ("company", "tata motors") in trends


def test_for_you_is_empty_without_a_dealer_and_shrinks_when_one_is_lost(world, as_user):
    viewer = world.person(DEALER_A, DEALER_B)
    in_b = world.drop(world.person(DEALER_B), DEALER_B)
    client = as_user(viewer)
    assert str(in_b) in _ids(client.get(f"{API}/timeline/for-you").json())
    world.roles[viewer] = [(DEALER_A, "staff")]
    assert str(in_b) not in _ids(client.get(f"{API}/timeline/for-you").json())
    world.roles[viewer] = []
    page = client.get(f"{API}/timeline/for-you").json()
    assert page["drops"] == [] and page["needs_assignment"] is True


def test_for_you_formula_uses_the_named_weights():
    assert for_you_score(
        age_hours=2, likes=3, replies=2, shares=1, tracked=True, trending=True
    ) == (
        2 * FOR_YOU_RECENCY_PER_HOUR
        + 3 * FOR_YOU_LIKE_WEIGHT
        + 2 * FOR_YOU_REPLY_WEIGHT
        + 1 * FOR_YOU_SHARE_WEIGHT
        + FOR_YOU_TRACKED_BOOST
        + FOR_YOU_TREND_BOOST
    )
    assert (
        for_you_score(age_hours=-5, likes=0, replies=0, shares=0, tracked=False, trending=False)
        == 0
    )


# Part D: Entity hubs and profiles


def test_entity_hub_shows_each_viewer_only_their_dealers(world, as_user):
    viewer_a = world.person(DEALER_A)
    viewer_ab = world.person(DEALER_A, DEALER_B)
    in_a = world.drop(world.person(DEALER_A), DEALER_A, tags=[("company", "tata motors")])
    in_b = world.drop(world.person(DEALER_B), DEALER_B, tags=[("company", "tata motors")])
    world.drop(world.person(DEALER_Z), DEALER_Z, tags=[("company", "tata motors")])
    old = world.drop(
        world.person(DEALER_A),
        DEALER_A,
        tags=[("company", "tata motors")],
        at=datetime.now(timezone.utc) - timedelta(days=45),
    )
    world.follows.add((viewer_a, "company", "tata motors"))
    hub_a = as_user(viewer_a).get(f"{API}/entities/company/Tata%20Motors").json()
    hub_ab = as_user(viewer_ab).get(f"{API}/entities/company/tata motors").json()
    assert hub_a["entity_id"] == "tata motors"
    assert set(_ids(hub_a)) == {str(in_a), str(old)}
    assert set(_ids(hub_ab)) == {str(in_a), str(in_b), str(old)}
    assert (hub_a["mention_count_30d"], hub_ab["mention_count_30d"]) == (1, 2)
    assert (hub_a["tracking"], hub_ab["tracking"]) == (True, False)


def test_hashtag_hub_and_bad_names(world, as_user):
    viewer = world.person(DEALER_A)
    tagged = world.drop(world.person(DEALER_A), DEALER_A, "#TradeIn win", hashtags=["tradein"])
    world.drop(world.person(DEALER_Z), DEALER_Z, "#tradein", hashtags=["tradein"])
    client = as_user(viewer)
    hub = client.get(f"{API}/entities/hashtag/%23TradeIn").json()
    assert (
        _ids(hub) == [str(tagged)] and hub["can_track"] is False and hub["mention_count_30d"] == 1
    )
    assert client.get(f"{API}/entities/hashtag/123").status_code == 400
    assert client.get(f"{API}/entities/user/whoever").status_code == 422


def test_profile_shows_author_drops_filtered_by_the_viewers_dealers(world, as_user):
    author = world.person(DEALER_A, DEALER_B)
    in_a = world.drop(author, DEALER_A)
    in_b = world.drop(author, DEALER_B)
    manager_a = world.person(DEALER_A, role="manager")
    manager_ab = world.person(DEALER_A, DEALER_B, role="manager")
    stranger = world.person(DEALER_Z)
    world.follows.add((manager_a, "user", str(author)))
    seen_a = as_user(manager_a).get(f"{API}/users/{author}/profile").json()
    seen_ab = as_user(manager_ab).get(f"{API}/users/{author}/profile").json()
    assert _ids(seen_a) == [str(in_a)]
    assert set(_ids(seen_ab)) == {str(in_a), str(in_b)}
    assert seen_a["is_following"] is True and seen_ab["is_following"] is False
    assert seen_a["handle"] == world.handle(author)
    assert as_user(stranger).get(f"{API}/users/{author}/profile").status_code == 404


# Part E: Hashtags


def test_hashtags_are_parsed_from_scrubbed_text_and_trend_inside_scope(world, as_user):
    staff = world.person(DEALER_A)
    world.client_names[DEALER_A] = ["Acme Fleet"]
    response = as_user(staff).post(
        f"{API}/drops",
        json={"raw_text": "#TradeIn #tradein #EV #1 #Acme Fleet won", "drop_type": "win"},
    )
    assert response.status_code == 201
    post_id = UUID(response.json()["id"])
    assert world.hashtags[post_id] == ["tradein", "ev"]
    world.posts[post_id].safety_status = "approved"
    world.drop(world.person(DEALER_Z), DEALER_Z, hashtags=["elsewhere"])
    topics = as_user(staff).get(f"{API}/trends").json()["topics"]
    assert topics == [
        {"hashtag": "ev", "mention_count": 1},
        {"hashtag": "tradein", "mention_count": 1},
    ]


def test_hashtag_parser():
    assert extract_hashtags("#Tradein, #tradein #EV_2026 #2026 a#b &#39; /page#top") == [
        "tradein",
        "ev_2026",
    ]
    assert normalize_hub_entity("hashtag", "#EV") == "ev"
    with pytest.raises(ValueError):
        normalize_hub_entity("hashtag", "#2026")


# Part F: Reports and platform moderation


def test_report_requires_visibility_and_is_idempotent(world, as_user):
    reporter = world.person(DEALER_A)
    visible = world.drop(world.person(DEALER_A), DEALER_A)
    hidden = world.drop(world.person(DEALER_Z), DEALER_Z)
    client = as_user(reporter)
    body = {"target_type": "post", "target_id": str(visible), "reason": "Names a client"}
    first = client.post(f"{API}/reports", json=body)
    again = client.post(f"{API}/reports", json=body)
    assert first.status_code == again.status_code == 201
    assert first.json()["id"] == again.json()["id"] and len(world.reports) == 1
    assert client.post(f"{API}/reports", json={**body, "target_id": str(hidden)}).status_code == 404
    assert client.post(f"{API}/reports", json={**body, "reason": "x"}).status_code == 422
    reply = world.reply(world.person(DEALER_A), visible)
    assert (
        client.post(
            f"{API}/reports", json={**body, "target_type": "comment", "target_id": str(reply)}
        ).status_code
        == 201
    )


@pytest.mark.parametrize(
    "auth_role,tenant_role", [("owner", "owner"), ("admin", "manager"), ("salesrep", "staff")]
)
def test_dealer_roles_cannot_review_or_remove_reports(world, as_user, auth_role, tenant_role):
    boss = world.person(DEALER_A, DEALER_B, role=tenant_role, auth_role=auth_role)
    post = world.drop(world.person(DEALER_A), DEALER_A)
    as_user(world.person(DEALER_A)).post(
        f"{API}/reports",
        json={"target_type": "post", "target_id": str(post), "reason": "Off topic"},
    )
    report_id = world.reports[0].id
    client = as_user(boss)
    assert client.get(f"{API}/admin/reports").status_code == 403
    assert client.post(f"{API}/admin/reports/{report_id}/action").status_code == 403
    assert client.post(f"{API}/admin/reports/{report_id}/dismiss").status_code == 403
    assert world.posts[post].is_deleted is False and world.reports[0].status == "pending"


def test_platform_admin_removes_content_as_a_soft_delete_with_audit(world, as_user):
    admin = world.person(auth_role="salesnest-admin")
    viewer = world.person(DEALER_A)
    author = world.person(DEALER_A)
    post = world.drop(author, DEALER_A, "Calling out a client by name.")
    for reporter in (viewer, world.person(DEALER_A)):
        as_user(reporter).post(
            f"{API}/reports",
            json={"target_type": "post", "target_id": str(post), "reason": "Client name"},
        )
    queue = as_user(admin).get(f"{API}/admin/reports").json()["reports"]
    assert len(queue) == 2 and queue[0]["text"] == "Calling out a client by name."
    report_id = queue[0]["id"]

    assert as_user(admin).post(f"{API}/admin/reports/{report_id}/action").status_code == 204
    removed = world.posts[post]
    assert (removed.is_deleted, removed.deleted_by) == (
        True,
        admin,
    ) and removed.deleted_at is not None
    assert {r.status for r in world.reports} == {"actioned"}
    assert {r.reviewed_by for r in world.reports} == {admin}
    assert as_user(admin).post(f"{API}/admin/reports/{report_id}/action").status_code == 204

    assert str(post) not in _ids(as_user(viewer).get(f"{API}/timeline").json())
    assert as_user(viewer).get(f"{API}/drops/{post}").status_code == 404
    assert as_user(author).get(f"{API}/drops/{post}").status_code == 404
    assert (
        as_user(viewer)
        .post(f"{API}/likes", json={"likeable_type": "post", "likeable_id": str(post)})
        .status_code
        == 404
    )
    assert (
        as_user(admin)
        .get(f"{API}/admin/reports?status=actioned")
        .json()["reports"][0]["content_removed"]
        is True
    )


def test_platform_admin_can_remove_a_reply_or_dismiss(world, as_user):
    admin = world.person(auth_role="salesnest-admin")
    post = world.drop(world.person(DEALER_A), DEALER_A)
    reply = world.reply(world.person(DEALER_A), post)
    client = as_user(world.person(DEALER_A))
    client.post(
        f"{API}/reports", json={"target_type": "comment", "target_id": str(reply), "reason": "Rude"}
    )
    client.post(
        f"{API}/reports", json={"target_type": "post", "target_id": str(post), "reason": "Meh!"}
    )
    reply_report, post_report = world.reports
    assert as_user(admin).post(f"{API}/admin/reports/{reply_report.id}/action").status_code == 204
    assert world.comments[reply].is_deleted is True and world.posts[post].is_deleted is False
    assert as_user(admin).post(f"{API}/admin/reports/{post_report.id}/dismiss").status_code == 204
    assert post_report.status == "reviewed" and world.posts[post].is_deleted is False
    assert as_user(admin).post(f"{API}/admin/reports/{uuid4()}/action").status_code == 404


# Part G: Rate limit


def test_eleventh_drop_in_a_minute_is_blocked(world, as_user):
    staff = world.person(DEALER_A)
    client = as_user(staff)
    body = {"raw_text": "Quick one.", "drop_type": "win"}
    codes = [client.post(f"{API}/drops", json=body).status_code for _ in range(POST_RATE_LIMIT + 1)]
    assert codes == [201] * POST_RATE_LIMIT + [429]
    assert sum(1 for p in world.posts.values() if p.author_id == staff) == POST_RATE_LIMIT
    assert as_user(world.person(DEALER_A)).post(f"{API}/drops", json=body).status_code == 201


def test_drops_older_than_the_window_do_not_count(world, as_user):
    staff = world.person(DEALER_A)
    for _ in range(POST_RATE_LIMIT):
        world.drop(staff, DEALER_A, at=datetime.now(timezone.utc) - timedelta(seconds=61))
    assert (
        as_user(staff)
        .post(f"{API}/drops", json={"raw_text": "Back.", "drop_type": "win"})
        .status_code
        == 201
    )


def test_rate_limit_is_checked_before_anything_else_in_publish():
    source = inspect.getsource(DealFeedService.create_drop)
    assert source.index("_check_post_rate") < source.index("scope_for")
    assert "lock_and_count_recent_posts" in inspect.getsource(DealFeedService._check_post_rate)


# The real SQL, compiled with the Postgres dialect.


@pytest.fixture
def captured(monkeypatch):
    seen: list = []

    def _all(self):
        seen.append(self.statement)
        return []

    def _scalar(self):
        seen.append(self.statement)
        return 0

    executed: list = []
    monkeypatch.setattr(Query, "all", _all)
    monkeypatch.setattr(Query, "scalar", _scalar)
    monkeypatch.setattr(
        Session,
        "execute",
        lambda self, stmt, *a, **k: executed.append(stmt) or SimpleNamespace(rowcount=1),
    )
    return seen, executed


def _sql(stmt) -> str:
    return str(stmt.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": False}))


def test_for_you_sql_scopes_first_and_orders_by_the_weighted_score(captured):
    seen, _executed = captured
    repo = DealFeedRepository(Session())
    now = datetime.now(timezone.utc)
    repo.for_you_posts(
        dealership_ids=(DEALER_A,),
        now=now,
        since=now - timedelta(days=7),
        followee_ids=[uuid4()],
        followed_entities=[("company", "x")],
        trending=[("company", "y")],
        limit=50,
    )
    sql = _sql(seen[-1])
    assert "posts.dealership_id IN" in sql and "posts.is_deleted IS false" in sql
    assert "posts.safety_status = " in sql and "posts.created_at >= " in sql
    assert "LEFT OUTER JOIN" in sql and "count(*)" in sql
    order_by = sql.split("ORDER BY", 1)[1]
    assert (
        "extract(epoch" in order_by.lower()
        and "CASE WHEN" in order_by
        and "coalesce(likes.n" in order_by
    )


def test_rate_limit_sql_locks_then_counts_the_live_window(captured):
    seen, executed = captured
    repo = DealFeedRepository(Session())
    repo.lock_and_count_recent_posts(uuid4(), datetime.now(timezone.utc))
    assert "pg_advisory_xact_lock(hashtext(" in _sql(executed[0])
    count_sql = _sql(seen[-1])
    assert (
        "count(posts.id)" in count_sql
        and "posts.author_id = " in count_sql
        and "posts.created_at >= " in count_sql
    )


def test_hub_and_topic_sql_stay_inside_the_dealer_scope(captured):
    seen, _executed = captured
    repo = DealFeedRepository(Session())
    since = datetime.now(timezone.utc)
    repo.list_posts(
        dealership_ids=(DEALER_A,),
        viewer_id=uuid4(),
        author_id=None,
        author_ids=None,
        reacted_by=None,
        reaction_types=None,
        hashtag="ev",
        cursor_time=None,
        cursor_id=None,
        limit=5,
    )
    repo.hub_mention_count(
        dealership_ids=(DEALER_A,), entity_type="company", entity_id="x", since=since
    )
    repo.trending_hashtags(dealership_ids=(DEALER_A,), since=since, limit=10)
    for stmt in seen[-3:]:
        sql = _sql(stmt)
        assert "posts.dealership_id IN" in sql and "posts.is_deleted IS false" in sql
    assert "post_hashtags.hashtag = " in _sql(seen[-3])
    assert "GROUP BY post_hashtags.hashtag" in _sql(seen[-1])


def test_notification_insert_targets_the_unread_unique_index(captured):
    _seen, executed = captured
    DealFeedRepository(Session()).insert_notification(
        recipient_id=uuid4(),
        actor_id=uuid4(),
        notif_type="like",
        target_type="post",
        target_id=uuid4(),
        post_id=uuid4(),
    )
    sql = _sql(executed[-1])
    assert (
        "ON CONFLICT (recipient_id, actor_id, notif_type, target_type, target_id) WHERE NOT is_read DO NOTHING"
        in sql
    )


def test_admin_gate_is_the_platform_flag_not_a_dealer_role():
    source = inspect.getsource(DealFeedService._require_platform_admin)
    assert "is_platform_admin" in source and "owner" not in source.split('"""')[-1]
    for method in ("admin_reports", "action_report", "dismiss_report"):
        assert "_require_platform_admin(auth)" in inspect.getsource(
            getattr(DealFeedService, method)
        )
