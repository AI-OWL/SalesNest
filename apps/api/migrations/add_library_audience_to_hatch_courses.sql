-- Library / cohort tagging for Hatch courses (shown on Course library cards).
ALTER TABLE hatch_courses ADD COLUMN IF NOT EXISTS library_audience VARCHAR(32) NULL;
