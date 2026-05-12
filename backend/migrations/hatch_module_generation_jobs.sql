-- Async DNA → course module generation jobs (SQS worker updates status).
CREATE TABLE IF NOT EXISTS hatch_module_generation_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    initiated_by_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    status VARCHAR(32) NOT NULL DEFAULT 'queued',
    error_detail TEXT,
    result_course_id UUID REFERENCES hatch_courses(id) ON DELETE SET NULL,
    modules_count INT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_hatch_mod_gen_jobs_org ON hatch_module_generation_jobs(organization_id);
CREATE INDEX IF NOT EXISTS ix_hatch_mod_gen_jobs_org_status
    ON hatch_module_generation_jobs(organization_id, status);
