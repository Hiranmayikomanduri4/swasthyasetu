-- ============================================================================
-- SwasthyaSetu PostgreSQL / Supabase Schema Migration 004
-- Complete Multi-Municipality & Ward Management Schema Extensions
-- Additive, idempotent migration building on Migrations 001–003.
-- ============================================================================

BEGIN;

-- 1. MUNICIPALITIES: Optional GeoJSON boundary + updated_at timestamp
ALTER TABLE public.municipalities
    ADD COLUMN IF NOT EXISTS boundary_geojson JSONB,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 2. WARDS: Active flag, updated_at, and nullable coordinates (no fabricated GPS)
ALTER TABLE public.wards
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.wards
    ALTER COLUMN center_lat DROP NOT NULL,
    ALTER COLUMN center_lng DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_wards_is_active ON public.wards (is_active);

-- 3. MUNICIPALITY SCOPING ON SURVEILLANCE, WATER QUALITY & ACTIVITY TABLES
ALTER TABLE public.outbreak_observations
    ADD COLUMN IF NOT EXISTS municipality_id UUID REFERENCES public.municipalities(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_outbreak_obs_municipality_id
    ON public.outbreak_observations (municipality_id);

ALTER TABLE public.outbreak_predictions
    ADD COLUMN IF NOT EXISTS municipality_id UUID REFERENCES public.municipalities(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_outbreak_pred_municipality_id
    ON public.outbreak_predictions (municipality_id);

ALTER TABLE public.water_quality_records
    ADD COLUMN IF NOT EXISTS municipality_id UUID REFERENCES public.municipalities(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_water_quality_municipality_id
    ON public.water_quality_records (municipality_id);

ALTER TABLE public.authority_activity_logs
    ADD COLUMN IF NOT EXISTS municipality_id UUID REFERENCES public.municipalities(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_activity_logs_municipality_id
    ON public.authority_activity_logs (municipality_id);

-- 4. SAFE UNAMBIGUOUS BACKFILL FROM EXISTING WARD / ACTOR RELATIONSHIPS
UPDATE public.outbreak_observations o
SET municipality_id = w.municipality_id
FROM public.wards w
WHERE o.ward_id = w.id
  AND o.municipality_id IS NULL
  AND w.municipality_id IS NOT NULL;

UPDATE public.outbreak_predictions p
SET municipality_id = w.municipality_id
FROM public.wards w
WHERE p.ward_id = w.id
  AND p.municipality_id IS NULL
  AND w.municipality_id IS NOT NULL;

UPDATE public.water_quality_records wq
SET municipality_id = w.municipality_id
FROM public.wards w
WHERE wq.ward_id = w.id
  AND wq.municipality_id IS NULL
  AND w.municipality_id IS NOT NULL;

UPDATE public.authority_activity_logs a
SET municipality_id = u.municipality_id
FROM public.users u
WHERE a.actor_id = u.id
  AND a.municipality_id IS NULL
  AND u.municipality_id IS NOT NULL;

-- 5. COMPOSITE WARD-MUNICIPALITY FOREIGN KEYS WITH PREFLIGHT CHECKS
DO $$
DECLARE
    v_bad_obs BIGINT;
    v_bad_pred BIGINT;
    v_bad_wq BIGINT;
BEGIN
    SELECT COUNT(*) INTO v_bad_obs
    FROM public.outbreak_observations o
    WHERE o.ward_id IS NOT NULL
      AND o.municipality_id IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.wards w WHERE w.id = o.ward_id AND w.municipality_id = o.municipality_id
      );

    SELECT COUNT(*) INTO v_bad_pred
    FROM public.outbreak_predictions p
    WHERE p.ward_id IS NOT NULL
      AND p.municipality_id IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.wards w WHERE w.id = p.ward_id AND w.municipality_id = p.municipality_id
      );

    SELECT COUNT(*) INTO v_bad_wq
    FROM public.water_quality_records wq
    WHERE wq.ward_id IS NOT NULL
      AND wq.municipality_id IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.wards w WHERE w.id = wq.ward_id AND w.municipality_id = wq.municipality_id
      );

    IF v_bad_obs > 0 OR v_bad_pred > 0 OR v_bad_wq > 0 THEN
        RAISE EXCEPTION 'Migration 004 aborted: inconsistent (ward_id, municipality_id) pairs detected (observations=%, predictions=%, water_quality=%).',
            v_bad_obs, v_bad_pred, v_bad_wq;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_observations_ward_municipality') THEN
        ALTER TABLE public.outbreak_observations
            ADD CONSTRAINT fk_observations_ward_municipality
            FOREIGN KEY (ward_id, municipality_id) REFERENCES public.wards (id, municipality_id);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_predictions_ward_municipality') THEN
        ALTER TABLE public.outbreak_predictions
            ADD CONSTRAINT fk_predictions_ward_municipality
            FOREIGN KEY (ward_id, municipality_id) REFERENCES public.wards (id, municipality_id);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_water_quality_ward_municipality') THEN
        ALTER TABLE public.water_quality_records
            ADD CONSTRAINT fk_water_quality_ward_municipality
            FOREIGN KEY (ward_id, municipality_id) REFERENCES public.wards (id, municipality_id);
    END IF;
END $$;

-- 6. LEAST-PRIVILEGE RLS TIGHTENING FOR WARD MANAGEMENT
-- Only ADMIN users can insert/update/delete ward definitions via Supabase PostgREST.
DROP POLICY IF EXISTS "wards_admin_write" ON public.wards;
CREATE POLICY "wards_admin_write" ON public.wards
    FOR ALL
    USING (public.current_app_role() = 'ADMIN')
    WITH CHECK (public.current_app_role() = 'ADMIN');

COMMIT;
