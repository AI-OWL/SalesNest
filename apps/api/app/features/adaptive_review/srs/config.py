"""SRS constants — overridable via env / Settings."""

from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Mapping

# Format family → growth weight (spec §3.2)
FORMAT_WEIGHTS: Mapping[str, float] = {
    "mcq_single": 0.0,
    "mcq_multi": 0.0,
    "true_false": 0.0,
    "match_pairs": 0.0,
    "fill_blank": 0.3,
    "word_bank": 0.3,
    "order_steps": 0.3,
    "short_text": 0.6,
    "scenario_choice": 0.8,
    "spot_the_mistake": 0.8,
    "scenario_open": 1.0,
    "explain_in_own_words": 1.0,
}

FORMAT_FAMILY: Mapping[str, str] = {
    "mcq_single": "recognition",
    "mcq_multi": "recognition",
    "true_false": "recognition",
    "match_pairs": "recognition",
    "fill_blank": "assisted",
    "word_bank": "assisted",
    "order_steps": "assisted",
    "short_text": "free_recall",
    "scenario_choice": "application",
    "spot_the_mistake": "application",
    "scenario_open": "synthesis",
    "explain_in_own_words": "synthesis",
}


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return float(raw)


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return int(raw)


@dataclass(frozen=True)
class SrsConfig:
    target_recall: float = 0.80
    initial_half_life_hours: float = 24.0
    min_half_life_hours: float = 4.0
    max_half_life_hours: float = 24.0 * 365.0
    wrong_multiplier: float = 0.4
    growth_base: float = 1.6
    growth_format_coef: float = 0.4
    growth_min: float = 1.3
    growth_max: float = 3.0
    speed_bonus: float = 0.2
    hint_penalty: float = 0.4
    immediate_retry_growth_factor: float = 0.5
    wrong_requeue_minutes: float = 10.0
    mastered_half_life_hours: float = 24.0 * 45.0
    mastered_min_streak: int = 4
    mastered_lapse_window_days: int = 60
    due_p_recall_threshold: float = 0.70
    max_session_items: int = 15
    warmup_inactive_days: int = 7
    algo_version: int = 1

    # Session composition ratios (due_review)
    due_ratio: float = 0.40
    weak_ratio: float = 0.25
    new_ratio: float = 0.25
    cross_ratio: float = 0.10

    @classmethod
    def from_env(cls) -> "SrsConfig":
        """Build from process env (and optional Settings when imported later)."""
        try:
            from app.core.config import settings

            target = float(getattr(settings, "TARGET_RECALL", 0.80))
            max_items = int(getattr(settings, "MAX_SESSION_ITEMS", 15))
            warmup = int(getattr(settings, "WARMUP_INACTIVE_DAYS", 7))
            algo = int(getattr(settings, "ADAPTIVE_REVIEW_ALGO_VERSION", 1))
        except Exception:
            target = _env_float("TARGET_RECALL", 0.80)
            max_items = _env_int("MAX_SESSION_ITEMS", 15)
            warmup = _env_int("WARMUP_INACTIVE_DAYS", 7)
            algo = _env_int("ADAPTIVE_REVIEW_ALGO_VERSION", 1)

        return cls(
            target_recall=target,
            max_session_items=max_items,
            warmup_inactive_days=warmup,
            algo_version=algo,
        )


_cached: SrsConfig | None = None


def get_srs_config(*, refresh: bool = False) -> SrsConfig:
    global _cached
    if _cached is None or refresh:
        _cached = SrsConfig.from_env()
    return _cached


def format_weight(format_name: str) -> float:
    return float(FORMAT_WEIGHTS.get(format_name, 0.3))


def format_family(format_name: str) -> str:
    return str(FORMAT_FAMILY.get(format_name, "assisted"))
