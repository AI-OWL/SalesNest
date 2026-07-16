-- Standardize Hatch module editorial state as draft/ready.
-- Course publication remains controlled independently by hatch_courses.status.

UPDATE hatch_modules
SET status = CASE
    WHEN status IN ('ready', 'published') THEN 'ready'
    ELSE 'draft'
END
WHERE status NOT IN ('draft', 'ready');

DO $$
BEGIN
    IF to_regclass('public.hatch_module_snapshots') IS NOT NULL THEN
        UPDATE hatch_module_snapshots
        SET module_data = jsonb_set(
            module_data,
            '{status}',
            to_jsonb((
                CASE
                    WHEN module_data->>'status' IN ('ready', 'published') THEN 'ready'
                    ELSE 'draft'
                END
            )::text),
            true
        )
        WHERE module_data ? 'status'
          AND module_data->>'status' NOT IN ('draft', 'ready');
    END IF;
END
$$;

ALTER TABLE hatch_modules
    DROP CONSTRAINT IF EXISTS hatch_modules_status_check;

ALTER TABLE hatch_modules
    ADD CONSTRAINT hatch_modules_status_check
    CHECK (status IN ('draft', 'ready'));
