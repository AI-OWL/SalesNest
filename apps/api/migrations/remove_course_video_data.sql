-- Permanently remove retired Hatch Course Video Pipeline data.
-- Backup first: see db-backups/video-removal-<timestamp>/
-- Apply: psql "$DIRECT_URL" -f apps/api/migrations/remove_course_video_data.sql

BEGIN;

DO $$
DECLARE
  video_job_count INTEGER;
  lesson_video_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO video_job_count FROM hatch_module_video_jobs;
  SELECT COUNT(*) INTO lesson_video_count
  FROM hatch_module_content_blocks
  WHERE block_type = 'lesson_video';

  RAISE NOTICE 'remove_course_video_data: about to DELETE % lesson_video row(s) from hatch_module_content_blocks',
    lesson_video_count;
  RAISE NOTICE 'remove_course_video_data: about to DROP hatch_module_video_jobs (% row(s))',
    video_job_count;
END $$;

DELETE FROM hatch_module_content_blocks
WHERE block_type = 'lesson_video';

DROP TABLE IF EXISTS hatch_module_video_jobs;

COMMIT;
