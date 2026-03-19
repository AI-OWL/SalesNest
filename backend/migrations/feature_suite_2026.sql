-- ============================================================
-- SalesNest Feature Suite 2026 — Database Migrations
-- Run once against your Supabase / PostgreSQL instance
-- ============================================================

-- ── Feature 1: Emotion Heatmap ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS call_emotions (
  call_id         UUID NOT NULL,
  ts_ms           BIGINT NOT NULL,
  confidence      FLOAT,
  hesitation      FLOAT,
  energy          FLOAT,
  warmth          FLOAT,
  stress          FLOAT,
  PRIMARY KEY (call_id, ts_ms)
);
CREATE INDEX IF NOT EXISTS idx_call_emotions_call ON call_emotions(call_id, ts_ms ASC);

CREATE TABLE IF NOT EXISTS call_ocean_scores (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id         UUID,
  user_id         UUID,
  persona_id      UUID,
  ocean_score     INTEGER,
  grade           CHAR(1),
  strongest_dim   TEXT,
  weakest_dim     TEXT,
  feedback        JSONB,
  dimension_avgs  JSONB,
  created_at      TIMESTAMP DEFAULT NOW()
);

-- ── Feature 2 / 12: Voice Mirror ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS voice_profiles (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID,
  call_id             UUID,
  wpm                 FLOAT,
  filler_rate         FLOAT,
  pitch_variance      FLOAT,
  avg_pause_ms        INTEGER,
  energy_consistency  FLOAT,
  created_at          TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_voice_profiles_user ON voice_profiles(user_id, created_at DESC);

-- ── Feature 5: Daily Challenge ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS daily_challenges (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_date  DATE UNIQUE NOT NULL,
  title           TEXT NOT NULL,
  scenario_brief  TEXT NOT NULL,
  persona_id      UUID,
  persona_snapshot JSONB,
  difficulty      INTEGER DEFAULT 3,
  xp_reward       INTEGER DEFAULT 200,
  bonus_xp_top3   INTEGER DEFAULT 500,
  created_at      TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daily_challenge_attempts (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id    UUID REFERENCES daily_challenges(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL,
  call_id         UUID,
  score           INTEGER,
  ocean_score     INTEGER,
  duration_sec    INTEGER,
  rank            INTEGER,
  xp_earned       INTEGER,
  submitted_at    TIMESTAMP DEFAULT NOW(),
  UNIQUE(challenge_id, user_id)
);

-- ── Feature 6: Skill Radar ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS user_skill_profiles (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL,
  empathy              INTEGER DEFAULT 0,
  confidence           INTEGER DEFAULT 0,
  objection_handling   INTEGER DEFAULT 0,
  clarity              INTEGER DEFAULT 0,
  pacing               INTEGER DEFAULT 0,
  active_listening     INTEGER DEFAULT 0,
  closing              INTEGER DEFAULT 0,
  rapport              INTEGER DEFAULT 0,
  computed_at          TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_skill_profiles_user ON user_skill_profiles(user_id, computed_at DESC);

-- ── Feature 7: AI Coach Chat ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS call_coach_chats (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id     UUID NOT NULL,
  user_id     UUID NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content     TEXT NOT NULL,
  created_at  TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_coach_chats_call ON call_coach_chats(call_id, created_at ASC);

-- ── Feature 8: Power-Up Shop ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS user_inventory (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL,
  powerup_id    TEXT NOT NULL,
  quantity      INTEGER DEFAULT 0,
  acquired_at   TIMESTAMP DEFAULT NOW(),
  expires_at    TIMESTAMP,
  UNIQUE(user_id, powerup_id)
);

CREATE TABLE IF NOT EXISTS powerup_transactions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL,
  powerup_id  TEXT,
  action      TEXT CHECK (action IN ('purchase', 'use')),
  xp_spent    INTEGER DEFAULT 0,
  created_at  TIMESTAMP DEFAULT NOW()
);

-- ── Feature 9: Certifications ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS user_certifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL,
  track_id        TEXT NOT NULL,
  track_name      TEXT NOT NULL,
  certificate_hash TEXT UNIQUE NOT NULL,
  avg_score       FLOAT,
  calls_completed INTEGER,
  issued_at       TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, track_id)
);

-- ── Feature 3: Difficulty Progression ────────────────────────────────────────

CREATE TABLE IF NOT EXISTS call_difficulty_history (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id     UUID NOT NULL,
  user_id     UUID NOT NULL,
  ts_sec      INTEGER NOT NULL,
  level       INTEGER NOT NULL CHECK (level BETWEEN 1 AND 5),
  direction   TEXT CHECK (direction IN ('up', 'down', 'initial')),
  created_at  TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_difficulty_history_call ON call_difficulty_history(call_id, ts_sec ASC);
