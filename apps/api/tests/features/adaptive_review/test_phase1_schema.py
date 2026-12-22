"""Phase 1: models and migration artifacts exist and stay consistent."""

from __future__ import annotations

from pathlib import Path

from app.models.adaptive_review import (
    ArAttempt,
    ArConcept,
    ArKnowledgeItem,
    ArQuestion,
    ArReviewSession,
    ArUserItemState,
)

API_ROOT = Path(__file__).resolve().parents[3]
MIGRATION = API_ROOT / "migrations" / "adaptive_review.sql"
SEED = API_ROOT / "sql" / "seed_adaptive_review.sql"


def test_migration_file_defines_core_tables() -> None:
    sql = MIGRATION.read_text(encoding="utf-8")
    for table in (
        "ar_concepts",
        "ar_knowledge_items",
        "ar_questions",
        "ar_user_item_state",
        "ar_review_sessions",
        "ar_attempts",
        "ar_user_concept_mastery",
        "ar_notification_queue",
        "ar_llm_cache",
        "ar_llm_usage_log",
    ):
        assert f"CREATE TABLE IF NOT EXISTS {table}" in sql


def test_migration_defines_due_and_weak_helpers() -> None:
    sql = MIGRATION.read_text(encoding="utf-8")
    assert "CREATE OR REPLACE FUNCTION ar_due_items" in sql
    assert "CREATE OR REPLACE FUNCTION ar_weak_items" in sql
    assert "ENABLE ROW LEVEL SECURITY" in sql


def test_seed_covers_courses_concepts_items() -> None:
    sql = SEED.read_text(encoding="utf-8")
    assert "AR Seed: Discovery Fundamentals" in sql
    assert "AR Seed: Objection Handling" in sql
    assert "FOR i IN 1..30 LOOP" in sql
    assert "ar_concept_prerequisites" in sql


def test_model_tablename_alignment() -> None:
    assert ArConcept.__tablename__ == "ar_concepts"
    assert ArKnowledgeItem.__tablename__ == "ar_knowledge_items"
    assert ArQuestion.__tablename__ == "ar_questions"
    assert ArUserItemState.__tablename__ == "ar_user_item_state"
    assert ArReviewSession.__tablename__ == "ar_review_sessions"
    assert ArAttempt.__tablename__ == "ar_attempts"


def test_user_item_state_defaults() -> None:
    state = ArUserItemState.__table__.c
    assert state.half_life_hours.default.arg == 24.0
    assert state.status.default.arg == "new"
    assert state.algo_version.default.arg == 1
