from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from typing import Any, List, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class Ward(Base):
    __tablename__ = "wards"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    district: Mapped[str] = mapped_column(String(120), default="Nandigram Rural Block")
    state: Mapped[str] = mapped_column(String(120), default="Telangana")
    population: Mapped[int] = mapped_column(Integer, default=5000)
    center_lat: Mapped[float] = mapped_column(Float, nullable=False)
    center_lng: Mapped[float] = mapped_column(Float, nullable=False)
    boundary_geojson: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    current_risk_level: Mapped[str] = mapped_column(String(20), default="Low", index=True)
    current_risk_score: Mapped[float] = mapped_column(Float, default=15.0)
    last_risk_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    reports: Mapped[List["Report"]] = relationship("Report", back_populates="ward")
    predictions: Mapped[List["OutbreakPrediction"]] = relationship("OutbreakPrediction", back_populates="ward")


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    supabase_uid: Mapped[Optional[str]] = mapped_column(Uuid(as_uuid=False), unique=True, nullable=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="CITIZEN", index=True)
    ward_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("wards.id", ondelete="SET NULL"), nullable=True, index=True
    )
    designation: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    ward: Mapped[Optional["Ward"]] = relationship("Ward")
    citizen_profile: Mapped[Optional["CitizenProfile"]] = relationship(
        "CitizenProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    submitted_reports: Mapped[List["Report"]] = relationship(
        "Report", back_populates="citizen", foreign_keys="Report.citizen_id"
    )


class CitizenProfile(Base):
    __tablename__ = "citizen_profiles"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    ward_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("wards.id", ondelete="SET NULL"), nullable=True
    )
    address_landmark: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    household_size: Mapped[Optional[int]] = mapped_column(Integer, default=4, nullable=True)
    preferred_language: Mapped[str] = mapped_column(String(30), default="en")
    notification_opt_in: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user: Mapped["User"] = relationship("User", back_populates="citizen_profile")
    ward: Mapped[Optional["Ward"]] = relationship("Ward")


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    report_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    citizen_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    ward_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("wards.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    category: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location_text: Mapped[str] = mapped_column(String(255), nullable=False)
    severity: Mapped[str] = mapped_column(String(20), default="Medium", index=True)
    status: Mapped[str] = mapped_column(String(32), default="Reported", index=True)
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    assigned_official_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    scheduled_action_date: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    is_demo_data: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    citizen: Mapped["User"] = relationship(
        "User", back_populates="submitted_reports", foreign_keys=[citizen_id]
    )
    ward: Mapped["Ward"] = relationship("Ward", back_populates="reports")
    images: Mapped[List["ReportImage"]] = relationship(
        "ReportImage", back_populates="report", cascade="all, delete-orphan"
    )
    status_history: Mapped[List["ReportStatusHistory"]] = relationship(
        "ReportStatusHistory",
        back_populates="report",
        cascade="all, delete-orphan",
        order_by="ReportStatusHistory.created_at",
    )
    remarks: Mapped[List["OfficialRemark"]] = relationship(
        "OfficialRemark",
        back_populates="report",
        cascade="all, delete-orphan",
        order_by="OfficialRemark.created_at",
    )


class ReportImage(Base):
    __tablename__ = "report_images"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    report_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("reports.id", ondelete="CASCADE"), nullable=False, index=True
    )
    storage_path: Mapped[str] = mapped_column(Text, nullable=False)
    public_url: Mapped[str] = mapped_column(Text, nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    report: Mapped["Report"] = relationship("Report", back_populates="images")


class ReportStatusHistory(Base):
    __tablename__ = "report_status_history"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    report_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("reports.id", ondelete="CASCADE"), nullable=False, index=True
    )
    previous_status: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    new_status: Mapped[str] = mapped_column(String(32), nullable=False)
    changed_by: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    report: Mapped["Report"] = relationship("Report", back_populates="status_history")


class OfficialRemark(Base):
    __tablename__ = "official_remarks"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    report_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("reports.id", ondelete="CASCADE"), nullable=False, index=True
    )
    official_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    remark: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    report: Mapped["Report"] = relationship("Report", back_populates="remarks")
    official: Mapped["User"] = relationship("User")


class OutbreakObservation(Base):
    __tablename__ = "outbreak_observations"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    ward_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("wards.id", ondelete="CASCADE"), nullable=False, index=True
    )
    observation_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    waterborne_cases: Mapped[int] = mapped_column(Integer, default=0)
    diarrhoea_cases: Mapped[int] = mapped_column(Integer, default=0)
    fever_cases: Mapped[int] = mapped_column(Integer, default=0)
    unsafe_water_reports: Mapped[int] = mapped_column(Integer, default=0)
    sanitation_complaints: Mapped[int] = mapped_column(Integer, default=0)
    rainfall_mm: Mapped[float] = mapped_column(Float, default=0.0)
    avg_temp_c: Mapped[float] = mapped_column(Float, default=28.0)
    avg_turbidity: Mapped[float] = mapped_column(Float, default=2.0)
    avg_ph: Mapped[float] = mapped_column(Float, default=7.1)
    avg_tds: Mapped[float] = mapped_column(Float, default=320.0)
    is_demo_data: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    ward: Mapped["Ward"] = relationship("Ward")


class OutbreakPrediction(Base):
    __tablename__ = "outbreak_predictions"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    ward_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("wards.id", ondelete="CASCADE"), nullable=False, index=True
    )
    risk_level: Mapped[str] = mapped_column(String(20), nullable=False)
    risk_score: Mapped[float] = mapped_column(Float, nullable=False)
    confidence: Mapped[float] = mapped_column(Float, default=0.85)
    model_version: Mapped[str] = mapped_column(String(64), nullable=False)
    contributing_factors: Mapped[list[str]] = mapped_column(JSON, default=list)
    recommended_actions: Mapped[list[str]] = mapped_column(JSON, default=list)
    is_demo_prediction: Mapped[bool] = mapped_column(Boolean, default=True)
    predicted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    ward: Mapped["Ward"] = relationship("Ward", back_populates="predictions")


class WaterQualityRecord(Base):
    __tablename__ = "water_quality_records"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    ward_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("wards.id", ondelete="CASCADE"), nullable=False, index=True
    )
    recorded_by: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    sample_location: Mapped[str] = mapped_column(String(255), nullable=False)
    ph: Mapped[float] = mapped_column(Float, nullable=False)
    turbidity: Mapped[float] = mapped_column(Float, nullable=False)
    tds: Mapped[float] = mapped_column(Float, nullable=False)
    residual_chlorine: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    dissolved_oxygen: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    nitrates: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    predicted_classification: Mapped[str] = mapped_column(String(40), nullable=False)
    confidence: Mapped[float] = mapped_column(Float, default=0.80)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    recommendation: Mapped[str] = mapped_column(Text, nullable=False)
    is_lab_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    is_demo_data: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    ward: Mapped["Ward"] = relationship("Ward")


class HealthAlert(Base):
    __tablename__ = "health_alerts"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    ward_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("wards.id", ondelete="CASCADE"), nullable=True, index=True
    )
    created_by: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    severity: Mapped[str] = mapped_column(String(20), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    recommended_actions: Mapped[list[str]] = mapped_column(JSON, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_demo_data: Mapped[bool] = mapped_column(Boolean, default=False)
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    ward: Mapped[Optional["Ward"]] = relationship("Ward")
    read_statuses: Mapped[List["AlertReadStatus"]] = relationship(
        "AlertReadStatus", back_populates="alert", cascade="all, delete-orphan"
    )


class AlertReadStatus(Base):
    __tablename__ = "alert_read_status"
    __table_args__ = (UniqueConstraint("alert_id", "user_id", name="uq_alert_user_read"),)

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    alert_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("health_alerts.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    read_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    alert: Mapped["HealthAlert"] = relationship("HealthAlert", back_populates="read_statuses")


class AuthorityActivityLog(Base):
    __tablename__ = "authority_activity_logs"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    actor_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    action_type: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(64), nullable=False)
    details: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    actor: Mapped[Optional["User"]] = relationship("User")
