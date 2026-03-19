-- ─────────────────────────────────────────────────────────────────────────────
-- Power-Up Shop Schema + Seed Data
-- Safe to re-run (all statements use IF NOT EXISTS / ON CONFLICT DO NOTHING)
-- ─────────────────────────────────────────────────────────────────────────────

-- Power-up catalog (static seed, not user-specific)
CREATE TABLE IF NOT EXISTS powerup_catalog (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL,
  description       TEXT NOT NULL,
  category          TEXT NOT NULL CHECK (category IN ('protection','training','boost','social','cosmetic')),
  xp_cost           INTEGER NOT NULL,
  max_holdable      INTEGER NOT NULL DEFAULT 3,
  is_permanent      BOOLEAN DEFAULT FALSE,
  requires_streak   INTEGER DEFAULT 0,
  icon_emoji        TEXT,
  badge_label       TEXT,
  badge_color       TEXT,
  sort_order        INTEGER DEFAULT 0,
  is_active         BOOLEAN DEFAULT TRUE,
  created_at        TIMESTAMP DEFAULT NOW()
);

-- Per-user inventory (DB-backed; current runtime uses in-memory store)
CREATE TABLE IF NOT EXISTS user_inventory (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL,
  powerup_id      TEXT NOT NULL REFERENCES powerup_catalog(id),
  quantity        INTEGER NOT NULL DEFAULT 0,
  acquired_at     TIMESTAMP DEFAULT NOW(),
  updated_at      TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, powerup_id)
);
CREATE INDEX IF NOT EXISTS idx_inventory_user ON user_inventory(user_id);

-- Transaction log (every purchase and use)
CREATE TABLE IF NOT EXISTS powerup_transactions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL,
  powerup_id      TEXT NOT NULL,
  action          TEXT NOT NULL CHECK (action IN ('purchase','use','expire')),
  quantity        INTEGER DEFAULT 1,
  xp_spent        INTEGER DEFAULT 0,
  metadata        JSONB DEFAULT '{}',
  created_at      TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ptx_user ON powerup_transactions(user_id, created_at DESC);

-- Active effects (booster timers, freeze, visibility)
CREATE TABLE IF NOT EXISTS active_powerup_effects (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL,
  powerup_id      TEXT NOT NULL,
  effect_type     TEXT NOT NULL,
  effect_value    JSONB DEFAULT '{}',
  expires_at      TIMESTAMP NOT NULL,
  created_at      TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, effect_type)
);
CREATE INDEX IF NOT EXISTS idx_effects_user    ON active_powerup_effects(user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_effects_expiry  ON active_powerup_effects(expires_at);

-- ─── Seed catalog ─────────────────────────────────────────────────────────────
INSERT INTO powerup_catalog (id, name, description, category, xp_cost, max_holdable,
  is_permanent, requires_streak, icon_emoji, badge_label, badge_color, sort_order) VALUES

('streak_freeze',    'Streak Freeze',
  'Automatically protects your streak for 1 missed day. Applied automatically when you miss.',
  'protection', 200, 3, false, 0, '❄️', 'Most popular', 'blue', 1),

('grace_day',        'Grace Day',
  'Restore a streak that was broken within the last 24 hours. One-time use per 7 days.',
  'protection', 100, 1, false, 0, '🛡️', null, null, 2),

('xp_booster_1h',   'XP Booster (1hr)',
  'Earn 2× XP on all calls for the next 60 minutes. Activate from your inventory.',
  'boost', 150, 3, false, 0, '⚡', 'Popular', 'gold', 3),

('persona_hint',     'Persona Hint',
  'Reveals the persona''s single biggest weakness before your call starts. Use wisely.',
  'training', 75, 5, false, 0, '💡', null, null, 4),

('difficulty_drop',  'Difficulty Reset',
  'Resets a call to Level 1 difficulty for safe practice without affecting your streak.',
  'training', 50, 5, false, 0, '🔄', 'Best value', 'green', 5),

('battle_ticket',    'Battle Ticket',
  'Enter a battle challenge without needing a direct teammate invitation.',
  'social', 100, 3, false, 0, '⚔️', null, null, 6),

('leaderboard_boost','Visibility Boost',
  'Your leaderboard row glows gold for 24 hours. Stand out to managers and peers.',
  'social', 300, 1, false, 0, '🏆', null, null, 7),

('gold_frame',       'Gold Frame',
  'Permanent gold animated border around your avatar. Shown everywhere in the app.',
  'cosmetic', 500, 1, true, 0, '🥇', 'Permanent', 'gold', 8),

('fire_frame',       'Fire Frame',
  'Animated flame border around your avatar. Requires a 30-day streak to unlock.',
  'cosmetic', 800, 1, true, 30, '🔥', 'Legendary', 'red', 9)

ON CONFLICT (id) DO NOTHING;
