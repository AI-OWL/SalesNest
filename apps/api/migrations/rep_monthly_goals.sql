-- Self-reported monthly sales progress for sales reps (overview "Your monthly goal").

CREATE TABLE IF NOT EXISTS rep_monthly_goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    year INTEGER NOT NULL,
    month INTEGER NOT NULL,
    sales_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    target_amount NUMERIC(14, 2) NOT NULL DEFAULT 100000,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT rep_monthly_goals_month_chk CHECK (month >= 1 AND month <= 12),
    CONSTRAINT rep_monthly_goals_year_chk CHECK (year >= 2000 AND year <= 2100),
    CONSTRAINT rep_monthly_goals_sales_chk CHECK (sales_amount >= 0),
    CONSTRAINT rep_monthly_goals_target_chk CHECK (target_amount > 0),
    CONSTRAINT uq_rep_monthly_goals_user_month UNIQUE (organization_id, user_id, year, month)
);

CREATE INDEX IF NOT EXISTS idx_rep_monthly_goals_org_user
    ON rep_monthly_goals (organization_id, user_id, year DESC, month DESC);
