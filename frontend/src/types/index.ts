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

export interface Ward {
  id: string;
  name: string;
  code: string;
  district: string;
  state: string;
  population: number;
  center_lat: number;
  center_lng: number;
  current_risk_level: RiskLevel;
  current_risk_score: number;
  last_risk_updated_at: string;
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone?: string | null;
  role: UserRole;
  ward_id?: string | null;
  ward_name?: string | null;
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
