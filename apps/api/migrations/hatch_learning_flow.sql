-- Hatch Learning Flow Migration
-- Creates course structure tables, enrollment/progress tables,
-- and adds hatch_required column to profiles and team_invitations.

-- 1. Course structure tables

CREATE TABLE IF NOT EXISTS hatch_courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    version VARCHAR(20) NOT NULL DEFAULT '1.0',
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hatch_modules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID NOT NULL REFERENCES hatch_courses(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    order_index INTEGER NOT NULL DEFAULT 0,
    is_required BOOLEAN NOT NULL DEFAULT TRUE,
    has_milestone_call BOOLEAN NOT NULL DEFAULT FALSE,
    has_assessment_quiz BOOLEAN NOT NULL DEFAULT FALSE,
    milestone_call_config JSONB,
    assessment_quiz_config JSONB,
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hatch_module_content_blocks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module_id UUID NOT NULL REFERENCES hatch_modules(id) ON DELETE CASCADE,
    block_type VARCHAR(64) NOT NULL,
    order_index INTEGER NOT NULL DEFAULT 0,
    title VARCHAR(255),
    content JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Progress tracking tables

CREATE TABLE IF NOT EXISTS hatch_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES hatch_courses(id) ON DELETE CASCADE,
    course_version VARCHAR(20),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'enrolled',
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    graduated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hatch_module_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id UUID NOT NULL REFERENCES hatch_enrollments(id) ON DELETE CASCADE,
    module_id UUID NOT NULL REFERENCES hatch_modules(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'not_started',
    content_blocks_completed JSONB NOT NULL DEFAULT '[]'::jsonb,
    milestone_call_passed BOOLEAN,
    milestone_call_score DOUBLE PRECISION,
    milestone_call_attempts INTEGER NOT NULL DEFAULT 0,
    assessment_quiz_passed BOOLEAN,
    assessment_quiz_score DOUBLE PRECISION,
    assessment_quiz_attempts INTEGER NOT NULL DEFAULT 0,
    time_spent_seconds INTEGER NOT NULL DEFAULT 0,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hatch_quiz_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module_progress_id UUID NOT NULL REFERENCES hatch_module_progress(id) ON DELETE CASCADE,
    quiz_type VARCHAR(20) NOT NULL,
    block_id UUID,
    answers JSONB NOT NULL DEFAULT '[]'::jsonb,
    score DOUBLE PRECISION,
    passed BOOLEAN,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hatch_call_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    module_progress_id UUID NOT NULL REFERENCES hatch_module_progress(id) ON DELETE CASCADE,
    call_type VARCHAR(20) NOT NULL,
    block_id UUID,
    training_session_id UUID REFERENCES training_sessions(id) ON DELETE SET NULL,
    objectives_met JSONB,
    score DOUBLE PRECISION,
    passed BOOLEAN,
    duration_seconds INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Add hatch_required to profiles and team_invitations

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS hatch_required BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE team_invitations ADD COLUMN IF NOT EXISTS hatch_required BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Indexes on FK columns

CREATE INDEX IF NOT EXISTS idx_hatch_courses_organization_id ON hatch_courses(organization_id);
CREATE INDEX IF NOT EXISTS idx_hatch_modules_course_id ON hatch_modules(course_id);
CREATE INDEX IF NOT EXISTS idx_hatch_module_content_blocks_module_id ON hatch_module_content_blocks(module_id);
CREATE INDEX IF NOT EXISTS idx_hatch_enrollments_user_id ON hatch_enrollments(user_id);
CREATE INDEX IF NOT EXISTS idx_hatch_enrollments_course_id ON hatch_enrollments(course_id);
CREATE INDEX IF NOT EXISTS idx_hatch_enrollments_organization_id ON hatch_enrollments(organization_id);
CREATE INDEX IF NOT EXISTS idx_hatch_module_progress_enrollment_id ON hatch_module_progress(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_hatch_module_progress_module_id ON hatch_module_progress(module_id);
CREATE INDEX IF NOT EXISTS idx_hatch_quiz_attempts_module_progress_id ON hatch_quiz_attempts(module_progress_id);
CREATE INDEX IF NOT EXISTS idx_hatch_call_attempts_module_progress_id ON hatch_call_attempts(module_progress_id);
