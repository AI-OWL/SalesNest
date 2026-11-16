"""Pass/fail rules for the course engine. No database."""

from app.features.hatch_learning.scoring import (
    GradedItem,
    SubmitLedger,
    ThresholdError,
    effective_threshold,
    feasibility_error,
    grade_items,
    grade_quiz_payload,
    grade_score,
    in_learner_rotation,
    reject_threshold,
    server_passed,
)


def test_seventy_nine_percent_fails():
    result = grade_score(79, client_passed=True)
    assert result.passed is False
    assert result.threshold == 0.8


def test_eighty_percent_passes():
    result = grade_score(80, client_passed=False)
    assert result.passed is True


def test_threshold_below_floor_is_rejected():
    try:
        reject_threshold(0.79)
        raised = False
    except ThresholdError:
        raised = True
    assert raised
    assert reject_threshold(0.9) == 0.9
    assert effective_threshold(0.7) == 0.8
    assert effective_threshold(None) == 0.8


def test_critical_miss_fails_even_when_overall_passes():
    items = [
        GradedItem("1", "pricing", True),
        GradedItem("2", "pricing", True),
        GradedItem("3", "pricing", True),
        GradedItem("4", "pricing", True),
        GradedItem("5", "pricing", False, critical=True),
    ]
    result = grade_items(items, client_passed=True)
    assert result.score_percent == 80.0
    assert result.passed is False
    assert result.critical_misses == ["5"]


def test_per_objective_floor_blocks_a_weak_objective():
    items = [
        GradedItem("1", "discovery", True),
        GradedItem("2", "discovery", True),
        GradedItem("3", "discovery", True),
        GradedItem("4", "discovery", True),
        GradedItem("5", "pricing", False),
    ]
    result = grade_items(items)
    assert result.score_percent == 80.0
    assert result.per_objective["pricing"]["passed"] is False
    assert result.passed is False


def test_fewer_than_five_items_cannot_publish():
    assert feasibility_error(4)
    assert feasibility_error(0)
    assert feasibility_error(5) is None


def test_idempotent_submit_returns_the_first_result():
    ledger = SubmitLedger()
    first, created = ledger.submit("same-key", grade_score(90))
    second, created_again = ledger.submit("same-key", grade_score(10))
    assert created is True
    assert created_again is False
    assert second.passed is True
    assert second.score_percent == first.score_percent


def test_client_passed_flag_is_ignored():
    quiz = {
        "pass_threshold": 0.7,
        "questions": [
            {"correct_index": 0, "objective_key": "pricing"},
            {"correct_index": 0, "objective_key": "pricing"},
            {"correct_index": 0, "objective_key": "pricing"},
            {"correct_index": 0, "objective_key": "pricing"},
            {"correct_index": 1, "objective_key": "pricing"},
        ],
    }
    answers = [{"question_id": str(i), "selected_answer": "0", "passed": True} for i in range(5)]
    result = grade_quiz_payload(quiz, answers, client_passed=True)
    assert result.score_percent == 80.0
    assert result.threshold == 0.8
    assert result.passed is True
    failed = grade_score(79, client_passed=True)
    assert failed.passed is False


def test_needs_review_quiz_leaves_rotation():
    assert in_learner_rotation("needs_review", "inline_quiz") is False
    assert in_learner_rotation("needs_review", "read") is True
    assert in_learner_rotation("ready", "inline_quiz") is True


def test_arena_ignores_model_passed_boolean():
    assert server_passed(79, model_passed=True) is False
    assert server_passed(80, model_passed=False) is True
