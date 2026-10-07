-- Flock (Deal Feed) segment 01 v2: multi-dealer visibility + rich media.
-- Run after deal_feed.sql and owner_multi_dealership.sql. Safe to re-run. Additive only.
--
-- Dealers are organizations. user_tenant_roles is the only source of which dealers a
-- person can read and Drop on. The feed resolves it fresh on every request.
--
--   source = 'profile'  derived from profiles.organization_id + profiles.role by trigger
--   source = 'assigned' extra dealers granted to a manager/owner; never touched by the trigger
--
-- Rollback (data in post_media written after this migration is lost on rollback):
--   DROP TRIGGER IF EXISTS trg_profiles_sync_tenant_roles ON public.profiles;
--   DROP TRIGGER IF EXISTS trg_organizations_sync_tenant_roles ON public.organizations;
--   DROP FUNCTION IF EXISTS public.organizations_sync_tenant_roles();
--   DROP FUNCTION IF EXISTS public.profiles_sync_tenant_roles();
--   DROP FUNCTION IF EXISTS public.sync_profile_tenant_roles(uuid);
--   DROP TABLE IF EXISTS public.user_tenant_roles;
--   DROP TABLE IF EXISTS public.post_media;
--   ALTER TABLE public.posts DROP CONSTRAINT IF EXISTS posts_raw_text_length;

CREATE TABLE IF NOT EXISTS public.user_tenant_roles (
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'assigned',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, tenant_id),
    CONSTRAINT user_tenant_roles_valid_role CHECK (role IN ('staff', 'manager', 'owner')),
    CONSTRAINT user_tenant_roles_valid_source CHECK (source IN ('profile', 'assigned'))
);

CREATE INDEX IF NOT EXISTS ix_user_tenant_roles_tenant_role ON public.user_tenant_roles (tenant_id, role);
-- A staff member sits on exactly one dealer.
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_tenant_roles_one_staff
    ON public.user_tenant_roles (user_id) WHERE role = 'staff';

CREATE OR REPLACE FUNCTION public.sync_profile_tenant_roles(p_user_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_org UUID;
    v_role TEXT;
    v_kind TEXT;
    v_placeholder CONSTANT UUID := 'a0000000-0000-0000-0000-000000000001';
BEGIN
    DELETE FROM user_tenant_roles WHERE user_id = p_user_id AND source = 'profile';

    SELECT organization_id, role INTO v_org, v_role FROM profiles WHERE id = p_user_id;
    IF v_org IS NULL OR v_org = v_placeholder THEN
        RETURN;
    END IF;

    IF v_role = 'salesrep' THEN
        INSERT INTO user_tenant_roles (user_id, tenant_id, role, source)
        VALUES (p_user_id, v_org, 'staff', 'profile')
        ON CONFLICT DO NOTHING;
    ELSIF v_role = 'admin' THEN
        INSERT INTO user_tenant_roles (user_id, tenant_id, role, source)
        VALUES (p_user_id, v_org, 'manager', 'profile')
        ON CONFLICT DO NOTHING;
    ELSIF v_role = 'owner' THEN
        -- Mirrors owner_portfolio.tenancy.list_child_dealerships.
        IF EXISTS (SELECT 1 FROM organizations WHERE parent_id = v_org AND id <> v_placeholder) THEN
            INSERT INTO user_tenant_roles (user_id, tenant_id, role, source)
            SELECT p_user_id, o.id, 'owner', 'profile'
            FROM organizations o
            WHERE o.parent_id = v_org AND o.id <> v_placeholder
            ON CONFLICT DO NOTHING;
        ELSE
            SELECT COALESCE(kind, 'dealership') INTO v_kind FROM organizations WHERE id = v_org;
            IF v_kind <> 'group' THEN
                INSERT INTO user_tenant_roles (user_id, tenant_id, role, source)
                VALUES (p_user_id, v_org, 'owner', 'profile')
                ON CONFLICT DO NOTHING;
            END IF;
        END IF;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.profiles_sync_tenant_roles()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM sync_profile_tenant_roles(NEW.id);
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_sync_tenant_roles ON public.profiles;
CREATE TRIGGER trg_profiles_sync_tenant_roles
    AFTER INSERT OR UPDATE OF organization_id, role ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.profiles_sync_tenant_roles();

-- A rooftop added to, moved out of, or wrapped into an owner's group changes that owner's dealers.
CREATE OR REPLACE FUNCTION public.organizations_sync_tenant_roles()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_owner UUID;
BEGIN
    FOR v_owner IN
        SELECT p.id FROM profiles p
        WHERE p.role = 'owner'
          AND p.organization_id IN (
              NEW.id,
              NEW.parent_id,
              CASE WHEN TG_OP = 'UPDATE' THEN OLD.parent_id END
          )
    LOOP
        PERFORM sync_profile_tenant_roles(v_owner);
    END LOOP;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_organizations_sync_tenant_roles ON public.organizations;
CREATE TRIGGER trg_organizations_sync_tenant_roles
    AFTER INSERT OR UPDATE OF parent_id, kind ON public.organizations
    FOR EACH ROW EXECUTE FUNCTION public.organizations_sync_tenant_roles();

SELECT public.sync_profile_tenant_roles(id) FROM public.profiles;

CREATE TABLE IF NOT EXISTS public.post_media (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
    media_type TEXT NOT NULL,
    storage_url TEXT NOT NULL,
    caption TEXT,
    order_index INTEGER NOT NULL DEFAULT 0,
    width INTEGER,
    height INTEGER,
    duration_sec INTEGER,
    approved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT post_media_valid_media_type CHECK (media_type IN ('image', 'video')),
    CONSTRAINT post_media_caption_length CHECK (caption IS NULL OR char_length(caption) <= 500),
    CONSTRAINT post_media_order_index CHECK (order_index >= 0 AND order_index < 10),
    CONSTRAINT uq_post_media_post_order UNIQUE (post_id, order_index)
);

INSERT INTO public.post_media (post_id, media_type, storage_url, order_index, width, height, duration_sec, approved)
SELECT
    p.id,
    m.item->>'type',
    m.item->>'url',
    (m.ord - 1)::int,
    NULLIF(m.item->>'width', '')::int,
    NULLIF(m.item->>'height', '')::int,
    NULLIF(m.item->>'duration_sec', '')::int,
    COALESCE((m.item->>'approved')::boolean, FALSE)
FROM public.posts p
CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(p.media) = 'array' THEN p.media ELSE '[]'::jsonb END
) WITH ORDINALITY AS m(item, ord)
WHERE m.item->>'type' IN ('image', 'video')
  AND COALESCE(m.item->>'url', '') <> ''
  AND m.ord <= 10
ON CONFLICT (post_id, order_index) DO NOTHING;

COMMENT ON COLUMN public.posts.media IS
    'Deprecated. Kept for rollback only; post_media is the source of truth for Drop attachments.';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'posts_raw_text_length' AND conrelid = 'public.posts'::regclass
    ) THEN
        ALTER TABLE public.posts
            ADD CONSTRAINT posts_raw_text_length
            CHECK (char_length(raw_text) > 0 AND char_length(raw_text) <= 10000) NOT VALID;
    END IF;
END;
$$;
