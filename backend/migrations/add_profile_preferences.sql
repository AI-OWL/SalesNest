-- Add preference columns to profiles table
-- Run this in Supabase SQL Editor

ALTER TABLE profiles
ADD COLUMN IF NOT EXISTS show_on_leaderboard BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS profile_visibility TEXT DEFAULT 'public' CHECK (profile_visibility IN ('public', 'private')),
ADD COLUMN IF NOT EXISTS share_statistics BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS default_difficulty TEXT DEFAULT 'intermediate' CHECK (default_difficulty IN ('beginner', 'intermediate', 'advanced')),
ADD COLUMN IF NOT EXISTS preferred_industries JSONB DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS session_duration_preference INTEGER DEFAULT 15,
ADD COLUMN IF NOT EXISTS daily_reminders BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS achievement_notifications BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS milestone_alerts BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS theme TEXT DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
ADD COLUMN IF NOT EXISTS show_streak BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS show_success_rate BOOLEAN DEFAULT true;

-- Add comments for documentation
COMMENT ON COLUMN profiles.show_on_leaderboard IS 'Whether user appears on public leaderboards';
COMMENT ON COLUMN profiles.profile_visibility IS 'Profile visibility: public or private';
COMMENT ON COLUMN profiles.share_statistics IS 'Whether to share call statistics publicly';
COMMENT ON COLUMN profiles.default_difficulty IS 'Default training difficulty level';
COMMENT ON COLUMN profiles.preferred_industries IS 'Array of preferred industry sectors';
COMMENT ON COLUMN profiles.session_duration_preference IS 'Preferred session duration in minutes';
COMMENT ON COLUMN profiles.daily_reminders IS 'Enable daily practice reminders';
COMMENT ON COLUMN profiles.achievement_notifications IS 'Enable achievement notifications';
COMMENT ON COLUMN profiles.milestone_alerts IS 'Enable progress milestone alerts';
COMMENT ON COLUMN profiles.theme IS 'UI theme preference';
COMMENT ON COLUMN profiles.show_streak IS 'Show streak counter in UI';
COMMENT ON COLUMN profiles.show_success_rate IS 'Show success rate percentage in UI';


