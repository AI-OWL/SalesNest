"""Deal Feed use cases. dealership_id always comes from the session scope, never the body."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.auth.context import AuthContext
from app.features.owner_portfolio.tenancy import list_child_dealerships
from app.models.deal_feed import FeedComment, FeedPost, Recognition

from .algorithms import (
    MAX_IMAGES,
    MAX_VIDEO_SECONDS,
    MILESTONE_COUNT,
    REACTION_LABELS,
    REASON_LABELS,
    RECOGNITION_AUDIT_DAYS,
    REPLY_CRED,
    PUBLISHING_CRED,
    audit_dealership_ids,
    can_remove_floor_item,
    decode_cursor,
    display_name,
    encode_cursor,
    floor_role_label,
    job_title_from_onboarding,
    floor_first_name,
    company_floor_notes,
    industry_floor_notes,
    reaction_counts_publicly,
    self_mark_blocked,
    media_is_approved,
    media_read_allowed,
    milestone_key,
    needs_rooftop,
    pending_milestones,
    people_search_needle,
    points_by_reason,
    recognition_key,
    recognition_points,
    reply_allowed,
    resolve_feed_scope,
    scrub_text,
    sort_moderation_queue,
    sort_reaction_types,
    streak_key,
    streak_ready,
    track_block_reason,
    upload_target_allowed,
    waiting_minutes,
    favoritism_flags,
    FeedScope,
)
from .errors import DealFeedError
from .safety import classify_text, polish_drop_text
from .media import (
    DealFeedMedia,
    content_type_base,
    extension_matches,
    issue_storage_name,
    media_type_for,
    upload_ticket,
)
from .algorithms import image_signature_ok, MAX_IMAGE_BYTES, MAX_VIDEO_BYTES
from .notifications import FeedNotifier
from .repository import DealFeedRepository
from .schemas import (
    CreateDropBody,
    CreateReplyBody,
    CredOut,
    CredRulesOut,
    DropOut,
    FavoritismOut,
    BriefNote,
    FeedPageOut,
    FloorBriefOut,
    LedgerEntryOut,
    MediaOut,
    ModerateBody,
    QueueItemOut,
    QueueOut,
    ReactionCountsOut,
    RecognitionAuditOut,
    RecognitionBody,
    RecognitionOut,
    ReplyOut,
    ReplyPageOut,
    ShapeOut,
    TeammateListOut,
    TeammateOut,
    ThreadOut,
    UploadUrlOut,
    VisibilityOut,
)

_POLICY = "Internal floor only. No client names, phone numbers, emails, or exact deal amounts."
_EMPTY_COUNTS = {"fire": 0, "clutch": 0, "learned": 0}


class DealFeedService:
    def __init__(self, db: Session):
        self.db = db
        self.repo = DealFeedRepository(db)
        self.media = DealFeedMedia()
        self.notifier = FeedNotifier()

    def scope_for(self, auth: AuthContext) -> FeedScope:
        role = auth.role
        if role in ("salesrep", "admin"):
            try:
                return resolve_feed_scope(
                    role=role,
                    home_org_id=auth.profile.organization_id,
                    active_org_id=None,
                    child_dealership_ids=(),
                    cross_visibility=False,
                )
            except ValueError as exc:
                raise DealFeedError(400, "You are not on a dealership floor yet.") from exc
        if role != "owner":
            raise DealFeedError(403, "The floor is for the dealership.")
        if not auth.home_org_id:
            raise DealFeedError(400, "You are not on a dealership floor yet.")
        children = tuple(unit.id for unit in list_child_dealerships(self.db, auth.home_org_id))
        return resolve_feed_scope(
            role="owner",
            home_org_id=auth.home_org_id,
            active_org_id=auth.org_id if auth.org_id in children else None,
            child_dealership_ids=children,
            cross_visibility=self.repo.cross_flag(auth.home_org_id),
        )

    def create_drop(self, auth: AuthContext, body: CreateDropBody) -> DropOut:
        # Publishing a Drop awards nothing. A weekly streak is separate and needs 3 days.
        assert PUBLISHING_CRED == 0
        scope = self.scope_for(auth)
        dealership_id = self._require_write(scope)
        if not body.raw_text.strip():
            raise DealFeedError(400, "Write the Drop first.")
        if body.linked_deal_id and self.repo.lead_in_dealership(dealership_id, body.linked_deal_id) is None:
            raise DealFeedError(400, "That deal is not on this floor.")
        sanitized = scrub_text(
            body.raw_text.strip(),
            company_names=self.repo.company_names(dealership_id),
            deal_amount=None,
        )
        media = self.media.prepare_attachments(dealership_id, body.media)
        tagged = self._tagged_on_floor(body.tagged_user_ids, dealership_id)
        post = self.repo.insert_post(
            author_id=auth.user_id,
            dealership_id=dealership_id,
            drop_type=body.drop_type,
            raw_text=body.raw_text.strip(),
            sanitized_text=sanitized,
            media=media,
            win_tag=body.win_tag,
            reply_audience=body.reply_audience,
            linked_deal_id=body.linked_deal_id,
            safety_status="pending",
            reply_count=0,
            reaction_counts=dict(_EMPTY_COUNTS),
        )
        self.repo.add_tags(post_id=post.id, comment_id=None, user_ids=tagged)
        self._maybe_streak(auth.user_id, dealership_id)
        self.repo.commit()
        return self._present_drop(post, auth)

    def list_drops(
        self,
        auth: AuthContext,
        *,
        cursor: str | None,
        limit: int,
        author_id: UUID | None,
        view: str,
    ) -> FeedPageOut:
        scope = self.scope_for(auth)
        cursor_time, cursor_id = self._cursor(cursor)
        reacted_by = None
        reaction_types = None
        author_ids = None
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
            author_id = None
            author_ids = self.repo.followee_ids(auth.user_id)
        rows = self.repo.list_posts(
            dealership_ids=scope.readable_ids,
            viewer_id=auth.user_id,
            author_id=author_id,
            author_ids=author_ids,
            reacted_by=reacted_by,
            reaction_types=reaction_types,
            cursor_time=cursor_time,
            cursor_id=cursor_id,
            limit=limit,
        )
        drops = self._present_many(rows, auth, scope.write_id)
        next_cursor = encode_cursor(rows[-1].created_at, rows[-1].id) if len(rows) == limit else None
        return FeedPageOut(
            drops=drops,
            next_cursor=next_cursor,
            can_write=scope.write_id is not None,
            writing_on=self._writing_label(scope.write_id),
            cross_dealership=scope.cross_dealership,
            needs_rooftop=needs_rooftop(auth.role, scope),
        )

    def get_thread(self, auth: AuthContext, post_id: UUID) -> ThreadOut:
        scope = self.scope_for(auth)
        post = self._visible_post(scope, post_id, auth.user_id)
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
            can_write=scope.write_id is not None and post.dealership_id == scope.write_id,
        )

    def list_replies(self, auth: AuthContext, post_id: UUID, cursor: str | None, limit: int) -> ReplyPageOut:
        scope = self.scope_for(auth)
        post = self._visible_post(scope, post_id, auth.user_id)
        cursor_time, cursor_id = self._cursor(cursor)
        rows = self.repo.list_comments(
            post_id=post.id,
            viewer_id=auth.user_id,
            cursor_time=cursor_time,
            cursor_id=cursor_id,
            limit=limit,
        )
        next_cursor = encode_cursor(rows[-1].created_at, rows[-1].id) if len(rows) == limit else None
        return ReplyPageOut(replies=self._present_replies(rows, auth), next_cursor=next_cursor)

    def add_reply(self, auth: AuthContext, post_id: UUID, body: CreateReplyBody) -> ReplyOut:
        # A Reply does not write Cred for the Drop or for the person who received it.
        assert REPLY_CRED == 0
        scope = self.scope_for(auth)
        post = self._visible_post(scope, post_id, auth.user_id)
        if scope.write_id is None or post.dealership_id != scope.write_id:
            raise DealFeedError(403, "Replies stay on your own floor.")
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
            if parent is None or parent.post_id != post.id or parent.parent_comment_id is not None:
                raise DealFeedError(400, "You can reply one level into a Thread.")
        sanitized = scrub_text(
            body.raw_text.strip(),
            company_names=self.repo.company_names(post.dealership_id),
            deal_amount=None,
        )
        tagged = self._tagged_on_floor(body.tagged_user_ids, post.dealership_id)
        comment = self.repo.insert_comment(
            post_id=post.id,
            parent_comment_id=parent.id if parent else None,
            author_id=auth.user_id,
            dealership_id=post.dealership_id,
            raw_text=body.raw_text.strip(),
            sanitized_text=sanitized,
            safety_status="pending",
        )
        post.reply_count = int(post.reply_count or 0) + 1
        self.repo.add_tags(post_id=None, comment_id=comment.id, user_ids=tagged)
        self._maybe_streak(auth.user_id, post.dealership_id)
        self.repo.commit()
        names = self.repo.profiles_by_ids([comment.author_id])
        xp = self.repo.xp_by_user_ids([comment.author_id])
        return self._reply_out(comment, names, auth, xp)

    def add_reaction(self, auth: AuthContext, post_id: UUID, reaction_type: str) -> DropOut:
        scope = self.scope_for(auth)
        post = self._visible_post(scope, post_id, auth.user_id)
        if scope.write_id is None or post.dealership_id != scope.write_id:
            raise DealFeedError(403, "Marks stay on your own floor.")
        if post.safety_status != "approved":
            raise DealFeedError(400, "Marks open once the Drop is on the floor.")
        if self_mark_blocked(reaction_type, auth.user_id, post.author_id):
            raise DealFeedError(400, "You cannot mark your own Drop.")
        if self.repo.find_reaction(post.id, auth.user_id, reaction_type):
            raise DealFeedError(409, "You already marked that.")
        self.repo.insert_reaction(post_id=post.id, comment_id=None, user_id=auth.user_id, reaction_type=reaction_type)
        if reaction_counts_publicly(reaction_type):
            self.repo.adjust_reaction_count(post, reaction_type, 1)
        if reaction_type in ("fire", "clutch", "learned"):
            self._maybe_milestones(post)
        self._maybe_streak(auth.user_id, post.dealership_id)
        self.repo.commit()
        return self._present_drop(post, auth)

    def remove_reaction(self, auth: AuthContext, post_id: UUID, reaction_type: str) -> DropOut:
        scope = self.scope_for(auth)
        post = self._visible_post(scope, post_id, auth.user_id)
        if scope.write_id is None or post.dealership_id != scope.write_id:
            raise DealFeedError(403, "Marks stay on your own floor.")
        row = self.repo.find_reaction(post.id, auth.user_id, reaction_type)
        if row is None:
            raise DealFeedError(404, "That mark is already gone.")
        self.repo.delete_reaction(row)
        if reaction_counts_publicly(reaction_type):
            self.repo.adjust_reaction_count(post, reaction_type, -1)
        self.repo.commit()
        return self._present_drop(post, auth)

    def delete_drop(self, auth: AuthContext, post_id: UUID) -> None:
        scope = self.scope_for(auth)
        post = self.repo.get_post(post_id)
        if post is None or post.dealership_id not in scope.readable_ids:
            raise DealFeedError(404, "That Drop is not on this floor.")
        if post.safety_status != "approved" and post.author_id != auth.user_id and auth.role not in ("admin", "owner"):
            raise DealFeedError(404, "That Drop is not on this floor.")
        if not can_remove_floor_item(auth.role, auth.user_id, post.author_id):
            raise DealFeedError(403, "You can only take down your own Drop.")
        self.repo.delete_post(post)
        self.repo.commit()

    def delete_reply(self, auth: AuthContext, post_id: UUID, comment_id: UUID) -> None:
        scope = self.scope_for(auth)
        post = self.repo.get_post(post_id)
        if post is None or post.dealership_id not in scope.readable_ids:
            raise DealFeedError(404, "That Drop is not on this floor.")
        comment = self.repo.get_comment(comment_id)
        if comment is None or comment.post_id != post.id:
            raise DealFeedError(404, "That Reply is not on this Thread.")
        if comment.safety_status != "approved" and comment.author_id != auth.user_id and auth.role not in ("admin", "owner"):
            raise DealFeedError(404, "That Reply is not on this Thread.")
        if not can_remove_floor_item(auth.role, auth.user_id, comment.author_id):
            raise DealFeedError(403, "You can only take down your own Reply.")
        removed = self.repo.delete_comment(comment)
        post.reply_count = max(0, int(post.reply_count or 0) - removed)
        self.repo.commit()

    def track(self, auth: AuthContext, target_id: UUID) -> None:
        scope = self.scope_for(auth)
        target = self.repo.profile(target_id)
        reason = track_block_reason(
            role=auth.role,
            actor_org=auth.profile.organization_id,
            target_org=target.organization_id if target else None,
            write_id=scope.write_id,
            actor_id=auth.user_id,
            target_id=target_id,
        )
        if reason:
            raise DealFeedError(403 if scope.write_id is None else 400, reason)
        assert scope.write_id is not None
        self.repo.insert_follow(auth.user_id, target_id, scope.write_id)
        self.repo.commit()

    def untrack(self, auth: AuthContext, target_id: UUID) -> None:
        self.scope_for(auth)
        self.repo.delete_follow(auth.user_id, target_id)
        self.repo.commit()

    def cred_for(self, auth: AuthContext, user_id: UUID) -> CredOut:
        scope = self.scope_for(auth)
        person = self.repo.profile(user_id)
        if person is None or person.organization_id not in scope.readable_ids:
            raise DealFeedError(404, "That person is not on this floor.")
        entries = self.repo.ledger_entries(user_id)
        can_track = (
            scope.write_id is not None
            and user_id != auth.user_id
            and person.organization_id == scope.write_id
        )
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
            tracking=self.repo.follow_exists(auth.user_id, user_id),
            can_track=can_track,
            can_give_cred=self._can_give(auth, scope, person.organization_id, user_id),
        )

    def cred_rules(self, auth: AuthContext) -> CredRulesOut:
        scope = self.scope_for(auth)
        dealership_id = scope.write_id or (scope.readable_ids[0] if scope.readable_ids else None)
        overrides = self.repo.rule_overrides(dealership_id) if dealership_id else {}
        return CredRulesOut(points_by_reason=points_by_reason(overrides), reason_labels=dict(REASON_LABELS))

    def give_recognition(self, auth: AuthContext, body: RecognitionBody) -> RecognitionOut:
        if auth.role not in ("admin", "owner"):
            raise DealFeedError(403, "Cred comes from a manager or the owner.")
        scope = self.scope_for(auth)
        recipient = self.repo.profile(body.given_to)
        if recipient is None or recipient.organization_id not in scope.readable_ids:
            raise DealFeedError(404, "That person is not on this floor.")
        if recipient.id == auth.user_id:
            raise DealFeedError(400, "Cred goes to someone else on the floor.")
        stored_key = f"{auth.user_id}:{body.client_key}" if body.client_key else None
        if stored_key:
            existing = self.repo.recognition_by_client_key(stored_key)
            if existing is not None:
                return self._recognition_out(existing, set())
        if body.linked_deal_id and self.repo.lead_in_dealership(recipient.organization_id, body.linked_deal_id) is None:
            raise DealFeedError(400, "That deal is not on this floor.")
        note = self._clean_note(body.note, recipient.organization_id)
        overrides = self.repo.rule_overrides(recipient.organization_id)
        points = recognition_points(body.reason_tag, overrides)
        row = self.repo.insert_recognition(
            dealership_id=recipient.organization_id,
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
            dealership_id=recipient.organization_id,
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
            list({row.given_by for row in rows} | {row.given_to for row in rows} | {UUID(item["given_by"]) for item in flags})
        )
        return RecognitionAuditOut(
            rows=[self._recognition_out(row, flagged_givers, names) for row in rows],
            flags=[
                FavoritismOut(
                    given_by=UUID(item["given_by"]),
                    given_by_name=display_name(names.get(UUID(item["given_by"])).full_name if names.get(UUID(item["given_by"])) else None),
                    recipient_names=[
                        display_name(names.get(UUID(receiver)).full_name if names.get(UUID(receiver)) else None)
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
                TeammateOut(id=person.id, name=display_name(person.full_name))
                for person in people
                if person.id != auth.user_id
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
            industry_notes=[BriefNote(title=title, detail=detail) for title, detail in industry_floor_notes(industry)],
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
            teammates=[TeammateOut(id=person.id, name=display_name(person.full_name)) for person in people]
        )

    def issue_upload(self, auth: AuthContext, kind: str, content_type: str) -> UploadUrlOut:
        scope = self.scope_for(auth)
        dealership_id = self._require_write(scope)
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

    def moderate(self, auth: AuthContext, target_type: str, target_id: UUID, body: ModerateBody) -> None:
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
        scope = self.scope_for(auth)
        enabled = False
        if auth.role == "owner" and auth.home_org_id:
            enabled = self.repo.cross_flag(auth.home_org_id)
        elif scope.cross_dealership:
            enabled = True
        return VisibilityOut(cross_dealership_visibility=enabled, can_configure=auth.role == "owner")

    def set_visibility(self, auth: AuthContext, enabled: bool) -> VisibilityOut:
        if auth.role != "owner" or not auth.home_org_id:
            raise DealFeedError(403, "Only the owner sets cross-floor visibility.")
        self.repo.set_cross_flag(auth.home_org_id, enabled)
        self.repo.commit()
        return VisibilityOut(cross_dealership_visibility=enabled is True, can_configure=True)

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
        if status == "approved" and not media_is_approved(post.media):
            status = "flagged"
        now = datetime.now(timezone.utc)
        post.safety_status = status
        post.updated_at = now
        if status == "flagged":
            post.flagged_at = now
            self._notify_flagged(post.dealership_id, post.author_id)
        elif status == "rejected":
            author = self.repo.profile(post.author_id)
            self.notifier.deliver(author, "drop.rejected", actor_name="A teammate", action_url=f"/flock/{post.id}")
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
        if not media_is_approved(post.media):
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
        for tag in self.repo.tags_for_post(post.id):
            if tag.tagged_user_id == post.author_id:
                continue
            person = self.repo.profile(tag.tagged_user_id)
            self.notifier.deliver(person, "drop.tagged", actor_name=actor, action_url=f"/flock/{post.id}")

    def _notify_reply(self, comment: FeedComment) -> None:
        if comment.safety_status != "approved":
            return
        post = self.repo.get_post(comment.post_id)
        if post is None:
            return
        author = self.repo.profile(comment.author_id)
        actor = floor_first_name(author.full_name if author else None)
        if comment.author_id != post.author_id:
            self.notifier.deliver(
                self.repo.profile(post.author_id),
                "reply.on_your_drop",
                actor_name=actor,
                action_url=f"/flock/{post.id}",
            )
        for tag in self.repo.tags_for_comment(comment.id):
            if tag.tagged_user_id == comment.author_id:
                continue
            self.notifier.deliver(
                self.repo.profile(tag.tagged_user_id),
                "drop.tagged",
                actor_name=actor,
                action_url=f"/flock/{post.id}",
            )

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
        for kind, points in pending_milestones(post.reaction_counts or {}, already, overrides):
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
        sanitized = scrub_text(note.strip(), company_names=self.repo.company_names(dealership_id), deal_amount=None)
        verdict = classify_text(sanitized, "recognition_share", _POLICY)
        if verdict.get("recommended_status") != "approved":
            raise DealFeedError(400, "Rewrite the note without client details.")
        return sanitized

    def _tagged_on_floor(self, user_ids: list[UUID], dealership_id: UUID) -> list[UUID]:
        if not user_ids:
            return []
        found = self.repo.profiles_on_floor(list(dict.fromkeys(user_ids)), dealership_id)
        if len(found) != len(set(user_ids)):
            raise DealFeedError(400, "You can only tag people on this floor.")
        return [person.id for person in found]

    def _require_write(self, scope: FeedScope) -> UUID:
        if scope.write_id is None:
            raise DealFeedError(403, "Drops stay on your own floor.")
        return scope.write_id

    def _require_staff(self, auth: AuthContext) -> None:
        if auth.role not in ("admin", "owner"):
            raise DealFeedError(403, "That desk is for managers.")

    def _visible_post(self, scope: FeedScope, post_id: UUID, viewer_id: UUID) -> FeedPost:
        post = self.repo.get_post(post_id)
        if post is None or post.dealership_id not in scope.readable_ids:
            raise DealFeedError(404, "That Drop is not on this floor.")
        if post.safety_status != "approved" and post.author_id != viewer_id:
            raise DealFeedError(404, "That Drop is not on this floor.")
        return post

    def _cursor(self, cursor: str | None):
        try:
            return decode_cursor(cursor)
        except ValueError as exc:
            raise DealFeedError(400, "That page cursor is not valid.") from exc

    def _can_give(self, auth: AuthContext, scope: FeedScope, dealership_id: UUID | None, user_id: UUID) -> bool:
        if auth.role not in ("admin", "owner"):
            return False
        if user_id == auth.user_id or dealership_id is None:
            return False
        return dealership_id in scope.readable_ids

    def _apply_decision(self, row, decision: str, reason: str, moderator_id: UUID, now: datetime) -> None:
        if decision == "approve" and isinstance(row, FeedPost) and not media_is_approved(row.media):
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

    def _writing_label(self, write_id: UUID | None) -> str | None:
        if write_id is None:
            return None
        org = self.repo.orgs_by_ids([write_id]).get(write_id)
        if org is None or not org.name:
            return None
        return org.name

    def _present_many(self, rows: list[FeedPost], auth: AuthContext, write_id: UUID | None) -> list[DropOut]:
        if not rows:
            return []
        profiles = self.repo.profiles_by_ids([row.author_id for row in rows])
        orgs = self.repo.orgs_by_ids(list({row.dealership_id for row in rows}))
        mine = self.repo.my_post_reactions(auth.user_id, [row.id for row in rows])
        xp = self.repo.xp_by_user_ids([row.author_id for row in rows])
        return [self._drop_out(row, profiles, orgs, mine.get(row.id, []), auth, write_id, xp) for row in rows]

    def _present_drop(self, post: FeedPost, auth: AuthContext) -> DropOut:
        return self._present_many([post], auth, self.scope_for(auth).write_id)[0]

    def _drop_out(
        self,
        post: FeedPost,
        profiles,
        orgs,
        my_reactions: list[str],
        auth: AuthContext,
        write_id: UUID | None,
        xp: dict | None = None,
    ) -> DropOut:
        author = profiles.get(post.author_id)
        org = orgs.get(post.dealership_id)
        counts = dict(_EMPTY_COUNTS)
        counts.update(post.reaction_counts or {})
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
            media=[MediaOut(**item) for item in (post.media or []) if isinstance(item, dict)],
            win_tag=post.win_tag,
            win_tag_label=REASON_LABELS.get(post.win_tag, ""),
            reply_audience=post.reply_audience or "floor",
            safety_status=post.safety_status,
            reply_count=int(post.reply_count or 0),
            reaction_counts=ReactionCountsOut(
                fire=int(counts.get("fire") or 0),
                clutch=int(counts.get("clutch") or 0),
                learned=int(counts.get("learned") or 0),
                like=int(counts.get("like") or 0),
            ),
            my_reactions=sort_reaction_types(list(my_reactions)),
            can_delete=can_remove_floor_item(auth.role, auth.user_id, post.author_id),
            can_engage=write_id is not None and post.dealership_id == write_id,
            created_at=post.created_at,
        )

    def _present_replies(self, rows: list[FeedComment], auth: AuthContext) -> list[ReplyOut]:
        profiles = self.repo.profiles_by_ids([row.author_id for row in rows])
        xp = self.repo.xp_by_user_ids([row.author_id for row in rows])
        return [self._reply_out(row, profiles, auth, xp) for row in rows]

    def _author_profile(self, author, experience: int) -> tuple[str, int]:
        title = job_title_from_onboarding(author.onboarding_data if author else None)
        role = author.role if author else None
        return floor_role_label(role, title), max(0, int(experience or 0))

    def _reply_out(self, comment: FeedComment, profiles, auth: AuthContext, xp: dict | None = None) -> ReplyOut:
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
            can_delete=can_remove_floor_item(auth.role, auth.user_id, comment.author_id),
            created_at=comment.created_at,
        )

    def _recognition_out(self, row: Recognition, flagged_givers: set[str], profiles=None) -> RecognitionOut:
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
