"""Deal Feed rules: scope, Cred, scrub, milestones, and notification priority.

Cred math is deterministic. Nothing in this module calls a model.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional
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
MAX_IMAGES = 4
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
    """readable_ids is the only set a query may use. write_id is None when the floor is read-only."""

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
}


def resolve_feed_scope(
    *,
    role: str,
    home_org_id: Optional[UUID],
    active_org_id: Optional[UUID],
    child_dealership_ids: tuple[UUID, ...],
    cross_visibility: bool,
) -> FeedScope:
    """Every role writes on one dealer. Reps and admins stay on their own rooftop.

    An owner writes on the rooftop they are checked into. Cross-floor only adds
    other rooftops to the read set. active_org_id is ignored for reps and admins
    so a unit header cannot widen their floor.
    """
    if role in ("salesrep", "admin"):
        if home_org_id is None:
            raise ValueError("missing dealership")
        return FeedScope((home_org_id,), home_org_id, False)
    if role != "owner":
        raise ValueError("role")
    selected: Optional[UUID] = None
    if active_org_id and active_org_id in child_dealership_ids:
        selected = active_org_id
    elif len(child_dealership_ids) == 1:
        selected = child_dealership_ids[0]
    if cross_visibility:
        return FeedScope(tuple(child_dealership_ids), selected, True)
    if selected is None:
        return FeedScope((), None, False)
    return FeedScope((selected,), selected, False)


def cross_visibility_from_settings(settings: object) -> bool:
    """Missing or non-boolean values stay off. Only an explicit true opens the cross-floor read."""
    if not isinstance(settings, dict):
        return False
    return settings.get("cross_dealership_visibility") is True


def audit_dealership_ids(readable: tuple[UUID, ...], requested: Optional[UUID]) -> tuple[UUID, ...]:
    """A client id may only narrow an audit the session can already see."""
    if requested is None:
        return readable
    if requested not in readable:
        raise PermissionError("foreign dealership")
    return (requested,)


def upload_target_allowed(scope: FeedScope, dealership_id: UUID) -> bool:
    return scope.write_id == dealership_id


def media_read_allowed(scope: FeedScope, dealership_id: UUID) -> bool:
    return dealership_id in scope.readable_ids


def needs_rooftop(role: str, scope: FeedScope) -> bool:
    return role == "owner" and not scope.cross_dealership and not scope.readable_ids


def track_block_reason(
    *,
    role: str,
    actor_org: Optional[UUID],
    target_org: Optional[UUID],
    write_id: Optional[UUID],
    actor_id: UUID,
    target_id: UUID,
) -> Optional[str]:
    if write_id is None:
        return "Tracking stays on your own floor."
    if actor_id == target_id:
        return "You are already on your own floor."
    if target_org != write_id:
        return "You can only Track people on this floor."
    if role != "owner" and actor_org != write_id:
        return "You can only Track people on this floor."
    return None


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
    return {reason: points_for_action(action, overrides) for reason, action in REASON_TO_ACTION.items()}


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
    """Save can sit on your own Drop. Public marks cannot."""
    if kind == "save":
        return False
    return actor_id == author_id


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
            ("The desk", "Trade, payment, and the turn to finance are the conversations on this floor."),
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
        return _verdict(True, "inappropriate", "rejected", "Client contact details are still in the text.")
    for phrase in _HARASSMENT:
        if phrase in lowered:
            return _verdict(False, "inappropriate", "rejected", "The tone is off for the floor.")
    for phrase in _TARGETING:
        if phrase in lowered:
            return _verdict(False, "targeting_individual", "flagged", "This reads like it is aimed at one person.")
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
    if data.get("contains_possible_client_identifier") and data.get("recommended_status") == "approved":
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
    images = [item for item in items if item.get("type") == "image"]
    videos = [item for item in items if item.get("type") == "video"]
    if videos and images:
        raise ValueError("A Drop can hold photos or one video.")
    if len(videos) > 1:
        raise ValueError("One video per Drop.")
    if len(images) > MAX_IMAGES:
        raise ValueError("Four photos max on a Drop.")
    for video in videos:
        duration = video.get("duration_sec")
        if duration is None or int(duration) < 0 or int(duration) > MAX_VIDEO_SECONDS:
            raise ValueError("Keep the video under 90 seconds.")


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

    return sorted(items, key=lambda item: (_stamp(item.get("flagged_at")), str(item.get("id") or "")))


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
    return "Deal Feed"


def direct_body(event_type: str) -> str:
    if event_type == "drop.rejected":
        return "It did not go live."
    if event_type == "drop.flagged_needs_review":
        return "Open the review queue and send it through or hold it."
    if event_type == "recognition.received":
        return "Open your Cred list to see why."
    return ""
