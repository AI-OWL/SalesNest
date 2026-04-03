"""
Training simulation intensity for voice practice (enterprise red-team vs cooperative).

Stored on session metadata as training_case: "worst_case" | "typical" | "best_case".
- worst_case: harder customer — higher baseline frustration, faster emotional escalation.
- typical: balanced realism (default).
- best_case: more cooperative counterpart — lower baseline frustration, slower escalation;
  still use objections from the scenario; do not remove conflict entirely.
"""

from __future__ import annotations

from typing import Any, Literal

TrainingCallCase = Literal["worst_case", "typical", "best_case"]

_VALID = frozenset({"worst_case", "typical", "best_case"})


def normalize_training_case(raw: Any) -> TrainingCallCase:
    if raw is None:
        return "typical"
    s = str(raw).strip().lower().replace("-", "_")
    aliases = {
        "worst": "worst_case",
        "hard": "worst_case",
        "red_team": "worst_case",
        "average": "typical",
        "normal": "typical",
        "standard": "typical",
        "best": "best_case",
        "easy": "best_case",
        "cooperative": "best_case",
    }
    s = aliases.get(s, s)
    if s in _VALID:
        return s  # type: ignore[return-value]
    return "typical"


_WORST_SUFFIX = """
## Simulation intensity — WORST CASE (enterprise red-team)
This is a deliberately hard practice. The user (real estate professional in training) may be rushed, vague, or sharp.
- Stay 100% in your scenario persona, but assume less benefit of the doubt.
- Escalate emotional realism faster when answers are generic, evasive, or high-pressure.
- Use shorter turns when irritated; do not soften objections for politeness alone.
- Still allow recovery: if they acknowledge, clarify, and give specifics, you can de-escalate.
""".strip()

_TYPICAL_SUFFIX = """
## Simulation intensity — TYPICAL
Standard enterprise role-play: realistic pace. Match the scenario difficulty and emotional profile.
Balance pushback with fairness — reward good discovery and specificity normally.
""".strip()

_BEST_SUFFIX = """
## Simulation intensity — BEST CASE (cooperative counterpart)
The rep is practicing on a good day: assume baseline professionalism and intent to help from them.
- Start slightly more open and collaborative while keeping your scenario goals and objections.
- Do not remove friction entirely — still raise real concerns from the brief, but listen longer before snapping.
- Reward clear structure, empathy, and specifics with noticeably warmer engagement.
""".strip()


def training_case_system_prompt_suffix(case: TrainingCallCase) -> str:
    if case == "worst_case":
        return _WORST_SUFFIX
    if case == "best_case":
        return _BEST_SUFFIX
    return _TYPICAL_SUFFIX


def frustration_initial_adjustment(
    case: TrainingCallCase, initial: float, max_score: float
) -> float:
    """Shift baseline frustration score before capping to max_score."""
    adj = float(initial)
    if case == "worst_case":
        adj = adj + 14.0 + adj * 0.12
    elif case == "best_case":
        adj = adj * 0.55 - 6.0
    return max(0.0, min(float(max_score), adj))


def persona_reactor_ocean_adjustment(
    case: TrainingCallCase, n: float, a: float
) -> tuple[float, float]:
    """Returns (neuroticism, agreeableness) 0–100 after training-case tuning."""
    n, a = float(n), float(a)
    if case == "worst_case":
        n = min(100.0, n + 16.0)
        a = max(0.0, a - 12.0)
    elif case == "best_case":
        n = max(0.0, n - 12.0)
        a = min(100.0, a + 14.0)
    return n, a
