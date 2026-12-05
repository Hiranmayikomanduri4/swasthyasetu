from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
from typing import Any, List, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class State(Base):
    __tablename__ = "states"

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    country_code: Mapped[str] = mapped_column(String(8), default="IN", nullable=False)
    country_name: Mapped[str] = mapped_column(String(80), default="India", nullable=False)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    code: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    districts: Mapped[List["District"]] = relationship(
        "District", back_populates="state", passive_deletes=True
    )


class District(Base):
    __tablename__ = "districts"
    __table_args__ = (UniqueConstraint("state_id", "name", name="uq_districts_state_name"),)

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    state_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("states.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    state: Mapped["State"] = relationship("State", back_populates="districts")
    municipalities: Mapped[List["Municipality"]] = relationship(
        "Municipality", back_populates="district", passive_deletes=True
    )


class Municipality(Base):
    __tablename__ = "municipalities"
    __table_args__ = (
        UniqueConstraint("district_id", "name", name="uq_municipalities_district_name"),
        CheckConstraint(
            "local_body_type IN ('Municipal Corporation', 'Municipality', 'Nagar Panchayat', 'Rural Block')",
            name="ck_municipalities_local_body_type",
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    district_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("districts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    code: Mapped[str] = mapped_column(String(48), unique=True, nullable=False, index=True)
    local_body_type: Mapped[str] = mapped_column(String(48), default="Municipality", nullable=False)
    center_lat: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    center_lng: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    boundary_geojson: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    is_demo_data: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    data_source: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    district: Mapped["District"] = relationship("District", back_populates="municipalities")
    wards: Mapped[List["Ward"]] = relationship("Ward", back_populates="municipality")


class Ward(Base):
    __tablename__ = "wards"
    __table_args__ = (
        UniqueConstraint("municipality_id", "code", name="uq_wards_municipality_code"),
        UniqueConstraint("id", "municipality_id", name="uq_wards_id_municipality"),
        Index(
            "uq_wards_null_municipality_code",
            "code",
            unique=True,
            sqlite_where=text("municipality_id IS NULL"),
            postgresql_where=text("municipality_id IS NULL"),
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    municipality_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("municipalities.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    code: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    ward_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    district: Mapped[str] = mapped_column(String(120), default="Nandigram Rural Block")
    state: Mapped[str] = mapped_column(String(120), default="Telangana")
    population: Mapped[int] = mapped_column(Integer, default=5000)
    center_lat: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    center_lng: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    boundary_geojson: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    is_demo_data: Mapped[bool] = mapped_column(Boolean, default=False)
    data_source: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    current_risk_level: Mapped[str] = mapped_column(String(20), default="Low", index=True)
    current_risk_score: Mapped[float] = mapped_column(Float, default=15.0)
    last_risk_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    municipality: Mapped[Optional["Municipality"]] = relationship("Municipality", back_populates="wards")
    reports: Mapped[List["Report"]] = relationship(
        "Report", back_populates="ward", foreign_keys="[Report.ward_id]"
    )
    predictions: Mapped[List["OutbreakPrediction"]] = relationship(
        "OutbreakPrediction", back_populates="ward", foreign_keys="[OutbreakPrediction.ward_id]"
    )


class AuthorityWardAssignment(Base):
    __tablename__ = "authority_ward_assignments"
    __table_args__ = (UniqueConstraint("user_id", "ward_id", name="uq_authority_ward_assignment"),)

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    ward_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("wards.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped["User"] = relationship("User", back_populates="ward_assignments")
    ward: Mapped["Ward"] = relationship("Ward")


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        ForeignKeyConstraint(
            ["ward_id", "municipality_id"],
            ["wards.id", "wards.municipality_id"],
            name="fk_users_ward_municipality",
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    supabase_uid: Mapped[Optional[str]] = mapped_column(Uuid(as_uuid=False), unique=True, nullable=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="CITIZEN", index=True)
    municipality_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("municipalities.id", ondelete="SET NULL"), nullable=True, index=True
    )
    ward_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("wards.id", ondelete="SET NULL"), nullable=True, index=True
    )
    designation: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    municipality: Mapped[Optional["Municipality"]] = relationship("Municipality")
    ward: Mapped[Optional["Ward"]] = relationship("Ward", foreign_keys=[ward_id])
    ward_assignments: Mapped[List["AuthorityWardAssignment"]] = relationship(
        "AuthorityWardAssignment", back_populates="user", passive_deletes=True
    )
    citizen_profile: Mapped[Optional["CitizenProfile"]] = relationship(
        "CitizenProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    submitted_reports: Mapped[List["Report"]] = relationship(
        "Report", back_populates="citizen", foreign_keys="Report.citizen_id"
    )


class CitizenProfile(Base):
    __tablename__ = "citizen_profiles"
    __table_args__ = (
        ForeignKeyConstraint(
            ["ward_id", "municipality_id"],
            ["wards.id", "wards.municipality_id"],
            name="fk_profiles_ward_municipality",
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    municipality_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("municipalities.id", ondelete="SET NULL"), nullable=True, index=True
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
    municipality: Mapped[Optional["Municipality"]] = relationship("Municipality")
    ward: Mapped[Optional["Ward"]] = relationship("Ward", foreign_keys=[ward_id])


class Report(Base):
    __tablename__ = "reports"
    __table_args__ = (
        ForeignKeyConstraint(
            ["ward_id", "municipality_id"],
            ["wards.id", "wards.municipality_id"],
            name="fk_reports_ward_municipality",
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    report_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    citizen_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    municipality_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("municipalities.id", ondelete="RESTRICT"), nullable=True, index=True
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
    municipality: Mapped[Optional["Municipality"]] = relationship("Municipality")
    ward: Mapped["Ward"] = relationship("Ward", back_populates="reports", foreign_keys=[ward_id])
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
    __table_args__ = (
        ForeignKeyConstraint(
            ["ward_id", "municipality_id"],
            ["wards.id", "wards.municipality_id"],
            name="fk_observations_ward_municipality",
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    municipality_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("municipalities.id", ondelete="RESTRICT"), nullable=True, index=True
    )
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

    municipality: Mapped[Optional["Municipality"]] = relationship("Municipality")
    ward: Mapped["Ward"] = relationship("Ward", foreign_keys=[ward_id])


class OutbreakPrediction(Base):
    __tablename__ = "outbreak_predictions"
    __table_args__ = (
        ForeignKeyConstraint(
            ["ward_id", "municipality_id"],
            ["wards.id", "wards.municipality_id"],
            name="fk_predictions_ward_municipality",
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    municipality_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("municipalities.id", ondelete="RESTRICT"), nullable=True, index=True
    )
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

    municipality: Mapped[Optional["Municipality"]] = relationship("Municipality")
    ward: Mapped["Ward"] = relationship("Ward", back_populates="predictions", foreign_keys=[ward_id])


class WaterQualityRecord(Base):
    __tablename__ = "water_quality_records"
    __table_args__ = (
        ForeignKeyConstraint(
            ["ward_id", "municipality_id"],
            ["wards.id", "wards.municipality_id"],
            name="fk_water_quality_ward_municipality",
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    municipality_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("municipalities.id", ondelete="RESTRICT"), nullable=True, index=True
    )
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

    municipality: Mapped[Optional["Municipality"]] = relationship("Municipality")
    ward: Mapped["Ward"] = relationship("Ward", foreign_keys=[ward_id])


class HealthAlert(Base):
    __tablename__ = "health_alerts"
    __table_args__ = (
        ForeignKeyConstraint(
            ["ward_id", "municipality_id"],
            ["wards.id", "wards.municipality_id"],
            name="fk_alerts_ward_municipality",
        ),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=new_uuid)
    municipality_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("municipalities.id", ondelete="RESTRICT"), nullable=True, index=True
    )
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

    municipality: Mapped[Optional["Municipality"]] = relationship("Municipality")
    ward: Mapped[Optional["Ward"]] = relationship("Ward", foreign_keys=[ward_id])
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
    municipality_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("municipalities.id", ondelete="SET NULL"), nullable=True, index=True
    )
    actor_id: Mapped[Optional[str]] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    action_type: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(64), nullable=False)
    details: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    municipality: Mapped[Optional["Municipality"]] = relationship("Municipality")
    actor: Mapped[Optional["User"]] = relationship("User")
