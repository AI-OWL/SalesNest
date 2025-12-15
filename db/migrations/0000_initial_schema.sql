-- SalesNest Database Schema
-- Initial migration exported from Supabase
-- This creates all tables, constraints, and indexes for local PostgreSQL

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- TABLES
-- ============================================

-- Organizations table
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    industry TEXT,
    settings JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE organizations IS 'Organizations/companies using SalesNest';

-- Profiles table (Note: references auth.users in Supabase, but we'll make it standalone for local dev)
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY,
    full_name TEXT,
    organization_id UUID REFERENCES organizations(id),
    role TEXT NOT NULL DEFAULT 'rep' CHECK (role IN ('rep', 'manager', 'admin')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE profiles IS 'User profiles extending Supabase auth';

-- Personas table
CREATE TABLE IF NOT EXISTS personas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    industry TEXT NOT NULL,
    disc_type TEXT NOT NULL CHECK (disc_type IN ('D', 'I', 'S', 'C')),
    gender TEXT CHECK (gender IN ('male', 'female', 'non-binary')),
    age_range TEXT,
    tone TEXT,
    objection_patterns TEXT[] DEFAULT ARRAY[]::text[],
    background TEXT,
    system_prompt TEXT NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE personas IS 'AI buyer personas for role-play training';

-- Training sessions table
CREATE TABLE IF NOT EXISTS training_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id),
    persona_id UUID NOT NULL REFERENCES personas(id),
    session_type TEXT NOT NULL DEFAULT 'voice' CHECK (session_type IN ('voice', 'text')),
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
    started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    completed_at TIMESTAMP WITH TIME ZONE,
    duration_seconds INTEGER,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE training_sessions IS 'Sales training conversation sessions';

-- Session transcripts table
CREATE TABLE IF NOT EXISTS session_transcripts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES training_sessions(id),
    speaker TEXT NOT NULL CHECK (speaker IN ('user', 'ai')),
    message TEXT NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    audio_url TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE session_transcripts IS 'Conversation transcripts for training sessions';

-- Session scores table
CREATE TABLE IF NOT EXISTS session_scores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL UNIQUE REFERENCES training_sessions(id),
    tonality_score NUMERIC CHECK (tonality_score >= 0 AND tonality_score <= 100),
    pacing_score NUMERIC CHECK (pacing_score >= 0 AND pacing_score <= 100),
    objection_handling_score NUMERIC CHECK (objection_handling_score >= 0 AND objection_handling_score <= 100),
    talk_listen_ratio NUMERIC CHECK (talk_listen_ratio >= 0 AND talk_listen_ratio <= 100),
    overall_score NUMERIC CHECK (overall_score >= 0 AND overall_score <= 100),
    feedback JSONB DEFAULT '{}'::jsonb,
    strengths TEXT[],
    improvements TEXT[],
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

COMMENT ON TABLE session_scores IS 'Performance scores and feedback for training sessions';

-- ============================================
-- INDEXES
-- ============================================

-- Personas indexes
CREATE INDEX IF NOT EXISTS idx_personas_disc_type ON personas(disc_type);
CREATE INDEX IF NOT EXISTS idx_personas_industry ON personas(industry);
CREATE INDEX IF NOT EXISTS idx_personas_is_active ON personas(is_active);

-- Training sessions indexes
CREATE INDEX IF NOT EXISTS idx_training_sessions_user_id ON training_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_training_sessions_persona_id ON training_sessions(persona_id);
CREATE INDEX IF NOT EXISTS idx_training_sessions_status ON training_sessions(status);
CREATE INDEX IF NOT EXISTS idx_training_sessions_started_at ON training_sessions(started_at DESC);

-- Session transcripts indexes
CREATE INDEX IF NOT EXISTS idx_session_transcripts_session_id ON session_transcripts(session_id);
CREATE INDEX IF NOT EXISTS idx_session_transcripts_timestamp ON session_transcripts(session_id, timestamp);

-- Session scores indexes
CREATE INDEX IF NOT EXISTS idx_session_scores_session_id ON session_scores(session_id);
CREATE INDEX IF NOT EXISTS idx_session_scores_overall_score ON session_scores(overall_score DESC);

-- ============================================
-- UPDATED_AT TRIGGER FUNCTION
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply trigger to all tables with updated_at
CREATE TRIGGER update_organizations_updated_at BEFORE UPDATE ON organizations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_personas_updated_at BEFORE UPDATE ON personas
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_training_sessions_updated_at BEFORE UPDATE ON training_sessions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_session_scores_updated_at BEFORE UPDATE ON session_scores
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
