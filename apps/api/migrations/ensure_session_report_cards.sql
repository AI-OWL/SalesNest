-- Create session_report_cards only (safe if session_feedback already exists).
-- Full feedback + report setup: add_session_feedback_and_report_cards.sql

CREATE TABLE IF NOT EXISTS session_report_cards (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL UNIQUE REFERENCES training_sessions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    generated_at TIMESTAMPTZ NOT NULL,
    scenario_title VARCHAR(512) NOT NULL DEFAULT '',
    persona_name VARCHAR(512) NOT NULL DEFAULT '',
    difficulty VARCHAR(64) NOT NULL DEFAULT 'medium',
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    total_turns INTEGER NOT NULL DEFAULT 0,
    overall_score INTEGER NOT NULL,
    overall_grade VARCHAR(8) NOT NULL,
    headline VARCHAR(512) NOT NULL,
    summary_paragraph TEXT NOT NULL,
    metrics_json JSONB NOT NULL,
    highlights_json JSONB NULL,
    talk_listen_ratio DOUBLE PRECISION NULL,
    average_response_time_seconds DOUBLE PRECISION NULL,
    filler_word_count INTEGER NULL,
    questions_asked INTEGER NULL,
    persona_trust_arc_json JSONB NULL,
    previous_score INTEGER NULL,
    score_delta INTEGER NULL,
    priority_coaching_points_json JSONB NULL,
    recommended_next_scenario_id VARCHAR(128) NULL,
    recommended_next_scenario_title VARCHAR(512) NULL
);

CREATE INDEX IF NOT EXISTS ix_session_report_cards_user_id ON session_report_cards(user_id);
