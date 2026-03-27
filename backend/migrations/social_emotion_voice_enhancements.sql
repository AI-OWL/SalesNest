-- Social snapshots, emotion profiles, persona voice enrichment.
-- Apply manually against Postgres (Supabase SQL editor or psql).
-- Existing tables/columns are not dropped or renamed.

CREATE TABLE IF NOT EXISTS social_profile_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    snapshot_json JSONB NOT NULL,
    scraped_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_social_profile_snapshots_lead_id
    ON social_profile_snapshots(lead_id);
CREATE INDEX IF NOT EXISTS ix_social_profile_snapshots_scraped_at
    ON social_profile_snapshots(scraped_at DESC);

CREATE TABLE IF NOT EXISTS emotion_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
    valence DOUBLE PRECISION,
    arousal DOUBLE PRECISION,
    dominance DOUBLE PRECISION,
    joy DOUBLE PRECISION,
    sadness DOUBLE PRECISION,
    anger DOUBLE PRECISION,
    fear DOUBLE PRECISION,
    surprise DOUBLE PRECISION,
    disgust DOUBLE PRECISION,
    neutral DOUBLE PRECISION,
    sentiment_positive DOUBLE PRECISION,
    sentiment_negative DOUBLE PRECISION,
    sentiment_neutral DOUBLE PRECISION,
    dominant_emotion VARCHAR(64),
    emotion_trajectory JSONB,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_emotion_profiles_lead_id UNIQUE (lead_id)
);

CREATE INDEX IF NOT EXISTS ix_emotion_profiles_lead_id ON emotion_profiles(lead_id);

ALTER TABLE personas
    ADD COLUMN IF NOT EXISTS emotion_profile_id UUID REFERENCES emotion_profiles(id) ON DELETE SET NULL;
ALTER TABLE personas
    ADD COLUMN IF NOT EXISTS vad_valence DOUBLE PRECISION;
ALTER TABLE personas
    ADD COLUMN IF NOT EXISTS vad_arousal DOUBLE PRECISION;
ALTER TABLE personas
    ADD COLUMN IF NOT EXISTS vad_dominance DOUBLE PRECISION;
ALTER TABLE personas
    ADD COLUMN IF NOT EXISTS dominant_emotion VARCHAR(64);
ALTER TABLE personas
    ADD COLUMN IF NOT EXISTS emotion_trajectory JSONB;
