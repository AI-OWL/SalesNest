-- Practice Desk: chat-style shell over Open House Practice.
-- Depends on open_house.sql. Users are profiles, dealerships/brokerages are organizations,
-- and scored practice lives on training_sessions (listing_id). Nothing here duplicates
-- listing status, facts, briefs, or scores; the desk only links to them.

-- Facts keep a human-readable origin (file name + page, page host, "MLS feed").
ALTER TABLE listing_facts ADD COLUMN IF NOT EXISTS source_detail TEXT;

-- Normalized address used to match two reps' sessions onto one listing row.
ALTER TABLE listings ADD COLUMN IF NOT EXISTS address_key TEXT;
CREATE INDEX IF NOT EXISTS ix_listings_org_address_key ON listings (org_id, address_key)
    WHERE address_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_listings_org_mls_id ON listings (org_id, mls_id)
    WHERE mls_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS practice_desk_folders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT practice_desk_folders_name_nonempty CHECK (btrim(name) <> '')
);

CREATE INDEX IF NOT EXISTS ix_practice_desk_folders_owner ON practice_desk_folders (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS practice_desk_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    title TEXT,
    -- 'user' once renamed by hand; auto-titling only writes while this is 'auto'.
    title_source TEXT NOT NULL DEFAULT 'auto',
    domain_type TEXT NOT NULL DEFAULT 'real_estate_listing',
    status TEXT NOT NULL DEFAULT 'draft',
    status_detail TEXT,
    folder_id UUID REFERENCES practice_desk_folders(id) ON DELETE SET NULL,
    -- Polymorphic by domain_type. real_estate_listing -> listings.id (enforced in the service).
    linked_domain_entity_id UUID,
    ingest_state JSONB NOT NULL DEFAULT '{}'::jsonb,
    forked_from_session_id UUID REFERENCES practice_desk_sessions(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Delete in the UI sets this. Scored training_sessions and listings are never removed.
    archived_at TIMESTAMPTZ,
    CONSTRAINT practice_desk_sessions_title_source_check CHECK (title_source IN ('auto', 'user')),
    CONSTRAINT practice_desk_sessions_domain_check CHECK (
        domain_type IN ('real_estate_listing', 'auto_dealership_offer', 'generic')
    ),
    CONSTRAINT practice_desk_sessions_status_check CHECK (
        status IN ('draft', 'verifying', 'ready', 'stale', 'historical', 'archived')
    )
);

CREATE INDEX IF NOT EXISTS ix_practice_desk_sessions_owner ON practice_desk_sessions (owner_id, updated_at DESC)
    WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_practice_desk_sessions_entity ON practice_desk_sessions (linked_domain_entity_id)
    WHERE linked_domain_entity_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS practice_desk_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES practice_desk_sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    stage TEXT NOT NULL,
    content JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT practice_desk_messages_role_check CHECK (role IN ('user_input', 'system_stage_result')),
    CONSTRAINT practice_desk_messages_stage_check CHECK (
        stage IN ('library', 'facts', 'verify', 'practice', 'history')
    )
);

CREATE INDEX IF NOT EXISTS ix_practice_desk_messages_session ON practice_desk_messages (session_id, created_at);

-- Extracted text from composer uploads. Read by the ingestion job via attached_file_id.
CREATE TABLE IF NOT EXISTS practice_desk_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    content_type TEXT,
    text_content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Teammate shares. shared_with NULL means anyone in the same organization.
CREATE TABLE IF NOT EXISTS practice_desk_shares (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES practice_desk_sessions(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    shared_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    shared_with UUID REFERENCES profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_practice_desk_shares_session ON practice_desk_shares (session_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_practice_desk_shares_target
    ON practice_desk_shares (session_id, coalesce(shared_with, '00000000-0000-0000-0000-000000000000'::uuid));

-- Simple named groups of reps inside one organization.
CREATE TABLE IF NOT EXISTS rep_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT rep_groups_name_nonempty CHECK (btrim(name) <> '')
);

CREATE INDEX IF NOT EXISTS ix_rep_groups_org ON rep_groups (org_id);

CREATE TABLE IF NOT EXISTS rep_group_members (
    group_id UUID NOT NULL REFERENCES rep_groups(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, profile_id)
);

CREATE TABLE IF NOT EXISTS practice_desk_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES practice_desk_sessions(id) ON DELETE CASCADE,
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    listing_id UUID REFERENCES listings(id) ON DELETE SET NULL,
    assigned_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    assigned_to_group_id UUID NOT NULL REFERENCES rep_groups(id) ON DELETE CASCADE,
    due_at TIMESTAMPTZ,
    overdue_notified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_practice_desk_assignments_org ON practice_desk_assignments (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_practice_desk_assignments_due ON practice_desk_assignments (due_at)
    WHERE due_at IS NOT NULL AND overdue_notified_at IS NULL;

-- One row per rep. Archiving the rep's own chat never touches this row.
CREATE TABLE IF NOT EXISTS practice_desk_assignment_completions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assignment_id UUID NOT NULL REFERENCES practice_desk_assignments(id) ON DELETE CASCADE,
    rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    rep_session_id UUID REFERENCES practice_desk_sessions(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'not_started',
    best_score INT,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT practice_desk_completions_status_check CHECK (
        status IN ('not_started', 'in_progress', 'completed')
    ),
    CONSTRAINT practice_desk_completions_unique UNIQUE (assignment_id, rep_id)
);

CREATE INDEX IF NOT EXISTS ix_practice_desk_completions_rep ON practice_desk_assignment_completions (rep_id);
