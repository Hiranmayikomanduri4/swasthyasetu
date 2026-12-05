-- ============================================================================
-- SwasthyaSetu PostgreSQL / Supabase Schema Migration 003
-- Multi-Municipality Administrative Hierarchy & Ward Verification Support
-- Safe, additive, idempotent migration preserving all existing production data.
-- ============================================================================

BEGIN;

-- 1. ADMINISTRATIVE HIERARCHY TABLES
CREATE TABLE IF NOT EXISTS public.states (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    country_code VARCHAR(8) NOT NULL DEFAULT 'IN',
    country_name VARCHAR(80) NOT NULL DEFAULT 'India',
    name VARCHAR(120) NOT NULL UNIQUE,
    code VARCHAR(16) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.districts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_id UUID NOT NULL REFERENCES public.states(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    code VARCHAR(32) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_districts_state_name UNIQUE (state_id, name)
);

CREATE INDEX IF NOT EXISTS idx_districts_state_id ON public.districts (state_id);

CREATE TABLE IF NOT EXISTS public.municipalities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    district_id UUID NOT NULL REFERENCES public.districts(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    code VARCHAR(48) NOT NULL UNIQUE,
    local_body_type VARCHAR(48) NOT NULL DEFAULT 'Municipality'
        CHECK (local_body_type IN ('Municipal Corporation', 'Municipality', 'Nagar Panchayat', 'Rural Block')),
    center_lat DOUBLE PRECISION,
    center_lng DOUBLE PRECISION,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_demo_data BOOLEAN NOT NULL DEFAULT FALSE,
    data_source VARCHAR(120),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_municipalities_district_name UNIQUE (district_id, name)
);

CREATE INDEX IF NOT EXISTS idx_municipalities_district_id ON public.municipalities (district_id);
CREATE INDEX IF NOT EXISTS idx_municipalities_demo ON public.municipalities (is_demo_data);

-- 2. ADDITIVE COLUMNS ON EXISTING TABLES
ALTER TABLE public.wards
    ADD COLUMN IF NOT EXISTS municipality_id UUID REFERENCES public.municipalities(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS ward_number INTEGER,
    ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_demo_data BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS data_source VARCHAR(120);

CREATE INDEX IF NOT EXISTS idx_wards_municipality_id ON public.wards (municipality_id);
CREATE INDEX IF NOT EXISTS idx_wards_verified ON public.wards (is_verified);

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS municipality_id UUID REFERENCES public.municipalities(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_municipality_id ON public.users (municipality_id);

ALTER TABLE public.citizen_profiles
    ADD COLUMN IF NOT EXISTS municipality_id UUID REFERENCES public.municipalities(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_citizen_profiles_municipality_id ON public.citizen_profiles (municipality_id);

ALTER TABLE public.reports
    ADD COLUMN IF NOT EXISTS municipality_id UUID REFERENCES public.municipalities(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_reports_municipality_id ON public.reports (municipality_id);

ALTER TABLE public.health_alerts
    ADD COLUMN IF NOT EXISTS municipality_id UUID REFERENCES public.municipalities(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_health_alerts_municipality_id ON public.health_alerts (municipality_id);

-- 3. AUTHORITY WARD ASSIGNMENTS
CREATE TABLE IF NOT EXISTS public.authority_ward_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    ward_id UUID NOT NULL REFERENCES public.wards(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_authority_ward_assignment UNIQUE (user_id, ward_id)
);

CREATE INDEX IF NOT EXISTS idx_auth_ward_assign_user ON public.authority_ward_assignments (user_id);
CREATE INDEX IF NOT EXISTS idx_auth_ward_assign_ward ON public.authority_ward_assignments (ward_id);

-- 4. REPLACE GLOBAL WARD CODE UNIQUENESS WITH PER-MUNICIPALITY UNIQUENESS
DO $$
DECLARE
    constraint_name TEXT;
BEGIN
    FOR constraint_name IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_namespace n ON t.relnamespace = n.oid
        WHERE n.nspname = 'public'
          AND t.relname = 'wards'
          AND c.contype = 'u'
          AND array_length(c.conkey, 1) = 1
          AND (
              SELECT a.attname
              FROM pg_attribute a
              WHERE a.attrelid = t.oid AND a.attnum = c.conkey[1]
          ) = 'code'
    LOOP
        EXECUTE format('ALTER TABLE public.wards DROP CONSTRAINT IF EXISTS %I', constraint_name);
    END LOOP;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'uq_wards_municipality_code' AND conrelid = 'public.wards'::regclass
    ) THEN
        ALTER TABLE public.wards
            ADD CONSTRAINT uq_wards_municipality_code UNIQUE (municipality_id, code);
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_wards_null_municipality_code
    ON public.wards (code)
    WHERE municipality_id IS NULL;

-- Composite unique key to enforce ward <-> municipality integrity on child tables
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'uq_wards_id_municipality' AND conrelid = 'public.wards'::regclass
    ) THEN
        ALTER TABLE public.wards
            ADD CONSTRAINT uq_wards_id_municipality UNIQUE (id, municipality_id);
    END IF;
END $$;

-- 5. SAFE LEGACY DATA BACKFILL (PRESERVES ALL EXISTING WARDS, REPORTS, USERS & ALERTS)
-- NOTE: Never infers a municipality from district name alone. Only unambiguous
-- Nandigram demo records are linked to TG-NANDIGRAM-DEMO; any other unlinked
-- wards are marked NEEDS_MANUAL_MUNICIPALITY_VERIFICATION with municipality_id NULL.
-- 5a. Ensure baseline states exist (collision-safe across id, name, and code)
INSERT INTO public.states (id, country_code, country_name, name, code)
SELECT v.id, v.country_code, v.country_name, v.name, v.code
FROM (
    VALUES
        ('a1000000-0000-4000-8000-000000000001'::uuid, 'IN', 'India', 'Telangana', 'TG'),
        ('a1000000-0000-4000-8000-000000000002'::uuid, 'IN', 'India', 'Andhra Pradesh', 'AP')
) AS v(id, country_code, country_name, name, code)
WHERE NOT EXISTS (
    SELECT 1 FROM public.states s WHERE s.id = v.id OR s.name = v.name OR s.code = v.code
);

-- 5b. Ensure baseline districts exist (collision-safe across id, (state_id, name), and code)
INSERT INTO public.districts (id, state_id, name, code)
SELECT
    'b1000000-0000-4000-8000-000000000001'::uuid,
    s.id,
    'Nandigram Rural Block',
    'TG-NRB'
FROM public.states s
WHERE s.name = 'Telangana'
  AND NOT EXISTS (
      SELECT 1 FROM public.districts d
      WHERE d.id = 'b1000000-0000-4000-8000-000000000001'::uuid
         OR d.code = 'TG-NRB'
         OR (d.state_id = s.id AND d.name = 'Nandigram Rural Block')
  );

INSERT INTO public.districts (id, state_id, name, code)
SELECT
    'b1000000-0000-4000-8000-000000000002'::uuid,
    s.id,
    'Guntur',
    'AP-GNT'
FROM public.states s
WHERE s.name = 'Andhra Pradesh'
  AND NOT EXISTS (
      SELECT 1 FROM public.districts d
      WHERE d.id = 'b1000000-0000-4000-8000-000000000002'::uuid
         OR d.code = 'AP-GNT'
         OR (d.state_id = s.id AND d.name = 'Guntur')
  );

INSERT INTO public.districts (id, state_id, name, code)
SELECT
    'b1000000-0000-4000-8000-000000000003'::uuid,
    s.id,
    'NTR',
    'AP-NTR'
FROM public.states s
WHERE s.name = 'Andhra Pradesh'
  AND NOT EXISTS (
      SELECT 1 FROM public.districts d
      WHERE d.id = 'b1000000-0000-4000-8000-000000000003'::uuid
         OR d.code = 'AP-NTR'
         OR (d.state_id = s.id AND d.name = 'NTR')
  );

-- 5c. Ensure explicit Nandigram Demo Municipality (NULL coords) + Configurable Unverified Real Municipalities (0 invented wards)
INSERT INTO public.municipalities (
    id, district_id, name, code, local_body_type, center_lat, center_lng, is_verified, is_demo_data, data_source
)
SELECT
    'c1000000-0000-4000-8000-000000000001'::uuid,
    d.id,
    'Nandigram Rural Block (Demo)',
    'TG-NANDIGRAM-DEMO',
    'Rural Block',
    NULL,
    NULL,
    FALSE,
    TRUE,
    'DEMO_SEED'
FROM public.districts d
JOIN public.states s ON d.state_id = s.id
WHERE s.name = 'Telangana' AND d.name = 'Nandigram Rural Block'
  AND NOT EXISTS (
      SELECT 1 FROM public.municipalities m
      WHERE m.id = 'c1000000-0000-4000-8000-000000000001'::uuid
         OR m.code = 'TG-NANDIGRAM-DEMO'
         OR (m.district_id = d.id AND m.name = 'Nandigram Rural Block (Demo)')
  );

INSERT INTO public.municipalities (
    id, district_id, name, code, local_body_type, center_lat, center_lng, is_verified, is_demo_data, data_source
)
SELECT
    'c1000000-0000-4000-8000-000000000002'::uuid,
    d.id,
    'Guntur Municipal Corporation',
    'AP-GMC',
    'Municipal Corporation',
    NULL,
    NULL,
    FALSE,
    FALSE,
    'CONFIGURED_AWAITING_VERIFIED_IMPORT'
FROM public.districts d
JOIN public.states s ON d.state_id = s.id
WHERE s.name = 'Andhra Pradesh' AND d.name = 'Guntur'
  AND NOT EXISTS (
      SELECT 1 FROM public.municipalities m
      WHERE m.id = 'c1000000-0000-4000-8000-000000000002'::uuid
         OR m.code = 'AP-GMC'
         OR (m.district_id = d.id AND m.name = 'Guntur Municipal Corporation')
  );

INSERT INTO public.municipalities (
    id, district_id, name, code, local_body_type, center_lat, center_lng, is_verified, is_demo_data, data_source
)
SELECT
    'c1000000-0000-4000-8000-000000000003'::uuid,
    d.id,
    'Vijayawada Municipal Corporation',
    'AP-VMC',
    'Municipal Corporation',
    NULL,
    NULL,
    FALSE,
    FALSE,
    'CONFIGURED_AWAITING_VERIFIED_IMPORT'
FROM public.districts d
JOIN public.states s ON d.state_id = s.id
WHERE s.name = 'Andhra Pradesh' AND d.name = 'NTR'
  AND NOT EXISTS (
      SELECT 1 FROM public.municipalities m
      WHERE m.id = 'c1000000-0000-4000-8000-000000000003'::uuid
         OR m.code = 'AP-VMC'
         OR (m.district_id = d.id AND m.name = 'Vijayawada Municipal Corporation')
  );

-- 5d. Backfill wards.municipality_id ONLY when unambiguous (Nandigram demo seed wards);
-- leave ambiguous/non-demo wards with municipality_id NULL and mark for manual verification.
UPDATE public.wards w
SET
    municipality_id = m.id,
    is_demo_data = TRUE,
    is_verified = FALSE,
    data_source = COALESCE(w.data_source, 'DEMO_SEED'),
    ward_number = COALESCE(
        w.ward_number,
        CASE WHEN w.code ~ '^W-[0-9]+$' THEN SUBSTRING(w.code FROM '([0-9]+)')::INTEGER ELSE NULL END
    )
FROM public.municipalities m
WHERE m.code = 'TG-NANDIGRAM-DEMO'
  AND w.municipality_id IS NULL
  AND LOWER(TRIM(w.state)) = 'telangana'
  AND LOWER(TRIM(w.district)) = 'nandigram rural block'
  AND (
      w.id IN (
          '11111111-1111-4111-8111-111111111101',
          '11111111-1111-4111-8111-111111111102',
          '11111111-1111-4111-8111-111111111103',
          '11111111-1111-4111-8111-111111111104',
          '11111111-1111-4111-8111-111111111105',
          '11111111-1111-4111-8111-111111111106'
      )
      OR UPPER(TRIM(w.code)) IN ('W-01', 'W-02', 'W-03', 'W-04', 'W-05', 'W-06')
  );

UPDATE public.wards w
SET
    is_verified = FALSE,
    data_source = COALESCE(w.data_source, 'NEEDS_MANUAL_MUNICIPALITY_VERIFICATION')
WHERE w.municipality_id IS NULL;

-- 5e. Backfill municipality_id on users, citizen_profiles, reports, health_alerts
UPDATE public.users u
SET municipality_id = w.municipality_id
FROM public.wards w
WHERE u.ward_id = w.id
  AND u.municipality_id IS NULL
  AND w.municipality_id IS NOT NULL;

UPDATE public.citizen_profiles cp
SET municipality_id = COALESCE(
    (SELECT w.municipality_id FROM public.wards w WHERE w.id = cp.ward_id),
    CASE WHEN cp.ward_id IS NULL THEN (SELECT u.municipality_id FROM public.users u WHERE u.id = cp.user_id) ELSE NULL END
)
WHERE cp.municipality_id IS NULL
  AND (
      (cp.ward_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.wards w WHERE w.id = cp.ward_id AND w.municipality_id IS NOT NULL))
      OR (cp.ward_id IS NULL AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = cp.user_id AND u.municipality_id IS NOT NULL))
  );

UPDATE public.reports r
SET municipality_id = w.municipality_id
FROM public.wards w
WHERE r.ward_id = w.id
  AND r.municipality_id IS NULL
  AND w.municipality_id IS NOT NULL;

UPDATE public.health_alerts ha
SET municipality_id = w.municipality_id
FROM public.wards w
WHERE ha.ward_id = w.id
  AND ha.municipality_id IS NULL
  AND w.municipality_id IS NOT NULL;

-- Scope legacy Nandigram demo alerts with ward_id IS NULL ONLY when ownership is unambiguous
UPDATE public.health_alerts ha
SET municipality_id = m.id
FROM public.municipalities m
WHERE m.code = 'TG-NANDIGRAM-DEMO'
  AND ha.ward_id IS NULL
  AND ha.municipality_id IS NULL
  AND ha.is_demo_data = TRUE
  AND (
      ha.id = '44444444-4444-4444-8444-444444444403'
      OR LOWER(ha.title) LIKE '%nandigram%'
      OR EXISTS (
          SELECT 1 FROM public.users u WHERE u.id = ha.created_by AND u.municipality_id = m.id
      )
  );

-- 6. COMPOSITE INTEGRITY CONSTRAINTS (ward_id, municipality_id) -> wards(id, municipality_id)
-- Note: PostgreSQL MATCH SIMPLE allows NULL ward_id (e.g. municipality-wide alerts) while strictly
-- rejecting any mismatched (ward_id, municipality_id) pair when both are non-null.
DO $$
DECLARE
    v_bad_users BIGINT;
    v_bad_profiles BIGINT;
    v_bad_reports BIGINT;
    v_bad_alerts BIGINT;
BEGIN
    -- Preflight consistency checks so legacy inconsistencies fail clearly with counts
    SELECT COUNT(*) INTO v_bad_users
    FROM public.users u
    WHERE u.ward_id IS NOT NULL
      AND u.municipality_id IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.wards w WHERE w.id = u.ward_id AND w.municipality_id = u.municipality_id
      );

    SELECT COUNT(*) INTO v_bad_profiles
    FROM public.citizen_profiles cp
    WHERE cp.ward_id IS NOT NULL
      AND cp.municipality_id IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.wards w WHERE w.id = cp.ward_id AND w.municipality_id = cp.municipality_id
      );

    SELECT COUNT(*) INTO v_bad_reports
    FROM public.reports r
    WHERE r.ward_id IS NOT NULL
      AND r.municipality_id IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.wards w WHERE w.id = r.ward_id AND w.municipality_id = r.municipality_id
      );

    SELECT COUNT(*) INTO v_bad_alerts
    FROM public.health_alerts a
    WHERE a.ward_id IS NOT NULL
      AND a.municipality_id IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.wards w WHERE w.id = a.ward_id AND w.municipality_id = a.municipality_id
      );

    IF v_bad_users > 0 OR v_bad_profiles > 0 OR v_bad_reports > 0 OR v_bad_alerts > 0 THEN
        RAISE EXCEPTION 'Migration 003 aborted: inconsistent (ward_id, municipality_id) pairs detected (users=%, citizen_profiles=%, reports=%, health_alerts=%). Resolve before adding composite FKs.',
            v_bad_users, v_bad_profiles, v_bad_reports, v_bad_alerts;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_users_ward_municipality') THEN
        ALTER TABLE public.users
            ADD CONSTRAINT fk_users_ward_municipality
            FOREIGN KEY (ward_id, municipality_id) REFERENCES public.wards (id, municipality_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_profiles_ward_municipality') THEN
        ALTER TABLE public.citizen_profiles
            ADD CONSTRAINT fk_profiles_ward_municipality
            FOREIGN KEY (ward_id, municipality_id) REFERENCES public.wards (id, municipality_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_reports_ward_municipality') THEN
        ALTER TABLE public.reports
            ADD CONSTRAINT fk_reports_ward_municipality
            FOREIGN KEY (ward_id, municipality_id) REFERENCES public.wards (id, municipality_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_alerts_ward_municipality') THEN
        ALTER TABLE public.health_alerts
            ADD CONSTRAINT fk_alerts_ward_municipality
            FOREIGN KEY (ward_id, municipality_id) REFERENCES public.wards (id, municipality_id);
    END IF;
END $$;

-- 7. ROW LEVEL SECURITY (RLS) FOR NEW TABLES
ALTER TABLE public.states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.municipalities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authority_ward_assignments ENABLE ROW LEVEL SECURITY;

-- States, Districts, Municipalities: public SELECT for location selectors; ADMIN-only write
DROP POLICY IF EXISTS "states_select_all" ON public.states;
CREATE POLICY "states_select_all" ON public.states
    FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "states_admin_write" ON public.states;
CREATE POLICY "states_admin_write" ON public.states
    FOR ALL
    USING (public.current_app_role() = 'ADMIN')
    WITH CHECK (public.current_app_role() = 'ADMIN');

DROP POLICY IF EXISTS "districts_select_all" ON public.districts;
CREATE POLICY "districts_select_all" ON public.districts
    FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "districts_admin_write" ON public.districts;
CREATE POLICY "districts_admin_write" ON public.districts
    FOR ALL
    USING (public.current_app_role() = 'ADMIN')
    WITH CHECK (public.current_app_role() = 'ADMIN');

DROP POLICY IF EXISTS "municipalities_select_all" ON public.municipalities;
CREATE POLICY "municipalities_select_all" ON public.municipalities
    FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "municipalities_admin_write" ON public.municipalities;
CREATE POLICY "municipalities_admin_write" ON public.municipalities
    FOR ALL
    USING (public.current_app_role() = 'ADMIN')
    WITH CHECK (public.current_app_role() = 'ADMIN');

-- Authority ward assignments: self-read or ADMIN-only read; ADMIN-only write
DROP POLICY IF EXISTS "authority_ward_assignments_select" ON public.authority_ward_assignments;
CREATE POLICY "authority_ward_assignments_select" ON public.authority_ward_assignments
    FOR SELECT
    USING (
        user_id = public.current_app_user_id()
        OR public.current_app_role() = 'ADMIN'
    );

DROP POLICY IF EXISTS "authority_ward_assignments_admin_write" ON public.authority_ward_assignments;
CREATE POLICY "authority_ward_assignments_admin_write" ON public.authority_ward_assignments
    FOR ALL
    USING (public.current_app_role() = 'ADMIN')
    WITH CHECK (public.current_app_role() = 'ADMIN');

COMMIT;
