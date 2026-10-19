"""Tunable constants for the admin overview hero chart."""

from __future__ import annotations

# Cohort aggregation: below this, org-level single line; at/above, cohort breakdown.
COHORT_AGGREGATION_THRESHOLD = 20

# Max outlier cohort lines before collapsing remainder into "On track".
MAX_OUTLIER_COHORT_LINES = 4

# Max metrics an admin can plot at once (enforced at API layer).
MAX_SELECTED_METRICS = 4

# Default selection thresholds (§5).
ACTIVE_RAMP_DEFAULT_THRESHOLD = 3

# Practice activity index blend weights (must sum to 1.0).
PRACTICE_ACTIVITY_WEIGHTS = {
    "sessions_vs_trailing": 0.55,
    "rep_coverage": 0.45,
}

# Trailing window used to normalize sessions/rep against the org's own baseline.
PRACTICE_ACTIVITY_TRAILING_DAYS = 90

# Ramp: N consecutive weeks at/above quota = full productivity.
RAMP_QUOTA_CONSECUTIVE_WEEKS = 2
RAMP_QUOTA_PCT = 1.0  # 100% of quota

# Dollar-impact note: ignore noisy tiny deltas.
MIN_DOLLAR_NOTE_THRESHOLD = 500.0

# Category defaults when org has not configured a benchmark.
DEFAULT_BENCHMARKS = {
    "close_rate": 0.25,  # 25%
    "ramp_speed": 8.0,  # weeks
    "revenue_per_rep": 50_000.0,
    "readiness_score": 75.0,
}

# Slope-change detection for annotations (relative first difference).
SLOPE_CHANGE_THRESHOLD = 0.25

# Low-confidence sample-size hint for consumers.
LOW_SAMPLE_SIZE_THRESHOLD = 5
