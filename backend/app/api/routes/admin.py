from __future__ import annotations

import csv
import io
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.core.security import require_roles
from app.database.session import get_db
from app.models.entities import (
    AuthorityActivityLog,
    HealthAlert,
    OfficialRemark,
    OutbreakObservation,
    OutbreakPrediction,
    Report,
    ReportStatusHistory,
    User,
    Ward,
    WaterQualityRecord,
)
from app.schemas.schemas import (
    ActivityLogOut,
    HealthAlertCreateRequest,
    HealthAlertOut,
    OfficialRemarkCreateRequest,
    OfficialRemarkOut,
    OutbreakObservationOut,
    PaginatedReportsOut,
    ReportOut,
    ReportStatusUpdateRequest,
    WardOut,
    WaterQualityRecordOut,
)
from app.services.ml_service import ml_service
from app.utils.serializers import serialize_alert, serialize_report, serialize_reports

router = APIRouter(prefix="/admin", tags=["Authority Dashboard"])


def _log_activity(
    db: Session,
    actor: User,
    action_type: str,
    entity_type: str,
    entity_id: str,
    details: dict,
) -> None:
    db.add(
        AuthorityActivityLog(
            actor_id=actor.id,
            action_type=action_type,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details,
        )
    )


@router.get("/overview")
def get_authority_overview(
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> dict:
    now = datetime.now(timezone.utc)
    week_ago = now - timedelta(days=7)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

    wards = db.query(Ward).order_by(Ward.current_risk_score.desc()).all()
    total_wards = len(wards)
    high_risk_wards = sum(1 for w in wards if w.current_risk_level == "High")

    all_reports = db.query(Report).options(joinedload(Report.ward), joinedload(Report.citizen)).all()
    reports_this_week = sum(
        1
        for r in all_reports
        if (r.created_at.replace(tzinfo=timezone.utc) if r.created_at.tzinfo is None else r.created_at) >= week_ago
    )
    reports_resolved = sum(1 for r in all_reports if r.status == "Resolved")

    alerts_today = (
        db.query(HealthAlert)
        .filter(HealthAlert.published_at >= today_start, HealthAlert.is_active.is_(True))
        .count()
    )

    # Trend series grouped by observation_date across district
    obs_rows = (
        db.query(
            OutbreakObservation.observation_date,
            func.sum(OutbreakObservation.waterborne_cases).label("waterborne_cases"),
            func.sum(OutbreakObservation.diarrhoea_cases).label("diarrhoea_cases"),
            func.sum(OutbreakObservation.sanitation_complaints).label("sanitation_complaints"),
            func.avg(OutbreakObservation.avg_turbidity).label("avg_turbidity"),
        )
        .group_by(OutbreakObservation.observation_date)
        .order_by(OutbreakObservation.observation_date.asc())
        .all()
    )
    risk_trend = [
        {
            "date": row.observation_date.isoformat(),
            "waterborne_cases": int(row.waterborne_cases or 0),
            "diarrhoea_cases": int(row.diarrhoea_cases or 0),
            "sanitation_complaints": int(row.sanitation_complaints or 0),
            "avg_turbidity": round(float(row.avg_turbidity or 0), 2),
        }
        for row in obs_rows
    ]

    ward_comparison = [
        {
            "ward_id": w.id,
            "code": w.code,
            "name": w.name,
            "risk_level": w.current_risk_level,
            "risk_score": round(float(w.current_risk_score), 1),
            "open_reports": sum(
                1 for r in all_reports if r.ward_id == w.id and r.status not in ("Resolved", "Rejected")
            ),
            "population": w.population,
        }
        for w in wards
    ]

    incoming_reports = (
        db.query(Report)
        .options(
            joinedload(Report.ward),
            joinedload(Report.images),
            joinedload(Report.status_history),
            joinedload(Report.remarks).joinedload(OfficialRemark.official),
            joinedload(Report.citizen),
        )
        .filter(Report.status.in_(["Reported", "Verified by Official", "Action Scheduled"]))
        .order_by(Report.created_at.desc())
        .limit(8)
        .all()
    )

    activities = (
        db.query(AuthorityActivityLog)
        .options(joinedload(AuthorityActivityLog.actor))
        .order_by(AuthorityActivityLog.created_at.desc())
        .limit(10)
        .all()
    )

    return {
        "kpis": {
            "total_wards": total_wards,
            "high_risk_wards": high_risk_wards,
            "reports_this_week": reports_this_week,
            "reports_resolved": reports_resolved,
            "alerts_sent_today": alerts_today,
            "total_reports": len(all_reports),
        },
        "risk_trend": risk_trend,
        "ward_comparison": ward_comparison,
        "priority_wards": [WardOut.model_validate(w) for w in wards[:4]],
        "incoming_reports": serialize_reports(incoming_reports, include_citizen_name=True),
        "recent_activities": [
            ActivityLogOut(
                id=a.id,
                actor_name=a.actor.full_name if a.actor else "System Official",
                action_type=a.action_type,
                entity_type=a.entity_type,
                entity_id=a.entity_id,
                details=a.details or {},
                created_at=a.created_at,
            )
            for a in activities
        ],
        "demo_notice": "Sample historical observations and initial seeded wards are marked as demonstration data.",
    }


@router.get("/wards")
def list_authority_wards(
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> list[dict]:
    wards = db.query(Ward).order_by(Ward.code.asc()).all()
    reports = db.query(Report).all()
    result = []
    for w in wards:
        ward_reports = [r for r in reports if r.ward_id == w.id]
        latest_pred = (
            db.query(OutbreakPrediction)
            .filter(OutbreakPrediction.ward_id == w.id)
            .order_by(OutbreakPrediction.predicted_at.desc())
            .first()
        )
        result.append(
            {
                "ward": WardOut.model_validate(w),
                "total_reports": len(ward_reports),
                "open_reports": sum(1 for r in ward_reports if r.status not in ("Resolved", "Rejected")),
                "resolved_reports": sum(1 for r in ward_reports if r.status == "Resolved"),
                "high_severity_reports": sum(
                    1 for r in ward_reports if r.severity == "High" and r.status != "Resolved"
                ),
                "contributing_factors": latest_pred.contributing_factors if latest_pred else [],
                "recommended_actions": latest_pred.recommended_actions if latest_pred else [],
            }
        )
    return result


@router.get("/wards/{ward_id}")
def get_ward_detail(
    ward_id: str,
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> dict:
    ward = db.query(Ward).filter(Ward.id == ward_id).first()
    if not ward:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ward not found.")

    recent_reports = (
        db.query(Report)
        .options(
            joinedload(Report.ward),
            joinedload(Report.images),
            joinedload(Report.status_history),
            joinedload(Report.remarks).joinedload(OfficialRemark.official),
            joinedload(Report.citizen),
        )
        .filter(Report.ward_id == ward.id)
        .order_by(Report.created_at.desc())
        .limit(15)
        .all()
    )
    latest_pred = (
        db.query(OutbreakPrediction)
        .filter(OutbreakPrediction.ward_id == ward.id)
        .order_by(OutbreakPrediction.predicted_at.desc())
        .first()
    )
    latest_obs = (
        db.query(OutbreakObservation)
        .filter(OutbreakObservation.ward_id == ward.id)
        .order_by(OutbreakObservation.observation_date.desc())
        .first()
    )
    return {
        "ward": WardOut.model_validate(ward),
        "recent_reports": serialize_reports(recent_reports, include_citizen_name=True),
        "latest_prediction": {
            "risk_level": latest_pred.risk_level,
            "risk_score": latest_pred.risk_score,
            "confidence": latest_pred.confidence,
            "contributing_factors": latest_pred.contributing_factors,
            "recommended_actions": latest_pred.recommended_actions,
            "predicted_at": latest_pred.predicted_at,
        }
        if latest_pred
        else None,
        "latest_observation": OutbreakObservationOut(
            id=latest_obs.id,
            ward_id=latest_obs.ward_id,
            ward_name=ward.name,
            observation_date=latest_obs.observation_date,
            waterborne_cases=latest_obs.waterborne_cases,
            diarrhoea_cases=latest_obs.diarrhoea_cases,
            fever_cases=latest_obs.fever_cases,
            unsafe_water_reports=latest_obs.unsafe_water_reports,
            sanitation_complaints=latest_obs.sanitation_complaints,
            rainfall_mm=latest_obs.rainfall_mm,
            avg_temp_c=latest_obs.avg_temp_c,
            avg_turbidity=latest_obs.avg_turbidity,
            avg_ph=latest_obs.avg_ph,
            avg_tds=latest_obs.avg_tds,
            is_demo_data=latest_obs.is_demo_data,
        )
        if latest_obs
        else None,
    }


def _apply_report_filters(query, q: Optional[str], ward_id: Optional[str], category: Optional[str], severity: Optional[str], status_filter: Optional[str]):
    if ward_id:
        query = query.filter(Report.ward_id == ward_id)
    if category:
        query = query.filter(Report.category == category)
    if severity:
        query = query.filter(Report.severity == severity)
    if status_filter:
        query = query.filter(Report.status == status_filter)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Report.report_code.ilike(pattern),
                Report.title.ilike(pattern),
                Report.location_text.ilike(pattern),
                Report.description.ilike(pattern),
            )
        )
    return query


@router.get("/reports", response_model=PaginatedReportsOut)
def list_all_reports(
    q: Optional[str] = Query(None),
    ward_id: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> PaginatedReportsOut:
    query = db.query(Report).options(
        joinedload(Report.ward),
        joinedload(Report.images),
        joinedload(Report.status_history),
        joinedload(Report.remarks).joinedload(OfficialRemark.official),
        joinedload(Report.citizen),
    )
    query = _apply_report_filters(query, q, ward_id, category, severity, status_filter)
    total = query.count()
    items = (
        query.order_by(Report.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return PaginatedReportsOut(
        items=serialize_reports(items, include_citizen_name=True),
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/reports/export")
def export_reports_csv(
    q: Optional[str] = Query(None),
    ward_id: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    query = db.query(Report).options(joinedload(Report.ward), joinedload(Report.citizen))
    query = _apply_report_filters(query, q, ward_id, category, severity, status_filter)
    rows = query.order_by(Report.created_at.desc()).all()

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "Report Code",
            "Ward",
            "Category",
            "Severity",
            "Status",
            "Title",
            "Location",
            "Latitude",
            "Longitude",
            "Submitted At",
            "Resolved At",
            "Demo Data",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r.report_code,
                r.ward.name if r.ward else "",
                r.category,
                r.severity,
                r.status,
                r.title,
                r.location_text,
                r.latitude,
                r.longitude,
                r.created_at.isoformat(),
                r.resolved_at.isoformat() if r.resolved_at else "",
                "Yes" if r.is_demo_data else "No",
            ]
        )

    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="swasthyasetu_reports.csv"'},
    )


@router.patch("/reports/{report_id}/status", response_model=ReportOut)
def update_report_status(
    report_id: str,
    payload: ReportStatusUpdateRequest,
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> ReportOut:
    report = (
        db.query(Report)
        .options(
            joinedload(Report.ward),
            joinedload(Report.images),
            joinedload(Report.status_history),
            joinedload(Report.remarks).joinedload(OfficialRemark.official),
            joinedload(Report.citizen),
        )
        .filter(Report.id == report_id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found.")

    if payload.status == "Rejected" and not (payload.rejection_reason or "").strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A rejection reason is required when rejecting a report.",
        )

    previous_status = report.status
    report.status = payload.status
    report.assigned_official_id = current_user.id

    if payload.severity:
        report.severity = payload.severity
    if payload.status == "Rejected":
        report.rejection_reason = payload.rejection_reason.strip()
    if payload.status == "Action Scheduled":
        report.scheduled_action_date = payload.scheduled_action_date or (
            datetime.now(timezone.utc) + timedelta(days=1)
        )
    if payload.status == "Resolved":
        report.resolved_at = datetime.now(timezone.utc)

    note_text = (payload.notes or "").strip()
    if payload.status == "Rejected" and not note_text:
        note_text = f"Rejected: {report.rejection_reason}"
    elif not note_text:
        note_text = f"Status updated to {payload.status} by {current_user.full_name}."

    db.add(
        ReportStatusHistory(
            report_id=report.id,
            previous_status=previous_status,
            new_status=payload.status,
            changed_by=current_user.id,
            notes=note_text,
        )
    )
    _log_activity(
        db,
        current_user,
        "UPDATED_REPORT_STATUS",
        "report",
        report.id,
        {
            "report_code": report.report_code,
            "previous_status": previous_status,
            "new_status": payload.status,
        },
    )
    db.commit()
    db.refresh(report)
    return serialize_report(report, include_citizen_name=True)


@router.post("/reports/{report_id}/remarks", response_model=OfficialRemarkOut, status_code=status.HTTP_201_CREATED)
def add_official_remark(
    report_id: str,
    payload: OfficialRemarkCreateRequest,
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> OfficialRemarkOut:
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found.")

    remark = OfficialRemark(
        report_id=report.id,
        official_id=current_user.id,
        remark=payload.remark.strip(),
    )
    db.add(remark)
    _log_activity(
        db,
        current_user,
        "ADDED_OFFICIAL_REMARK",
        "report",
        report.id,
        {"report_code": report.report_code},
    )
    db.commit()
    db.refresh(remark)

    return OfficialRemarkOut(
        id=remark.id,
        official_name=current_user.full_name,
        remark=remark.remark,
        created_at=remark.created_at,
    )


@router.get("/analytics")
def get_outbreak_analytics(
    ward_id: Optional[str] = Query(None),
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> dict:
    obs_query = db.query(OutbreakObservation).options(joinedload(OutbreakObservation.ward))
    if ward_id:
        obs_query = obs_query.filter(OutbreakObservation.ward_id == ward_id)
    observations = obs_query.order_by(OutbreakObservation.observation_date.asc()).all()

    wards = db.query(Ward).order_by(Ward.code.asc()).all()
    latest_predictions = []
    for w in wards:
        pred = (
            db.query(OutbreakPrediction)
            .filter(OutbreakPrediction.ward_id == w.id)
            .order_by(OutbreakPrediction.predicted_at.desc())
            .first()
        )
        if pred:
            latest_predictions.append(
                {
                    "ward_id": w.id,
                    "ward_name": w.name,
                    "ward_code": w.code,
                    "risk_level": pred.risk_level,
                    "risk_score": round(float(pred.risk_score), 1),
                    "confidence": round(float(pred.confidence), 3),
                    "contributing_factors": pred.contributing_factors,
                    "recommended_actions": pred.recommended_actions,
                    "is_demo_prediction": pred.is_demo_prediction,
                    "predicted_at": pred.predicted_at.isoformat(),
                }
            )

    return {
        "observations": [
            OutbreakObservationOut(
                id=o.id,
                ward_id=o.ward_id,
                ward_name=o.ward.name if o.ward else "Unknown",
                observation_date=o.observation_date,
                waterborne_cases=o.waterborne_cases,
                diarrhoea_cases=o.diarrhoea_cases,
                fever_cases=o.fever_cases,
                unsafe_water_reports=o.unsafe_water_reports,
                sanitation_complaints=o.sanitation_complaints,
                rainfall_mm=o.rainfall_mm,
                avg_temp_c=o.avg_temp_c,
                avg_turbidity=o.avg_turbidity,
                avg_ph=o.avg_ph,
                avg_tds=o.avg_tds,
                is_demo_data=o.is_demo_data,
            )
            for o in observations
        ],
        "predictions": latest_predictions,
        "feature_importance": ml_service.outbreak_meta.get("feature_importance", {}),
        "model_metrics": ml_service.outbreak_meta.get("metrics", {}),
        "disclaimer": (
            "Observations marked as demo data are fictional demonstration records. "
            "AI risk predictions support public-health prioritization and do not replace clinical diagnosis."
        ),
    }


@router.get("/water-quality", response_model=list[WaterQualityRecordOut])
def list_water_quality_records(
    ward_id: Optional[str] = Query(None),
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> list[WaterQualityRecordOut]:
    query = db.query(WaterQualityRecord).options(joinedload(WaterQualityRecord.ward))
    if ward_id:
        query = query.filter(WaterQualityRecord.ward_id == ward_id)
    records = query.order_by(WaterQualityRecord.created_at.desc()).limit(50).all()
    return [
        WaterQualityRecordOut(
            id=r.id,
            ward_id=r.ward_id,
            ward_name=r.ward.name if r.ward else "Unknown Ward",
            sample_location=r.sample_location,
            ph=r.ph,
            turbidity=r.turbidity,
            tds=r.tds,
            residual_chlorine=r.residual_chlorine,
            dissolved_oxygen=r.dissolved_oxygen,
            nitrates=r.nitrates,
            predicted_classification=r.predicted_classification,
            confidence=r.confidence,
            explanation=r.explanation,
            recommendation=r.recommendation,
            is_lab_verified=r.is_lab_verified,
            is_demo_data=r.is_demo_data,
            created_at=r.created_at,
        )
        for r in records
    ]


@router.get("/alerts", response_model=list[HealthAlertOut])
def list_admin_alerts(
    ward_id: Optional[str] = Query(None),
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> list[HealthAlertOut]:
    query = db.query(HealthAlert).options(joinedload(HealthAlert.ward))
    if ward_id:
        query = query.filter(HealthAlert.ward_id == ward_id)
    alerts = query.order_by(HealthAlert.published_at.desc()).all()
    return [serialize_alert(a) for a in alerts]


@router.post("/alerts", response_model=HealthAlertOut, status_code=status.HTTP_201_CREATED)
def create_health_alert(
    payload: HealthAlertCreateRequest,
    current_user: User = Depends(require_roles("AUTHORITY", "ADMIN")),
    db: Session = Depends(get_db),
) -> HealthAlertOut:
    ward: Optional[Ward] = None
    if payload.ward_id:
        ward = db.query(Ward).filter(Ward.id == payload.ward_id).first()
        if not ward:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Target ward not found.")

    alert = HealthAlert(
        ward_id=ward.id if ward else None,
        created_by=current_user.id,
        severity=payload.severity,
        title=payload.title.strip(),
        description=payload.description.strip(),
        recommended_actions=[a.strip() for a in payload.recommended_actions if a.strip()],
        is_active=True,
        is_demo_data=False,
    )
    db.add(alert)
    db.flush()
    _log_activity(
        db,
        current_user,
        "PUBLISHED_ALERT",
        "health_alert",
        alert.id,
        {
            "title": alert.title,
            "severity": alert.severity,
            "ward_name": ward.name if ward else "All Wards",
        },
    )
    db.commit()
    db.refresh(alert)
    return serialize_alert(alert)
