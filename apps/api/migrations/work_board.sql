-- Work Board: tracked tasks for admin/rep actions (course & scenario assignment,
-- unassigned-work alerts, and ad-hoc manual tasks).

CREATE TABLE IF NOT EXISTS work_board_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    kind VARCHAR(32) NOT NULL,
    title VARCHAR(512) NOT NULL,
    description TEXT,
    status VARCHAR(16) NOT NULL DEFAULT 'todo',
    priority VARCHAR(16) NOT NULL DEFAULT 'normal',
    assignee_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    source_course_id UUID REFERENCES hatch_courses(id) ON DELETE CASCADE,
    source_scenario_id UUID REFERENCES playground_scenarios(id) ON DELETE CASCADE,
    source_enrollment_id UUID REFERENCES hatch_enrollments(id) ON DELETE CASCADE,
    source_assignment_id UUID REFERENCES playground_scenario_assignments(id) ON DELETE CASCADE,
    action_url VARCHAR(512),
    action_label VARCHAR(128),
    due_date DATE,
    auto_generated BOOLEAN NOT NULL DEFAULT false,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_work_board_items_org_status
    ON work_board_items (organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_work_board_items_assignee
    ON work_board_items (assignee_id, status);

CREATE INDEX IF NOT EXISTS idx_work_board_items_created_by
    ON work_board_items (created_by, status);

-- One open "nobody's enrolled" alert per course / scenario at a time.
CREATE UNIQUE INDEX IF NOT EXISTS uq_work_board_course_unassigned_open
    ON work_board_items (organization_id, source_course_id)
    WHERE kind = 'course_unassigned' AND status != 'done';

CREATE UNIQUE INDEX IF NOT EXISTS uq_work_board_scenario_unassigned_open
    ON work_board_items (organization_id, source_scenario_id)
    WHERE kind = 'scenario_unassigned' AND status != 'done';

-- One tracked item per enrollment / per scenario-assignment.
CREATE UNIQUE INDEX IF NOT EXISTS uq_work_board_course_assignment
    ON work_board_items (source_enrollment_id)
    WHERE kind = 'course_assignment' AND source_enrollment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_work_board_scenario_assignment
    ON work_board_items (source_assignment_id)
    WHERE kind = 'scenario_assignment' AND source_assignment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS work_board_digest_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_work_board_digest_log_profile
    ON work_board_digest_log (profile_id, sent_at DESC);
