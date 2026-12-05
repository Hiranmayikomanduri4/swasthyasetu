from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.core.scoping import resolve_ward_scope
from app.core.security import get_current_user, require_roles
from app.database.session import get_db
from app.models.entities import (
    AlertReadStatus,
    CitizenProfile,
    District,
    HealthAlert,
    Municipality,
    OutbreakPrediction,
    Report,
    ReportImage,
    ReportStatusHistory,
    User,
    Ward,
)
from app.schemas.schemas import (
    CitizenHomeOut,
    CitizenProfileOut,
    CitizenProfileUpdate,
    PaginatedReportsOut,
    PublicFeedItemOut,
    ReportOut,
)
from app.services.storage import save_report_image
from app.utils.serializers import (
    serialize_alert,
    serialize_municipality_summary,
    serialize_public_feed_items,
    serialize_report,
    serialize_reports,
    serialize_user,
    serialize_ward,
)

router = APIRouter(prefix="/citizen", tags=["Citizen"])

ALLOWED_CATEGORIES = {"Unsafe Water", "Garbage Pileup", "Open Drainage", "Other Hazard"}
ALLOWED_SEVERITIES = {"Low", "Medium", "High"}


def _default_severity_for_category(category: str) -> str:
    if category in ("Unsafe Water", "Open Drainage"):
        return "High"
    if category == "Garbage Pileup":
        return "Medium"
    return "Low"


def _generate_report_code(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    suffix = uuid.uuid4().hex[:6].upper()
    code = f"SS-{year}-{suffix}"
    while db.query(Report).filter(Report.report_code == code).first():
        code = f"SS-{year}-{uuid.uuid4().hex[:6].upper()}"
    return code


@router.get("/profile", response_model=CitizenProfileOut)
def get_citizen_profile(
    current_user: User = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
) -> CitizenProfileOut:
    user = (
        db.query(User)
        .options(
            joinedload(User.municipality).joinedload(Municipality.district).joinedload(District.state),
            joinedload(User.ward),
            joinedload(User.ward_assignments),
        )
        .filter(User.id == current_user.id)
        .first()
    ) or current_user
    profile = db.query(CitizenProfile).filter(CitizenProfile.user_id == user.id).first()
    ward = (
        db.query(Ward)
        .options(
            joinedload(Ward.municipality)
            .joinedload(Municipality.district)
            .joinedload(District.state)
        )
        .filter(Ward.id == user.ward_id)
        .first()
        if user.ward_id
        else None
    )
    muni = ward.municipality if (ward and ward.municipality) else user.municipality
    return CitizenProfileOut(
        user=serialize_user(user),
        municipality=serialize_municipality_summary(muni) if muni else None,
        ward=serialize_ward(ward) if ward else None,
        address_landmark=profile.address_landmark if profile else None,
        household_size=profile.household_size if profile else 4,
        preferred_language=profile.preferred_language if profile else "en",
        notification_opt_in=profile.notification_opt_in if profile else True,
    )


@router.patch("/profile", response_model=CitizenProfileOut)
def update_citizen_profile(
    payload: CitizenProfileUpdate,
    current_user: User = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
) -> CitizenProfileOut:
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip() or None

    if payload.ward_id is not None:
        ward = (
            db.query(Ward)
            .options(joinedload(Ward.municipality))
            .filter(Ward.id == payload.ward_id)
            .first()
        )
        if not ward or not ward.is_active:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or inactive ward selected.")
        if not ward.municipality_id or not ward.municipality or not ward.municipality.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected ward does not belong to an active municipality.",
            )
        if payload.municipality_id is not None and ward.municipality_id != payload.municipality_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected ward does not belong to the chosen municipality.",
            )
        current_user.ward_id = ward.id
        current_user.municipality_id = ward.municipality_id
    elif payload.municipality_id is not None:
        if payload.municipality_id != current_user.municipality_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please also select a ward belonging to the selected municipality.",
            )

    profile = db.query(CitizenProfile).filter(CitizenProfile.user_id == current_user.id).first()
    if not profile:
        profile = CitizenProfile(
            user_id=current_user.id,
            municipality_id=current_user.municipality_id,
            ward_id=current_user.ward_id,
        )
        db.add(profile)

    if payload.ward_id is not None:
        profile.ward_id = current_user.ward_id
        profile.municipality_id = current_user.municipality_id
    if payload.address_landmark is not None:
        profile.address_landmark = payload.address_landmark.strip() or None
    if payload.household_size is not None:
        profile.household_size = payload.household_size
    if payload.preferred_language is not None:
        profile.preferred_language = payload.preferred_language.strip()
    if payload.notification_opt_in is not None:
        profile.notification_opt_in = payload.notification_opt_in

    db.commit()
    db.refresh(current_user)
    return get_citizen_profile(current_user=current_user, db=db)


@router.get("/home", response_model=CitizenHomeOut)
def get_citizen_home(
    current_user: User = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
) -> CitizenHomeOut:
    ward = (
        db.query(Ward)
        .options(
            joinedload(Ward.municipality)
            .joinedload(Municipality.district)
            .joinedload(District.state)
        )
        .filter(Ward.id == current_user.ward_id)
        .first()
        if current_user.ward_id
        else None
    )
    if not ward and current_user.municipality_id:
        ward = (
            db.query(Ward)
            .options(
                joinedload(Ward.municipality)
                .joinedload(Municipality.district)
                .joinedload(District.state)
            )
            .filter(Ward.municipality_id == current_user.municipality_id, Ward.is_active.is_(True))
            .order_by(Ward.ward_number.asc().nulls_last(), Ward.code.asc())
            .first()
        )

    muni = None
    muni_id = ward.municipality_id if ward else current_user.municipality_id
    if ward and ward.municipality:
        muni = ward.municipality
    elif muni_id:
        muni = (
            db.query(Municipality)
            .options(joinedload(Municipality.district).joinedload(District.state))
            .filter(Municipality.id == muni_id)
            .first()
        )

    latest_pred = None
    if ward:
        latest_pred = (
            db.query(OutbreakPrediction)
            .filter(OutbreakPrediction.ward_id == ward.id)
            .order_by(OutbreakPrediction.predicted_at.desc())
            .first()
        )

    risk_level = ward.current_risk_level if ward else "Low"
    risk_score = round(float(ward.current_risk_score), 1) if ward else 15.0
    last_updated = ward.last_risk_updated_at if ward else datetime.now(timezone.utc)

    risk_summary_map = {
        "High": "Elevated waterborne & sanitation risk signals detected. Boil drinking water and follow ward advisories.",
        "Medium": "Moderate sanitation risk observed. Avoid stagnant drainage and verify drinking water clarity.",
        "Low": "Community health and sanitation indicators are currently stable. Continue preventive hygiene practices.",
    }

    my_reports = db.query(Report).filter(Report.citizen_id == current_user.id).all()
    total_reports = len(my_reports)
    resolved_reports = sum(1 for r in my_reports if r.status == "Resolved")
    pending_reports = sum(1 for r in my_reports if r.status not in ("Resolved", "Rejected"))

    alerts = []
    if muni_id:
        alerts_query = (
            db.query(HealthAlert)
            .options(joinedload(HealthAlert.ward), joinedload(HealthAlert.municipality))
            .filter(
                HealthAlert.is_active.is_(True),
                HealthAlert.municipality_id == muni_id,
            )
        )
        if ward:
            alerts_query = alerts_query.filter(
                or_(HealthAlert.ward_id == ward.id, HealthAlert.ward_id.is_(None))
            )
        else:
            alerts_query = alerts_query.filter(HealthAlert.ward_id.is_(None))
        alerts = alerts_query.order_by(HealthAlert.published_at.desc()).all()

    read_ids = {
        row.alert_id
        for row in db.query(AlertReadStatus).filter(AlertReadStatus.user_id == current_user.id).all()
    }
    unread_count = sum(1 for a in alerts if a.id not in read_ids)
    latest_alert = serialize_alert(alerts[0], read_ids) if alerts else None

    health_tips = [
        {
            "title": "Safe Drinking Water",
            "detail": "Boil drinking water for at least 1 minute or use approved chlorine tablets if turbidity increases.",
        },
        {
            "title": "Prevent Stagnant Water",
            "detail": "Report blocked open drains and clear puddles around households to prevent vector breeding.",
        },
        {
            "title": "Early Dehydration Care",
            "detail": "Use ORS packets promptly during diarrhoea episodes and visit the nearest Primary Health Centre if symptoms persist.",
        },
    ]

    return CitizenHomeOut(
        citizen_name=current_user.full_name,
        municipality=serialize_municipality_summary(muni) if muni else None,
        ward=serialize_ward(ward) if ward else None,
        risk_banner={
            "risk_level": risk_level,
            "risk_score": risk_score,
            "last_updated": last_updated.isoformat(),
            "summary": risk_summary_map.get(risk_level, risk_summary_map["Low"]),
            "contributing_factors": latest_pred.contributing_factors if latest_pred else [],
            "is_demo_prediction": latest_pred.is_demo_prediction if latest_pred else True,
        },
        report_summary={
            "total": total_reports,
            "pending": pending_reports,
            "resolved": resolved_reports,
        },
        latest_alert=latest_alert,
        unread_alert_count=unread_count,
        health_tips=health_tips,
        demo_notice=(
            "Baseline ward indicators and historical seed records include clearly labelled demonstration data "
            "for Community Service Project evaluation."
        ),
    )


@router.get("/reports", response_model=PaginatedReportsOut)
def list_my_reports(
    status_filter: Optional[str] = Query(None, alias="status"),
    category: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
) -> PaginatedReportsOut:
    base_query = (
        db.query(Report)
        .options(
            joinedload(Report.municipality),
            joinedload(Report.ward),
            joinedload(Report.images),
            joinedload(Report.status_history),
            joinedload(Report.remarks).joinedload(Report.remarks.property.mapper.class_.official),
        )
        .filter(Report.citizen_id == current_user.id)
    )

    all_own = db.query(Report).filter(Report.citizen_id == current_user.id).all()
    stats = {
        "total": len(all_own),
        "pending": sum(1 for r in all_own if r.status not in ("Resolved", "Rejected")),
        "resolved": sum(1 for r in all_own if r.status == "Resolved"),
    }

    if status_filter:
        base_query = base_query.filter(Report.status == status_filter)
    if category:
        base_query = base_query.filter(Report.category == category)

    total = base_query.count()
    items = (
        base_query.order_by(Report.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return PaginatedReportsOut(
        items=serialize_reports(items),
        total=total,
        page=page,
        page_size=page_size,
        stats=stats,
    )


@router.post("/reports", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
async def submit_report(
    request: Request,
    ward_id: str = Form(...),
    municipality_id: Optional[str] = Form(None),
    category: str = Form(...),
    location_text: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    title: Optional[str] = Form(None),
    description: Optional[str] = Form(None),
    severity: Optional[str] = Form(None),
    photo: Optional[UploadFile] = File(None),
    current_user: User = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
) -> ReportOut:
    if category not in ALLOWED_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Category must be one of: {', '.join(sorted(ALLOWED_CATEGORIES))}.",
        )

    ward = (
        db.query(Ward)
        .options(joinedload(Ward.municipality))
        .filter(Ward.id == ward_id)
        .first()
    )
    if not ward or not ward.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected ward was not found or is inactive.")
    if not ward.municipality_id or not ward.municipality or not ward.municipality.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected ward is not linked to an active municipality.",
        )
    if municipality_id and ward.municipality_id != municipality_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected ward does not belong to the chosen municipality.",
        )

    chosen_severity = severity if severity in ALLOWED_SEVERITIES else _default_severity_for_category(category)
    clean_location = location_text.strip()
    if len(clean_location) < 3:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please enter a valid location or landmark.")

    clean_title = (title or "").strip() or f"{category} near {clean_location[:90]}"
    report_code = _generate_report_code(db)

    report = Report(
        report_code=report_code,
        citizen_id=current_user.id,
        municipality_id=ward.municipality_id,
        ward_id=ward.id,
        category=category,
        title=clean_title[:180],
        description=description.strip() if description else None,
        latitude=latitude,
        longitude=longitude,
        location_text=clean_location[:255],
        severity=chosen_severity,
        status="Reported",
        is_demo_data=False,
    )
    db.add(report)
    db.flush()

    db.add(
        ReportStatusHistory(
            report_id=report.id,
            previous_status=None,
            new_status="Reported",
            changed_by=current_user.id,
            notes="Submitted via Citizen Portal.",
        )
    )

    if photo and photo.filename:
        base_url = str(request.base_url).rstrip("/")
        storage_path, public_url, file_size = await save_report_image(photo, report_code, base_url)
        db.add(
            ReportImage(
                report_id=report.id,
                storage_path=storage_path,
                public_url=public_url,
                file_name=photo.filename[:255],
                mime_type=(photo.content_type or "image/jpeg")[:100],
                file_size=file_size,
            )
        )

    db.commit()

    created = (
        db.query(Report)
        .options(
            joinedload(Report.municipality),
            joinedload(Report.ward),
            joinedload(Report.images),
            joinedload(Report.status_history),
            joinedload(Report.remarks),
        )
        .filter(Report.id == report.id)
        .first()
    )
    return serialize_report(created)


@router.get("/reports/{report_id}", response_model=ReportOut)
def get_my_report_detail(
    report_id: str,
    current_user: User = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
) -> ReportOut:
    report = (
        db.query(Report)
        .options(
            joinedload(Report.municipality),
            joinedload(Report.ward),
            joinedload(Report.images),
            joinedload(Report.status_history),
            joinedload(Report.remarks),
        )
        .filter(Report.id == report_id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found.")
    if report.citizen_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only view your own report history.")
    return serialize_report(report)


@router.get("/feed", response_model=list[PublicFeedItemOut])
def get_community_feed(
    municipality_id: Optional[str] = Query(None),
    ward_id: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    limit: int = Query(100, ge=1, le=300),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[PublicFeedItemOut]:
    query = (
        db.query(Report)
        .options(
            joinedload(Report.municipality),
            joinedload(Report.ward),
            joinedload(Report.images),
        )
        .filter(Report.status != "Rejected")
    )

    if current_user.role == "AUTHORITY":
        eff_muni_id, allowed_ward_ids = resolve_ward_scope(db, current_user, municipality_id, ward_id)
        if eff_muni_id:
            query = query.filter(Report.municipality_id == eff_muni_id)
        if allowed_ward_ids is not None:
            query = query.filter(Report.ward_id.in_(allowed_ward_ids))
    else:
        if ward_id:
            ward = db.query(Ward).filter(Ward.id == ward_id).first()
            if not ward:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected ward was not found.")
            if municipality_id and ward.municipality_id != municipality_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected ward does not belong to the chosen municipality.",
                )
            query = query.filter(Report.ward_id == ward.id)
        elif municipality_id:
            query = query.filter(Report.municipality_id == municipality_id)
        elif current_user.role == "CITIZEN" and current_user.municipality_id:
            query = query.filter(Report.municipality_id == current_user.municipality_id)

    if category:
        query = query.filter(Report.category == category)
    if status_filter:
        query = query.filter(Report.status == status_filter)

    reports = query.order_by(Report.created_at.desc()).limit(limit).all()
    return serialize_public_feed_items(reports)


@router.get("/alerts")
def list_citizen_alerts(
    ward_id: Optional[str] = Query(None),
    current_user: User = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
) -> dict:
    effective_ward_id = ward_id or current_user.ward_id
    muni_id = current_user.municipality_id
    if effective_ward_id:
        ward = db.query(Ward).filter(Ward.id == effective_ward_id).first()
        if ward:
            if current_user.municipality_id and ward.municipality_id != current_user.municipality_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cannot view ward alerts outside your municipality.",
                )
            muni_id = ward.municipality_id

    alerts = []
    if muni_id:
        query = (
            db.query(HealthAlert)
            .options(joinedload(HealthAlert.ward), joinedload(HealthAlert.municipality))
            .filter(HealthAlert.is_active.is_(True), HealthAlert.municipality_id == muni_id)
        )
        if effective_ward_id:
            query = query.filter(or_(HealthAlert.ward_id == effective_ward_id, HealthAlert.ward_id.is_(None)))
        else:
            query = query.filter(HealthAlert.ward_id.is_(None))
        alerts = query.order_by(HealthAlert.published_at.desc()).all()

    read_ids = {
        row.alert_id
        for row in db.query(AlertReadStatus).filter(AlertReadStatus.user_id == current_user.id).all()
    }
    serialized = [serialize_alert(a, read_ids) for a in alerts]
    unread_count = sum(1 for a in serialized if not a.is_read)

    return {
        "items": serialized,
        "unread_count": unread_count,
        "total": len(serialized),
        "push_sms_status": "Planned for future SMS/Push gateway integration; alerts update in-app.",
    }


@router.patch("/alerts/{alert_id}/read")
def mark_alert_read(
    alert_id: str,
    current_user: User = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
) -> dict:
    alert = db.query(HealthAlert).filter(HealthAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Health alert not found.")
    if current_user.municipality_id and alert.municipality_id != current_user.municipality_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot modify alerts belonging to another municipality.",
        )

    existing = (
        db.query(AlertReadStatus)
        .filter(AlertReadStatus.alert_id == alert_id, AlertReadStatus.user_id == current_user.id)
        .first()
    )
    if not existing:
        db.add(AlertReadStatus(alert_id=alert_id, user_id=current_user.id))
        db.commit()

    return {"alert_id": alert_id, "is_read": True}
