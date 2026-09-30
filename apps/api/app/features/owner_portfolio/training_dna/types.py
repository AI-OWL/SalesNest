"""Enums and constants for Training & Company Information."""

from __future__ import annotations

from enum import Enum


class DnaCategory(str, Enum):
    PRODUCT = "product"
    PERSONA = "persona"
    OBJECTION = "objection"
    COMPETITIVE = "competitive"


class FreshnessStatus(str, Enum):
    CURRENT = "current"
    AGING = "aging"
    STALE = "stale"
    GAP = "gap"  # no content yet


class FreshnessReasonType(str, Enum):
    TIME_BASED = "time_based"
    SIGNAL_BASED = "signal_based"


class FrequencyTrend(str, Enum):
    RISING = "rising"
    FALLING = "falling"
    STABLE = "stable"


class HeatCellLevel(str, Enum):
    STRONG = "strong"
    MODERATE = "moderate"
    WEAK = "weak"
    INSUFFICIENT = "insufficient"


class ModuleStatusFilter(str, Enum):
    ALL = "all"
    FLAGGED = "flagged"
    RECENTLY_UPDATED = "recently_updated"


class SuggestedActionRoute(str, Enum):
    COACHING = "coaching"  # store-specific / people issue
    MODULE_LIBRARY = "module_library"  # systemic / content issue
    BRIEFING_APPROVALS = "briefing_approvals"  # agent-drafted DNA update


# Freshness thresholds (days since last edit)
AGING_DAYS = 45
STALE_DAYS = 75

# Module multi-store content-problem thresholds
MODULE_WEAK_PASS_RATE = 55.0
MODULE_MULTI_STORE_MIN = 2
MODULE_MIN_COMPLETIONS = 20
MODULE_RECENT_DAYS = 21
MODULE_UNADOPTED_DAYS = 30

# Objection heatmap
OBJECTION_WEAK_PASS_RATE = 55.0
OBJECTION_MODERATE_PASS_RATE = 70.0
OBJECTION_MIN_ATTEMPTS = 8
OBJECTION_TREND_EPS = 2.0  # pct-point change to call rising/falling

SETTINGS_KEY = "training_dna"

CATEGORY_LABELS: dict[str, str] = {
    DnaCategory.PRODUCT.value: "Products",
    DnaCategory.PERSONA.value: "Buyer Personas",
    DnaCategory.OBJECTION.value: "Objections",
    DnaCategory.COMPETITIVE.value: "Competitive Positioning",
}
