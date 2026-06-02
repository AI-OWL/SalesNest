-- Persisted async jobs for Library → Hatch course generation (survives navigation & server restarts).
CREATE TABLE IF NOT EXISTS hatch_library_course_generation_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    initiated_by_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES hatch_courses(id) ON DELETE CASCADE,
    status VARCHAR(32) NOT NULL DEFAULT 'queued',
    progress_pct INT NOT NULL DEFAULT 0,
    current_step INT NOT NULL DEFAULT 0,
    step_label TEXT,
    error_detail TEXT,
    content_warning TEXT,
    module_count INT,
    modules_with_lessons INT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_hatch_lib_course_jobs_org
    ON hatch_library_course_generation_jobs(organization_id);

CREATE INDEX IF NOT EXISTS ix_hatch_lib_course_jobs_org_status
    ON hatch_library_course_generation_jobs(organization_id, status);

CREATE INDEX IF NOT EXISTS ix_hatch_lib_course_jobs_course
    ON hatch_library_course_generation_jobs(course_id);
