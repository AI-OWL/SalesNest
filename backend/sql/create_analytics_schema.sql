-- Migration: Analytics schema for Hatch Learning Sessions
-- Run this in the Supabase SQL editor or via migration tool.
-- Creates analytics schema with tables for tracking user learning behavior.

-- 1. Create analytics schema
CREATE SCHEMA IF NOT EXISTS analytics;

-- 2. Learning sessions table
-- Tracks discrete learning sessions (continuous engagement periods)
CREATE TABLE IF NOT EXISTS analytics.learning_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    enrollment_id UUID NOT NULL REFERENCES hatch_enrollments(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at TIMESTAMPTZ,
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    status VARCHAR(20) NOT NULL DEFAULT 'active',  -- active, completed, abandoned, expired
    device_type VARCHAR(20),  -- desktop, mobile, tablet
    total_duration_seconds INTEGER DEFAULT 0,
    modules_visited INTEGER DEFAULT 0,
    blocks_completed INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for learning_sessions
CREATE INDEX IF NOT EXISTS idx_learning_sessions_user ON analytics.learning_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_enrollment ON analytics.learning_sessions(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_org ON analytics.learning_sessions(organization_id);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_status ON analytics.learning_sessions(status);
CREATE INDEX IF NOT EXISTS idx_learning_sessions_started ON analytics.learning_sessions(started_at DESC);

-- 3. Learning events table (immutable event ledger)
-- Records all learning interactions
CREATE TABLE IF NOT EXISTS analytics.learning_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES analytics.learning_sessions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    event_type VARCHAR(50) NOT NULL,  -- session, navigation, module, block, quiz, call, progress
    event_name VARCHAR(100) NOT NULL,  -- e.g., session.started, block.completed
    module_id UUID REFERENCES hatch_modules(id) ON DELETE SET NULL,
    block_id UUID REFERENCES hatch_module_content_blocks(id) ON DELETE SET NULL,
    event_data JSONB DEFAULT '{}',
    sequence_number INTEGER NOT NULL,
    server_timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for learning_events
CREATE INDEX IF NOT EXISTS idx_learning_events_session ON analytics.learning_events(session_id);
CREATE INDEX IF NOT EXISTS idx_learning_events_user ON analytics.learning_events(user_id);
CREATE INDEX IF NOT EXISTS idx_learning_events_type ON analytics.learning_events(event_type);
CREATE INDEX IF NOT EXISTS idx_learning_events_module ON analytics.learning_events(module_id) WHERE module_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_learning_events_block ON analytics.learning_events(block_id) WHERE block_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_learning_events_timestamp ON analytics.learning_events(server_timestamp DESC);

-- 4. Block engagement table (denormalized for queries)
-- Per-block time tracking
CREATE TABLE IF NOT EXISTS analytics.block_engagement (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES analytics.learning_sessions(id) ON DELETE CASCADE,
    block_id UUID NOT NULL REFERENCES hatch_module_content_blocks(id) ON DELETE CASCADE,
    block_type VARCHAR(20) NOT NULL,  -- reading, inline_quiz, inline_call
    first_viewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    total_view_time_seconds INTEGER DEFAULT 0,
    max_scroll_depth_percent FLOAT DEFAULT 0.0,  -- 0.0 to 1.0
    is_completed BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(session_id, block_id)
);

-- Indexes for block_engagement
CREATE INDEX IF NOT EXISTS idx_block_engagement_session ON analytics.block_engagement(session_id);
CREATE INDEX IF NOT EXISTS idx_block_engagement_block ON analytics.block_engagement(block_id);
CREATE INDEX IF NOT EXISTS idx_block_engagement_type ON analytics.block_engagement(block_type);

-- 5. Quiz answer analysis table
-- Detailed quiz answer tracking for learning insights
CREATE TABLE IF NOT EXISTS analytics.quiz_answer_analysis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES analytics.learning_sessions(id) ON DELETE CASCADE,
    module_id UUID NOT NULL REFERENCES hatch_modules(id) ON DELETE CASCADE,
    quiz_type VARCHAR(20) NOT NULL,  -- inline, assessment
    question_index INTEGER NOT NULL,
    question_text TEXT NOT NULL,
    selected_answer_index INTEGER NOT NULL,
    correct_answer_index INTEGER NOT NULL,
    is_correct BOOLEAN NOT NULL,
    time_to_answer_seconds INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for quiz_answer_analysis
CREATE INDEX IF NOT EXISTS idx_quiz_analysis_session ON analytics.quiz_answer_analysis(session_id);
CREATE INDEX IF NOT EXISTS idx_quiz_analysis_module ON analytics.quiz_answer_analysis(module_id);
CREATE INDEX IF NOT EXISTS idx_quiz_analysis_correct ON analytics.quiz_answer_analysis(is_correct);
CREATE INDEX IF NOT EXISTS idx_quiz_analysis_type ON analytics.quiz_answer_analysis(quiz_type);

-- 6. Enable Row Level Security (RLS)
ALTER TABLE analytics.learning_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics.learning_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics.block_engagement ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics.quiz_answer_analysis ENABLE ROW LEVEL SECURITY;

-- 7. RLS Policies - Organization-scoped access
-- Users can only see analytics data from their own organization

-- learning_sessions policies
CREATE POLICY "Users can view their org's learning sessions"
    ON analytics.learning_sessions FOR SELECT
    USING (organization_id IN (
        SELECT organization_id FROM profiles WHERE id = auth.uid()
    ));

CREATE POLICY "Users can insert their own learning sessions"
    ON analytics.learning_sessions FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own learning sessions"
    ON analytics.learning_sessions FOR UPDATE
    USING (user_id = auth.uid());

-- learning_events policies
CREATE POLICY "Users can view their org's learning events"
    ON analytics.learning_events FOR SELECT
    USING (session_id IN (
        SELECT id FROM analytics.learning_sessions
        WHERE organization_id IN (
            SELECT organization_id FROM profiles WHERE id = auth.uid()
        )
    ));

CREATE POLICY "Users can insert their own learning events"
    ON analytics.learning_events FOR INSERT
    WITH CHECK (user_id = auth.uid());

-- block_engagement policies
CREATE POLICY "Users can view their org's block engagement"
    ON analytics.block_engagement FOR SELECT
    USING (session_id IN (
        SELECT id FROM analytics.learning_sessions
        WHERE organization_id IN (
            SELECT organization_id FROM profiles WHERE id = auth.uid()
        )
    ));

CREATE POLICY "Users can insert/update block engagement for their sessions"
    ON analytics.block_engagement FOR INSERT
    WITH CHECK (session_id IN (
        SELECT id FROM analytics.learning_sessions WHERE user_id = auth.uid()
    ));

CREATE POLICY "Users can update block engagement for their sessions"
    ON analytics.block_engagement FOR UPDATE
    USING (session_id IN (
        SELECT id FROM analytics.learning_sessions WHERE user_id = auth.uid()
    ));

-- quiz_answer_analysis policies
CREATE POLICY "Users can view their org's quiz analysis"
    ON analytics.quiz_answer_analysis FOR SELECT
    USING (session_id IN (
        SELECT id FROM analytics.learning_sessions
        WHERE organization_id IN (
            SELECT organization_id FROM profiles WHERE id = auth.uid()
        )
    ));

CREATE POLICY "Users can insert quiz analysis for their sessions"
    ON analytics.quiz_answer_analysis FOR INSERT
    WITH CHECK (session_id IN (
        SELECT id FROM analytics.learning_sessions WHERE user_id = auth.uid()
    ));
