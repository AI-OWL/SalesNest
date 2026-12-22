-- Visual learning assets: product photos/video → gap report → 3D model (GLB / splat PLY)
-- or labeled photos, plus lip-sync avatar GLBs for voice practice.
-- Additive only. Hotspots live on the asset (admin master copy) and are copied into
-- lesson_sequence core_knowledge.visual when attached.

CREATE TABLE IF NOT EXISTS hatch_visual_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    course_id UUID REFERENCES hatch_courses(id) ON DELETE SET NULL,
    created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    kind VARCHAR(16) NOT NULL DEFAULT 'product',
    title VARCHAR(200) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    media JSONB NOT NULL DEFAULT '[]'::jsonb,
    source_text TEXT,
    analysis JSONB,
    hotspots JSONB NOT NULL DEFAULT '[]'::jsonb,
    generation JSONB NOT NULL DEFAULT '{}'::jsonb,
    model_name VARCHAR(80),
    model_format VARCHAR(16),
    attach_state VARCHAR(16) NOT NULL DEFAULT 'none',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_hatch_visual_assets_kind CHECK (kind IN ('product', 'scene', 'avatar')),
    CONSTRAINT ck_hatch_visual_assets_status CHECK (
        status IN ('draft', 'analyzing', 'analyzed', 'queued', 'generating', 'ready', 'failed')
    ),
    CONSTRAINT ck_hatch_visual_assets_attach_state CHECK (
        attach_state IN ('none', 'pending', 'done')
    )
);

CREATE INDEX IF NOT EXISTS ix_hatch_visual_assets_org_created
    ON hatch_visual_assets (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_hatch_visual_assets_course
    ON hatch_visual_assets (course_id);
-- Job runner scans only work-in-flight rows.
CREATE INDEX IF NOT EXISTS ix_hatch_visual_assets_work
    ON hatch_visual_assets (status, attach_state)
    WHERE status IN ('queued', 'generating') OR attach_state = 'pending';
