-- ============================================================================
-- SwasthyaSetu Rollback Script for Migration 005
-- Reverts municipality-level RLS policies back to Migration 002 baseline
-- and drops public.current_app_municipality_id().
-- ============================================================================

BEGIN;

-- 1. Restore Migration 002 RLS policies
DROP POLICY IF EXISTS "users_select_self" ON public.users;
CREATE POLICY "users_select_self" ON public.users
  FOR SELECT
  USING (supabase_uid = auth.uid() OR public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "profiles_authority_read" ON public.citizen_profiles;
CREATE POLICY "profiles_authority_read" ON public.citizen_profiles
  FOR SELECT
  USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "reports_citizen_select_own" ON public.reports;
CREATE POLICY "reports_citizen_select_own" ON public.reports
  FOR SELECT
  USING (citizen_id = public.current_app_user_id() OR public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "reports_authority_update" ON public.reports;
CREATE POLICY "reports_authority_update" ON public.reports
  FOR UPDATE
  USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "report_images_select" ON public.report_images;
CREATE POLICY "report_images_select" ON public.report_images
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = report_id
        AND (r.citizen_id = public.current_app_user_id() OR public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
    )
  );

DROP POLICY IF EXISTS "status_history_read" ON public.report_status_history;
CREATE POLICY "status_history_read" ON public.report_status_history
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = report_id
        AND (r.citizen_id = public.current_app_user_id() OR public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
    )
  );

DROP POLICY IF EXISTS "status_history_authority_insert" ON public.report_status_history;
CREATE POLICY "status_history_authority_insert" ON public.report_status_history
  FOR INSERT
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "remarks_read" ON public.official_remarks;
CREATE POLICY "remarks_read" ON public.official_remarks
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = report_id
        AND (r.citizen_id = public.current_app_user_id() OR public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
    )
  );

DROP POLICY IF EXISTS "remarks_authority_insert" ON public.official_remarks;
CREATE POLICY "remarks_authority_insert" ON public.official_remarks
  FOR INSERT
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "outbreak_obs_authority" ON public.outbreak_observations;
CREATE POLICY "outbreak_obs_authority" ON public.outbreak_observations
  FOR ALL
  USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "outbreak_pred_read" ON public.outbreak_predictions;
CREATE POLICY "outbreak_pred_read" ON public.outbreak_predictions
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "outbreak_pred_authority_write" ON public.outbreak_predictions;
CREATE POLICY "outbreak_pred_authority_write" ON public.outbreak_predictions
  FOR INSERT
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "water_quality_authority" ON public.water_quality_records;
CREATE POLICY "water_quality_authority" ON public.water_quality_records
  FOR ALL
  USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "alerts_read_all" ON public.health_alerts;
CREATE POLICY "alerts_read_all" ON public.health_alerts
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "alerts_authority_write" ON public.health_alerts;
CREATE POLICY "alerts_authority_write" ON public.health_alerts
  FOR ALL
  USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "activity_logs_authority" ON public.authority_activity_logs;
CREATE POLICY "activity_logs_authority" ON public.authority_activity_logs
  FOR ALL
  USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DO $$
BEGIN
    IF to_regclass('storage.objects') IS NOT NULL THEN
        EXECUTE 'DROP POLICY IF EXISTS "authority_read_report_images" ON storage.objects';
        EXECUTE $pol$
            CREATE POLICY "authority_read_report_images" ON storage.objects
              FOR SELECT
              USING (
                bucket_id = 'report-images'
                AND public.current_app_role() IN ('AUTHORITY', 'ADMIN')
              )
        $pol$;
    END IF;
END $$;

-- 2. Drop municipality-scope helper function
DROP FUNCTION IF EXISTS public.current_app_municipality_id();

COMMIT;
