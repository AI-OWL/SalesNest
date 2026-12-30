-- Morning huddle: inventory, call review state, huddle assignments, digest schedule.
-- A "rooftop" is an organization (one dealership).

CREATE TABLE IF NOT EXISTS inventory_units (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rooftop_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    vin VARCHAR(32) NOT NULL,
    year INTEGER NOT NULL,
    make VARCHAR(80) NOT NULL,
    model VARCHAR(120) NOT NULL,
    trim VARCHAR(120),
    days_on_lot INTEGER NOT NULL DEFAULT 0 CHECK (days_on_lot >= 0),
    spiff_bonus NUMERIC(10, 2) CHECK (spiff_bonus >= 0),
    status VARCHAR(16) NOT NULL DEFAULT 'available'
        CHECK (status IN ('available', 'sold', 'pending')),
    walkaround_scenario_id UUID REFERENCES playground_scenarios(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_inventory_units_vin UNIQUE (rooftop_id, vin)
);
CREATE INDEX IF NOT EXISTS idx_inventory_units_aging
    ON inventory_units (rooftop_id, status, days_on_lot DESC);

-- Review state for a captured call. Flags are derived from unified_sessions.ai_analysis;
-- a row is written when a manager acts on the call.
CREATE TABLE IF NOT EXISTS call_evaluations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL UNIQUE REFERENCES unified_sessions(id) ON DELETE CASCADE,
    rooftop_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    overall_score INTEGER,
    flagged BOOLEAN NOT NULL DEFAULT false,
    flag_reason VARCHAR(255),
    reviewed_by_manager BOOLEAN NOT NULL DEFAULT false,
    reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_call_evaluations_open
    ON call_evaluations (rooftop_id, flagged, reviewed_by_manager);

CREATE TABLE IF NOT EXISTS roleplay_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rooftop_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    scenario_id UUID NOT NULL REFERENCES playground_scenarios(id) ON DELETE CASCADE,
    rep_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    assigned_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    source_type VARCHAR(16) NOT NULL
        CHECK (source_type IN ('huddle_drill', 'aging_unit', 'call_capture')),
    assigned_on DATE NOT NULL, -- calendar day in the rooftop's timezone
    due_date TIMESTAMPTZ NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'assigned'
        CHECK (status IN ('assigned', 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_roleplay_assignments_daily UNIQUE (scenario_id, rep_id, assigned_on)
);
CREATE INDEX IF NOT EXISTS idx_roleplay_assignments_day
    ON roleplay_assignments (rooftop_id, assigned_on);

CREATE TABLE IF NOT EXISTS rooftop_settings (
    rooftop_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    huddle_digest_time TIME NOT NULL DEFAULT '08:00',
    timezone VARCHAR(64) NOT NULL DEFAULT 'America/Chicago',
    digest_enabled BOOLEAN NOT NULL DEFAULT true,
    last_digest_on DATE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Defense in depth; the API is the only reader/writer.
ALTER TABLE inventory_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE call_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE roleplay_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooftop_settings ENABLE ROW LEVEL SECURITY;
