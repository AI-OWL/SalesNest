-- Remove raw message body column (PII policy: only body_redacted is stored)

ALTER TABLE workplace_events DROP COLUMN IF EXISTS body_text;
