"""Enums and constants for Agent Briefing."""

from __future__ import annotations

from enum import Enum


class TopicCategory(str, Enum):
    PEOPLE = "people"
    REVENUE = "revenue"
    TRAINING = "training"
    TURNOVER = "turnover"


class ReadStatus(str, Enum):
    UNREAD = "unread"
    READ = "read"


class FeedStatusFilter(str, Enum):
    ALL = "all"
    UNREAD = "unread"
    SNOOZED = "snoozed"


class RequestType(str, Enum):
    DNA_UPDATE = "dna_update"
    MODULE_PUSH = "module_push"
    BUDGET_SUGGESTION = "budget_suggestion"
    OTHER = "other"


class ActionStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    DECLINED = "declined"
    AUTO_EXPIRED = "auto_expired"


class OwnerActionTaken(str, Enum):
    MESSAGED_MANAGER = "messaged_manager"
    APPROVED_UPDATE = "approved_update"
    SNOOZED = "snoozed"
    DISMISSED = "dismissed"
    MARKED_REVIEWED = "marked_reviewed"
    NO_ACTION = "no_action"


class AlertOutcome(str, Enum):
    RESOLVED = "resolved"
    STILL_OPEN = "still_open"
    EXPIRED_NO_ACTION = "expired_no_action"
    RECURRED = "recurred"


class DigestActionType(str, Enum):
    MARK_READ = "mark_read"
    SNOOZE = "snooze"
    MARK_REVIEWED = "mark_reviewed"
    DISMISS = "dismiss"
    PRIMARY = "primary"


# Unread items at/above this severity pin above chronological order.
PIN_SEVERITY_THRESHOLD = 3

TOPIC_SEVERITY: dict[str, int] = {
    TopicCategory.TURNOVER.value: 4,
    TopicCategory.PEOPLE.value: 3,
    TopicCategory.REVENUE.value: 3,
    TopicCategory.TRAINING.value: 2,
}

DAY_GROUP_ORDER = ("today", "yesterday", "this_week", "earlier")

SETTINGS_KEY = "agent_briefing"
