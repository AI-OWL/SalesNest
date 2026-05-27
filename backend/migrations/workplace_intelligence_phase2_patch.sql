-- Add pending_review status for HITL admin gate (alias of awaiting_review in docs)

DO $$ BEGIN
    ALTER TYPE workplace_intelligence_run_status ADD VALUE 'pending_review';
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TYPE workplace_intelligence_run_status ADD VALUE 'discarded';
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
