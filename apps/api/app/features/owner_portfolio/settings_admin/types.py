"""Enums and constants for Settings & Admin."""

from __future__ import annotations

from enum import Enum


class UserRole(str, Enum):
    OWNER = "owner"
    ADMIN = "admin"  # invite UI may say "Manager"
    SALESREP = "salesrep"


class UserStatus(str, Enum):
    ACTIVE = "active"
    INVITED = "invited"
    SUSPENDED = "suspended"


class StoreStatus(str, Enum):
    ACTIVE = "active"
    ONBOARDING = "onboarding"  # powers Portfolio Overview "gathering data"
    ARCHIVED = "archived"


class TriggerCategory(str, Enum):
    STORE_HEALTH_CHANGE = "store_health_change"
    TURNOVER_RISK = "turnover_risk"
    MANAGER_DISENGAGEMENT = "manager_disengagement"
    DNA_STALENESS = "dna_staleness"
    PENDING_APPROVALS = "pending_approvals"
    WEEKLY_DIGEST = "weekly_digest"
    BENCHMARK_UPDATE = "benchmark_update"


class DigestFrequency(str, Enum):
    DAILY = "daily"
    WEEKLY = "weekly"
    BIWEEKLY = "biweekly"


class IntegrationName(str, Enum):
    HUBSPOT = "hubspot"
    SALESFORCE = "salesforce"
    OTHER = "other"


class ConnectionStatus(str, Enum):
    CONNECTED_HEALTHY = "connected_healthy"
    CONNECTED_ISSUES = "connected_issues"
    DISCONNECTED = "disconnected"


class SyncLogStatus(str, Enum):
    SUCCESS = "success"
    PARTIAL = "partial"
    FAILED = "failed"


SETTINGS_KEY = "settings_admin"

INACTIVE_DAYS_THRESHOLD = 30

# Invite UI alias — Manager normalizes to admin
ROLE_INVITE_ALIAS: dict[str, str] = {
    "manager": UserRole.ADMIN.value,
    "admin": UserRole.ADMIN.value,
    "owner": UserRole.OWNER.value,
    "salesrep": UserRole.SALESREP.value,
    "rep": UserRole.SALESREP.value,
}

ROLE_DISPLAY: dict[str, str] = {
    UserRole.OWNER.value: "Owner",
    UserRole.ADMIN.value: "Admin",
    UserRole.SALESREP.value: "Salesrep",
}

ROLE_PERMISSION_SUMMARY: dict[str, dict[str, list[str]]] = {
    UserRole.OWNER.value: {
        "can": [
            "view and manage every store in the portfolio",
            "manage billing and integrations",
            "invite admins and salesreps",
            "approve DNA and Hatch changes across stores",
        ],
        "cannot": [
            "be limited to a single store — portfolio-wide access is by definition",
        ],
    },
    UserRole.ADMIN.value: {
        "can": [
            "manage DNA and Hatch modules for their assigned store",
            "invite salesreps",
            "view coaching data for their store",
        ],
        "cannot": [
            "view other stores' data",
            "access billing",
            "manage integrations",
        ],
    },
    UserRole.SALESREP.value: {
        "can": [
            "complete Hatch training for their assigned store",
            "view their own coaching and readiness data",
        ],
        "cannot": [
            "invite users",
            "edit Company Information",
            "view other reps' data beyond what their manager shares",
            "access billing or integrations",
        ],
    },
}

TRIGGER_LABELS: dict[str, str] = {
    TriggerCategory.STORE_HEALTH_CHANGE.value: "Store health changes",
    TriggerCategory.TURNOVER_RISK.value: "Turnover / retention risk flags",
    TriggerCategory.MANAGER_DISENGAGEMENT.value: "Manager disengagement flags",
    TriggerCategory.DNA_STALENESS.value: "DNA / content staleness flags",
    TriggerCategory.PENDING_APPROVALS.value: "Pending approvals",
    TriggerCategory.WEEKLY_DIGEST.value: "Weekly digest delivery",
    TriggerCategory.BENCHMARK_UPDATE.value: "Benchmark / peer comparison updates",
}

DEFAULT_TRIGGER_FREQUENCY: dict[str, str] = {
    TriggerCategory.STORE_HEALTH_CHANGE.value: "immediate",
    TriggerCategory.TURNOVER_RISK.value: "immediate",
    TriggerCategory.MANAGER_DISENGAGEMENT.value: "immediate",
    TriggerCategory.DNA_STALENESS.value: "weekly",
    TriggerCategory.PENDING_APPROVALS.value: "remind_after_3_days",
    TriggerCategory.WEEKLY_DIGEST.value: "weekly",
    TriggerCategory.BENCHMARK_UPDATE.value: "monthly",
}

INTEGRATION_DISPLAY: dict[str, str] = {
    IntegrationName.HUBSPOT.value: "HubSpot",
    IntegrationName.SALESFORCE.value: "Salesforce",
    IntegrationName.OTHER.value: "Other CRM",
}

DEFAULT_FIELD_MAPPINGS: dict[str, list[dict[str, object]]] = {
    IntegrationName.HUBSPOT.value: [
        {"sales_nest_field": "Deal stage", "crm_field": "dealstage", "is_valid": True},
        {"sales_nest_field": "Objection notes", "crm_field": "hs_next_step", "is_valid": True},
        {"sales_nest_field": "Close date", "crm_field": "closedate", "is_valid": True},
        {"sales_nest_field": "Owner email", "crm_field": "hubspot_owner_id", "is_valid": True},
    ],
    IntegrationName.SALESFORCE.value: [
        {"sales_nest_field": "Deal stage", "crm_field": "StageName", "is_valid": True},
        {"sales_nest_field": "Objection notes", "crm_field": "Description", "is_valid": True},
        {"sales_nest_field": "Close date", "crm_field": "CloseDate", "is_valid": True},
        {"sales_nest_field": "Owner email", "crm_field": "Owner.Email", "is_valid": True},
    ],
}
