-- Analytics v2 foundation: hire_date, org timezone, rebuildable rollups.
-- Idempotent. Apply via scripts/apply_analytics_v2_foundation_migration.py

-- ---------------------------------------------------------------------------
-- S0: first-class hire date + organization IANA timezone
-- ---------------------------------------------------------------------------
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS hire_date date;

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS timezone text;

COMMENT ON COLUMN profiles.hire_date IS
  'Employment start date for ramp analytics. Backfilled from enrollment/created_at; editable by admin/owner.';

COMMENT ON COLUMN organizations.timezone IS
  'IANA timezone for location-day aggregation (e.g. America/New_York). Store UTC timestamps; bucket by this TZ.';

-- Backfill hire_date: earliest Hatch enrollment date, else profile created_at::date
UPDATE profiles p
SET hire_date = COALESCE(
  (
    SELECT MIN((e.enrolled_at AT TIME ZONE 'UTC')::date)
    FROM hatch_enrollments e
    WHERE e.user_id = p.id
  ),
  (p.created_at AT TIME ZONE 'UTC')::date
)
WHERE p.hire_date IS NULL
  AND p.created_at IS NOT NULL;

-- Backfill org timezone from owner settings JSON when present and column still null
UPDATE organizations o
SET timezone = COALESCE(
  NULLIF(o.settings #>> '{settings_admin,notifications,global,timezone}', ''),
  NULLIF(o.settings #>> '{timezone}', ''),
  'America/New_York'
)
WHERE o.timezone IS NULL;

CREATE INDEX IF NOT EXISTS ix_profiles_org_hire_date
  ON profiles (organization_id, hire_date)
  WHERE organization_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- S4 schema (empty until writer/backfill): daily + voice session rollups
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS analytics_rep_daily (
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  day date NOT NULL,
  sessions_completed integer NOT NULL DEFAULT 0,
  practice_seconds integer NOT NULL DEFAULT 0,
  scored_sessions integer NOT NULL DEFAULT 0,
  avg_overall_score numeric,
  skill_scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  modules_completed integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  PRIMARY KEY (org_id, user_id, day)
);

CREATE INDEX IF NOT EXISTS ix_analytics_rep_daily_org_day
  ON analytics_rep_daily (org_id, day);

CREATE INDEX IF NOT EXISTS ix_analytics_rep_daily_user_day
  ON analytics_rep_daily (user_id, day);

CREATE TABLE IF NOT EXISTS analytics_voice_session (
  session_id uuid PRIMARY KEY REFERENCES training_sessions(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  ended_at timestamptz NOT NULL,
  wpm numeric,
  fillers_per_min numeric,
  talk_ratio_pct numeric,
  longest_monologue_s numeric,
  latency_median_s numeric,
  dead_air_s numeric,
  dead_air_count integer,
  interruptions integer,
  pitch_var_rel numeric,
  volume_cv numeric,
  audio_quality text NOT NULL DEFAULT 'unknown',
  excluded_reason text,
  filler_top jsonb NOT NULL DEFAULT '[]'::jsonb,
  metrics_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS ix_analytics_voice_session_org_ended
  ON analytics_voice_session (org_id, ended_at);

CREATE INDEX IF NOT EXISTS ix_analytics_voice_session_user_ended
  ON analytics_voice_session (user_id, ended_at);

CREATE INDEX IF NOT EXISTS ix_analytics_voice_session_included
  ON analytics_voice_session (org_id, ended_at)
  WHERE excluded_reason IS NULL;
