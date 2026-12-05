export type UserRole = 'CITIZEN' | 'AUTHORITY' | 'ADMIN';
export type RiskLevel = 'Low' | 'Medium' | 'High';
export type ReportCategory = 'Unsafe Water' | 'Garbage Pileup' | 'Open Drainage' | 'Other Hazard';
export type ReportSeverity = 'Low' | 'Medium' | 'High';
export type ReportStatus =
  | 'Reported'
  | 'Verified by Official'
  | 'Action Scheduled'
  | 'Resolved'
  | 'Rejected';
export type AlertSeverity = 'Low' | 'Medium' | 'High' | 'Positive';

export type LocalBodyType =
  | 'Municipal Corporation'
  | 'Municipality'
  | 'Nagar Panchayat'
  | 'Rural Block';

export interface StateItem {
  id: string;
  country_code: string;
  country_name: string;
  name: string;
  code: string;
  is_active: boolean;
}

export interface DistrictItem {
  id: string;
  state_id: string;
  state_name?: string | null;
  name: string;
  code: string;
  is_active: boolean;
}

export interface MunicipalitySummary {
  id: string;
  name: string;
  code: string;
  local_body_type: LocalBodyType;
  district_id: string;
  district_name?: string | null;
  state_id?: string | null;
  state_name?: string | null;
  country_code: string;
  country_name: string;
  center_lat?: number | null;
  center_lng?: number | null;
  is_verified: boolean;
  is_demo_data: boolean;
  data_source?: string | null;
  is_active: boolean;
}

export interface Municipality extends MunicipalitySummary {
  boundary_geojson?: Record<string, unknown> | null;
  ward_count: number;
  active_ward_count: number;
  created_at: string;
  updated_at?: string | null;
}

export interface PaginatedMunicipalities {
  items: Municipality[];
  total: number;
  page: number;
  page_size: number;
}

export interface Ward {
  id: string;
  municipality_id?: string | null;
  municipality_name?: string | null;
  municipality_code?: string | null;
  municipality_verified?: boolean | null;
  municipality_demo?: boolean | null;
  name: string;
  code: string;
  ward_number?: number | null;
  district: string;
  state: string;
  population: number;
  center_lat?: number | null;
  center_lng?: number | null;
  boundary_geojson?: Record<string, unknown> | null;
  is_verified: boolean;
  is_demo_data: boolean;
  data_source?: string | null;
  is_active: boolean;
  current_risk_level: RiskLevel;
  current_risk_score: number;
  last_risk_updated_at: string;
  updated_at?: string | null;
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  role: UserRole;
  municipality_id?: string | null;
  municipality_name?: string | null;
  municipality_code?: string | null;
  ward_id?: string | null;
  ward_name?: string | null;
  assigned_ward_ids?: string[];
  designation?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface CitizenProfile {
  user: User;
  municipality?: MunicipalitySummary | null;
  ward?: Ward | null;
  address_landmark?: string | null;
  household_size?: number | null;
  preferred_language: string;
  notification_opt_in: boolean;
}

export interface ReportImage {
  id: string;
  public_url: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
}

export interface ReportStatusHistory {
  id: string;
  previous_status?: string | null;
  new_status: string;
  notes?: string | null;
  created_at: string;
}

export interface OfficialRemark {
  id: string;
  official_name: string;
  remark: string;
  created_at: string;
}

export interface ReportItem {
  id: string;
  report_code: string;
  municipality_id?: string | null;
  municipality_name?: string | null;
  ward_id: string;
  ward_name: string;
  category: ReportCategory;
  title: string;
  description?: string | null;
  latitude: number;
  longitude: number;
  location_text: string;
  severity: ReportSeverity;
  status: ReportStatus;
  rejection_reason?: string | null;
  scheduled_action_date?: string | null;
  resolved_at?: string | null;
  is_demo_data: boolean;
  created_at: string;
  updated_at: string;
  images: ReportImage[];
  status_history: ReportStatusHistory[];
  remarks: OfficialRemark[];
  citizen_name?: string | null;
}

export interface PublicFeedItem {
  id: string;
  report_code: string;
  municipality_id?: string | null;
  municipality_name?: string | null;
  ward_id: string;
  ward_name: string;
  category: ReportCategory;
  title: string;
  description?: string | null;
  latitude: number;
  longitude: number;
  location_text: string;
  severity: ReportSeverity;
  status: ReportStatus;
  is_demo_data: boolean;
  created_at: string;
  thumbnail_url?: string | null;
}

export interface PaginatedReports {
  items: ReportItem[];
  total: number;
  page: number;
  page_size: number;
  stats?: {
    total: number;
    pending: number;
    resolved: number;
  } | null;
}

export interface HealthAlert {
  id: string;
  municipality_id?: string | null;
  municipality_name?: string | null;
  ward_id?: string | null;
  ward_name: string;
  severity: AlertSeverity;
  title: string;
  description: string;
  recommended_actions: string[];
  is_active: boolean;
  is_demo_data: boolean;
  published_at: string;
  is_read: boolean;
}

export interface CitizenHomeData {
  citizen_name: string;
  municipality?: MunicipalitySummary | null;
  ward?: Ward | null;
  risk_banner: {
    risk_level: RiskLevel;
    risk_score: number;
    last_updated: string;
    summary: string;
    contributing_factors: string[];
    is_demo_prediction: boolean;
  };
  report_summary: {
    total: number;
    pending: number;
    resolved: number;
  };
  latest_alert?: HealthAlert | null;
  unread_alert_count: number;
  health_tips: { title: string; detail: string }[];
  demo_notice: string;
}

export interface OutbreakPredictionResult {
  ward_id: string;
  ward_name: string;
  risk_level: RiskLevel;
  risk_score: number;
  confidence: number;
  predicted_at: string;
  contributing_factors: string[];
  recommended_actions: string[];
  model_version: string;
  is_demo_model: boolean;
  disclaimer: string;
}

export interface WaterQualityResult {
  record_id?: string | null;
  ward_id: string;
  ward_name: string;
  sample_location: string;
  predicted_classification: 'Safe' | 'Needs Further Testing' | 'Unsafe';
  confidence: number;
  class_probabilities: Record<string, number>;
  parameters: Record<string, number | null>;
  explanation: string;
  recommendation: string;
  is_lab_verified: boolean;
  is_demo_model: boolean;
  disclaimer: string;
  created_at: string;
}

export interface WaterQualityRecord {
  id: string;
  ward_id: string;
  ward_name: string;
  sample_location: string;
  ph: number;
  turbidity: number;
  tds: number;
  residual_chlorine?: number | null;
  dissolved_oxygen?: number | null;
  nitrates?: number | null;
  predicted_classification: 'Safe' | 'Needs Further Testing' | 'Unsafe';
  confidence: number;
  explanation: string;
  recommendation: string;
  is_lab_verified: boolean;
  is_demo_data: boolean;
  created_at: string;
}
