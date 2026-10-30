"""Deal Feed rules: scope, Cred, scrub, milestones, and notification priority.

Cred math is deterministic. Nothing in this module calls a model.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Iterable, Optional
from uuid import UUID

REDACTED = "[redacted]"

EMAIL_RE = re.compile(r"\b[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}\b", re.IGNORECASE)
PHONE_RE = re.compile(
    r"(?<!\d)(?:\+?1[\s.\-]?)?(?:\(\d{3}\)|\d{3})[\s.\-]?\d{3}[\s.\-]?\d{4}(?!\d)"
)

DEFAULT_CRED_POINTS: dict[str, int] = {
    "manager_recognition_small": 10,
    "manager_recognition_medium": 25,
    "manager_recognition_large": 50,
    "post_reached_5_fire": 5,
    "post_reached_5_clutch": 8,
    "post_reached_5_learned": 10,
    "weekly_streak_bonus": 5,
}

REASON_TO_ACTION: dict[str, str] = {
    "peer_nominated": "manager_recognition_small",
    "mentorship": "manager_recognition_small",
    "tough_save": "manager_recognition_medium",
    "closed_deal": "manager_recognition_large",
    "big_save": "manager_recognition_large",
    "milestone": "manager_recognition_large",
}

REASON_LABELS: dict[str, str] = {
    "closed_deal": "Closed Deal",
    "tough_save": "Tough Save",
    "big_save": "Big Save",
    "milestone": "Milestone",
    "peer_nominated": "Peer nod",
    "mentorship": "Showed someone the ropes",
}

REACTION_LABELS: dict[str, str] = {
    "fire": "Fire",
    "clutch": "Clutch",
    "learned": "Learned",
}

MILESTONE_COUNT = 5
MILESTONE_ACTIONS: dict[str, str] = {
    "fire": "post_reached_5_fire",
    "clutch": "post_reached_5_clutch",
    "learned": "post_reached_5_learned",
}

PUBLISHING_CRED = 0
REPLY_CRED = 0
STREAK_DAYS = 3
FAVORITISM_MIN_COUNT = 5
FAVORITISM_SHARE = 0.60
RECOGNITION_AUDIT_DAYS = 30
MAX_VIDEO_SECONDS = 90
MAX_MEDIA = 10
MAX_TEXT_CHARS = 10000
MAX_CAPTION_CHARS = 500
MAX_REPLY_CHARS = 2000
MAX_SHARE_QUOTE_CHARS = 500
LIKEABLE_TYPES = ("post", "comment")
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_VIDEO_BYTES = 25 * 1024 * 1024
DAILY_PUSH_CAP = 3

REVENUE_CRITICAL_EVENTS = frozenset({"pre_call_prep", "deal_risk"})
DEAL_FEED_EVENTS = frozenset(
    {
        "drop.published",
        "drop.tagged",
        "reply.on_your_drop",
        "recognition.received",
        "drop.flagged_needs_review",
        "drop.rejected",
    }
)

_HARASSMENT = ("you suck", "worthless", "kill yourself", "hate you")
_TARGETING = ("worst rep on", "can't sell anything", "useless rep")
_REACTION_ORDER = {"fire": 0, "clutch": 1, "learned": 2, "like": 3, "save": 4}
PUBLIC_MARKS = frozenset({"fire", "clutch", "learned", "like"})


@dataclass(frozen=True)
class FeedScope:
    """readable_ids is the only set a query may use, and the only set a Drop may be written to.

    write_id is the implicit dealer when there is exactly one; None means the caller must pick
    (several dealers) or cannot write at all (none).
    """

    readable_ids: tuple[UUID, ...]
    write_id: Optional[UUID]
    cross_dealership: bool


@dataclass(frozen=True)
class DeliveryPlan:
    channels: tuple[str, ...]
    batch: str
    deferred: bool

    @property
    def channel(self) -> str:
        return self.channels[0]


_EVENT_PLANS: dict[str, DeliveryPlan] = {
    "drop.published": DeliveryPlan(("in_app",), "daily", False),
    "drop.tagged": DeliveryPlan(("push", "in_app"), "immediate", False),
    "reply.on_your_drop": DeliveryPlan(("in_app",), "hourly", False),
    "recognition.received": DeliveryPlan(("push", "in_app"), "immediate", False),
    "drop.flagged_needs_review": DeliveryPlan(("in_app", "email"), "immediate", False),
    "drop.rejected": DeliveryPlan(("in_app",), "immediate", False),
    # Not a Deal Feed event; reuses the same admin-review delivery as drop.flagged_needs_review.
    "company_info.field_flagged": DeliveryPlan(("in_app", "email"), "immediate", False),
}


def resolve_feed_scope(tenant_ids: Iterable[UUID]) -> FeedScope:
    """The scope is exactly the dealers in user_tenant_roles. No rows means no floor, never every floor.

    Role does not widen it: staff, manager, and owner all go through the same set, so there is
    no "see everything" branch for a new dealer to fall into.
    """
    ids = tuple(sorted(set(tenant_ids), key=str))
    if not ids:
        return FeedScope((), None, False)
    if len(ids) == 1:
        return FeedScope(ids, ids[0], False)
    return FeedScope(ids, None, True)


class WriteTargetError(Exception):
    """reason is one of: unassigned, foreign, choose."""

    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


def resolve_write_target(scope: FeedScope, requested: Optional[UUID]) -> UUID:
    """The dealer a Drop or upload lands on. A client id is only accepted if the session already has it."""
    if not scope.readable_ids:
        raise WriteTargetError("unassigned")
    if requested is None:
        if scope.write_id is None:
            raise WriteTargetError("choose")
        return scope.write_id
    if requested not in scope.readable_ids:
        raise WriteTargetError("foreign")
    return requested


def audit_dealership_ids(readable: tuple[UUID, ...], requested: Optional[UUID]) -> tuple[UUID, ...]:
    """A client id may only narrow an audit the session can already see."""
    if requested is None:
        return readable
    if requested not in readable:
        raise PermissionError("foreign dealership")
    return (requested,)


def upload_target_allowed(scope: FeedScope, dealership_id: UUID) -> bool:
    return dealership_id in scope.readable_ids


def media_read_allowed(scope: FeedScope, dealership_id: UUID) -> bool:
    return dealership_id in scope.readable_ids


def needs_assignment(scope: FeedScope) -> bool:
    return not scope.readable_ids


def shared_dealers(scope: FeedScope, other_tenant_ids: Iterable[UUID]) -> tuple[UUID, ...]:
    """Dealers both the caller and another person sit on, in scope order."""
    others = set(other_tenant_ids)
    return tuple(tenant for tenant in scope.readable_ids if tenant in others)


FOLLOW_ENTITY_TYPES = ("user", "company", "domain")
MAX_FOLLOW_ENTITY_CHARS = 200
_ROLE_RANK = {"staff": 0, "manager": 1, "owner": 2}


def highest_tenant_role(roles: Iterable[str]) -> str:
    """Highest role held on any dealer. No rows, or only unknown values, counts as staff."""
    best = "staff"
    for role in roles:
        if _ROLE_RANK.get(role, -1) > _ROLE_RANK[best]:
            best = role
    return best


def normalize_follow_entity_id(entity_type: str, raw: str) -> str:
    """Canonical id so the same person, company, or domain is one row. Raises ValueError."""
    if entity_type not in FOLLOW_ENTITY_TYPES:
        raise ValueError("entity_type")
    if entity_type == "user":
        return str(UUID(str(raw).strip()))
    text = " ".join(str(raw or "").split()).lower()
    if not text or len(text) > MAX_FOLLOW_ENTITY_CHARS:
        raise ValueError("entity_id")
    return text


TAG_ENTITY_TYPES = ("company", "domain")
MAX_ENTITY_TAGS = 3
TREND_DEFAULT_HOURS = 48
TREND_MAX_HOURS = 24 * 7
TREND_LIMIT = 10
MAX_SEARCH_QUERY_CHARS = 200


class EntityTagError(ValueError):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


def _words(text: str) -> str:
    return " " + " ".join(re.findall(r"[a-z0-9]+", text.lower())) + " "


def clean_entity_tags(
    raw: Iterable[tuple[str, str]], client_names: Iterable[str]
) -> list[tuple[str, str]]:
    """Normalized like Track so a tag and a Track on the same name always match.

    A tag that is, or contains, one of the dealer's CRM client names is rejected: Drops are
    scrubbed of client names and a tag must not put one back.
    """
    clients = [_words(name) for name in client_names if name and name.strip()]
    clients = [name for name in clients if name.strip()]
    found: list[tuple[str, str]] = []
    for entity_type, entity_id in raw:
        if entity_type not in TAG_ENTITY_TYPES:
            raise EntityTagError("type")
        try:
            clean = normalize_follow_entity_id(entity_type, entity_id)
        except ValueError as exc:
            raise EntityTagError("blank") from exc
        tag_words = _words(clean)
        if any(client in tag_words for client in clients):
            raise EntityTagError("client")
        if (entity_type, clean) not in found:
            found.append((entity_type, clean))
    if len(found) > MAX_ENTITY_TAGS:
        raise EntityTagError("too_many")
    return found


def clamp_trend_hours(hours: Optional[int]) -> int:
    if hours is None:
        return TREND_DEFAULT_HOURS
    return max(1, min(TREND_MAX_HOURS, int(hours)))


def search_needle(raw: Optional[str]) -> str:
    """Whitespace collapsed and capped. plainto_tsquery treats the rest as plain words."""
    return " ".join((raw or "").split())[:MAX_SEARCH_QUERY_CHARS]


def dealer_groups(parent_by_dealer: dict[UUID, Optional[UUID]]) -> set[UUID]:
    """The owner group each dealer sits in. A standalone dealer is its own group."""
    return {parent or dealer for dealer, parent in parent_by_dealer.items()}


def follow_block_reason(
    *,
    actor_id: UUID,
    target_id: UUID,
    highest_role: str,
    actor_tenant_ids: Iterable[UUID],
    target_tenant_ids: Iterable[UUID],
    actor_group_ids: Iterable[UUID],
    target_group_ids: Iterable[UUID],
) -> Optional[tuple[int, str]]:
    """Who may Track a person. Tracking never changes which Drops anyone can read.

    Staff need a shared dealer. A manager or owner on any dealer may Track anyone inside
    the same owner group, even on a dealer they are not assigned to, but never across groups.
    """
    if actor_id == target_id:
        return 400, "You cannot Track yourself."
    if highest_role in ("manager", "owner"):
        if set(actor_group_ids) & set(target_group_ids):
            return None
        return 403, "You can only Track people inside your dealer group."
    if set(actor_tenant_ids) & set(target_tenant_ids):
        return None
    return 403, "You can only Track colleagues who share a dealer with you."


def rank_suggestions(
    candidate_ids: Iterable[UUID],
    *,
    viewer_id: UUID,
    followed_ids: Iterable[UUID],
    recent_drops: dict[UUID, int],
    limit: int,
) -> list[UUID]:
    """Who to follow: teammates the viewer does not Track yet, busiest posters first.

    Ties keep the candidate order, so the caller's name order holds for quiet floors.
    """
    skip = set(followed_ids) | {viewer_id}
    seen: set[UUID] = set()
    ordered: list[UUID] = []
    for person_id in candidate_ids:
        if person_id in skip or person_id in seen:
            continue
        seen.add(person_id)
        ordered.append(person_id)
    ordered.sort(key=lambda person_id: -recent_drops.get(person_id, 0))
    return ordered[: max(limit, 0)]


def cred_sum(deltas: list[int]) -> int:
    """Displayed Cred is the sum of ledger deltas. There is no running total to update."""
    return sum(deltas)


def points_for_action(action: str, overrides: dict[str, int]) -> int:
    if action in overrides:
        return int(overrides[action])
    if action not in DEFAULT_CRED_POINTS:
        raise KeyError(action)
    return DEFAULT_CRED_POINTS[action]


def points_by_reason(overrides: dict[str, int]) -> dict[str, int]:
    return {
        reason: points_for_action(action, overrides) for reason, action in REASON_TO_ACTION.items()
    }


def recognition_points(reason_tag: str, overrides: dict[str, int]) -> int:
    action = REASON_TO_ACTION[reason_tag]
    return points_for_action(action, overrides)


def recognition_key(recognition_id: UUID) -> str:
    return f"recognition:{recognition_id}"


def milestone_key(post_id: UUID, reaction_type: str) -> str:
    return f"milestone:{post_id}:{reaction_type}"


def streak_key(user_id: UUID, today: date) -> str:
    return f"streak:{user_id}:{iso_week_key(today)}"


def iso_week_key(day: date) -> str:
    year, week, _ = day.isocalendar()
    return f"{year}-W{week:02d}"


def pending_milestones(
    counts: dict,
    already: set[str],
    overrides: dict[str, int],
) -> list[tuple[str, int]]:
    """Each reaction type awards once, when the count first reaches the threshold."""
    awards: list[tuple[str, int]] = []
    for kind, action in MILESTONE_ACTIONS.items():
        if kind in already:
            continue
        if int(counts.get(kind) or 0) >= MILESTONE_COUNT:
            awards.append((kind, points_for_action(action, overrides)))
    return awards


def is_self_reaction(actor_id: UUID, author_id: UUID) -> bool:
    return actor_id == author_id


def self_mark_blocked(kind: str, actor_id: UUID, author_id: UUID) -> bool:
    """Save and Like can sit on your own Drop. Fire, Clutch, and Learned cannot."""
    if kind in ("save", "like"):
        return False
    return actor_id == author_id


def reply_visible_to(
    *, safety_status: str, author_id: UUID, viewer_id: UUID, is_deleted: bool
) -> bool:
    """A live Reply is readable once approved, or by its own author while it waits."""
    if is_deleted:
        return False
    return safety_status == "approved" or author_id == viewer_id


def clean_share_quote(raw: Optional[str]) -> Optional[str]:
    """Blank means a plain Share. Raises ValueError past the cap."""
    if raw is None:
        return None
    text = raw.strip()
    if not text:
        return None
    if len(text) > MAX_SHARE_QUOTE_CHARS:
        raise ValueError("quote too long")
    return text


def reaction_counts_publicly(kind: str) -> bool:
    return kind in PUBLIC_MARKS


def format_drop_text(raw: str) -> str:
    """Short lines and at most one emoji. Used when the model is unavailable."""
    text = re.sub(r"\s+", " ", (raw or "").strip())
    if not text:
        return ""
    parts = re.split(r"(?<=[.!?])\s+", text)
    lines = [part.strip() for part in parts if part.strip()]
    if len(lines) == 1 and len(text) > 120 and "," in text:
        lines = [part.strip() for part in text.split(",") if part.strip()]
    body = "\n".join(lines)[:2000]
    lower = body.lower()
    for word, emoji in (
        ("deal", "🤝"),
        ("save", "🛟"),
        ("win", "🔥"),
        ("objection", "💬"),
        ("trade", "🚗"),
    ):
        if word in lower and emoji not in body:
            return f"{body} {emoji}"
    return body


def industry_floor_notes(industry: Optional[str]) -> list[tuple[str, str]]:
    """Desk context for the dealer's industry. No invented headlines."""
    label = (industry or "").strip()
    key = label.lower()
    if any(word in key for word in ("auto", "dealer", "vehicle", "car")):
        return [
            (
                "The desk",
                "Trade, payment, and the turn to finance are the conversations on this floor.",
            ),
            ("The lot", "What is moving, and what has been sitting, belongs in the talk."),
            ("The handoff", "How the deal left the desk is what the next person needs."),
        ]
    if not label:
        return []
    return [(label, f"Keep the floor on {label}. Share what happened on the desk.")]


def company_floor_notes(
    *,
    description: Optional[str],
    value_props: object,
    competitors: object,
) -> list[tuple[str, str]]:
    notes: list[tuple[str, str]] = []
    about = (description or "").strip()
    if about:
        notes.append(("The store", about[:280]))
    for line in _text_bits(value_props, 3):
        notes.append(("What we stand on", line))
    for line in _text_bits(competitors, 3):
        notes.append(("Across the street", line))
    return notes[:6]


def _text_bits(value: object, limit: int) -> list[str]:
    if not isinstance(value, list):
        return []
    found: list[str] = []
    for item in value:
        text = ""
        if isinstance(item, str):
            text = item.strip()
        elif isinstance(item, dict):
            raw = item.get("name") or item.get("text") or item.get("positioning") or ""
            text = str(raw).strip()
        if text:
            found.append(text[:180])
        if len(found) >= limit:
            break
    return found


def streak_ready(active_dates: set[date], today: date) -> bool:
    """Three distinct days this ISO week, Monday through today. One Drop is not enough."""
    start = today - timedelta(days=today.weekday())
    days = {day for day in active_dates if start <= day <= today}
    return len(days) >= STREAK_DAYS


def favoritism_flags(entries: list[tuple[str, str]]) -> list[dict]:
    """Flag when more than 60% of a manager's Cred in the window went to the same 1-2 people.

    Fewer than 5 recognitions is not enough to call. The flag is visible, not a block.
    """
    grouped: dict[str, list[str]] = {}
    for giver, receiver in entries:
        grouped.setdefault(giver, []).append(receiver)
    flags: list[dict] = []
    for giver, receivers in grouped.items():
        total = len(receivers)
        if total < FAVORITISM_MIN_COUNT:
            continue
        counts: dict[str, int] = {}
        for receiver in receivers:
            counts[receiver] = counts.get(receiver, 0) + 1
        top = sorted(counts.items(), key=lambda item: (-item[1], item[0]))[:2]
        top_sum = sum(count for _, count in top)
        share = top_sum / total
        if share > FAVORITISM_SHARE:
            flags.append(
                {
                    "given_by": giver,
                    "recipients": [receiver for receiver, _ in top],
                    "share": round(share, 4),
                    "window_count": total,
                }
            )
    flags.sort(key=lambda item: (-item["share"], item["given_by"]))
    return flags


def usable_company_names(names: list[str]) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for raw in names:
        name = " ".join((raw or "").split())
        if len(name) < 3:
            continue
        key = name.casefold()
        if key in seen:
            continue
        seen.add(key)
        cleaned.append(name)
    cleaned.sort(key=lambda name: (-len(name), name.casefold()))
    return cleaned


def money_surface_forms(amount: Decimal) -> list[str]:
    """Dollar-shaped forms of a known deal amount. Bare integers are left alone."""
    quantized = amount.quantize(Decimal("0.01"))
    forms = [f"${quantized:,.2f}"]
    if quantized == quantized.to_integral():
        whole = int(quantized)
        forms.append(f"${whole:,}")
        forms.append(f"${whole}")
        if whole >= 1000:
            forms.append(f"{whole:,}")
    unique: list[str] = []
    for form in forms:
        if form not in unique:
            unique.append(form)
    unique.sort(key=len, reverse=True)
    return unique


def scrub_text(raw: str, *, company_names: list[str], deal_amount: Optional[Decimal]) -> str:
    """Stage 1. Synchronous. Emails, phones, the linked deal's exact amount, CRM account names."""
    text = EMAIL_RE.sub(REDACTED, raw)
    text = PHONE_RE.sub(REDACTED, text)
    if deal_amount is not None:
        for form in money_surface_forms(deal_amount):
            text = text.replace(form, REDACTED)
    for name in usable_company_names(company_names):
        pattern = re.compile(rf"\b{re.escape(name)}\b", re.IGNORECASE)
        text = pattern.sub(REDACTED, text)
    return text


def _verdict(
    contains_identifier: bool,
    tone: str,
    status: str,
    reason: str,
) -> dict:
    return {
        "contains_possible_client_identifier": contains_identifier,
        "tone_classification": tone,
        "recommended_status": status,
        "reason": reason,
    }


def deterministic_safety(text: str, drop_type: str) -> dict:
    """Stage 2 fallback when no classifier model is configured. Still classification only."""
    lowered = (text or "").lower()
    if EMAIL_RE.search(text or "") or PHONE_RE.search(text or ""):
        return _verdict(
            True, "inappropriate", "rejected", "Client contact details are still in the text."
        )
    for phrase in _HARASSMENT:
        if phrase in lowered:
            return _verdict(False, "inappropriate", "rejected", "The tone is off for the floor.")
    for phrase in _TARGETING:
        if phrase in lowered:
            return _verdict(
                False,
                "targeting_individual",
                "flagged",
                "This reads like it is aimed at one person.",
            )
    tone = "constructive" if drop_type in ("lesson", "win", "recognition_share") else "neutral"
    return _verdict(False, tone, "approved", "Nothing in the text needs a hold.")


def parse_classifier_json(raw: str) -> Optional[dict]:
    start = raw.find("{")
    end = raw.rfind("}")
    if start < 0 or end <= start:
        return None
    import json

    try:
        data = json.loads(raw[start : end + 1])
    except json.JSONDecodeError:
        return None
    if not isinstance(data, dict):
        return None
    status = data.get("recommended_status")
    tone = data.get("tone_classification")
    if status not in ("approved", "flagged", "rejected"):
        return None
    if tone not in ("constructive", "neutral", "targeting_individual", "inappropriate"):
        return None
    if not isinstance(data.get("contains_possible_client_identifier"), bool):
        return None
    reason = str(data.get("reason") or "").strip()[:240]
    if not reason:
        return None
    return _verdict(data["contains_possible_client_identifier"], tone, status, reason)


def finalize_verdict(data: dict) -> dict:
    """An identifier flag cannot ship as approved, even if the model says so."""
    if (
        data.get("contains_possible_client_identifier")
        and data.get("recommended_status") == "approved"
    ):
        return {**data, "recommended_status": "flagged"}
    return data


def image_signature_ok(data: bytes) -> bool:
    if data.startswith(b"\xff\xd8\xff"):
        return True
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return True
    if data.startswith((b"GIF87a", b"GIF89a")):
        return True
    if len(data) >= 12 and data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return True
    return False


def validate_media_set(items: list[dict]) -> None:
    """Up to 10 photos and videos in any mix. Each video carries its own length and caption."""
    if len(items) > MAX_MEDIA:
        raise ValueError("Ten photos or videos max on a Drop.")
    for item in items:
        if item.get("type") not in ("image", "video"):
            raise ValueError("Use a photo or a short video.")
        caption = item.get("caption")
        if caption is not None and len(caption) > MAX_CAPTION_CHARS:
            raise ValueError("Keep each caption under 500 characters.")
        if item.get("type") == "video":
            duration = item.get("duration_sec")
            if duration is None or int(duration) < 0 or int(duration) > MAX_VIDEO_SECONDS:
                raise ValueError("Keep each video under 90 seconds.")


def clean_caption(raw: Optional[str]) -> Optional[str]:
    text = (raw or "").strip()
    return text or None


def media_is_approved(media: object) -> bool:
    if not media:
        return True
    if not isinstance(media, list):
        return False
    return all(isinstance(item, dict) and item.get("approved") is True for item in media)


def sort_reaction_types(kinds: list[str]) -> list[str]:
    return sorted(kinds, key=lambda kind: (_REACTION_ORDER.get(kind, 9), kind))


def display_name(full_name: Optional[str]) -> str:
    text = (full_name or "").strip()
    return text or "Teammate"


def job_title_from_onboarding(data: object) -> Optional[str]:
    if not isinstance(data, dict):
        return None
    title = data.get("job_title")
    if isinstance(title, str) and title.strip():
        return title.strip()
    return None


def floor_role_label(role: Optional[str], job_title: Optional[str] = None) -> str:
    """Account title from settings, otherwise the SalesNest role on the profile."""
    title = (job_title or "").strip()
    if title:
        return title
    key = (role or "").strip().lower()
    return {
        "salesrep": "Sales rep",
        "admin": "Admin",
        "owner": "Owner",
        "salesnest-admin": "Admin",
    }.get(key, "Sales rep")


REPLY_AUDIENCES = ("floor", "tracked", "managers")


def reply_allowed(
    audience: Optional[str],
    *,
    is_author: bool,
    role: str,
    author_tracks_replier: bool,
) -> bool:
    """Who may reply. The author always can. Everyone else follows the choice on the Drop."""
    if is_author:
        return True
    choice = audience if audience in REPLY_AUDIENCES else "floor"
    if choice == "managers":
        return role in ("admin", "owner")
    if choice == "tracked":
        return author_tracks_replier
    return True


def can_remove_floor_item(role: str, actor_id: UUID, author_id: UUID) -> bool:
    """The author can take down their own Drop or Reply. A manager or owner can take down anyone's on a floor they can see."""
    if actor_id == author_id:
        return True
    return role in ("admin", "owner")


def people_search_needle(raw: Optional[str]) -> str:
    text = (raw or "").strip().replace("%", "").replace("_", "").replace("\\", "")
    return text[:80]


def floor_first_name(full_name: Optional[str]) -> str:
    text = (full_name or "").strip()
    if not text:
        return "A teammate"
    return text.split()[0]


def decode_cursor(cursor: Optional[str]) -> tuple[Optional[datetime], Optional[UUID]]:
    if not cursor:
        return None, None
    if "|" not in cursor:
        raise ValueError("cursor")
    raw_time, raw_id = cursor.split("|", 1)
    try:
        moment = datetime.fromisoformat(raw_time)
        row_id = UUID(raw_id)
    except (ValueError, TypeError) as exc:
        raise ValueError("cursor") from exc
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment, row_id


def encode_cursor(created_at: datetime, row_id: UUID) -> str:
    moment = created_at
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return f"{moment.isoformat()}|{row_id}"


def waiting_minutes(flagged_at: Optional[datetime], now: datetime) -> Optional[int]:
    if flagged_at is None:
        return None
    if flagged_at.tzinfo is None:
        flagged_at = flagged_at.replace(tzinfo=timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    return max(0, int((now - flagged_at).total_seconds() // 60))


def sort_moderation_queue(items: list[dict]) -> list[dict]:
    """Oldest flagged first. A Drop sitting for days misses the point of a quick look."""

    def _stamp(value: object) -> str:
        if value is None or value == "":
            return "9999-12-31"
        if isinstance(value, datetime):
            return value.isoformat()
        return str(value)

    return sorted(
        items, key=lambda item: (_stamp(item.get("flagged_at")), str(item.get("id") or ""))
    )


def plan_delivery(
    event_type: str,
    *,
    pushes_today: int,
    revenue_critical_pending: bool,
) -> DeliveryPlan:
    """Deal Feed push never displaces a pre-call or deal-risk nudge, and it yields at the daily cap."""
    base = _EVENT_PLANS[event_type]
    blocked = pushes_today >= DAILY_PUSH_CAP or revenue_critical_pending
    if "push" in base.channels and blocked:
        return DeliveryPlan(("in_app",), "daily", True)
    return base


def deal_feed_is_lower_priority(feed_event: str, other_event: str) -> bool:
    return feed_event in DEAL_FEED_EVENTS and other_event in REVENUE_CRITICAL_EVENTS


def digest_bucket(event_type: str, now: datetime) -> Optional[str]:
    if event_type == "drop.published":
        return now.astimezone(timezone.utc).date().isoformat()
    if event_type == "reply.on_your_drop":
        return now.astimezone(timezone.utc).strftime("%Y-%m-%dT%H")
    return None


def digest_title(event_type: str, count: int, actor_name: str) -> str:
    if event_type == "drop.published":
        if count <= 1:
            return f"{actor_name} dropped something new"
        return f"{count} Drops from people you Track today"
    if event_type == "reply.on_your_drop":
        if count <= 1:
            return "New Reply on your Drop"
        return f"{count} Replies on your Drops this hour"
    return direct_title(event_type, actor_name, "")


def direct_title(event_type: str, actor_name: str, reason_label: str) -> str:
    if event_type == "drop.tagged":
        return "You were tagged in a Drop"
    if event_type == "recognition.received":
        if reason_label:
            return f"You got Cred — {reason_label}"
        return "You got Cred"
    if event_type == "drop.flagged_needs_review":
        return "A Drop needs a look before it hits the floor"
    if event_type == "drop.rejected":
        return "Your Drop stayed with you"
    if event_type == "reply.on_your_drop":
        return "New Reply on your Drop"
    if event_type == "drop.published":
        return f"{actor_name} dropped something new"
    if event_type == "company_info.field_flagged":
        if reason_label:
            return f"{actor_name} flagged “{reason_label}” as outdated"
        return f"{actor_name} flagged Company Information as outdated"
    return "Deal Feed"


def direct_body(event_type: str) -> str:
    if event_type == "drop.rejected":
        return "It did not go live."
    if event_type == "drop.flagged_needs_review":
        return "Open the review queue and send it through or hold it."
    if event_type == "recognition.received":
        return "Open your Cred list to see why."
    if event_type == "company_info.field_flagged":
        return "Nothing has changed yet. Confirm it's still current or update it."
    return ""


# Segment 05: notifications, mentions, hashtags, For You, hubs, reports, rate limit.

NOTIFICATION_TYPES = ("like", "comment", "reply", "share", "mention", "follow")
MAX_MENTIONS = 10
MAX_HASHTAGS = 10
MAX_HASHTAG_CHARS = 50
HANDLE_RE = re.compile(r"^[a-z0-9_]{1,30}$")
# Not after a word char, "@", or "." so emails (bob@acme.com) never read as a mention.
MENTION_PATTERN = re.compile(r"(?<![A-Za-z0-9_@.])@([A-Za-z0-9_]{1,30})\b")
# Not after "&" (HTML entities) or "/" (URL fragments).
HASHTAG_PATTERN = re.compile(r"(?<![A-Za-z0-9_&#/])#([A-Za-z0-9_]{1,50})\b")
_HAS_LETTER = re.compile(r"[a-z]")

POST_RATE_LIMIT = 10
POST_RATE_WINDOW_SECONDS = 60

FOR_YOU_WINDOW_DAYS = 7
FOR_YOU_LIMIT = 50
FOR_YOU_RECENCY_PER_HOUR = -1.0
FOR_YOU_LIKE_WEIGHT = 1
FOR_YOU_REPLY_WEIGHT = 2
FOR_YOU_SHARE_WEIGHT = 3
FOR_YOU_TRACKED_BOOST = 20
FOR_YOU_TREND_BOOST = 15

HUB_ENTITY_TYPES = ("company", "domain", "hashtag")
HUB_MENTION_DAYS = 30
SUGGESTION_WINDOW_DAYS = 30
SUGGESTION_LIMIT = 3
MIN_REPORT_REASON_CHARS = 3
MAX_REPORT_REASON_CHARS = 500


def extract_mention_handles(text: str) -> list[str]:
    """Lowercased @handles in first-seen order. Unknown handles are dropped later, silently."""
    found: list[str] = []
    for raw in MENTION_PATTERN.findall(text or ""):
        handle = raw.lower()
        if handle not in found:
            found.append(handle)
        if len(found) == MAX_MENTIONS:
            break
    return found


def extract_hashtags(text: str) -> list[str]:
    """Lowercased #tags in first-seen order. "#1" is a number, not a topic, so a letter is required."""
    found: list[str] = []
    for raw in HASHTAG_PATTERN.findall(text or ""):
        tag = raw.lower()
        if not _HAS_LETTER.search(tag) or tag in found:
            continue
        found.append(tag)
        if len(found) == MAX_HASHTAGS:
            break
    return found


def normalize_hashtag(raw: str) -> str:
    tag = str(raw or "").strip().lstrip("#").lower()
    if (
        not tag
        or len(tag) > MAX_HASHTAG_CHARS
        or not re.fullmatch(r"[a-z0-9_]+", tag)
        or not _HAS_LETTER.search(tag)
    ):
        raise ValueError("hashtag")
    return tag


def normalize_hub_entity(entity_type: str, raw: str) -> str:
    """Raises ValueError. Same canonical ids as Track and Drop tags, so a hub matches both."""
    if entity_type == "hashtag":
        return normalize_hashtag(raw)
    if entity_type not in TAG_ENTITY_TYPES:
        raise ValueError("entity_type")
    return normalize_follow_entity_id(entity_type, raw)


def mention_allowed(
    *,
    actor_id: UUID,
    target_id: UUID,
    highest_role: str,
    actor_tenant_ids: Iterable[UUID],
    target_tenant_ids: Iterable[UUID],
    actor_group_ids: Iterable[UUID],
    target_group_ids: Iterable[UUID],
    target_reads_dealer: bool,
) -> bool:
    """The Track rule, plus: the person must be able to open the Drop the mention lives on.

    A mention that fails is dropped, never an error. "@bob" stays in the text as plain words.
    """
    if not target_reads_dealer:
        return False
    return (
        follow_block_reason(
            actor_id=actor_id,
            target_id=target_id,
            highest_role=highest_role,
            actor_tenant_ids=actor_tenant_ids,
            target_tenant_ids=target_tenant_ids,
            actor_group_ids=actor_group_ids,
            target_group_ids=target_group_ids,
        )
        is None
    )


def reply_recipients(
    *,
    actor_id: UUID,
    post_author_id: UUID,
    parent_author_id: Optional[UUID],
    mentioned_ids: Iterable[UUID],
) -> list[tuple[UUID, str]]:
    """One ping per person per Reply. The most specific reason wins: mention, then reply, then comment.

    Nobody is told about their own action.
    """
    plan: dict[UUID, str] = {}
    for user_id in mentioned_ids:
        plan.setdefault(user_id, "mention")
    if parent_author_id is not None:
        plan.setdefault(parent_author_id, "reply")
    plan.setdefault(post_author_id, "comment")
    return [(user_id, kind) for user_id, kind in plan.items() if user_id != actor_id]


def notification_title(notif_type: str, target_type: str, actor_name: str) -> str:
    who = actor_name or "A teammate"
    if notif_type == "like":
        return f"{who} liked your {'Reply' if target_type == 'comment' else 'Drop'}"
    if notif_type == "comment":
        return f"{who} replied to your Drop"
    if notif_type == "reply":
        return f"{who} answered your Reply"
    if notif_type == "share":
        return f"{who} shared your Drop"
    if notif_type == "mention":
        return f"{who} mentioned you"
    if notif_type == "follow":
        return f"{who} is tracking you"
    return "Flock"


def notification_link(target_type: str, post_id: Optional[UUID], actor_id: UUID) -> str:
    """A Track opens the person who tracked you; everything else opens the Drop."""
    if target_type == "user" or post_id is None:
        return f"/flock/profile/{actor_id}"
    return f"/flock/{post_id}"


def post_rate_limited(recent_count: int) -> bool:
    return int(recent_count) >= POST_RATE_LIMIT


def for_you_score(
    *,
    age_hours: float,
    likes: int,
    replies: int,
    shares: int,
    tracked: bool,
    trending: bool,
) -> float:
    """The For You ranking, in one place. The SQL in the repository uses the same constants."""
    return (
        FOR_YOU_RECENCY_PER_HOUR * max(0.0, float(age_hours))
        + FOR_YOU_LIKE_WEIGHT * int(likes)
        + FOR_YOU_REPLY_WEIGHT * int(replies)
        + FOR_YOU_SHARE_WEIGHT * int(shares)
        + (FOR_YOU_TRACKED_BOOST if tracked else 0)
        + (FOR_YOU_TREND_BOOST if trending else 0)
    )


def clean_report_reason(raw: str) -> str:
    text = " ".join(str(raw or "").split())
    if len(text) < MIN_REPORT_REASON_CHARS or len(text) > MAX_REPORT_REASON_CHARS:
        raise ValueError("reason")
    return text
