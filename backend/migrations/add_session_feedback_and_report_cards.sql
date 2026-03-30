-- Post-call feedback + report cards (manual migration — apply to Postgres / Supabase)
-- Run once in your DB console or migration runner.

CREATE TABLE IF NOT EXISTS session_feedback (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    submitted_at TIMESTAMPTZ NOT NULL,
    overall_rating INTEGER NULL,
    ai_realisticness VARCHAR(64) NULL,
    difficulty_felt VARCHAR(32) NULL,
    improvement_suggestion TEXT NULL,
    would_recommend BOOLEAN NULL,
    voice_quality_rating INTEGER NULL,
    skills_practiced JSONB NULL,
    session_mood VARCHAR(32) NULL
);

CREATE INDEX IF NOT EXISTS ix_session_feedback_session_id ON session_feedback(session_id);
CREATE INDEX IF NOT EXISTS ix_session_feedback_user_id ON session_feedback(user_id);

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
