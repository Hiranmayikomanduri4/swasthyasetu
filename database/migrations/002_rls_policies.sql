-- ============================================================================
-- SwasthyaSetu Supabase Row Level Security (RLS) Policies & Storage Setup
-- Migration 002 (Hardened & Idempotent)
-- ============================================================================

-- Enable RLS across all application tables
ALTER TABLE public.wards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.citizen_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.official_remarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outbreak_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outbreak_predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.water_quality_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alert_read_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authority_activity_logs ENABLE ROW LEVEL SECURITY;

-- Hardened helper functions with pinned search_path
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS TEXT
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT role FROM public.users WHERE supabase_uid = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID
LANGUAGE SQL
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT id FROM public.users WHERE supabase_uid = auth.uid() LIMIT 1;
$$;

-- WARDS: Publicly readable for registration & community map; writable only by AUTHORITY/ADMIN
DROP POLICY IF EXISTS "wards_select_all" ON public.wards;
CREATE POLICY "wards_select_all" ON public.wards
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "wards_admin_write" ON public.wards;
CREATE POLICY "wards_admin_write" ON public.wards
  FOR ALL
  USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

-- USERS: Self-read or AUTHORITY/ADMIN read only.
-- Direct self-UPDATE is intentionally disallowed so role/is_active cannot be altered via PostgREST;
-- permitted profile updates are handled exclusively by the FastAPI backend.
DROP POLICY IF EXISTS "users_select_self" ON public.users;
CREATE POLICY "users_select_self" ON public.users
  FOR SELECT
  USING (supabase_uid = auth.uid() OR public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "users_update_self" ON public.users;

-- CITIZEN PROFILES: Strictly private to the owner (and AUTHORITY/ADMIN read-only)
DROP POLICY IF EXISTS "profiles_owner_all" ON public.citizen_profiles;
CREATE POLICY "profiles_owner_all" ON public.citizen_profiles
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS "profiles_authority_read" ON public.citizen_profiles;
CREATE POLICY "profiles_authority_read" ON public.citizen_profiles
  FOR SELECT
  USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

-- REPORTS:
-- Citizens view/insert only their own reports (initial status locked to 'Reported').
-- Public community feed uses sanitized backend projection (no citizen PII).
DROP POLICY IF EXISTS "reports_citizen_select_own" ON public.reports;
CREATE POLICY "reports_citizen_select_own" ON public.reports
  FOR SELECT
  USING (citizen_id = public.current_app_user_id() OR public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

DROP POLICY IF EXISTS "reports_citizen_insert_own" ON public.reports;
CREATE POLICY "reports_citizen_insert_own" ON public.reports
  FOR INSERT
  WITH CHECK (
    citizen_id = public.current_app_user_id()
    AND public.current_app_role() = 'CITIZEN'
    AND status = 'Reported'
  );

DROP POLICY IF EXISTS "reports_authority_update" ON public.reports;
CREATE POLICY "reports_authority_update" ON public.reports
  FOR UPDATE
  USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

-- REPORT IMAGES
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

DROP POLICY IF EXISTS "report_images_insert" ON public.report_images;
CREATE POLICY "report_images_insert" ON public.report_images
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = report_id
        AND r.citizen_id = public.current_app_user_id()
        AND public.current_app_role() = 'CITIZEN'
    )
  );

-- REPORT STATUS HISTORY & OFFICIAL REMARKS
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

-- OUTBREAK & WATER QUALITY: Authority/Admin manage; authenticated users read ward predictions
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

-- HEALTH ALERTS: Readable by authenticated users; writable only by AUTHORITY/ADMIN
DROP POLICY IF EXISTS "alerts_read_all" ON public.health_alerts;
CREATE POLICY "alerts_read_all" ON public.health_alerts
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "alerts_authority_write" ON public.health_alerts;
CREATE POLICY "alerts_authority_write" ON public.health_alerts
  FOR ALL
  USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

-- ALERT READ STATUS: Strictly owned by user
DROP POLICY IF EXISTS "alert_read_owner" ON public.alert_read_status;
CREATE POLICY "alert_read_owner" ON public.alert_read_status
  FOR ALL
  USING (user_id = public.current_app_user_id())
  WITH CHECK (user_id = public.current_app_user_id());

-- AUTHORITY ACTIVITY LOGS: Restricted to AUTHORITY/ADMIN
DROP POLICY IF EXISTS "activity_logs_authority" ON public.authority_activity_logs;
CREATE POLICY "activity_logs_authority" ON public.authority_activity_logs
  FOR ALL
  USING (public.current_app_role() IN ('AUTHORITY', 'ADMIN'))
  WITH CHECK (public.current_app_role() IN ('AUTHORITY', 'ADMIN'));

-- PRIVATE SUPABASE STORAGE BUCKET (public = FALSE)
INSERT INTO storage.buckets (id, name, public)
VALUES ('report-images', 'report-images', FALSE)
ON CONFLICT (id) DO UPDATE SET public = FALSE;

-- Remove any legacy public read access on report-images
DROP POLICY IF EXISTS "public_read_report_images" ON storage.objects;

-- Allow AUTHORITY/ADMIN to read report images via Supabase Storage
DROP POLICY IF EXISTS "authority_read_report_images" ON storage.objects;
CREATE POLICY "authority_read_report_images" ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'report-images'
    AND public.current_app_role() IN ('AUTHORITY', 'ADMIN')
  );

-- Allow authenticated citizens to read images belonging to their own reports
DROP POLICY IF EXISTS "citizen_read_own_report_images" ON storage.objects;
CREATE POLICY "citizen_read_own_report_images" ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'report-images'
    AND EXISTS (
      SELECT 1
      FROM public.report_images ri
      JOIN public.reports r ON r.id = ri.report_id
      WHERE ri.storage_path = storage.objects.name
        AND r.citizen_id = public.current_app_user_id()
    )
  );

-- Enable Supabase Realtime for reports and health_alerts (idempotent)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.reports;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.health_alerts;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
