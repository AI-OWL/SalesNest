"""Shared constants for the Teams feature."""

from __future__ import annotations

PICKER_SELECT_ALL_CAP = 500
PICKER_PAGE_MAX = 100
HATCH_MODULE_DENOMINATOR = 13
NAME_MIN = 2
NAME_MAX = 60
DESCRIPTION_MAX = 500

ASSIGNMENT_TYPES = frozenset({"module", "scenario", "course", "custom_task"})
ADDED_SOURCES = frozenset({"manual", "filter", "suggestion", "system"})

NOTIF_TEAM_ADDED = "team_added"
NOTIF_TEAM_REMOVED = "team_removed"
NOTIF_TEAM_MEMBER_JOINED = "team_member_joined"
NOTIF_TEAM_MEMBER_LEFT = "team_member_left"
NOTIF_TEAM_UPDATED = "team_updated"
NOTIF_ASSIGNMENT_CREATED = "assignment_created"
NOTIF_ASSIGNMENT_DUE_24H = "assignment_due_24h"
NOTIF_ASSIGNMENT_OVERDUE = "assignment_overdue"
NOTIF_TEAM_ARCHIVED = "team_archived"

TEAM_NOTIF_TYPES = frozenset(
    {
        NOTIF_TEAM_ADDED,
        NOTIF_TEAM_REMOVED,
        NOTIF_TEAM_MEMBER_JOINED,
        NOTIF_TEAM_MEMBER_LEFT,
        NOTIF_TEAM_UPDATED,
        NOTIF_ASSIGNMENT_CREATED,
        NOTIF_ASSIGNMENT_DUE_24H,
        NOTIF_ASSIGNMENT_OVERDUE,
        NOTIF_TEAM_ARCHIVED,
    }
)
