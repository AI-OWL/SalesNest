-- Practice Desk chats, one row per account. Never shared: every read and write is keyed by the caller.

CREATE TABLE IF NOT EXISTS open_house_desk_states (
    user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    state JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
