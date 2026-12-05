-- ============================================================================
-- SwasthyaSetu Rollback Script for Migration 003
-- Safely reverts multi-municipality schema additions without deleting user
-- reports, accounts, or existing wards.
--
-- SAFETY GUARD & LIMITATIONS:
-- 0. Refuses to run if Migration 004 objects are still present (revert 004 first).
-- 1. Refuses to run if any authority_ward_assignments exist (would lose assignments).
-- 2. Refuses to run if any non-demo or verified wards, reports, alerts, or users
--    are attached to non-demo municipalities (would drop administrative hierarchy).
-- 3. Refuses to run if duplicate ward codes exist across municipalities before
--    restoring global UNIQUE(code) on public.wards.
-- 4. Dropping public.states, public.districts, and public.municipalities removes
--    seeded hierarchy metadata (Telangana/Andhra Pradesh/Nandigram/Guntur/VMC).
-- ============================================================================

BEGIN;

-- 0. Destructive rollback preflight guard
DO $$
DECLARE
    v_has_004_fks BOOLEAN := FALSE;
    v_has_004_cols BOOLEAN := FALSE;
    v_assignments BIGINT := 0;
    v_non_demo_wards BIGINT := 0;
    v_non_demo_links BIGINT := 0;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname IN (
            'fk_observations_ward_municipality',
            'fk_predictions_ward_municipality',
            'fk_water_quality_ward_municipality'
        )
    ) INTO v_has_004_fks;

    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND (
              (table_name IN ('outbreak_observations', 'outbreak_predictions', 'water_quality_records', 'authority_activity_logs')
               AND column_name = 'municipality_id')
              OR (table_name = 'municipalities' AND column_name IN ('boundary_geojson', 'updated_at'))
              OR (table_name = 'wards' AND column_name IN ('is_active', 'updated_at'))
          )
    ) INTO v_has_004_cols;

    IF v_has_004_fks OR v_has_004_cols THEN
        RAISE EXCEPTION 'Rollback 003 aborted: Migration 004 schema objects are still applied (has_004_fks=%, has_004_cols=%). Run 004_municipality_ward_management_rollback.sql first.',
            v_has_004_fks, v_has_004_cols;
    END IF;

    IF to_regclass('public.authority_ward_assignments') IS NOT NULL THEN
        SELECT COUNT(*) INTO v_assignments FROM public.authority_ward_assignments;
    END IF;

    IF to_regclass('public.municipalities') IS NOT NULL
       AND EXISTS (
           SELECT 1 FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'wards' AND column_name = 'municipality_id'
       ) THEN
        SELECT COUNT(*) INTO v_non_demo_wards
        FROM public.wards w
        WHERE w.is_verified = TRUE
           OR (w.municipality_id IS NOT NULL AND w.is_demo_data = FALSE);

        SELECT COUNT(*) INTO v_non_demo_links
        FROM public.municipalities m
        WHERE m.is_demo_data = FALSE
          AND (
              EXISTS (SELECT 1 FROM public.wards w WHERE w.municipality_id = m.id)
              OR EXISTS (SELECT 1 FROM public.reports r WHERE r.municipality_id = m.id)
              OR EXISTS (SELECT 1 FROM public.health_alerts a WHERE a.municipality_id = m.id)
              OR EXISTS (SELECT 1 FROM public.users u WHERE u.municipality_id = m.id)
          );
    END IF;

    IF v_assignments > 0 OR v_non_demo_wards > 0 OR v_non_demo_links > 0 THEN
        RAISE EXCEPTION 'Rollback aborted: non-demo or verified multi-municipality data exists (assignments=%, non_demo_or_verified_wards=%, non_demo_municipality_links=%). Export/clear dependencies before rolling back.',
            v_assignments, v_non_demo_wards, v_non_demo_links;
    END IF;
END $$;

-- 1. Drop RLS policies for new tables (guarded by table existence)
DO $$
BEGIN
    IF to_regclass('public.authority_ward_assignments') IS NOT NULL THEN
        DROP POLICY IF EXISTS "authority_ward_assignments_admin_write" ON public.authority_ward_assignments;
        DROP POLICY IF EXISTS "authority_ward_assignments_select" ON public.authority_ward_assignments;
    END IF;
    IF to_regclass('public.municipalities') IS NOT NULL THEN
        DROP POLICY IF EXISTS "municipalities_admin_write" ON public.municipalities;
        DROP POLICY IF EXISTS "municipalities_select_all" ON public.municipalities;
    END IF;
    IF to_regclass('public.districts') IS NOT NULL THEN
        DROP POLICY IF EXISTS "districts_admin_write" ON public.districts;
        DROP POLICY IF EXISTS "districts_select_all" ON public.districts;
    END IF;
    IF to_regclass('public.states') IS NOT NULL THEN
        DROP POLICY IF EXISTS "states_admin_write" ON public.states;
        DROP POLICY IF EXISTS "states_select_all" ON public.states;
    END IF;
END $$;

-- 2. Drop composite foreign keys
ALTER TABLE public.health_alerts DROP CONSTRAINT IF EXISTS fk_alerts_ward_municipality;
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS fk_reports_ward_municipality;
ALTER TABLE public.citizen_profiles DROP CONSTRAINT IF EXISTS fk_profiles_ward_municipality;
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS fk_users_ward_municipality;

-- 3. Drop assignment table
DROP TABLE IF EXISTS public.authority_ward_assignments;

-- 4. Restore global unique ward code ONLY if safe (no cross-municipality collisions)
DO $$
DECLARE
    dup_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO dup_count
    FROM (
        SELECT code FROM public.wards GROUP BY code HAVING COUNT(*) > 1
    ) d;
    IF dup_count > 0 THEN
        RAISE EXCEPTION 'Cannot safely restore global UNIQUE(code) on wards: % duplicate ward code(s) exist across municipalities.', dup_count;
    END IF;
END $$;

DROP INDEX IF EXISTS uq_wards_null_municipality_code;
ALTER TABLE public.wards DROP CONSTRAINT IF EXISTS uq_wards_id_municipality;
ALTER TABLE public.wards DROP CONSTRAINT IF EXISTS uq_wards_municipality_code;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wards_code_key') THEN
        ALTER TABLE public.wards ADD CONSTRAINT wards_code_key UNIQUE (code);
    END IF;
END $$;

-- 5. Remove municipality_id & metadata columns from existing tables
DROP INDEX IF EXISTS idx_health_alerts_municipality_id;
ALTER TABLE public.health_alerts DROP COLUMN IF EXISTS municipality_id;

DROP INDEX IF EXISTS idx_reports_municipality_id;
ALTER TABLE public.reports DROP COLUMN IF EXISTS municipality_id;

DROP INDEX IF EXISTS idx_citizen_profiles_municipality_id;
ALTER TABLE public.citizen_profiles DROP COLUMN IF EXISTS municipality_id;

DROP INDEX IF EXISTS idx_users_municipality_id;
ALTER TABLE public.users DROP COLUMN IF EXISTS municipality_id;

DROP INDEX IF EXISTS idx_wards_verified;
DROP INDEX IF EXISTS idx_wards_municipality_id;
ALTER TABLE public.wards
    DROP COLUMN IF EXISTS data_source,
    DROP COLUMN IF EXISTS is_demo_data,
    DROP COLUMN IF EXISTS is_verified,
    DROP COLUMN IF EXISTS ward_number,
    DROP COLUMN IF EXISTS municipality_id;

-- 6. Drop administrative hierarchy tables
DROP TABLE IF EXISTS public.municipalities;
DROP TABLE IF EXISTS public.districts;
DROP TABLE IF EXISTS public.states;

COMMIT;
