-- pending_review status for HITL admin gate

DO $$ BEGIN
    ALTER TYPE workplace_intelligence_run_status ADD VALUE 'pending_review';
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
