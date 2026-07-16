-- Dedupe hatch_enrollments on (user_id, course_id), then enforce uniqueness.
-- Root cause: ensure_enrollment_for_course inserted a second row when only a
-- graduated enrollment existed for the same pair.
--
-- Keep rule per duplicate group:
--   1. Prefer any row with completed_at set (real completion).
--   2. Else keep the most recently created row.
-- Progress / placement rows on discarded enrollments are reassigned to the
-- survivor when the survivor lacks that module_id (or placement link); otherwise
-- the discarded child rows are deleted before the enrollment is removed.

BEGIN;

-- Survivor per (user_id, course_id) when duplicates exist
CREATE TEMP TABLE _he_dup_keep ON COMMIT DROP AS
WITH ranked AS (
    SELECT
        id,
        user_id,
        course_id,
        ROW_NUMBER() OVER (
            PARTITION BY user_id, course_id
            ORDER BY
                (completed_at IS NOT NULL) DESC,
                created_at DESC,
                updated_at DESC,
                id DESC
        ) AS rn
    FROM hatch_enrollments
)
SELECT id AS keep_id, user_id, course_id
FROM ranked
WHERE rn = 1
  AND (user_id, course_id) IN (
      SELECT user_id, course_id
      FROM hatch_enrollments
      GROUP BY user_id, course_id
      HAVING COUNT(*) > 1
  );

CREATE TEMP TABLE _he_dup_discard ON COMMIT DROP AS
SELECT e.id AS discard_id, k.keep_id
FROM hatch_enrollments e
JOIN _he_dup_keep k
  ON k.user_id = e.user_id
 AND k.course_id = e.course_id
WHERE e.id <> k.keep_id;

-- Reassign module progress when survivor has no row for that module
UPDATE hatch_module_progress p
SET enrollment_id = d.keep_id
FROM _he_dup_discard d
WHERE p.enrollment_id = d.discard_id
  AND NOT EXISTS (
      SELECT 1
      FROM hatch_module_progress keep_p
      WHERE keep_p.enrollment_id = d.keep_id
        AND keep_p.module_id = p.module_id
  );

-- Drop leftover progress on discarded enrollments (survivor already has module)
DELETE FROM hatch_module_progress p
USING _he_dup_discard d
WHERE p.enrollment_id = d.discard_id;

-- Placement attempts: re-point when survivor has none
UPDATE hatch_placement_attempts pa
SET enrollment_id = d.keep_id
FROM _he_dup_discard d
WHERE pa.enrollment_id = d.discard_id
  AND NOT EXISTS (
      SELECT 1
      FROM hatch_placement_attempts keep_pa
      WHERE keep_pa.enrollment_id = d.keep_id
  );

-- Clear enrollment FK to placement on rows we are about to delete
UPDATE hatch_enrollments e
SET placement_attempt_id = NULL
FROM _he_dup_discard d
WHERE e.id = d.discard_id;

-- Orphan placement attempts still pointing at discard (survivor already had one)
DELETE FROM hatch_placement_attempts pa
USING _he_dup_discard d
WHERE pa.enrollment_id = d.discard_id;

DELETE FROM hatch_enrollments e
USING _he_dup_discard d
WHERE e.id = d.discard_id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_hatch_enrollments_user_course
    ON hatch_enrollments (user_id, course_id);

COMMIT;
