-- Admin overview hero-chart preference persistence (per user × dealership).

CREATE TABLE IF NOT EXISTS dashboard_chart_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    dealership_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    selected_metrics TEXT[] NOT NULL DEFAULT '{}',
    time_window TEXT NOT NULL DEFAULT '90d',
    custom_window_start DATE,
    custom_window_end DATE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT dashboard_chart_preferences_window_check CHECK (
        time_window IN ('30d', '90d', 'ytd', 'custom')
    ),
    CONSTRAINT dashboard_chart_preferences_user_dealership_uq UNIQUE (user_id, dealership_id)
);

CREATE INDEX IF NOT EXISTS ix_dashboard_chart_preferences_dealership
    ON dashboard_chart_preferences (dealership_id);