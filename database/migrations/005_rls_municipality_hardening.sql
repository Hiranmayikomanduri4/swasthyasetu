-- ============================================================================
-- SwasthyaSetu PostgreSQL / Supabase Schema Migration 005
-- Municipality-Level Row Level Security (RLS) Hardening for AUTHORITY Users
-- Builds on Migrations 001–004; prevents cross-municipality PostgREST reads/writes
-- while preserving ADMIN global access and FastAPI authentication workflows.
-- ============================================================================

BEGIN;

-- 0. PREREQUISITE GUARD: Require Migrations 002, 003, and 004
DO $$
DECLARE
    v_missing_cols INTEGER := 0;
BEGIN
    IF to_regprocedure('public.current_app_role()') IS NULL
       OR to_regprocedure('public.current_app_user_id()') IS NULL THEN
        RAISE EXCEPTION 'Migration 005 aborted: Migration 002 RLS helper functions are missing. Apply 002_rls_policies.sql first.';
    END IF;

    SELECT COUNT(*) INTO v_missing_cols
    FROM (
        VALUES
            ('users', 'municipality_id'),
            ('citizen_profiles', 'municipality_id'),
            ('reports', 'municipality_id'),
            ('health_alerts', 'municipality_id'),
            ('outbreak_observations', 'municipality_id'),
            ('outbreak_predictions', 'municipality_id'),
            ('water_quality_records', 'municipality_id'),
            ('authority_activity_logs', 'municipality_id')
    ) AS req(tbl, col)
    WHERE NOT EXISTS (
        SELECT 1 FROM information_schema.columns c
        WHERE c.table_schema = 'public'
          AND c.table_name = req.tbl
          AND c.column_name = req.col
    );

    IF v_missing_cols > 0 THEN
        RAISE EXCEPTION 'Migration 005 aborted: % required municipality_id column(s) missing. Apply Migrations 003 and 004 first.',
            v_missing_cols;
    END IF;
END $$;

-- 1. SAFE SECURITY DEFINER MUNICIPALITY-SCOPE HELPER
CREATE OR REPLACE FUNCTION public.current_app_municipality_id()
RETURNS UUID
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT municipality_id
  FROM public.users
  WHERE supabase_uid = auth.uid()
    AND is_active = TRUE
  LIMIT 1;
$$;

-- 2. USERS: Self-read, ADMIN global read, or AUTHORITY read within same municipality
DROP POLICY IF EXISTS "users_select_self" ON public.users;
CREATE POLICY "users_select_self" ON public.users
  FOR SELECT
  USING (
    supabase_uid = auth.uid()
    OR public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  );

-- 3. CITIZEN PROFILES: Owner full access; ADMIN global read; AUTHORITY scoped read
DROP POLICY IF EXISTS "profiles_authority_read" ON public.citizen_profiles;
CREATE POLICY "profiles_authority_read" ON public.citizen_profiles
  FOR SELECT
  USING (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  );

-- 4. REPORTS & CHILD TABLES: Citizen own; ADMIN global; AUTHORITY municipality-scoped
DROP POLICY IF EXISTS "reports_citizen_select_own" ON public.reports;
CREATE POLICY "reports_citizen_select_own" ON public.reports
  FOR SELECT
  USING (
    citizen_id = public.current_app_user_id()
    OR public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  );

DROP POLICY IF EXISTS "reports_authority_update" ON public.reports;
CREATE POLICY "reports_authority_update" ON public.reports
  FOR UPDATE
  USING (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  )
  WITH CHECK (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  );

DROP POLICY IF EXISTS "report_images_select" ON public.report_images;
CREATE POLICY "report_images_select" ON public.report_images
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = report_id
        AND (
          r.citizen_id = public.current_app_user_id()
          OR public.current_app_role() = 'ADMIN'
          OR (
            public.current_app_role() = 'AUTHORITY'
            AND public.current_app_municipality_id() IS NOT NULL
            AND r.municipality_id = public.current_app_municipality_id()
          )
        )
    )
  );

DROP POLICY IF EXISTS "status_history_read" ON public.report_status_history;
CREATE POLICY "status_history_read" ON public.report_status_history
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = report_id
        AND (
          r.citizen_id = public.current_app_user_id()
          OR public.current_app_role() = 'ADMIN'
          OR (
            public.current_app_role() = 'AUTHORITY'
            AND public.current_app_municipality_id() IS NOT NULL
            AND r.municipality_id = public.current_app_municipality_id()
          )
        )
    )
  );

DROP POLICY IF EXISTS "status_history_authority_insert" ON public.report_status_history;
CREATE POLICY "status_history_authority_insert" ON public.report_status_history
  FOR INSERT
  WITH CHECK (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.reports r
        WHERE r.id = report_id
          AND r.municipality_id = public.current_app_municipality_id()
      )
    )
  );

DROP POLICY IF EXISTS "remarks_read" ON public.official_remarks;
CREATE POLICY "remarks_read" ON public.official_remarks
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = report_id
        AND (
          r.citizen_id = public.current_app_user_id()
          OR public.current_app_role() = 'ADMIN'
          OR (
            public.current_app_role() = 'AUTHORITY'
            AND public.current_app_municipality_id() IS NOT NULL
            AND r.municipality_id = public.current_app_municipality_id()
          )
        )
    )
  );

DROP POLICY IF EXISTS "remarks_authority_insert" ON public.official_remarks;
CREATE POLICY "remarks_authority_insert" ON public.official_remarks
  FOR INSERT
  WITH CHECK (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.reports r
        WHERE r.id = report_id
          AND r.municipality_id = public.current_app_municipality_id()
      )
    )
  );

-- 5. OUTBREAK OBSERVATIONS, PREDICTIONS & WATER QUALITY
DROP POLICY IF EXISTS "outbreak_obs_authority" ON public.outbreak_observations;
CREATE POLICY "outbreak_obs_authority" ON public.outbreak_observations
  FOR ALL
  USING (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  )
  WITH CHECK (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  );

DROP POLICY IF EXISTS "outbreak_pred_read" ON public.outbreak_predictions;
CREATE POLICY "outbreak_pred_read" ON public.outbreak_predictions
  FOR SELECT
  USING (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() IN ('AUTHORITY', 'CITIZEN')
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  );

DROP POLICY IF EXISTS "outbreak_pred_authority_write" ON public.outbreak_predictions;
CREATE POLICY "outbreak_pred_authority_write" ON public.outbreak_predictions
  FOR INSERT
  WITH CHECK (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  );

DROP POLICY IF EXISTS "water_quality_authority" ON public.water_quality_records;
CREATE POLICY "water_quality_authority" ON public.water_quality_records
  FOR ALL
  USING (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  )
  WITH CHECK (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  );

-- 6. HEALTH ALERTS: Municipality-scoped reads for CITIZEN/AUTHORITY; ADMIN global
DROP POLICY IF EXISTS "alerts_read_all" ON public.health_alerts;
CREATE POLICY "alerts_read_all" ON public.health_alerts
  FOR SELECT
  USING (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() IN ('AUTHORITY', 'CITIZEN')
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  );

DROP POLICY IF EXISTS "alerts_authority_write" ON public.health_alerts;
CREATE POLICY "alerts_authority_write" ON public.health_alerts
  FOR ALL
  USING (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  )
  WITH CHECK (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  );

-- 7. AUTHORITY ACTIVITY LOGS: Municipality-scoped for AUTHORITY; ADMIN global
DROP POLICY IF EXISTS "activity_logs_authority" ON public.authority_activity_logs;
CREATE POLICY "activity_logs_authority" ON public.authority_activity_logs
  FOR ALL
  USING (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  )
  WITH CHECK (
    public.current_app_role() = 'ADMIN'
    OR (
      public.current_app_role() = 'AUTHORITY'
      AND public.current_app_municipality_id() IS NOT NULL
      AND municipality_id = public.current_app_municipality_id()
    )
  );

-- 8. SUPABASE STORAGE OBJECTS (when running in Supabase with storage schema)
DO $$
BEGIN
    IF to_regclass('storage.objects') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS "authority_read_report_images" ON storage.objects';
        EXECUTE $pol$
            CREATE POLICY "authority_read_report_images" ON storage.objects
              FOR SELECT
              USING (
                bucket_id = 'report-images'
                AND (
                  public.current_app_role() = 'ADMIN'
                  OR (
                    public.current_app_role() = 'AUTHORITY'
                    AND public.current_app_municipality_id() IS NOT NULL
                    AND EXISTS (
                      SELECT 1
                      FROM public.report_images ri
                      JOIN public.reports r ON r.id = ri.report_id
                      WHERE ri.storage_path = storage.objects.name
                        AND r.municipality_id = public.current_app_municipality_id()
                    )
                  )
                )
              )
        $pol$;
    END IF;
END $$;

COMMIT;
