-- ============================================================================
-- SwasthyaSetu Rollback Script for Migration 004
-- Safely reverts Migration 004 schema additions while guarding against
-- null-coordinate wards that would violate Migration 001 NOT NULL constraints.
-- ============================================================================

BEGIN;

-- 0. Preflight check: refuse if Migration 005 is still applied or NULL coordinates exist
DO $$
DECLARE
    v_null_coords BIGINT;
BEGIN
    IF to_regprocedure('public.current_app_municipality_id()') IS NOT NULL THEN
        RAISE EXCEPTION 'Rollback 004 aborted: Migration 005 RLS objects are still applied. Run 005_rls_municipality_hardening_rollback.sql first.';
    END IF;

    SELECT COUNT(*) INTO v_null_coords
    FROM public.wards
    WHERE center_lat IS NULL OR center_lng IS NULL;

    IF v_null_coords > 0 THEN
        RAISE EXCEPTION 'Rollback 004 aborted: % ward(s) have NULL coordinates. Populate or remove them before restoring NOT NULL on center_lat/center_lng.',
            v_null_coords;
    END IF;
END $$;

-- 1. Restore previous wards_admin_write policy
DROP POLICY IF EXISTS "wards_admin_write" ON public.wards;
CREATE POLICY "wards_admin_write" ON public.wards
    FOR ALL
    USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
    WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

-- 2. Drop composite constraints added in Migration 004
ALTER TABLE public.water_quality_records DROP CONSTRAINT IF EXISTS fk_water_quality_ward_municipality;
ALTER TABLE public.outbreak_predictions DROP CONSTRAINT IF EXISTS fk_predictions_ward_municipality;
ALTER TABLE public.outbreak_observations DROP CONSTRAINT IF EXISTS fk_observations_ward_municipality;

-- 3. Drop municipality_id indexes and columns from surveillance & log tables
DROP INDEX IF EXISTS idx_activity_logs_municipality_id;
ALTER TABLE public.authority_activity_logs DROP COLUMN IF EXISTS municipality_id;

DROP INDEX IF EXISTS idx_water_quality_municipality_id;
ALTER TABLE public.water_quality_records DROP COLUMN IF EXISTS municipality_id;

DROP INDEX IF EXISTS idx_outbreak_pred_municipality_id;
ALTER TABLE public.outbreak_predictions DROP COLUMN IF EXISTS municipality_id;

DROP INDEX IF EXISTS idx_outbreak_obs_municipality_id;
ALTER TABLE public.outbreak_observations DROP COLUMN IF EXISTS municipality_id;

-- 4. Restore wards constraints & drop additive columns
DROP INDEX IF EXISTS idx_wards_is_active;
ALTER TABLE public.wards
    ALTER COLUMN center_lat SET NOT NULL,
    ALTER COLUMN center_lng SET NOT NULL,
    DROP COLUMN IF EXISTS updated_at,
    DROP COLUMN IF EXISTS is_active;

-- 5. Drop additive municipality columns
ALTER TABLE public.municipalities
    DROP COLUMN IF EXISTS updated_at,
    DROP COLUMN IF EXISTS boundary_geojson;

COMMIT;
