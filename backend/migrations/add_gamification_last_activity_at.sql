-- Snapchat-style streak: streak breaks if no activity within 24 hours.
-- Add last_activity_at so we can compute streak_ends_at and enforce 24h window.
ALTER TABLE user_gamification
ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ;

COMMENT ON COLUMN user_gamification.last_activity_at IS 'Last login or training activity (UTC); streak resets if now - last_activity_at > 24h';
