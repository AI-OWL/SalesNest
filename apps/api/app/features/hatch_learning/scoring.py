"""Server-side pass/fail for course-engine attempts.

The client never decides a pass. Stored thresholds below the floor are raised
for new attempts; rows that already passed are left alone.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Mapping, Optional, Sequence

MIN_PASS_THRESHOLD = 0.8
PER_OBJECTIVE_FLOOR = 0.7
MIN_ASSESSMENT_ITEMS = 5
MIN_PASS_PERCENT = 80

QUIZ_BLOCK_TYPES = frozenset(
    {
        "quiz",
        "inline_quiz",
        "knowledge_check",
        "checkpoint_mcq",
        "module_assessment",
    }
)


class ThresholdError(ValueError):
    """An admin or API tried to store a pass bar below 80%."""


def effective_threshold(stored: Any) -> float:
    """Threshold used for a new attempt. Legacy values below 0.8 become 0.8."""
    if stored is None or stored == "":
        return MIN_PASS_THRESHOLD
    try:
        value = float(stored)
    except (TypeError, ValueError):
        return MIN_PASS_THRESHOLD
    if value > 1:
        value = value / 100.0
    if value < MIN_PASS_THRESHOLD:
        return MIN_PASS_THRESHOLD
    if value > 1:
        return 1.0
    return value


def reject_threshold(value: Any) -> float:
    """Accept a new threshold only when it is between 0.8 and 1."""
    try:
        number = float(value)
    except (TypeError, ValueError) as exc:
        raise ThresholdError("Pass threshold must be a number >= 0.8") from exc
    if number > 1:
        number = number / 100.0
    if number < MIN_PASS_THRESHOLD or number > 1:
        raise ThresholdError("Pass threshold cannot be below 0.8")
    return number


def server_passed(
    score_percent: float,
    *,
    threshold: float = MIN_PASS_THRESHOLD,
    model_passed: Any = None,
) -> bool:
    """Pass/fail from the score. `model_passed` is ignored on purpose."""
    del model_passed
    return float(score_percent) >= effective_threshold(threshold) * 100.0


@dataclass
class GradedItem:
    item_id: str
    objective_key: str
    correct: bool
    critical: bool = False
    answer: Any = None
    confidence: Optional[str] = None
    variant_id: Optional[str] = None
    source_version: Optional[int] = None


@dataclass
class GradeResult:
    score_percent: float
    passed: bool
    correct: int
    total: int
    threshold: float
    per_objective: dict[str, dict[str, Any]] = field(default_factory=dict)
    critical_misses: list[str] = field(default_factory=list)
    diagnosis: Optional[str] = None
    items: list[GradedItem] = field(default_factory=list)


def _objective_rows(items: Sequence[GradedItem]) -> dict[str, dict[str, Any]]:
    buckets: dict[str, dict[str, Any]] = {}
    for item in items:
        key = item.objective_key or "default"
        row = buckets.setdefault(key, {"correct": 0, "total": 0})
        row["total"] += 1
        if item.correct:
            row["correct"] += 1
    for row in buckets.values():
        score = (row["correct"] / row["total"]) if row["total"] else 0.0
        row["score"] = round(score, 4)
        row["passed"] = score >= PER_OBJECTIVE_FLOOR
    return buckets


def grade_items(
    items: Sequence[GradedItem],
    *,
    threshold: Any = MIN_PASS_THRESHOLD,
    client_passed: Any = None,
) -> GradeResult:
    """Overall 80% (or higher), 70% on every objective, and no missed critical item."""
    del client_passed
    bar = effective_threshold(threshold)
    total = len(items)
    correct = sum(1 for item in items if item.correct)
    score = round((correct / total) * 100, 1) if total else 0.0
    per_objective = _objective_rows(items)
    critical_misses = [item.item_id for item in items if item.critical and not item.correct]
    objectives_ok = all(row["passed"] for row in per_objective.values()) if per_objective else False
    passed = bool(
        total and server_passed(score, threshold=bar) and objectives_ok and not critical_misses
    )
    return GradeResult(
        score_percent=score,
        passed=passed,
        correct=correct,
        total=total,
        threshold=bar,
        per_objective=per_objective,
        critical_misses=critical_misses,
        diagnosis=None if passed or not total else "knowledge_gap",
        items=list(items),
    )


def grade_score(
    score_percent: float,
    *,
    threshold: Any = MIN_PASS_THRESHOLD,
    critical_misses: int = 0,
    objective_scores: Optional[Mapping[str, float]] = None,
    client_passed: Any = None,
) -> GradeResult:
    """Same rules when the caller already has a percent (voice / arena)."""
    del client_passed
    bar = effective_threshold(threshold)
    per_objective: dict[str, dict[str, Any]] = {}
    if objective_scores:
        for key, raw in objective_scores.items():
            score = float(raw)
            fraction = score / 100.0 if score > 1 else score
            per_objective[key] = {
                "correct": None,
                "total": None,
                "score": round(fraction, 4),
                "passed": fraction >= PER_OBJECTIVE_FLOOR,
            }
    objectives_ok = all(row["passed"] for row in per_objective.values()) if per_objective else True
    passed = bool(
        server_passed(score_percent, threshold=bar) and objectives_ok and int(critical_misses) == 0
    )
    return GradeResult(
        score_percent=float(score_percent),
        passed=passed,
        correct=0,
        total=0,
        threshold=bar,
        per_objective=per_objective,
        critical_misses=["critical"] * int(critical_misses),
        diagnosis=None if passed else "knowledge_gap",
    )


def _question_list(quiz_config: Optional[dict]) -> list[dict]:
    if not isinstance(quiz_config, dict):
        return []
    questions = quiz_config.get("questions")
    if isinstance(questions, list) and questions:
        return [q for q in questions if isinstance(q, dict)]
    if any(key in quiz_config for key in ("correct_index", "correctIndex", "correct_answer")):
        return [quiz_config]
    return []


def question_count(quiz_config: Optional[dict]) -> int:
    return len(_question_list(quiz_config))


def feasibility_error(item_count: int) -> Optional[str]:
    """Fewer than 5 items means one miss fails an 80% bar. Publishing is blocked."""
    if item_count < MIN_ASSESSMENT_ITEMS:
        return (
            f"Assessment has {item_count} items; need at least {MIN_ASSESSMENT_ITEMS} "
            "so one miss can still pass at 80%."
        )
    return None


def grade_quiz_payload(
    quiz_config: Optional[dict],
    answers: Sequence[Any],
    *,
    threshold: Any = None,
    client_passed: Any = None,
) -> GradeResult:
    questions = _question_list(quiz_config)
    stored = threshold
    if stored is None and isinstance(quiz_config, dict):
        stored = quiz_config.get("pass_threshold", MIN_PASS_THRESHOLD)
    answer_map: dict[str, str] = {}
    confidence_map: dict[str, Optional[str]] = {}
    for answer in answers:
        if hasattr(answer, "question_id"):
            key = str(answer.question_id)
            selected = str(answer.selected_answer)
            confidence = getattr(answer, "confidence", None)
        elif isinstance(answer, dict):
            key = str(answer.get("question_id", ""))
            selected = str(answer.get("selected_answer", ""))
            confidence = answer.get("confidence")
        else:
            continue
        answer_map[key] = selected
        confidence_map[key] = confidence if isinstance(confidence, str) else None

    items: list[GradedItem] = []
    for index, question in enumerate(questions):
        correct_index = question.get(
            "correct_answer", question.get("correctIndex", question.get("correct_index"))
        )
        selected = answer_map.get(str(index))
        correct = False
        if correct_index is not None and selected is not None:
            try:
                correct = int(selected) == int(correct_index)
            except (TypeError, ValueError):
                correct = False
        objective = str(question.get("objective_key") or question.get("objectiveId") or "default")
        items.append(
            GradedItem(
                item_id=str(question.get("id") or index),
                objective_key=objective,
                correct=correct,
                critical=bool(question.get("critical")),
                answer=selected,
                confidence=confidence_map.get(str(index)),
                variant_id=(
                    str(question.get("variant_id")) if question.get("variant_id") else None
                ),
                source_version=_optional_int(question.get("source_version")),
            )
        )
    return grade_items(items, threshold=stored, client_passed=client_passed)


def _optional_int(value: Any) -> Optional[int]:
    if value is None or value == "":
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def in_learner_rotation(status: Optional[str], block_type: Optional[str]) -> bool:
    """Quiz items flagged needs_review are not served."""
    if status == "needs_review" and (block_type or "") in QUIZ_BLOCK_TYPES:
        return False
    return True


class SubmitLedger:
    """In-memory idempotency for tests and for one request's replay check."""

    def __init__(self) -> None:
        self._by_key: dict[str, GradeResult] = {}

    def submit(self, key: Optional[str], grade: GradeResult) -> tuple[GradeResult, bool]:
        if key:
            existing = self._by_key.get(key)
            if existing is not None:
                return existing, False
            self._by_key[key] = grade
        return grade, True
