-- Open House Practice. Listing status can only be written with an MLS feed
-- source or a logged admin override. Manual, pasted, and PDF input never qualifies.

CREATE TABLE IF NOT EXISTS listings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    address TEXT NOT NULL,
    mls_id TEXT,
    feed_source TEXT,
    status TEXT NOT NULL DEFAULT 'unknown',
    open_house_authorized BOOLEAN NOT NULL DEFAULT false,
    last_verified_at TIMESTAMPTZ,
    verification_source TEXT NOT NULL,
    raw_feed_payload JSONB,
    override_actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    override_reason TEXT,
    upcoming_open_house_at TIMESTAMPTZ,
    prep_notified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT listings_status_check CHECK (
        status IN (
            'active', 'coming_soon', 'pending', 'contingent',
            'closed', 'withdrawn', 'expired', 'unknown'
        )
    ),
    CONSTRAINT listings_verification_source_check CHECK (
        verification_source IN ('mls_feed', 'manual_admin_override')
    )
);

CREATE INDEX IF NOT EXISTS ix_listings_org_created ON listings (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_listings_upcoming ON listings (upcoming_open_house_at)
    WHERE upcoming_open_house_at IS NOT NULL;

CREATE OR REPLACE FUNCTION listings_guard_status_source()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.verification_source IS NULL
       OR NEW.verification_source NOT IN ('mls_feed', 'manual_admin_override') THEN
        RAISE EXCEPTION 'listing status requires verification_source mls_feed or manual_admin_override';
    END IF;
    IF NEW.verification_source = 'manual_admin_override'
       AND (NEW.override_actor_id IS NULL OR btrim(coalesce(NEW.override_reason, '')) = '') THEN
        RAISE EXCEPTION 'manual_admin_override requires override_actor_id and override_reason';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS listings_status_source_guard ON listings;
CREATE TRIGGER listings_status_source_guard
    BEFORE INSERT OR UPDATE ON listings
    FOR EACH ROW
    EXECUTE FUNCTION listings_guard_status_source();

CREATE TABLE IF NOT EXISTS listing_facts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    field_group TEXT NOT NULL,
    field_key TEXT NOT NULL,
    field_value TEXT,
    source TEXT NOT NULL,
    verified_at TIMESTAMPTZ,
    uploaded_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    visibility TEXT NOT NULL DEFAULT 'brief_visible',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT listing_facts_group_check CHECK (
        field_group IN ('identity', 'property', 'area', 'agent_notes')
    ),
    CONSTRAINT listing_facts_source_check CHECK (
        source IN ('mls_feed', 'agent_upload', 'agent_note', 'not_verified')
    ),
    CONSTRAINT listing_facts_visibility_check CHECK (
        visibility IN ('internal_only', 'brief_visible')
    ),
    CONSTRAINT listing_facts_uploader_check CHECK (
        (source IN ('agent_upload', 'agent_note') AND uploaded_by IS NOT NULL)
        OR source NOT IN ('agent_upload', 'agent_note')
    ),
    CONSTRAINT listing_facts_listing_key_unique UNIQUE (listing_id, field_key)
);

CREATE TABLE IF NOT EXISTS briefs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    version INT NOT NULL,
    status TEXT NOT NULL,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    snapshot_listing_facts JSONB NOT NULL DEFAULT '[]'::jsonb,
    property_overview_text TEXT NOT NULL,
    area_overview_text TEXT NOT NULL,
    buyer_needs_text TEXT NOT NULL,
    questions_to_verify TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    CONSTRAINT briefs_status_check CHECK (status IN ('fresh', 'stale')),
    CONSTRAINT briefs_listing_version_unique UNIQUE (listing_id, version)
);

CREATE TABLE IF NOT EXISTS open_house_scenarios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    archetype TEXT NOT NULL,
    paired_archetype TEXT,
    focus_dimension TEXT,
    visitor_goal TEXT NOT NULL,
    surface_concern TEXT NOT NULL,
    hidden_priority TEXT NOT NULL,
    factual_answer_boundaries TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    acceptable_next_steps TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT open_house_scenarios_archetype_check CHECK (
        archetype IN (
            'price_vs_size', 'payment_shock', 'condition_worry', 'aging_systems',
            'utility_cost', 'one_bath_no_garage', 'neighborhood_schools',
            'addition_potential', 'rental_potential', 'has_other_agent',
            'info_only_no_contact', 'poor_fit_discovered', 'status_changed_mid_event'
        )
    )
);

CREATE INDEX IF NOT EXISTS ix_open_house_scenarios_listing ON open_house_scenarios (listing_id, generated_at DESC);

-- Real visitor feedback. Never joined into scenario generation or practice scoring.
CREATE TABLE IF NOT EXISTS real_visitor_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    visitor_priorities TEXT,
    liked_features TEXT,
    concerns TEXT,
    property_fit_assessment TEXT,
    questions_to_research TEXT,
    representation_status TEXT NOT NULL DEFAULT 'unknown',
    preferred_contact_method TEXT NOT NULL DEFAULT 'none',
    consented_to_next_step BOOLEAN NOT NULL DEFAULT false,
    consent_detail TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT real_visitor_notes_representation_check CHECK (
        representation_status IN ('has_agent', 'no_agent', 'unknown')
    ),
    CONSTRAINT real_visitor_notes_contact_check CHECK (
        preferred_contact_method IN ('email', 'call', 'text', 'none')
    )
);

CREATE INDEX IF NOT EXISTS ix_real_visitor_notes_listing ON real_visitor_notes (listing_id, created_at DESC);

-- Written only after consented_to_next_step and a non-empty consent_detail.
-- This is an explicit next step, not a CRM contact and not a marketing enrollment.
CREATE TABLE IF NOT EXISTS open_house_next_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    note_id UUID NOT NULL REFERENCES real_visitor_notes(id) ON DELETE CASCADE,
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    consent_detail TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT open_house_next_steps_consent_nonempty CHECK (btrim(consent_detail) <> '')
);

CREATE TABLE IF NOT EXISTS listing_status_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    previous_status TEXT,
    new_status TEXT NOT NULL,
    verification_source TEXT NOT NULL,
    eligible BOOLEAN NOT NULL,
    reason TEXT NOT NULL,
    actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE training_sessions ADD COLUMN IF NOT EXISTS listing_id UUID REFERENCES listings(id) ON DELETE SET NULL;
ALTER TABLE training_sessions ADD COLUMN IF NOT EXISTS brief_version_used INT;
ALTER TABLE training_sessions ADD COLUMN IF NOT EXISTS open_house_scenario_id UUID REFERENCES open_house_scenarios(id) ON DELETE SET NULL;
ALTER TABLE training_sessions ADD COLUMN IF NOT EXISTS open_house_mode TEXT;
ALTER TABLE training_sessions ADD COLUMN IF NOT EXISTS open_house_scores JSONB;
ALTER TABLE training_sessions ADD COLUMN IF NOT EXISTS open_house_weakest_dimension TEXT;

CREATE INDEX IF NOT EXISTS ix_training_sessions_listing_id ON training_sessions (listing_id);
