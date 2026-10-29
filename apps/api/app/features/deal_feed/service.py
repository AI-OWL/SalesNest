"""Deal Feed use cases.

The dealer set always comes from user_tenant_roles, read fresh for the request. A client may
pick one dealer from that set for a new Drop or upload; it can never add one.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.features.auth.context import AuthContext
from app.features.pulse.news import news_card
from app.features.pulse.news_refs import REF_COLUMNS, resolve_news_row
from app.features.pulse.repository import NewsRepository
from app.models.deal_feed import FeedComment, FeedPost, FeedShare, PostMedia, Recognition

from .algorithms import (
    FOR_YOU_LIMIT,
    FOR_YOU_WINDOW_DAYS,
    HUB_MENTION_DAYS,
    MAX_IMAGE_BYTES,
    MAX_VIDEO_BYTES,
    MILESTONE_COUNT,
    POST_RATE_WINDOW_SECONDS,
    PUBLIC_MARKS,
    PUBLISHING_CRED,
    REACTION_LABELS,
    REASON_LABELS,
    RECOGNITION_AUDIT_DAYS,
    REPLY_CRED,
    SUGGESTION_LIMIT,
    SUGGESTION_WINDOW_DAYS,
    TREND_DEFAULT_HOURS,
    TREND_LIMIT,
    EntityTagError,
    FeedScope,
    WriteTargetError,
    audit_dealership_ids,
    can_remove_floor_item,
    clamp_trend_hours,
    clean_entity_tags,
    clean_report_reason,
    clean_share_quote,
    company_floor_notes,
    dealer_groups,
    decode_cursor,
    display_name,
    encode_cursor,
    extract_hashtags,
    extract_mention_handles,
    favoritism_flags,
    floor_first_name,
    floor_role_label,
    follow_block_reason,
    highest_tenant_role,
    image_signature_ok,
    industry_floor_notes,
    job_title_from_onboarding,
    media_is_approved,
    media_read_allowed,
    mention_allowed,
    milestone_key,
    needs_assignment,
    normalize_follow_entity_id,
    normalize_hub_entity,
    notification_link,
    notification_title,
    pending_milestones,
    people_search_needle,
    points_by_reason,
    post_rate_limited,
    rank_suggestions,
    recognition_key,
    recognition_points,
    reply_allowed,
    reply_recipients,
    reply_visible_to,
    resolve_feed_scope,
    resolve_write_target,
    scrub_text,
    search_needle,
    self_mark_blocked,
    shared_dealers,
    sort_moderation_queue,
    sort_reaction_types,
    streak_key,
    streak_ready,
    upload_target_allowed,
    waiting_minutes,
)
from .errors import DealFeedError
from .media import (
    DealFeedMedia,
    content_type_base,
    extension_matches,
    issue_storage_name,
    media_type_for,
    upload_ticket,
)
from .notifications import FeedNotifier
from .repository import DealFeedRepository
from .safety import classify_text, polish_drop_text
from .schemas import (
    AdminReportListOut,
    AdminReportOut,
    BriefNote,
    CreateDropBody,
    CreateReplyBody,
    CredOut,
    CredRulesOut,
    DealerOut,
    DropOut,
    EntityTagOut,
    FavoritismOut,
    FeedPageOut,
    FloorBriefOut,
    FollowListOut,
    FollowOut,
    HubOut,
    LedgerEntryOut,
    LikeOut,
    MediaOut,
    MentionOut,
    ModerateBody,
    NewsCardOut,
    NewsRefIn,
    NotificationListOut,
    NotificationOut,
    QueueItemOut,
    QueueOut,
    ReactionCountsOut,
    RecognitionAuditOut,
    RecognitionBody,
    RecognitionOut,
    ReplyOut,
    ReplyPageOut,
    ReportBody,
    ReportOut,
    SearchOut,
    ShapeOut,
    SharedDropListOut,
    SharedDropOut,
    ShareOut,
    SuggestedPeopleOut,
    SuggestedPersonOut,
    TeammateListOut,
    TeammateOut,
    ThreadOut,
    TopicOut,
    TrendOut,
    TrendsOut,
    UnreadCountOut,
    UploadUrlOut,
    UserProfileOut,
    VisibilityOut,
)


def _news_out(card) -> NewsCardOut | None:
    if not isinstance(card, dict):
        return None
    try:
        return NewsCardOut.model_validate(card)
    except ValueError:
        return None


_POLICY = "Internal floor only. No client names, phone numbers, emails, or exact deal amounts."
_EMPTY_COUNTS = {"fire": 0, "clutch": 0, "learned": 0}
_WRITE_TARGET_ERRORS = {
    "unassigned": (403, "You haven't been assigned to a dealer yet."),
    "foreign": (403, "You don't have access to Drop on that dealer."),
    "choose": (400, "Pick which dealer this Drop is for."),
}

logger = logging.getLogger(__name__)


class DealFeedService:
    def __init__(self, db: Session):
        self.db = db
        self.repo = DealFeedRepository(db)
        self.media = DealFeedMedia()
        self.notifier = FeedNotifier()

    def scope_for(self, auth: AuthContext) -> FeedScope:
        return resolve_feed_scope(self.repo.tenant_ids_for(auth.user_id))

    def create_drop(self, auth: AuthContext, body: CreateDropBody) -> DropOut:
        # Publishing a Drop awards nothing. A weekly streak is separate and needs 3 days.
        assert PUBLISHING_CRED == 0
        self._check_post_rate(auth.user_id)
        scope = self.scope_for(auth)
        dealership_id = self._write_target(scope, body.dealership_id)
        if (
            body.linked_deal_id
            and self.repo.lead_in_dealership(dealership_id, body.linked_deal_id) is None
        ):
            raise DealFeedError(400, "That deal is not on this floor.")
        client_names = self.repo.company_names(dealership_id)
        sanitized = scrub_text(
            body.raw_text.strip(),
            company_names=client_names,
            deal_amount=None,
        )
        entity_tags = self._entity_tags(body.entity_tags, client_names)
        media = self.media.prepare_attachments(dealership_id, body.media)
        tagged = self._valid_mentions(auth.user_id, sanitized, body.tagged_user_ids, dealership_id)
        hashtags = extract_hashtags(sanitized)
        news_fields = self._news_fields(scope, dealership_id, body.news_ref)
        try:
            post = self.repo.insert_post(
                author_id=auth.user_id,
                dealership_id=dealership_id,
                drop_type=body.drop_type,
                raw_text=body.raw_text.strip(),
                sanitized_text=sanitized,
                media=[],
                win_tag=body.win_tag,
                reply_audience=body.reply_audience,
                linked_deal_id=body.linked_deal_id,
                safety_status="pending",
                reply_count=0,
                reaction_counts=dict(_EMPTY_COUNTS),
                **news_fields,
            )
            self.repo.insert_media(post.id, media)
            self.repo.add_tags(post_id=post.id, comment_id=None, user_ids=tagged)
            self.repo.insert_entity_tags(post.id, entity_tags)
            if hashtags:
                self.repo.insert_hashtags(post.id, hashtags)
            self._maybe_streak(auth.user_id, dealership_id)
            self.repo.commit()
        except SQLAlchemyError as exc:
            self.repo.rollback()
            logger.exception("deal feed drop insert failed")
            raise DealFeedError(500, "The Drop did not go through. Try again.") from exc
        return self._present_drop(post, auth)

    def _news_fields(self, scope: FeedScope, dealership_id: UUID, ref: NewsRefIn | None) -> dict:
        """A shared item must be one the author can read. Store numbers stay on their own dealer."""
        if ref is None:
            return {}
        row = resolve_news_row(
            NewsRepository(self.db),
            ref.kind,
            ref.id,
            readable=list(scope.readable_ids),
            store_dealership=dealership_id if ref.kind == "store" else None,
        )
        if row is None:
            raise DealFeedError(404, "That news item is not on this floor.")
        if ref.kind == "market":
            target_industry = NewsRepository(self.db).company_profile(dealership_id)["industry"]
            if target_industry != row.subject:
                raise DealFeedError(404, "That news item is not on this floor.")
        return {REF_COLUMNS[ref.kind]: row.id, "news_card": news_card(row)}

    def list_drops(
        self,
        auth: AuthContext,
        *,
        cursor: str | None,
        limit: int,
        author_id: UUID | None,
        view: str,
        news_ref: NewsRefIn | None = None,
    ) -> FeedPageOut:
        scope = self.scope_for(auth)
        cursor_time, cursor_id = self._cursor(cursor)
        reacted_by = None
        reaction_types = None
        author_ids = None
        followed_entities = None
        if view == "mine":
            author_id = auth.user_id
        elif view == "reacted":
            author_id = None
            reacted_by = auth.user_id
            reaction_types = ("fire", "clutch", "learned", "like")
        elif view == "saved":
            author_id = None
            reacted_by = auth.user_id
            reaction_types = ("save",)
        elif view == "tracking":
            # Narrows the same dealer-scoped query as "All". Tracking never adds a dealer.
            author_id = None
            author_ids = self.repo.followee_ids(auth.user_id)
            followed_entities = self.repo.followed_entities(auth.user_id)
        rows = self.repo.list_posts(
            dealership_ids=scope.readable_ids,
            viewer_id=auth.user_id,
            author_id=author_id,
            author_ids=author_ids,
            reacted_by=reacted_by,
            reaction_types=reaction_types,
            followed_entities=followed_entities,
            news_ref=(REF_COLUMNS[news_ref.kind], news_ref.id) if news_ref is not None else None,
            cursor_time=cursor_time,
            cursor_id=cursor_id,
            limit=limit + 1,
        )
        has_more = len(rows) > limit
        rows = rows[:limit]
        drops = self._present_many(rows, auth, scope)
        next_cursor = encode_cursor(rows[-1].created_at, rows[-1].id) if has_more and rows else None
        dealers = self._dealers(scope)
        return FeedPageOut(
            drops=drops,
            next_cursor=next_cursor,
            has_more=has_more,
            can_write=bool(scope.readable_ids),
            writing_on=dealers[0].name if scope.write_id is not None and dealers else None,
            cross_dealership=scope.cross_dealership,
            needs_assignment=needs_assignment(scope),
            dealers=dealers,
        )

    def search(self, auth: AuthContext, raw_query: str | None, limit: int = 50) -> SearchOut:
        """Same dealer scope as the timeline, resolved fresh. Scrubbed text only."""
        scope = self.scope_for(auth)
        needle = search_needle(raw_query)
        rows = self.repo.search_posts(
            dealership_ids=scope.readable_ids, viewer_id=auth.user_id, needle=needle, limit=limit
        )
        return SearchOut(query=needle, drops=self._present_many(rows, auth, scope))

    def trends(self, auth: AuthContext, hours: int | None) -> TrendsOut:
        """Live GROUP BY over the caller's dealers only. A dealer they lost drops out on the next call."""
        scope = self.scope_for(auth)
        window = clamp_trend_hours(hours)
        since = datetime.now(timezone.utc) - timedelta(hours=window)
        rows = self.repo.trending_entities(
            dealership_ids=scope.readable_ids, since=since, limit=TREND_LIMIT
        )
        topics = self.repo.trending_hashtags(
            dealership_ids=scope.readable_ids, since=since, limit=TREND_LIMIT
        )
        return TrendsOut(
            hours=window,
            trends=[TrendOut(entity_type=t, entity_id=e, mention_count=n) for t, e, n in rows],
            topics=[TopicOut(hashtag=tag, mention_count=n) for tag, n in topics],
        )

    def for_you(self, auth: AuthContext) -> FeedPageOut:
        """Ranked in SQL by recency, engagement, Track, and Trends. Same dealer scope as "All"."""
        scope = self.scope_for(auth)
        rows: list[FeedPost] = []
        if scope.readable_ids:
            now = datetime.now(timezone.utc)
            trending = self.repo.trending_entities(
                dealership_ids=scope.readable_ids,
                since=now - timedelta(hours=TREND_DEFAULT_HOURS),
                limit=TREND_LIMIT,
            )
            rows = self.repo.for_you_posts(
                dealership_ids=scope.readable_ids,
                now=now,
                since=now - timedelta(days=FOR_YOU_WINDOW_DAYS),
                followee_ids=self.repo.followee_ids(auth.user_id),
                followed_entities=self.repo.followed_entities(auth.user_id),
                trending=[(t, e) for t, e, _n in trending],
                limit=FOR_YOU_LIMIT,
            )
        dealers = self._dealers(scope)
        return FeedPageOut(
            drops=self._present_many(rows, auth, scope),
            next_cursor=None,
            has_more=False,
            can_write=bool(scope.readable_ids),
            writing_on=dealers[0].name if scope.write_id is not None and dealers else None,
            cross_dealership=scope.cross_dealership,
            needs_assignment=needs_assignment(scope),
            dealers=dealers,
        )

    def entity_hub(
        self,
        auth: AuthContext,
        entity_type: str,
        raw_entity_id: str,
        cursor: str | None,
        limit: int,
    ) -> HubOut:
        try:
            entity_id = normalize_hub_entity(entity_type, raw_entity_id)
        except ValueError as exc:
            raise DealFeedError(400, "That topic name is not valid.") from exc
        scope = self.scope_for(auth)
        cursor_time, cursor_id = self._cursor(cursor)
        rows = self.repo.list_posts(
            dealership_ids=scope.readable_ids,
            viewer_id=auth.user_id,
            author_id=None,
            author_ids=None,
            reacted_by=None,
            reaction_types=None,
            tagged_entity=None if entity_type == "hashtag" else (entity_type, entity_id),
            hashtag=entity_id if entity_type == "hashtag" else None,
            cursor_time=cursor_time,
            cursor_id=cursor_id,
            limit=limit + 1,
        )
        has_more = len(rows) > limit
        rows = rows[:limit]
        trackable = entity_type != "hashtag"
        return HubOut(
            entity_type=entity_type,
            entity_id=entity_id,
            mention_count_30d=self.repo.hub_mention_count(
                dealership_ids=scope.readable_ids,
                entity_type=entity_type,
                entity_id=entity_id,
                since=datetime.now(timezone.utc) - timedelta(days=HUB_MENTION_DAYS),
            ),
            tracking=trackable and self.repo.follow_exists(auth.user_id, entity_type, entity_id),
            can_track=trackable,
            drops=self._present_many(rows, auth, scope),
            next_cursor=(
                encode_cursor(rows[-1].created_at, rows[-1].id) if has_more and rows else None
            ),
            has_more=has_more,
        )

    def user_profile(
        self, auth: AuthContext, user_id: UUID, cursor: str | None, limit: int
    ) -> UserProfileOut:
        """The author's Drops, filtered by the viewer's dealers, never by the author's."""
        scope = self.scope_for(auth)
        person = self.repo.profile(user_id)
        if person is None or not shared_dealers(scope, self.repo.tenant_ids_for(user_id)):
            raise DealFeedError(404, "That person is not on this floor.")
        cursor_time, cursor_id = self._cursor(cursor)
        rows = self.repo.list_posts(
            dealership_ids=scope.readable_ids,
            viewer_id=auth.user_id,
            author_id=user_id,
            author_ids=None,
            reacted_by=None,
            reaction_types=None,
            cursor_time=cursor_time,
            cursor_id=cursor_id,
            limit=limit + 1,
        )
        has_more = len(rows) > limit
        rows = rows[:limit]
        return UserProfileOut(
            user_id=user_id,
            name=display_name(person.full_name),
            handle=getattr(person, "handle", None),
            is_following=self.repo.follow_exists(auth.user_id, "user", str(user_id)),
            can_track=user_id != auth.user_id,
            drops=self._present_many(rows, auth, scope),
            next_cursor=(
                encode_cursor(rows[-1].created_at, rows[-1].id) if has_more and rows else None
            ),
            has_more=has_more,
        )

    def list_notifications(self, auth: AuthContext, limit: int) -> NotificationListOut:
        """Only ever the caller's own rows."""
        rows = self.repo.notifications_for(auth.user_id, limit)
        actors = self.repo.profiles_by_ids(list({row.actor_id for row in rows}))
        items = []
        for row in rows:
            actor = actors.get(row.actor_id)
            name = display_name(actor.full_name if actor else None)
            items.append(
                NotificationOut(
                    id=row.id,
                    notif_type=row.notif_type,
                    target_type=row.target_type,
                    target_id=row.target_id,
                    post_id=row.post_id,
                    actor_id=row.actor_id,
                    actor_name=name,
                    title=notification_title(row.notif_type, row.target_type, name),
                    link=notification_link(row.target_type, row.post_id, row.actor_id),
                    is_read=bool(row.is_read),
                    created_at=row.created_at,
                )
            )
        return NotificationListOut(
            notifications=items, unread_count=self.repo.unread_notification_count(auth.user_id)
        )

    def unread_notifications(self, auth: AuthContext) -> UnreadCountOut:
        return UnreadCountOut(count=self.repo.unread_notification_count(auth.user_id))

    def mark_notification_read(self, auth: AuthContext, notif_id: UUID) -> None:
        self.repo.mark_notification_read(auth.user_id, notif_id)
        self._commit_or_fail("That did not save. Try again.")

    def mark_all_notifications_read(self, auth: AuthContext) -> None:
        self.repo.mark_all_notifications_read(auth.user_id)
        self._commit_or_fail("That did not save. Try again.")

    def report(self, auth: AuthContext, body: ReportBody) -> ReportOut:
        """Same gate as Like and Reply: you can only report what you can already see."""
        scope = self.scope_for(auth)
        try:
            reason = clean_report_reason(body.reason)
        except ValueError as exc:
            raise DealFeedError(400, "Say what is wrong in a few words.") from exc
        if body.target_type == "post":
            post = self._assert_can_view_post(scope, body.target_id, auth.user_id)
            post_id, comment_id = post.id, None
        else:
            comment = self._assert_can_view_comment(scope, body.target_id, auth.user_id)
            post_id, comment_id = comment.post_id, comment.id
        self.repo.insert_report(
            reporter_id=auth.user_id,
            target_type=body.target_type,
            post_id=post_id,
            comment_id=comment_id,
            reason=reason,
        )
        self._commit_or_fail("That report did not go through. Try again.")
        row = self.repo.open_report(auth.user_id, post_id, comment_id)
        return ReportOut(
            id=row.id,
            target_type=row.target_type,
            target_id=row.comment_id or row.post_id,
            status=row.status,
            created_at=row.created_at,
        )

    def admin_reports(self, auth: AuthContext, status: str, limit: int = 100) -> AdminReportListOut:
        self._require_platform_admin(auth)
        rows = self.repo.list_reports(status, limit)
        posts = self.repo.posts_by_ids(list({row.post_id for row in rows}))
        comments = self.repo.comments_by_ids([row.comment_id for row in rows if row.comment_id])
        people = self.repo.profiles_by_ids(
            list(
                {row.reporter_id for row in rows}
                | {post.author_id for post in posts.values()}
                | {comment.author_id for comment in comments.values()}
            )
        )
        orgs = self.repo.orgs_by_ids(list({post.dealership_id for post in posts.values()}))
        out = []
        for row in rows:
            post = posts.get(row.post_id)
            target = comments.get(row.comment_id) if row.comment_id else post
            if post is None or target is None:
                continue
            author = people.get(target.author_id)
            reporter = people.get(row.reporter_id)
            org = orgs.get(post.dealership_id)
            out.append(
                AdminReportOut(
                    id=row.id,
                    target_type=row.target_type,
                    target_id=target.id,
                    post_id=post.id,
                    reason=row.reason,
                    status=row.status,
                    reporter_name=display_name(reporter.full_name if reporter else None),
                    author_name=display_name(author.full_name if author else None),
                    dealership_name=org.name if org and org.name else "Rooftop",
                    text=target.sanitized_text or "",
                    content_removed=bool(target.is_deleted),
                    created_at=row.created_at,
                    reviewed_at=row.reviewed_at,
                )
            )
        return AdminReportListOut(reports=out)

    def action_report(self, auth: AuthContext, report_id: UUID) -> None:
        """Soft-deletes the reported item and closes every open report on it, in one transaction."""
        self._require_platform_admin(auth)
        report = self.repo.get_report(report_id)
        if report is None:
            raise DealFeedError(404, "That report is not in the queue.")
        if report.status == "actioned":
            return
        now = datetime.now(timezone.utc)
        if report.comment_id is not None:
            comment = self.repo.get_comment(report.comment_id)
            if comment is not None and not comment.is_deleted:
                self.repo.soft_delete_comment(comment, auth.user_id, now)
        else:
            post = self.repo.get_post(report.post_id)
            if post is not None and not post.is_deleted:
                self.repo.soft_delete_post(post, auth.user_id, now)
        self.repo.close_reports_for(
            post_id=report.post_id,
            comment_id=report.comment_id,
            status="actioned",
            reviewer_id=auth.user_id,
            now=now,
        )
        report.status = "actioned"
        report.reviewed_by = auth.user_id
        report.reviewed_at = now
        self._commit_or_fail("That did not come down. Try again.")

    def dismiss_report(self, auth: AuthContext, report_id: UUID) -> None:
        self._require_platform_admin(auth)
        report = self.repo.get_report(report_id)
        if report is None:
            raise DealFeedError(404, "That report is not in the queue.")
        if report.status != "pending":
            return
        now = datetime.now(timezone.utc)
        self.repo.close_reports_for(
            post_id=report.post_id,
            comment_id=report.comment_id,
            status="reviewed",
            reviewer_id=auth.user_id,
            now=now,
        )
        report.status = "reviewed"
        report.reviewed_by = auth.user_id
        report.reviewed_at = now
        self._commit_or_fail("That did not save. Try again.")

    def get_thread(self, auth: AuthContext, post_id: UUID) -> ThreadOut:
        scope = self.scope_for(auth)
        post = self._assert_can_view_post(scope, post_id, auth.user_id)
        replies = self.repo.list_comments(
            post_id=post.id,
            viewer_id=auth.user_id,
            cursor_time=None,
            cursor_id=None,
            limit=100,
        )
        return ThreadOut(
            drop=self._present_drop(post, auth),
            replies=self._present_replies(replies, auth),
            can_write=post.dealership_id in scope.readable_ids,
            cross_dealership=scope.cross_dealership,
        )

    def list_replies(
        self, auth: AuthContext, post_id: UUID, cursor: str | None, limit: int
    ) -> ReplyPageOut:
        scope = self.scope_for(auth)
        post = self._assert_can_view_post(scope, post_id, auth.user_id)
        cursor_time, cursor_id = self._cursor(cursor)
        rows = self.repo.list_comments(
            post_id=post.id,
            viewer_id=auth.user_id,
            cursor_time=cursor_time,
            cursor_id=cursor_id,
            limit=limit,
        )
        next_cursor = (
            encode_cursor(rows[-1].created_at, rows[-1].id) if len(rows) == limit else None
        )
        return ReplyPageOut(replies=self._present_replies(rows, auth), next_cursor=next_cursor)

    def add_reply(self, auth: AuthContext, post_id: UUID, body: CreateReplyBody) -> ReplyOut:
        # A Reply does not write Cred for the Drop or for the person who received it.
        assert REPLY_CRED == 0
        scope = self.scope_for(auth)
        post = self._assert_can_view_post(scope, post_id, auth.user_id)
        tracked = auth.user_id in set(self.repo.followee_ids(post.author_id))
        if not reply_allowed(
            post.reply_audience,
            is_author=auth.user_id == post.author_id,
            role=auth.role,
            author_tracks_replier=tracked,
        ):
            raise DealFeedError(403, "This Drop is not open for your Reply.")
        if not body.raw_text.strip():
            raise DealFeedError(400, "Write the Reply first.")
        parent = None
        if body.parent_comment_id:
            parent = self.repo.get_comment(body.parent_comment_id)
            if parent is None or parent.post_id != post.id:
                raise DealFeedError(400, "That Reply is not on this Thread.")
            if not reply_visible_to(
                safety_status=parent.safety_status,
                author_id=parent.author_id,
                viewer_id=auth.user_id,
                is_deleted=bool(parent.is_deleted),
            ):
                raise DealFeedError(400, "That Reply was removed.")
        sanitized = scrub_text(
            body.raw_text.strip(),
            company_names=self.repo.company_names(post.dealership_id),
            deal_amount=None,
        )
        tagged = self._valid_mentions(
            auth.user_id, sanitized, body.tagged_user_ids, post.dealership_id
        )
        comment = self.repo.insert_comment(
            post_id=post.id,
            parent_comment_id=parent.id if parent else None,
            author_id=auth.user_id,
            dealership_id=post.dealership_id,
            raw_text=body.raw_text.strip(),
            sanitized_text=sanitized,
            safety_status="pending",
        )
        self.repo.add_tags(post_id=None, comment_id=comment.id, user_ids=tagged)
        self._maybe_streak(auth.user_id, post.dealership_id)
        self.repo.commit()
        return self._present_replies([comment], auth)[0]

    def add_reaction(self, auth: AuthContext, post_id: UUID, reaction_type: str) -> DropOut:
        if reaction_type == "like":
            self.like(auth, "post", post_id)
            return self._present_drop(self.repo.get_post(post_id), auth)
        scope = self.scope_for(auth)
        post = self._assert_can_view_post(scope, post_id, auth.user_id)
        if post.safety_status != "approved":
            raise DealFeedError(400, "Marks open once the Drop is on the floor.")
        if self_mark_blocked(reaction_type, auth.user_id, post.author_id):
            raise DealFeedError(400, "You cannot mark your own Drop.")
        if self.repo.find_reaction(post.id, auth.user_id, reaction_type):
            return self._present_drop(post, auth)
        self.repo.insert_reaction(
            post_id=post.id, comment_id=None, user_id=auth.user_id, reaction_type=reaction_type
        )
        if reaction_type in ("fire", "clutch", "learned"):
            self._maybe_milestones(post)
        self._maybe_streak(auth.user_id, post.dealership_id)
        self.repo.commit()
        return self._present_drop(post, auth)

    def remove_reaction(self, auth: AuthContext, post_id: UUID, reaction_type: str) -> DropOut:
        if reaction_type == "like":
            self.unlike(auth, "post", post_id)
            return self._present_drop(self.repo.get_post(post_id), auth)
        scope = self.scope_for(auth)
        post = self._assert_can_view_post(scope, post_id, auth.user_id)
        row = self.repo.find_reaction(post.id, auth.user_id, reaction_type)
        if row is None:
            return self._present_drop(post, auth)
        self.repo.delete_reaction(row)
        self.repo.commit()
        return self._present_drop(post, auth)

    def delete_drop(self, auth: AuthContext, post_id: UUID) -> None:
        scope = self.scope_for(auth)
        post = self.repo.get_post(post_id)
        if post is None or post.dealership_id not in scope.readable_ids or post.is_deleted:
            raise DealFeedError(404, "That Drop is not on this floor.")
        if (
            post.safety_status != "approved"
            and post.author_id != auth.user_id
            and auth.role not in ("admin", "owner")
        ):
            raise DealFeedError(404, "That Drop is not on this floor.")
        if not can_remove_floor_item(auth.role, auth.user_id, post.author_id):
            raise DealFeedError(403, "You can only take down your own Drop.")
        self.repo.delete_post(post)
        self.repo.commit()

    def delete_reply(self, auth: AuthContext, post_id: UUID, comment_id: UUID) -> None:
        """Soft delete. Replies under it stay attached and the Thread keeps its shape."""
        scope = self.scope_for(auth)
        post = self._assert_can_view_post(scope, post_id, auth.user_id)
        comment = self.repo.get_comment(comment_id)
        if comment is None or comment.post_id != post.id:
            raise DealFeedError(404, "That Reply is not on this Thread.")
        if (
            comment.safety_status != "approved"
            and comment.author_id != auth.user_id
            and auth.role not in ("admin", "owner")
        ):
            raise DealFeedError(404, "That Reply is not on this Thread.")
        if not can_remove_floor_item(auth.role, auth.user_id, comment.author_id):
            raise DealFeedError(403, "You can only take down your own Reply.")
        if comment.is_deleted:
            return
        self.repo.soft_delete_comment(comment, auth.user_id, datetime.now(timezone.utc))
        self._commit_or_fail("That Reply did not come down. Try again.")

    def like(self, auth: AuthContext, likeable_type: str, likeable_id: UUID) -> LikeOut:
        """Idempotent. A Like on your own Drop or Reply is allowed."""
        post_id, comment_id, dealership_id, owner_id, thread_id = self._likeable_target(
            auth, likeable_type, likeable_id
        )
        inserted = self.repo.insert_like(
            user_id=auth.user_id, post_id=post_id, comment_id=comment_id
        )
        if inserted:
            self._maybe_streak(auth.user_id, dealership_id)
            self._notify(owner_id, auth.user_id, "like", likeable_type, likeable_id, thread_id)
        self._commit_or_fail("That Like did not go through. Try again.")
        return LikeOut(
            likeable_type=likeable_type,
            likeable_id=likeable_id,
            liked=True,
            like_count=self._like_count(post_id, comment_id),
        )

    def unlike(self, auth: AuthContext, likeable_type: str, likeable_id: UUID) -> None:
        """Idempotent. Removing a Like that is not there is a no-op."""
        post_id, comment_id, _dealer, _owner, _thread = self._likeable_target(
            auth, likeable_type, likeable_id
        )
        self.repo.delete_like(user_id=auth.user_id, post_id=post_id, comment_id=comment_id)
        self._commit_or_fail("That Like did not come off. Try again.")

    def share(self, auth: AuthContext, post_id: UUID, raw_quote: str | None) -> ShareOut:
        """Idempotent. A second Share returns the first one untouched; the quote is edited separately."""
        scope = self.scope_for(auth)
        post = self._assert_can_view_post(scope, post_id, auth.user_id)
        self._require_on_floor(post, "Shares open once the Drop is on the floor.")
        quote = self._clean_quote(raw_quote, post.dealership_id)
        if self.repo.insert_share(post_id=post.id, sharer_id=auth.user_id, quote_comment=quote):
            self._notify(post.author_id, auth.user_id, "share", "post", post.id, post.id)
        self._commit_or_fail("That Share did not go through. Try again.")
        return self._share_out(self.repo.get_share(post.id, auth.user_id))

    def update_share_quote(
        self, auth: AuthContext, post_id: UUID, raw_quote: str | None
    ) -> ShareOut:
        scope = self.scope_for(auth)
        post = self._assert_can_view_post(scope, post_id, auth.user_id)
        row = self.repo.get_share(post.id, auth.user_id)
        if row is None:
            raise DealFeedError(404, "Share the Drop first.")
        row.quote_comment = self._clean_quote(raw_quote, post.dealership_id)
        row.updated_at = datetime.now(timezone.utc)
        self._commit_or_fail("That note did not save. Try again.")
        return self._share_out(row)

    def unshare(self, auth: AuthContext, post_id: UUID) -> None:
        """Idempotent."""
        scope = self.scope_for(auth)
        post = self._assert_can_view_post(scope, post_id, auth.user_id)
        self.repo.delete_share(post.id, auth.user_id)
        self._commit_or_fail("That Share did not come down. Try again.")

    def list_user_shares(
        self, auth: AuthContext, user_id: UUID, limit: int = 50
    ) -> SharedDropListOut:
        """Only Shares of Drops the viewer can already read. Sharing never widens what anyone sees."""
        scope = self.scope_for(auth)
        pairs = self.repo.shares_by(
            sharer_id=user_id, dealership_ids=scope.readable_ids, limit=limit
        )
        drops = self._present_many([post for _share, post in pairs], auth, scope)
        return SharedDropListOut(
            items=[
                SharedDropOut(share=self._share_out(share, drop.share_count), drop=drop)
                for (share, _post), drop in zip(pairs, drops)
            ]
        )

    def follow(self, auth: AuthContext, entity_type: str, raw_entity_id: str) -> FollowOut:
        entity_id = self._follow_entity_id(entity_type, raw_entity_id)
        if entity_type == "user":
            self._check_person_follow(auth.user_id, UUID(entity_id))
        try:
            inserted = self.repo.insert_follow(auth.user_id, entity_type, entity_id)
            if inserted and entity_type == "user":
                target = UUID(entity_id)
                self._notify(target, auth.user_id, "follow", "user", target, None)
            self.repo.commit()
        except SQLAlchemyError as exc:
            self.repo.rollback()
            logger.exception("deal feed track insert failed")
            raise DealFeedError(500, "Tracking did not go through. Try again.") from exc
        row = self.repo.get_follow(auth.user_id, entity_type, entity_id)
        return FollowOut(
            entity_type=entity_type,
            entity_id=entity_id,
            created_at=row.created_at if row is not None else datetime.now(timezone.utc),
        )

    def unfollow(self, auth: AuthContext, entity_type: str, raw_entity_id: str) -> None:
        """Idempotent. Only ever touches the caller's own rows, so no dealer check is needed."""
        entity_id = self._follow_entity_id(entity_type, raw_entity_id)
        self.repo.delete_follow(auth.user_id, entity_type, entity_id)
        self.repo.commit()

    def list_follows(self, auth: AuthContext) -> FollowListOut:
        return FollowListOut(
            follows=[
                FollowOut(
                    entity_type=row.entity_type, entity_id=row.entity_id, created_at=row.created_at
                )
                for row in self.repo.follows_of(auth.user_id)
            ]
        )

    def track(self, auth: AuthContext, target_id: UUID) -> None:
        self.follow(auth, "user", str(target_id))

    def untrack(self, auth: AuthContext, target_id: UUID) -> None:
        self.unfollow(auth, "user", str(target_id))

    def _follow_entity_id(self, entity_type: str, raw: str) -> str:
        try:
            return normalize_follow_entity_id(entity_type, raw)
        except ValueError as exc:
            if entity_type == "user":
                raise DealFeedError(400, "That person is not on the floor.") from exc
            raise DealFeedError(400, "Name the company or domain to Track.") from exc

    def _check_person_follow(self, actor_id: UUID, target_id: UUID) -> None:
        if actor_id != target_id and self.repo.profile(target_id) is None:
            raise DealFeedError(404, "That person is not on the floor.")
        actor_roles = self.repo.tenant_roles_for(actor_id)
        actor_tenants = [tenant for tenant, _role in actor_roles]
        target_tenants = self.repo.tenant_ids_for(target_id)
        highest = highest_tenant_role(role for _tenant, role in actor_roles)
        groups_needed = highest in ("manager", "owner")
        blocked = follow_block_reason(
            actor_id=actor_id,
            target_id=target_id,
            highest_role=highest,
            actor_tenant_ids=actor_tenants,
            target_tenant_ids=target_tenants,
            actor_group_ids=(
                dealer_groups(self.repo.parents_of(actor_tenants)) if groups_needed else ()
            ),
            target_group_ids=(
                dealer_groups(self.repo.parents_of(target_tenants)) if groups_needed else ()
            ),
        )
        if blocked:
            raise DealFeedError(*blocked)

    def cred_for(self, auth: AuthContext, user_id: UUID) -> CredOut:
        scope = self.scope_for(auth)
        person = self.repo.profile(user_id)
        shared = shared_dealers(scope, self.repo.tenant_ids_for(user_id)) if person else ()
        if person is None or not shared:
            raise DealFeedError(404, "That person is not on this floor.")
        entries = self.repo.ledger_entries(user_id)
        can_track = user_id != auth.user_id
        return CredOut(
            user_id=user_id,
            name=display_name(person.full_name),
            total=self.repo.cred_total(user_id),
            entries=[
                LedgerEntryOut(
                    id=row.id,
                    delta=row.delta,
                    source_type=row.source_type,
                    reason=row.reason,
                    created_at=row.created_at,
                )
                for row in entries
            ],
            tracking=self.repo.follow_exists(auth.user_id, "user", str(user_id)),
            can_track=can_track,
            can_give_cred=self._can_give(auth, user_id),
        )

    def cred_rules(self, auth: AuthContext) -> CredRulesOut:
        scope = self.scope_for(auth)
        dealership_id = scope.write_id or (scope.readable_ids[0] if scope.readable_ids else None)
        overrides = self.repo.rule_overrides(dealership_id) if dealership_id else {}
        return CredRulesOut(
            points_by_reason=points_by_reason(overrides), reason_labels=dict(REASON_LABELS)
        )

    def give_recognition(self, auth: AuthContext, body: RecognitionBody) -> RecognitionOut:
        if auth.role not in ("admin", "owner"):
            raise DealFeedError(403, "Cred comes from a manager or the owner.")
        scope = self.scope_for(auth)
        recipient = self.repo.profile(body.given_to)
        shared = shared_dealers(scope, self.repo.tenant_ids_for(body.given_to)) if recipient else ()
        if recipient is None or not shared:
            raise DealFeedError(404, "That person is not on this floor.")
        if recipient.id == auth.user_id:
            raise DealFeedError(400, "Cred goes to someone else on the floor.")
        stored_key = f"{auth.user_id}:{body.client_key}" if body.client_key else None
        if stored_key:
            existing = self.repo.recognition_by_client_key(stored_key)
            if existing is not None:
                return self._recognition_out(existing, set())
        dealership_id = (
            recipient.organization_id if recipient.organization_id in shared else shared[0]
        )
        if (
            body.linked_deal_id
            and self.repo.lead_in_dealership(dealership_id, body.linked_deal_id) is None
        ):
            raise DealFeedError(400, "That deal is not on this floor.")
        note = self._clean_note(body.note, dealership_id)
        overrides = self.repo.rule_overrides(dealership_id)
        points = recognition_points(body.reason_tag, overrides)
        row = self.repo.insert_recognition(
            dealership_id=dealership_id,
            given_by=auth.user_id,
            given_to=recipient.id,
            reason_tag=body.reason_tag,
            linked_deal_id=body.linked_deal_id,
            cred_points=points,
            note=note,
            client_key=stored_key,
        )
        self.repo.insert_ledger(
            user_id=recipient.id,
            dealership_id=dealership_id,
            delta=points,
            source_type="recognition",
            source_id=row.id,
            reason=f"Recognized for {REASON_LABELS[body.reason_tag]}",
            idempotency_key=recognition_key(row.id),
        )
        giver = self.repo.profile(auth.user_id)
        self.notifier.deliver(
            recipient,
            "recognition.received",
            actor_name=floor_first_name(giver.full_name if giver else None),
            reason_label=REASON_LABELS[body.reason_tag],
            action_url=f"/flock/profile/{recipient.id}",
        )
        self.repo.commit()
        return self._recognition_out(row, set())

    def list_recognitions(self, auth: AuthContext, requested: UUID | None) -> RecognitionAuditOut:
        if auth.role not in ("admin", "owner"):
            raise DealFeedError(403, "The Cred audit is for managers and the owner.")
        scope = self.scope_for(auth)
        try:
            dealership_ids = audit_dealership_ids(scope.readable_ids, requested)
        except PermissionError as exc:
            raise DealFeedError(403, "That floor is not yours.") from exc
        since = datetime.now(timezone.utc) - timedelta(days=RECOGNITION_AUDIT_DAYS)
        rows = self.repo.recognitions_since(dealership_ids, since, 200)
        flags = favoritism_flags([(str(row.given_by), str(row.given_to)) for row in rows])
        flagged_givers = {item["given_by"] for item in flags}
        names = self.repo.profiles_by_ids(
            list(
                {row.given_by for row in rows}
                | {row.given_to for row in rows}
                | {UUID(item["given_by"]) for item in flags}
            )
        )
        return RecognitionAuditOut(
            rows=[self._recognition_out(row, flagged_givers, names) for row in rows],
            flags=[
                FavoritismOut(
                    given_by=UUID(item["given_by"]),
                    given_by_name=display_name(
                        names.get(UUID(item["given_by"])).full_name
                        if names.get(UUID(item["given_by"]))
                        else None
                    ),
                    recipient_names=[
                        display_name(
                            names.get(UUID(receiver)).full_name
                            if names.get(UUID(receiver))
                            else None
                        )
                        for receiver in item["recipients"]
                    ],
                    share=item["share"],
                    window_count=item["window_count"],
                )
                for item in flags
            ],
        )

    def teammates(self, auth: AuthContext) -> TeammateListOut:
        scope = self.scope_for(auth)
        people = self.repo.teammates(scope.readable_ids)
        return TeammateListOut(
            teammates=[
                TeammateOut(
                    id=person.id,
                    name=display_name(person.full_name),
                    handle=getattr(person, "handle", None),
                )
                for person in people
                if person.id != auth.user_id
            ]
        )

    def tracked_people(self, auth: AuthContext) -> TeammateListOut:
        """Everyone the viewer Tracks, newest first. Only the caller's own follow rows are read."""
        followed = [
            UUID(row.entity_id)
            for row in self.repo.follows_of(auth.user_id)
            if row.entity_type == "user"
        ]
        people = self.repo.profiles_by_ids(followed)
        return TeammateListOut(
            teammates=[
                TeammateOut(
                    id=person_id,
                    name=display_name(people[person_id].full_name),
                    handle=getattr(people[person_id], "handle", None),
                )
                for person_id in followed
                if person_id in people
            ]
        )

    def suggested_people(
        self, auth: AuthContext, limit: int = SUGGESTION_LIMIT
    ) -> SuggestedPeopleOut:
        """Teammates on the viewer's floors they do not Track yet. Every one is Trackable."""
        scope = self.scope_for(auth)
        people = {person.id: person for person in self.repo.teammates(scope.readable_ids)}
        followed = [
            UUID(row.entity_id)
            for row in self.repo.follows_of(auth.user_id)
            if row.entity_type == "user"
        ]
        recent = self.repo.recent_drop_counts(
            scope.readable_ids,
            datetime.now(timezone.utc) - timedelta(days=SUGGESTION_WINDOW_DAYS),
        )
        picked = rank_suggestions(
            people, viewer_id=auth.user_id, followed_ids=followed, recent_drops=recent, limit=limit
        )
        return SuggestedPeopleOut(
            people=[
                SuggestedPersonOut(
                    id=person_id,
                    name=display_name(people[person_id].full_name),
                    handle=getattr(people[person_id], "handle", None),
                    recent_drops=recent.get(person_id, 0),
                )
                for person_id in picked
            ]
        )

    def shape_drop(self, auth: AuthContext, raw: str) -> ShapeOut:
        scope = self.scope_for(auth)
        dealership_id = scope.write_id or (scope.readable_ids[0] if scope.readable_ids else None)
        if dealership_id is None:
            raise DealFeedError(400, "Check into a rooftop first.")
        text = raw.strip()
        if not text:
            raise DealFeedError(400, "Write the Drop first.")
        sanitized = scrub_text(
            text,
            company_names=self.repo.company_names(dealership_id),
            deal_amount=None,
        )
        shaped = polish_drop_text(sanitized)
        verdict = classify_text(shaped, "win", _POLICY)
        flagged = verdict.get("recommended_status") in ("flagged", "rejected")
        return ShapeOut(text=shaped, flagged=bool(flagged), reason=str(verdict.get("reason") or ""))

    def floor_brief(self, auth: AuthContext) -> FloorBriefOut:
        scope = self.scope_for(auth)
        org_id = scope.write_id or (scope.readable_ids[0] if scope.readable_ids else None)
        if org_id is None:
            return FloorBriefOut(company_name="", industry="", industry_notes=[], company_notes=[])
        dna = self.repo.company_dna_for(org_id)
        org = self.repo.orgs_by_ids([org_id]).get(org_id)
        name = ""
        industry = ""
        description = ""
        values: list = []
        competitors: list = []
        if dna is not None:
            name = dna.company_name or ""
            industry = dna.industry or ""
            description = dna.company_description or dna.company_one_pager or ""
            values = dna.value_propositions or []
            competitors = dna.competitors_profile or []
        if not name and org is not None and org.name:
            name = org.name
        return FloorBriefOut(
            company_name=name,
            industry=industry,
            industry_notes=[
                BriefNote(title=title, detail=detail)
                for title, detail in industry_floor_notes(industry)
            ],
            company_notes=[
                BriefNote(title=title, detail=detail)
                for title, detail in company_floor_notes(
                    description=description,
                    value_props=values,
                    competitors=competitors,
                )
            ],
        )

    def search_people(self, auth: AuthContext, raw_query: str) -> TeammateListOut:
        scope = self.scope_for(auth)
        needle = people_search_needle(raw_query)
        if not needle:
            return TeammateListOut(teammates=[])
        people = self.repo.search_people(scope.readable_ids, needle)
        return TeammateListOut(
            teammates=[
                TeammateOut(
                    id=person.id,
                    name=display_name(person.full_name),
                    handle=getattr(person, "handle", None),
                )
                for person in people
            ]
        )

    def issue_upload(
        self, auth: AuthContext, kind: str, content_type: str, requested: UUID | None = None
    ) -> UploadUrlOut:
        scope = self.scope_for(auth)
        dealership_id = self._write_target(scope, requested)
        name = issue_storage_name(kind, content_type)
        return UploadUrlOut(**upload_ticket(dealership_id, name))

    def save_upload(
        self,
        auth: AuthContext,
        dealership_id: UUID,
        name: str,
        data: bytes,
        content_type: str | None,
    ) -> None:
        scope = self.scope_for(auth)
        if not upload_target_allowed(scope, dealership_id):
            raise DealFeedError(403, "Uploads stay on your own floor.")
        try:
            expected = media_type_for(name)
        except DealFeedError:
            raise
        if not extension_matches(name, content_type or expected):
            raise DealFeedError(400, "That file type does not match the upload.")
        kind = "image" if content_type_base(expected).startswith("image/") else "video"
        if kind == "image":
            if len(data) > MAX_IMAGE_BYTES or not image_signature_ok(data):
                raise DealFeedError(400, "That photo cannot go on the floor.")
        elif len(data) > MAX_VIDEO_BYTES:
            raise DealFeedError(400, "That video is too heavy for the floor.")
        self.media.save(dealership_id, name, data)

    def open_media(self, auth: AuthContext, dealership_id: UUID, name: str):
        scope = self.scope_for(auth)
        if not media_read_allowed(scope, dealership_id):
            raise DealFeedError(404, "That file is not on this floor.")
        try:
            media_type = media_type_for(name)
        except DealFeedError as exc:
            raise DealFeedError(404, "That file is not on this floor.") from exc
        path = self.media.local_path(dealership_id, name)
        if path is not None:
            return path, media_type, None
        blob = self.media.read(dealership_id, name)
        if blob is None:
            raise DealFeedError(404, "That file is not on this floor.")
        return None, media_type, blob

    def moderation_queue(self, auth: AuthContext) -> QueueOut:
        self._require_staff(auth)
        scope = self.scope_for(auth)
        now = datetime.now(timezone.utc)
        orgs = self.repo.orgs_by_ids(list(scope.readable_ids))
        items: list[dict] = []
        posts = self.repo.flagged_posts(scope.readable_ids)
        comments = self.repo.flagged_comments(scope.readable_ids)
        author_ids = [row.author_id for row in posts] + [row.author_id for row in comments]
        profiles = self.repo.profiles_by_ids(author_ids)
        for post in posts:
            items.append(self._queue_dict("drop", post, profiles, orgs, now))
        for comment in comments:
            items.append(self._queue_dict("reply", comment, profiles, orgs, now))
        ordered = sort_moderation_queue(items)
        return QueueOut(items=[QueueItemOut(**item) for item in ordered])

    def moderate(
        self, auth: AuthContext, target_type: str, target_id: UUID, body: ModerateBody
    ) -> None:
        self._require_staff(auth)
        scope = self.scope_for(auth)
        reason = body.reason.strip()
        now = datetime.now(timezone.utc)
        if target_type == "drop":
            post = self.repo.get_post(target_id)
            if post is None or post.dealership_id not in scope.readable_ids:
                raise DealFeedError(404, "That Drop is not on this floor.")
            if post.safety_status == ("approved" if body.decision == "approve" else "rejected"):
                return
            self._apply_decision(post, body.decision, reason, auth.user_id, now)
            if body.decision == "approve":
                self._mark_published(post)
            else:
                author = self.repo.profile(post.author_id)
                self.notifier.deliver(
                    author,
                    "drop.rejected",
                    actor_name="A teammate",
                    action_url=f"/flock/{post.id}",
                )
        elif target_type == "reply":
            comment = self.repo.get_comment(target_id)
            if comment is None or comment.dealership_id not in scope.readable_ids:
                raise DealFeedError(404, "That Reply is not on this floor.")
            if comment.safety_status == ("approved" if body.decision == "approve" else "rejected"):
                return
            self._apply_decision(comment, body.decision, reason, auth.user_id, now)
            if body.decision == "approve":
                self._notify_reply(comment)
            else:
                author = self.repo.profile(comment.author_id)
                post = self.repo.get_post(comment.post_id)
                self.notifier.deliver(
                    author,
                    "drop.rejected",
                    actor_name="A teammate",
                    action_url=f"/flock/{post.id}" if post else "/flock",
                )
        else:
            raise DealFeedError(404, "That item is not on this floor.")
        self.repo.commit()

    def visibility(self, auth: AuthContext) -> VisibilityOut:
        """Retired toggle. Anyone on several dealers always reads them merged."""
        scope = self.scope_for(auth)
        return VisibilityOut(
            cross_dealership_visibility=scope.cross_dealership, can_configure=False
        )

    def set_visibility(self, auth: AuthContext, enabled: bool) -> VisibilityOut:
        """Kept so older clients do not break. The dealer set comes from user_tenant_roles only."""
        if auth.role != "owner":
            raise DealFeedError(403, "Only the owner sets cross-floor visibility.")
        return self.visibility(auth)

    def apply_text_classification(self, post_id: UUID) -> None:
        post = self.repo.get_post(post_id)
        if post is None or post.safety_status != "pending":
            return
        verdict = classify_text(post.sanitized_text or "", post.drop_type, _POLICY)
        self.repo.add_safety_log("post", post.id, post.sanitized_text or "", verdict)
        self._apply_verdict(post, verdict)
        self.repo.commit()

    def apply_reply_classification(self, comment_id: UUID) -> None:
        comment = self.repo.get_comment(comment_id)
        if comment is None or comment.safety_status != "pending":
            return
        verdict = classify_text(comment.sanitized_text or "", "lesson", _POLICY)
        self.repo.add_safety_log("comment", comment.id, comment.sanitized_text or "", verdict)
        status = self._status_from_verdict(verdict)
        now = datetime.now(timezone.utc)
        comment.safety_status = status
        if status == "flagged":
            comment.flagged_at = now
            self._notify_flagged(comment.dealership_id, comment.author_id)
        elif status == "rejected":
            author = self.repo.profile(comment.author_id)
            self.notifier.deliver(
                author,
                "drop.rejected",
                actor_name="A teammate",
                action_url=f"/flock/{comment.post_id}",
            )
        elif status == "approved":
            self._notify_reply(comment)
        self.repo.commit()

    def _apply_verdict(self, post: FeedPost, verdict: dict) -> None:
        status = self._status_from_verdict(verdict)
        if status == "approved" and not self._media_approved(post):
            status = "flagged"
        now = datetime.now(timezone.utc)
        post.safety_status = status
        post.updated_at = now
        if status == "flagged":
            post.flagged_at = now
            self._notify_flagged(post.dealership_id, post.author_id)
        elif status == "rejected":
            author = self.repo.profile(post.author_id)
            self.notifier.deliver(
                author, "drop.rejected", actor_name="A teammate", action_url=f"/flock/{post.id}"
            )
        elif status == "approved":
            self._mark_published(post)

    def _status_from_verdict(self, verdict: dict) -> str:
        status = verdict.get("recommended_status")
        if status not in ("approved", "flagged", "rejected"):
            return "flagged"
        return status

    def _mark_published(self, post: FeedPost) -> None:
        if post.published_at is not None or post.safety_status != "approved":
            return
        if not self._media_approved(post):
            return
        post.published_at = datetime.now(timezone.utc)
        author = self.repo.profile(post.author_id)
        actor = floor_first_name(author.full_name if author else None)
        for follower in self.repo.followers(post.author_id, post.dealership_id):
            if follower.id == post.author_id:
                continue
            self.notifier.deliver(
                follower,
                "drop.published",
                actor_name=actor,
                action_url=f"/flock/{post.id}",
            )
        mentioned = [tag.tagged_user_id for tag in self.repo.tags_for_post(post.id)]
        for user_id in self.repo.members_of_dealer(mentioned, post.dealership_id):
            self._notify(user_id, post.author_id, "mention", "post", post.id, post.id)

    def _notify_reply(self, comment: FeedComment) -> None:
        """Runs in the transaction that puts the Reply on the floor, so a held Reply pings nobody."""
        if comment.safety_status != "approved":
            return
        post = self.repo.get_post(comment.post_id)
        if post is None or post.is_deleted:
            return
        parent_author = None
        if comment.parent_comment_id:
            parent = self.repo.get_comment(comment.parent_comment_id)
            if parent is not None and not parent.is_deleted:
                parent_author = parent.author_id
        plan = reply_recipients(
            actor_id=comment.author_id,
            post_author_id=post.author_id,
            parent_author_id=parent_author,
            mentioned_ids=[tag.tagged_user_id for tag in self.repo.tags_for_comment(comment.id)],
        )
        readers = self.repo.members_of_dealer(
            [user_id for user_id, _kind in plan], post.dealership_id
        )
        for user_id, kind in plan:
            if user_id in readers:
                self._notify(user_id, comment.author_id, kind, "comment", comment.id, post.id)

    def _notify_flagged(self, dealership_id: UUID, author_id: UUID) -> None:
        for person in self.repo.staff_profiles(dealership_id):
            if person.id == author_id:
                continue
            self.notifier.deliver(
                person,
                "drop.flagged_needs_review",
                actor_name="A teammate",
                action_url="/flock/moderation",
            )

    def _maybe_streak(self, user_id: UUID, dealership_id: UUID) -> None:
        today = datetime.now(timezone.utc).date()
        start = today - timedelta(days=today.weekday())
        dates = self.repo.engagement_dates(user_id, start)
        dates.add(today)
        if not streak_ready(dates, today):
            return
        overrides = self.repo.rule_overrides(dealership_id)
        from .algorithms import points_for_action

        self.repo.insert_ledger(
            user_id=user_id,
            dealership_id=dealership_id,
            delta=points_for_action("weekly_streak_bonus", overrides),
            source_type="streak_bonus",
            source_id=None,
            reason="Active on the floor 3 days this week",
            idempotency_key=streak_key(user_id, today),
        )

    def _maybe_milestones(self, post: FeedPost) -> None:
        overrides = self.repo.rule_overrides(post.dealership_id)
        already = self.repo.milestone_types(post.id)
        counts = self.repo.reaction_counts_for([post.id], tuple(PUBLIC_MARKS)).get(post.id, {})
        for kind, points in pending_milestones(counts, already, overrides):
            self.repo.insert_ledger(
                user_id=post.author_id,
                dealership_id=post.dealership_id,
                delta=points,
                source_type="reaction_milestone",
                source_id=post.id,
                reason=f"Drop hit {MILESTONE_COUNT}x {REACTION_LABELS[kind]}",
                idempotency_key=milestone_key(post.id, kind),
            )

    def _clean_note(self, note: str | None, dealership_id: UUID) -> str | None:
        if not note or not note.strip():
            return None
        sanitized = scrub_text(
            note.strip(), company_names=self.repo.company_names(dealership_id), deal_amount=None
        )
        verdict = classify_text(sanitized, "recognition_share", _POLICY)
        if verdict.get("recommended_status") != "approved":
            raise DealFeedError(400, "Rewrite the note without client details.")
        return sanitized

    def _check_post_rate(self, user_id: UUID) -> None:
        """A live count on posts, not a process-local counter, so it holds across API instances."""
        since = datetime.now(timezone.utc) - timedelta(seconds=POST_RATE_WINDOW_SECONDS)
        if post_rate_limited(self.repo.lock_and_count_recent_posts(user_id, since)):
            raise DealFeedError(429, "That's a lot of Drops in a minute. Give it a moment.")

    def _valid_mentions(
        self, actor_id: UUID, text: str, explicit_ids: list[UUID], dealership_id: UUID
    ) -> list[UUID]:
        """@handles in the text plus any picked ids, kept only if the Track rule allows them and the
        person can open this dealer. Everything else is dropped silently; the Drop still publishes.
        """
        candidates: list[UUID] = []
        for person in (
            self.repo.profiles_by_handles(extract_mention_handles(text)) if "@" in text else []
        ):
            candidates.append(person.id)
        candidates.extend(explicit_ids or [])
        candidates = [user_id for user_id in dict.fromkeys(candidates) if user_id != actor_id]
        if not candidates:
            return []
        readers = self.repo.members_of_dealer(candidates, dealership_id)
        actor_roles = self.repo.tenant_roles_for(actor_id)
        actor_tenants = [tenant for tenant, _role in actor_roles]
        highest = highest_tenant_role(role for _tenant, role in actor_roles)
        groups_needed = highest in ("manager", "owner")
        actor_groups = (
            dealer_groups(self.repo.parents_of(actor_tenants)) if groups_needed else set()
        )
        kept: list[UUID] = []
        for user_id in candidates:
            target_tenants = self.repo.tenant_ids_for(user_id)
            if mention_allowed(
                actor_id=actor_id,
                target_id=user_id,
                highest_role=highest,
                actor_tenant_ids=actor_tenants,
                target_tenant_ids=target_tenants,
                actor_group_ids=actor_groups,
                target_group_ids=(
                    dealer_groups(self.repo.parents_of(target_tenants)) if groups_needed else ()
                ),
                target_reads_dealer=user_id in readers,
            ):
                kept.append(user_id)
        return kept

    def _notify(
        self,
        recipient_id: UUID,
        actor_id: UUID,
        notif_type: str,
        target_type: str,
        target_id: UUID,
        post_id: UUID | None,
    ) -> None:
        """One INSERT in the caller's open transaction. Nobody is notified of their own action."""
        if recipient_id == actor_id:
            return
        self.repo.insert_notification(
            recipient_id=recipient_id,
            actor_id=actor_id,
            notif_type=notif_type,
            target_type=target_type,
            target_id=target_id,
            post_id=post_id,
        )

    def _write_target(self, scope: FeedScope, requested: UUID | None) -> UUID:
        try:
            return resolve_write_target(scope, requested)
        except WriteTargetError as exc:
            status, detail = _WRITE_TARGET_ERRORS[exc.reason]
            raise DealFeedError(status, detail) from exc

    def _media_approved(self, post: FeedPost) -> bool:
        rows = self.repo.media_for_posts([post.id]).get(post.id, [])
        return media_is_approved([{"approved": row.approved is True} for row in rows])

    def _dealers(self, scope: FeedScope) -> list[DealerOut]:
        orgs = self.repo.orgs_by_ids(list(scope.readable_ids))
        return [
            DealerOut(
                id=tenant,
                name=orgs[tenant].name if tenant in orgs and orgs[tenant].name else "Rooftop",
            )
            for tenant in scope.readable_ids
        ]

    def _require_platform_admin(self, auth: AuthContext) -> None:
        """salesnest-admin only. Dealer owner and manager roles never pass, however many dealers they run."""
        if not auth.is_platform_admin:
            raise DealFeedError(403, "Platform admin access required.")

    def _require_staff(self, auth: AuthContext) -> None:
        if auth.role not in ("admin", "owner"):
            raise DealFeedError(403, "That desk is for managers.")

    def _assert_can_view_post(self, scope: FeedScope, post_id: UUID, viewer_id: UUID) -> FeedPost:
        """The one visibility gate for reading or acting on a Drop. Like, Reply, and Share all call it.

        404, never 403: someone without access does not learn the Drop exists. The scope is
        resolved fresh per request, so access lost a moment ago is already enforced.
        """
        post = self.repo.get_post(post_id)
        if post is None or post.dealership_id not in scope.readable_ids or post.is_deleted:
            raise DealFeedError(404, "That Drop is not on this floor.")
        if post.safety_status != "approved" and post.author_id != viewer_id:
            raise DealFeedError(404, "That Drop is not on this floor.")
        return post

    def _assert_can_view_comment(
        self, scope: FeedScope, comment_id: UUID, viewer_id: UUID
    ) -> FeedComment:
        """A Reply inherits its Drop's gate, then must itself be live and readable."""
        comment = self.repo.get_comment(comment_id)
        if comment is None:
            raise DealFeedError(404, "That Reply is not on this Thread.")
        self._assert_can_view_post(scope, comment.post_id, viewer_id)
        if not reply_visible_to(
            safety_status=comment.safety_status,
            author_id=comment.author_id,
            viewer_id=viewer_id,
            is_deleted=bool(comment.is_deleted),
        ):
            raise DealFeedError(404, "That Reply is not on this Thread.")
        return comment

    def _likeable_target(self, auth: AuthContext, likeable_type: str, likeable_id: UUID):
        """(post_id, comment_id, dealership_id, owner_id, thread_post_id) after the shared visibility gate."""
        scope = self.scope_for(auth)
        if likeable_type == "post":
            post = self._assert_can_view_post(scope, likeable_id, auth.user_id)
            self._require_on_floor(post, "Likes open once the Drop is on the floor.")
            return post.id, None, post.dealership_id, post.author_id, post.id
        if likeable_type == "comment":
            comment = self._assert_can_view_comment(scope, likeable_id, auth.user_id)
            self._require_on_floor(comment, "Likes open once the Reply is on the floor.")
            return None, comment.id, comment.dealership_id, comment.author_id, comment.post_id
        raise DealFeedError(400, "Like a Drop or a Reply.")

    def _entity_tags(self, tags, client_names: list[str]) -> list[tuple[str, str]]:
        try:
            return clean_entity_tags(
                [(tag.entity_type, tag.entity_id) for tag in tags], client_names
            )
        except EntityTagError as exc:
            messages = {
                "client": "Tags cannot name a client. Tag the brand or the market instead.",
                "too_many": "Tag up to 3 companies or domains.",
            }
            raise DealFeedError(
                400, messages.get(exc.reason, "Name the company or domain to tag.")
            ) from exc

    def _require_on_floor(self, row, message: str) -> None:
        if row.safety_status != "approved":
            raise DealFeedError(400, message)

    def _like_count(self, post_id: UUID | None, comment_id: UUID | None) -> int:
        if post_id is not None:
            return int(
                self.repo.reaction_counts_for([post_id], ("like",)).get(post_id, {}).get("like", 0)
            )
        return int(self.repo.comment_like_counts([comment_id]).get(comment_id, 0))

    def _clean_quote(self, raw: str | None, dealership_id: UUID) -> str | None:
        try:
            quote = clean_share_quote(raw)
        except ValueError as exc:
            raise DealFeedError(400, "Keep the note under 500 characters.") from exc
        if quote is None:
            return None
        return scrub_text(
            quote, company_names=self.repo.company_names(dealership_id), deal_amount=None
        )

    def _share_out(self, row: FeedShare, share_count: int | None = None) -> ShareOut:
        if share_count is None:
            share_count = int(self.repo.share_counts_for([row.post_id]).get(row.post_id, 0))
        return ShareOut(
            post_id=row.post_id,
            sharer_id=row.sharer_id,
            quote_comment=row.quote_comment,
            share_count=share_count,
            created_at=row.created_at,
            updated_at=row.updated_at,
        )

    def _commit_or_fail(self, message: str) -> None:
        try:
            self.repo.commit()
        except SQLAlchemyError as exc:
            self.repo.rollback()
            logger.exception("deal feed write failed")
            raise DealFeedError(500, message) from exc

    def _cursor(self, cursor: str | None):
        try:
            return decode_cursor(cursor)
        except ValueError as exc:
            raise DealFeedError(400, "That page cursor is not valid.") from exc

    def _can_give(self, auth: AuthContext, user_id: UUID) -> bool:
        """Callers have already confirmed the person shares a dealer with the giver."""
        if auth.role not in ("admin", "owner"):
            return False
        return user_id != auth.user_id

    def _apply_decision(
        self, row, decision: str, reason: str, moderator_id: UUID, now: datetime
    ) -> None:
        if decision == "approve" and isinstance(row, FeedPost) and not self._media_approved(row):
            raise DealFeedError(400, "The photo or video still needs a pass.")
        row.safety_status = "approved" if decision == "approve" else "rejected"
        row.moderation_reason = reason
        row.moderated_by = moderator_id
        row.moderated_at = now
        if isinstance(row, FeedPost):
            row.updated_at = now

    def _queue_dict(self, target_type: str, row, profiles, orgs, now: datetime) -> dict:
        org = orgs.get(row.dealership_id)
        author = profiles.get(row.author_id)
        return {
            "id": row.id,
            "target_type": target_type,
            "author_name": display_name(author.full_name if author else None),
            "text": row.sanitized_text,
            "safety_status": row.safety_status,
            "flagged_at": row.flagged_at,
            "waiting_minutes": waiting_minutes(row.flagged_at, now),
            "dealership_name": org.name if org and org.name else "Rooftop",
        }

    def _present_many(
        self, rows: list[FeedPost], auth: AuthContext, scope: FeedScope
    ) -> list[DropOut]:
        """A fixed number of batched queries per page, never one per Drop."""
        if not rows:
            return []
        post_ids = [row.id for row in rows]
        profiles = self.repo.profiles_by_ids([row.author_id for row in rows])
        orgs = self.repo.orgs_by_ids(list({row.dealership_id for row in rows}))
        mine = self.repo.my_post_reactions(auth.user_id, post_ids)
        xp = self.repo.xp_by_user_ids([row.author_id for row in rows])
        media = self.repo.media_for_posts(post_ids)
        marks = self.repo.reaction_counts_for(post_ids, tuple(PUBLIC_MARKS))
        replies = self.repo.reply_counts_for(post_ids)
        shares = self.repo.share_counts_for(post_ids)
        my_shares = self.repo.my_shares(auth.user_id, post_ids)
        entity_tags = self.repo.entity_tags_for_posts(post_ids)
        mentions = self.repo.mentions_for_posts(post_ids)
        return [
            self._drop_out(
                row,
                profiles,
                orgs,
                mine.get(row.id, []),
                auth,
                scope,
                media.get(row.id, []),
                xp,
                counts=marks.get(row.id, {}),
                reply_count=replies.get(row.id, 0),
                share_count=shares.get(row.id, 0),
                my_share=my_shares.get(row.id),
                entity_tags=entity_tags.get(row.id, []),
                mentions=mentions.get(row.id, []),
            )
            for row in rows
        ]

    def _present_drop(self, post: FeedPost, auth: AuthContext) -> DropOut:
        return self._present_many([post], auth, self.scope_for(auth))[0]

    def _drop_out(
        self,
        post: FeedPost,
        profiles,
        orgs,
        my_reactions: list[str],
        auth: AuthContext,
        scope: FeedScope,
        media: list[PostMedia],
        xp: dict | None = None,
        *,
        counts: dict[str, int],
        reply_count: int,
        share_count: int,
        my_share: FeedShare | None,
        entity_tags: list[tuple[str, str]] | None = None,
        mentions: list[tuple[UUID, str]] | None = None,
    ) -> DropOut:
        author = profiles.get(post.author_id)
        org = orgs.get(post.dealership_id)
        role_label, experience = self._author_profile(author, (xp or {}).get(post.author_id, 0))
        return DropOut(
            id=post.id,
            author_id=post.author_id,
            author_name=display_name(author.full_name if author else None),
            author_role=role_label,
            author_xp=experience,
            dealership_id=post.dealership_id,
            dealership_name=org.name if org and org.name else "Rooftop",
            drop_type=post.drop_type,
            text=post.sanitized_text,
            media=[
                MediaOut(
                    type=item.media_type,
                    url=item.storage_url,
                    caption=item.caption,
                    order_index=item.order_index,
                    width=item.width,
                    height=item.height,
                    duration_sec=item.duration_sec,
                    approved=item.approved is True,
                )
                for item in media
            ],
            win_tag=post.win_tag,
            win_tag_label=REASON_LABELS.get(post.win_tag, ""),
            reply_audience=post.reply_audience or "floor",
            safety_status=post.safety_status,
            reply_count=int(reply_count),
            reaction_counts=ReactionCountsOut(
                fire=int(counts.get("fire") or 0),
                clutch=int(counts.get("clutch") or 0),
                learned=int(counts.get("learned") or 0),
                like=int(counts.get("like") or 0),
            ),
            my_reactions=sort_reaction_types(list(my_reactions)),
            share_count=int(share_count),
            shared_by_me=my_share is not None,
            my_share_quote=my_share.quote_comment if my_share is not None else None,
            entity_tags=[EntityTagOut(entity_type=t, entity_id=e) for t, e in (entity_tags or [])],
            mentions=[MentionOut(user_id=u, handle=h) for u, h in (mentions or [])],
            news=_news_out(getattr(post, "news_card", None)),
            can_delete=can_remove_floor_item(auth.role, auth.user_id, post.author_id),
            can_engage=post.dealership_id in scope.readable_ids,
            created_at=post.created_at,
        )

    def _present_replies(self, rows: list[FeedComment], auth: AuthContext) -> list[ReplyOut]:
        if not rows:
            return []
        live = [row for row in rows if not row.is_deleted]
        profiles = self.repo.profiles_by_ids([row.author_id for row in live])
        xp = self.repo.xp_by_user_ids([row.author_id for row in live])
        ids = [row.id for row in live]
        likes = self.repo.comment_like_counts(ids)
        mine = self.repo.my_comment_likes(auth.user_id, ids)
        mentions = self.repo.mentions_for_comments(ids)
        return [self._reply_out(row, profiles, auth, xp, likes, mine, mentions) for row in rows]

    def _author_profile(self, author, experience: int) -> tuple[str, int]:
        title = job_title_from_onboarding(author.onboarding_data if author else None)
        role = author.role if author else None
        return floor_role_label(role, title), max(0, int(experience or 0))

    def _reply_out(
        self,
        comment: FeedComment,
        profiles,
        auth: AuthContext,
        xp: dict | None = None,
        likes: dict | None = None,
        mine: set | None = None,
        mentions: dict | None = None,
    ) -> ReplyOut:
        if comment.is_deleted:
            return ReplyOut(
                id=comment.id,
                post_id=comment.post_id,
                parent_comment_id=comment.parent_comment_id,
                author_id=None,
                author_name="",
                author_role="",
                text="",
                safety_status=comment.safety_status,
                is_deleted=True,
                created_at=comment.created_at,
            )
        author = profiles.get(comment.author_id)
        role_label, experience = self._author_profile(author, (xp or {}).get(comment.author_id, 0))
        return ReplyOut(
            id=comment.id,
            post_id=comment.post_id,
            parent_comment_id=comment.parent_comment_id,
            author_id=comment.author_id,
            author_name=display_name(author.full_name if author else None),
            author_role=role_label,
            author_xp=experience,
            text=comment.sanitized_text,
            safety_status=comment.safety_status,
            like_count=int((likes or {}).get(comment.id, 0)),
            liked_by_me=comment.id in (mine or set()),
            mentions=[
                MentionOut(user_id=u, handle=h) for u, h in (mentions or {}).get(comment.id, [])
            ],
            can_delete=can_remove_floor_item(auth.role, auth.user_id, comment.author_id),
            created_at=comment.created_at,
        )

    def _recognition_out(
        self, row: Recognition, flagged_givers: set[str], profiles=None
    ) -> RecognitionOut:
        if profiles is None:
            profiles = self.repo.profiles_by_ids([row.given_by, row.given_to])
        giver = profiles.get(row.given_by)
        receiver = profiles.get(row.given_to)
        return RecognitionOut(
            id=row.id,
            given_by=row.given_by,
            given_by_name=display_name(giver.full_name if giver else None),
            given_to=row.given_to,
            given_to_name=display_name(receiver.full_name if receiver else None),
            reason_tag=row.reason_tag,
            reason_label=REASON_LABELS.get(row.reason_tag, row.reason_tag),
            cred_points=row.cred_points,
            created_at=row.created_at,
            flagged_concentration=str(row.given_by) in flagged_givers,
        )
