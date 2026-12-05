-- ============================================================================
-- SwasthyaSetu PostgreSQL / Supabase Schema Migration 001
-- Complete 13-table relational schema for public health & sanitation monitoring
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. WARDS
CREATE TABLE IF NOT EXISTS public.wards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL,
    code VARCHAR(32) NOT NULL UNIQUE,
    district VARCHAR(120) NOT NULL DEFAULT 'Nandigram Rural Block',
    state VARCHAR(120) NOT NULL DEFAULT 'Telangana',
    population INTEGER NOT NULL DEFAULT 5000 CHECK (population >= 0),
    center_lat DOUBLE PRECISION NOT NULL,
    center_lng DOUBLE PRECISION NOT NULL,
    boundary_geojson JSONB,
    current_risk_level VARCHAR(20) NOT NULL DEFAULT 'Low'
        CHECK (current_risk_level IN ('Low', 'Medium', 'High')),
    current_risk_score NUMERIC(5,2) NOT NULL DEFAULT 15.00
        CHECK (current_risk_score >= 0 AND current_risk_score <= 100),
    last_risk_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wards_code ON public.wards (code);
CREATE INDEX IF NOT EXISTS idx_wards_risk_level ON public.wards (current_risk_level);

-- 2. USERS
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supabase_uid UUID UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    phone VARCHAR(30),
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'CITIZEN'
        CHECK (role IN ('CITIZEN', 'AUTHORITY', 'ADMIN')),
    ward_id UUID REFERENCES public.wards(id) ON DELETE SET NULL,
    designation VARCHAR(120),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users (role);
CREATE INDEX IF NOT EXISTS idx_users_ward_id ON public.users (ward_id);

-- 3. CITIZEN PROFILES
CREATE TABLE IF NOT EXISTS public.citizen_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
    ward_id UUID REFERENCES public.wards(id) ON DELETE SET NULL,
    address_landmark VARCHAR(255),
    household_size INTEGER DEFAULT 4 CHECK (household_size IS NULL OR household_size > 0),
    preferred_language VARCHAR(30) NOT NULL DEFAULT 'en',
    notification_opt_in BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. REPORTS
CREATE TABLE IF NOT EXISTS public.reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_code VARCHAR(32) NOT NULL UNIQUE,
    citizen_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    ward_id UUID NOT NULL REFERENCES public.wards(id) ON DELETE RESTRICT,
    category VARCHAR(40) NOT NULL
        CHECK (category IN ('Unsafe Water', 'Garbage Pileup', 'Open Drainage', 'Other Hazard')),
    title VARCHAR(180) NOT NULL,
    description TEXT,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    location_text VARCHAR(255) NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'Medium'
        CHECK (severity IN ('Low', 'Medium', 'High')),
    status VARCHAR(32) NOT NULL DEFAULT 'Reported'
        CHECK (status IN ('Reported', 'Verified by Official', 'Action Scheduled', 'Resolved', 'Rejected')),
    rejection_reason TEXT,
    assigned_official_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    scheduled_action_date TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    is_demo_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_citizen_id ON public.reports (citizen_id);
CREATE INDEX IF NOT EXISTS idx_reports_ward_id ON public.reports (ward_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports (status);
CREATE INDEX IF NOT EXISTS idx_reports_category ON public.reports (category);
CREATE INDEX IF NOT EXISTS idx_reports_severity ON public.reports (severity);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON public.reports (created_at DESC);

-- 5. REPORT IMAGES
CREATE TABLE IF NOT EXISTS public.report_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
    storage_path TEXT NOT NULL,
    public_url TEXT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    file_size INTEGER NOT NULL CHECK (file_size >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_images_report_id ON public.report_images (report_id);

-- 6. REPORT STATUS HISTORY
CREATE TABLE IF NOT EXISTS public.report_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
    previous_status VARCHAR(32),
    new_status VARCHAR(32) NOT NULL,
    changed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_history_report_id ON public.report_status_history (report_id, created_at ASC);

-- 7. OFFICIAL REMARKS
CREATE TABLE IF NOT EXISTS public.official_remarks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_id UUID NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
    official_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    remark TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_official_remarks_report_id ON public.official_remarks (report_id);

-- 8. OUTBREAK OBSERVATIONS
CREATE TABLE IF NOT EXISTS public.outbreak_observations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ward_id UUID NOT NULL REFERENCES public.wards(id) ON DELETE CASCADE,
    observation_date DATE NOT NULL,
    waterborne_cases INTEGER NOT NULL DEFAULT 0 CHECK (waterborne_cases >= 0),
    diarrhoea_cases INTEGER NOT NULL DEFAULT 0 CHECK (diarrhoea_cases >= 0),
    fever_cases INTEGER NOT NULL DEFAULT 0 CHECK (fever_cases >= 0),
    unsafe_water_reports INTEGER NOT NULL DEFAULT 0 CHECK (unsafe_water_reports >= 0),
    sanitation_complaints INTEGER NOT NULL DEFAULT 0 CHECK (sanitation_complaints >= 0),
    rainfall_mm NUMERIC(6,2) NOT NULL DEFAULT 0,
    avg_temp_c NUMERIC(4,1) NOT NULL DEFAULT 28.0,
    avg_turbidity NUMERIC(6,2) NOT NULL DEFAULT 2.0,
    avg_ph NUMERIC(4,2) NOT NULL DEFAULT 7.1,
    avg_tds NUMERIC(7,2) NOT NULL DEFAULT 320.0,
    is_demo_data BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_outbreak_obs_ward_date ON public.outbreak_observations (ward_id, observation_date DESC);

-- 9. OUTBREAK PREDICTIONS
CREATE TABLE IF NOT EXISTS public.outbreak_predictions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ward_id UUID NOT NULL REFERENCES public.wards(id) ON DELETE CASCADE,
    risk_level VARCHAR(20) NOT NULL CHECK (risk_level IN ('Low', 'Medium', 'High')),
    risk_score NUMERIC(5,2) NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
    confidence NUMERIC(5,4) NOT NULL DEFAULT 0.85,
    model_version VARCHAR(64) NOT NULL,
    contributing_factors JSONB NOT NULL DEFAULT '[]'::jsonb,
    recommended_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_demo_prediction BOOLEAN NOT NULL DEFAULT TRUE,
    predicted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_outbreak_pred_ward ON public.outbreak_predictions (ward_id, predicted_at DESC);

-- 10. WATER QUALITY RECORDS
CREATE TABLE IF NOT EXISTS public.water_quality_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ward_id UUID NOT NULL REFERENCES public.wards(id) ON DELETE CASCADE,
    recorded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    sample_location VARCHAR(255) NOT NULL,
    ph NUMERIC(4,2) NOT NULL,
    turbidity NUMERIC(7,2) NOT NULL,
    tds NUMERIC(8,2) NOT NULL,
    residual_chlorine NUMERIC(5,2),
    dissolved_oxygen NUMERIC(5,2),
    nitrates NUMERIC(6,2),
    predicted_classification VARCHAR(40) NOT NULL
        CHECK (predicted_classification IN ('Safe', 'Needs Further Testing', 'Unsafe')),
    confidence NUMERIC(5,4) NOT NULL DEFAULT 0.80,
    explanation TEXT NOT NULL,
    recommendation TEXT NOT NULL,
    is_lab_verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_demo_data BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_water_quality_ward ON public.water_quality_records (ward_id, created_at DESC);

-- 11. HEALTH ALERTS
CREATE TABLE IF NOT EXISTS public.health_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ward_id UUID REFERENCES public.wards(id) ON DELETE CASCADE,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('Low', 'Medium', 'High', 'Positive')),
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    recommended_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo_data BOOLEAN NOT NULL DEFAULT FALSE,
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_health_alerts_ward_active ON public.health_alerts (ward_id, is_active, published_at DESC);

-- 12. ALERT READ STATUS
CREATE TABLE IF NOT EXISTS public.alert_read_status (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_id UUID NOT NULL REFERENCES public.health_alerts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (alert_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_alert_read_user ON public.alert_read_status (user_id);

-- 13. AUTHORITY ACTIVITY LOGS
CREATE TABLE IF NOT EXISTS public.authority_activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    action_type VARCHAR(64) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(64) NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.authority_activity_logs (created_at DESC);
