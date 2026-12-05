from __future__ import annotations

from datetime import date, datetime
from typing import Any, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field

# ---------------------------------------------------------------------------
# Wards
# ---------------------------------------------------------------------------


class WardOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    code: str
    district: str
    state: str
    population: int
    center_lat: float
    center_lng: float
    current_risk_level: str
    current_risk_score: float
    last_risk_updated_at: datetime


# ---------------------------------------------------------------------------
# Auth & User Profiles
# ---------------------------------------------------------------------------


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    phone: Optional[str] = Field(None, max_length=30)
    ward_id: str
    address_landmark: Optional[str] = Field(None, max_length=255)
    household_size: Optional[int] = Field(4, ge=1, le=30)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)
    portal: Optional[Literal["citizen", "authority"]] = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    full_name: str
    phone: Optional[str] = None
    role: str
    ward_id: Optional[str] = None
    ward_name: Optional[str] = None
    designation: Optional[str] = None
    is_active: bool
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class CitizenProfileOut(BaseModel):
    user: UserOut
    ward: Optional[WardOut] = None
    address_landmark: Optional[str] = None
    household_size: Optional[int] = 4
    preferred_language: str = "en"
    notification_opt_in: bool = True


class CitizenProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=150)
    phone: Optional[str] = Field(None, max_length=30)
    ward_id: Optional[str] = None
    address_landmark: Optional[str] = Field(None, max_length=255)
    household_size: Optional[int] = Field(None, ge=1, le=30)
    preferred_language: Optional[str] = Field(None, max_length=30)
    notification_opt_in: Optional[bool] = None


# ---------------------------------------------------------------------------
# Reports
# ---------------------------------------------------------------------------

ReportCategory = Literal["Unsafe Water", "Garbage Pileup", "Open Drainage", "Other Hazard"]
ReportSeverity = Literal["Low", "Medium", "High"]
ReportStatus = Literal[
    "Reported",
    "Verified by Official",
    "Action Scheduled",
    "Resolved",
    "Rejected",
]


class ReportImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    public_url: str
    file_name: str
    mime_type: str
    file_size: int
    created_at: datetime


class ReportStatusHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    previous_status: Optional[str] = None
    new_status: str
    notes: Optional[str] = None
    created_at: datetime


class OfficialRemarkOut(BaseModel):
    id: str
    official_name: str
    remark: str
    created_at: datetime


class ReportOut(BaseModel):
    id: str
    report_code: str
    ward_id: str
    ward_name: str
    category: str
    title: str
    description: Optional[str] = None
    latitude: float
    longitude: float
    location_text: str
    severity: str
    status: str
    rejection_reason: Optional[str] = None
    scheduled_action_date: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    is_demo_data: bool = False
    created_at: datetime
    updated_at: datetime
    images: List[ReportImageOut] = []
    status_history: List[ReportStatusHistoryOut] = []
    remarks: List[OfficialRemarkOut] = []
    citizen_name: Optional[str] = None


class PublicFeedItemOut(BaseModel):
    """Sanitized public report representation — never exposes private citizen PII."""

    id: str
    report_code: str
    ward_id: str
    ward_name: str
    category: str
    title: str
    description: Optional[str] = None
    latitude: float
    longitude: float
    location_text: str
    severity: str
    status: str
    is_demo_data: bool = False
    created_at: datetime
    thumbnail_url: Optional[str] = None


class PaginatedReportsOut(BaseModel):
    items: List[ReportOut]
    total: int
    page: int
    page_size: int
    stats: Optional[dict[str, int]] = None


class ReportStatusUpdateRequest(BaseModel):
    status: ReportStatus
    notes: Optional[str] = Field(None, max_length=500)
    rejection_reason: Optional[str] = Field(None, max_length=500)
    scheduled_action_date: Optional[datetime] = None
    severity: Optional[ReportSeverity] = None


class OfficialRemarkCreateRequest(BaseModel):
    remark: str = Field(..., min_length=2, max_length=1000)


# ---------------------------------------------------------------------------
# Health Alerts
# ---------------------------------------------------------------------------

AlertSeverity = Literal["Low", "Medium", "High", "Positive"]


class HealthAlertOut(BaseModel):
    id: str
    ward_id: Optional[str] = None
    ward_name: str
    severity: str
    title: str
    description: str
    recommended_actions: List[str] = []
    is_active: bool
    is_demo_data: bool = False
    published_at: datetime
    is_read: bool = False


class HealthAlertCreateRequest(BaseModel):
    ward_id: Optional[str] = None
    severity: AlertSeverity
    title: str = Field(..., min_length=4, max_length=200)
    description: str = Field(..., min_length=10, max_length=2000)
    recommended_actions: List[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Citizen Home
# ---------------------------------------------------------------------------


class CitizenHomeOut(BaseModel):
    citizen_name: str
    ward: Optional[WardOut] = None
    risk_banner: dict[str, Any]
    report_summary: dict[str, int]
    latest_alert: Optional[HealthAlertOut] = None
    unread_alert_count: int
    health_tips: List[dict[str, str]]
    demo_notice: str


# ---------------------------------------------------------------------------
# ML Predictions & Analytics
# ---------------------------------------------------------------------------


class OutbreakPredictRequest(BaseModel):
    ward_id: str
    waterborne_cases: float = Field(0, ge=0, le=5000)
    diarrhoea_cases: float = Field(0, ge=0, le=5000)
    unsafe_water_reports: float = Field(0, ge=0, le=1000)
    sanitation_complaints: float = Field(0, ge=0, le=1000)
    avg_turbidity: Optional[float] = Field(None, ge=0, le=200)
    avg_ph: Optional[float] = Field(None, ge=0, le=14)
    avg_tds: Optional[float] = Field(None, ge=0, le=10000)
    rainfall_mm: Optional[float] = Field(None, ge=0, le=1000)
    avg_temp_c: Optional[float] = Field(None, ge=-5, le=55)
    save_prediction: bool = True


class OutbreakPredictResponse(BaseModel):
    ward_id: str
    ward_name: str
    risk_level: str
    risk_score: float
    confidence: float
    predicted_at: datetime
    contributing_factors: List[str]
    recommended_actions: List[str]
    model_version: str
    is_demo_model: bool
    disclaimer: str


class WaterQualityPredictRequest(BaseModel):
    ward_id: str
    sample_location: str = Field(..., min_length=2, max_length=255)
    ph: float = Field(..., ge=0.0, le=14.0)
    turbidity: float = Field(..., ge=0.0, le=500.0)
    tds: float = Field(..., ge=0.0, le=10000.0)
    residual_chlorine: Optional[float] = Field(None, ge=0.0, le=20.0)
    dissolved_oxygen: Optional[float] = Field(None, ge=0.0, le=25.0)
    nitrates: Optional[float] = Field(None, ge=0.0, le=500.0)
    save_record: bool = True


class WaterQualityPredictResponse(BaseModel):
    record_id: Optional[str] = None
    ward_id: str
    ward_name: str
    sample_location: str
    predicted_classification: str
    confidence: float
    class_probabilities: dict[str, float]
    parameters: dict[str, Optional[float]]
    explanation: str
    recommendation: str
    is_lab_verified: bool = False
    is_demo_model: bool = True
    disclaimer: str
    created_at: datetime


class WaterQualityRecordOut(BaseModel):
    id: str
    ward_id: str
    ward_name: str
    sample_location: str
    ph: float
    turbidity: float
    tds: float
    residual_chlorine: Optional[float] = None
    dissolved_oxygen: Optional[float] = None
    nitrates: Optional[float] = None
    predicted_classification: str
    confidence: float
    explanation: str
    recommendation: str
    is_lab_verified: bool
    is_demo_data: bool
    created_at: datetime


class OutbreakObservationOut(BaseModel):
    id: str
    ward_id: str
    ward_name: str
    observation_date: date
    waterborne_cases: int
    diarrhoea_cases: int
    fever_cases: int
    unsafe_water_reports: int
    sanitation_complaints: int
    rainfall_mm: float
    avg_temp_c: float
    avg_turbidity: float
    avg_ph: float
    avg_tds: float
    is_demo_data: bool


class ActivityLogOut(BaseModel):
    id: str
    actor_name: str
    action_type: str
    entity_type: str
    entity_id: str
    details: dict[str, Any]
    created_at: datetime
