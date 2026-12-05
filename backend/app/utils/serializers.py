from __future__ import annotations

from typing import Dict, Optional, Sequence, Set

from app.core.config import settings
from app.models.entities import District, HealthAlert, Municipality, Report, State, User, Ward
from app.schemas.schemas import (
    DistrictOut,
    HealthAlertOut,
    MunicipalityOut,
    MunicipalitySummaryOut,
    OfficialRemarkOut,
    PublicFeedItemOut,
    ReportImageOut,
    ReportOut,
    ReportStatusHistoryOut,
    StateOut,
    UserOut,
    WardOut,
)
from app.services.storage import (
    get_signed_report_image_urls,
    is_local_fallback_url,
    resolve_report_image_url,
)


def _resolve_report_images_map(reports: Sequence[Report], first_only: bool = False) -> Dict[str, str]:
    """Batch-resolve signed URLs for non-local report images when Supabase Storage is enabled."""
    if not settings.supabase_enabled:
        return {}

    paths: list[str] = []
    for report in reports:
        images = report.images[:1] if first_only else report.images
        for img in images:
            if img.storage_path and not is_local_fallback_url(img.public_url):
                paths.append(img.storage_path)

    if not paths:
        return {}
    return get_signed_report_image_urls(paths)


def serialize_state(state: State) -> StateOut:
    return StateOut.model_validate(state)


def serialize_district(district: District) -> DistrictOut:
    return DistrictOut(
        id=district.id,
        state_id=district.state_id,
        state_name=district.state.name if district.state else None,
        name=district.name,
        code=district.code,
        is_active=district.is_active,
    )


def serialize_municipality_summary(muni: Municipality) -> MunicipalitySummaryOut:
    dist = muni.district
    st = dist.state if dist else None
    return MunicipalitySummaryOut(
        id=muni.id,
        name=muni.name,
        code=muni.code,
        local_body_type=muni.local_body_type,
        district_id=muni.district_id,
        district_name=dist.name if dist else None,
        state_id=st.id if st else None,
        state_name=st.name if st else None,
        country_code=st.country_code if st else "IN",
        country_name=st.country_name if st else "India",
        center_lat=muni.center_lat,
        center_lng=muni.center_lng,
        is_verified=muni.is_verified,
        is_demo_data=muni.is_demo_data,
        data_source=muni.data_source,
        is_active=muni.is_active,
    )


def serialize_municipality(
    muni: Municipality,
    *,
    ward_count: int = 0,
    active_ward_count: int = 0,
) -> MunicipalityOut:
    summary = serialize_municipality_summary(muni)
    return MunicipalityOut(
        **summary.model_dump(),
        boundary_geojson=muni.boundary_geojson,
        ward_count=ward_count,
        active_ward_count=active_ward_count,
        created_at=muni.created_at,
        updated_at=muni.updated_at,
    )


def serialize_ward(ward: Ward) -> WardOut:
    muni = ward.municipality
    return WardOut(
        id=ward.id,
        municipality_id=ward.municipality_id,
        municipality_name=muni.name if muni else None,
        municipality_code=muni.code if muni else None,
        municipality_verified=muni.is_verified if muni else None,
        municipality_demo=muni.is_demo_data if muni else None,
        name=ward.name,
        code=ward.code,
        ward_number=ward.ward_number,
        district=ward.district,
        state=ward.state,
        population=ward.population,
        center_lat=ward.center_lat,
        center_lng=ward.center_lng,
        boundary_geojson=ward.boundary_geojson,
        is_verified=ward.is_verified,
        is_demo_data=ward.is_demo_data,
        data_source=ward.data_source,
        is_active=ward.is_active,
        current_risk_level=ward.current_risk_level,
        current_risk_score=ward.current_risk_score,
        last_risk_updated_at=ward.last_risk_updated_at,
        updated_at=ward.updated_at,
    )


def serialize_user(user: User) -> UserOut:
    assigned_ids = [a.ward_id for a in (user.ward_assignments or [])]
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        role=user.role,
        municipality_id=user.municipality_id,
        municipality_name=user.municipality.name if user.municipality else None,
        municipality_code=user.municipality.code if user.municipality else None,
        ward_id=user.ward_id,
        ward_name=user.ward.name if user.ward else None,
        assigned_ward_ids=assigned_ids,
        designation=user.designation,
        is_active=user.is_active,
        created_at=user.created_at,
    )


def serialize_report(
    report: Report,
    include_citizen_name: bool = False,
    signed_urls: Optional[Dict[str, str]] = None,
) -> ReportOut:
    if signed_urls is None and report.images:
        signed_urls = _resolve_report_images_map([report])

    return ReportOut(
        id=report.id,
        report_code=report.report_code,
        municipality_id=report.municipality_id,
        municipality_name=report.municipality.name if report.municipality else None,
        ward_id=report.ward_id,
        ward_name=report.ward.name if report.ward else "Unknown Ward",
        category=report.category,
        title=report.title,
        description=report.description,
        latitude=report.latitude,
        longitude=report.longitude,
        location_text=report.location_text,
        severity=report.severity,
        status=report.status,
        rejection_reason=report.rejection_reason,
        scheduled_action_date=report.scheduled_action_date,
        resolved_at=report.resolved_at,
        is_demo_data=report.is_demo_data,
        created_at=report.created_at,
        updated_at=report.updated_at,
        images=[
            ReportImageOut(
                id=img.id,
                public_url=resolve_report_image_url(
                    img.storage_path, img.public_url, signed_map=signed_urls
                ),
                file_name=img.file_name,
                mime_type=img.mime_type,
                file_size=img.file_size,
                created_at=img.created_at,
            )
            for img in report.images
        ],
        status_history=[ReportStatusHistoryOut.model_validate(h) for h in report.status_history],
        remarks=[
            OfficialRemarkOut(
                id=r.id,
                official_name=r.official.full_name if r.official else "Health Official",
                remark=r.remark,
                created_at=r.created_at,
            )
            for r in report.remarks
        ],
        citizen_name=(report.citizen.full_name if (include_citizen_name and report.citizen) else None),
    )


def serialize_reports(
    reports: Sequence[Report],
    include_citizen_name: bool = False,
) -> list[ReportOut]:
    signed_urls = _resolve_report_images_map(reports)
    return [
        serialize_report(r, include_citizen_name=include_citizen_name, signed_urls=signed_urls)
        for r in reports
    ]


def serialize_public_feed_item(
    report: Report,
    signed_urls: Optional[Dict[str, str]] = None,
) -> PublicFeedItemOut:
    thumb: Optional[str] = None
    if report.images:
        if signed_urls is None:
            signed_urls = _resolve_report_images_map([report], first_only=True)
        first_img = report.images[0]
        thumb = resolve_report_image_url(
            first_img.storage_path, first_img.public_url, signed_map=signed_urls
        )

    return PublicFeedItemOut(
        id=report.id,
        report_code=report.report_code,
        municipality_id=report.municipality_id,
        municipality_name=report.municipality.name if report.municipality else None,
        ward_id=report.ward_id,
        ward_name=report.ward.name if report.ward else "Unknown Ward",
        category=report.category,
        title=report.title,
        description=report.description,
        latitude=report.latitude,
        longitude=report.longitude,
        location_text=report.location_text,
        severity=report.severity,
        status=report.status,
        is_demo_data=report.is_demo_data,
        created_at=report.created_at,
        thumbnail_url=thumb,
    )


def serialize_public_feed_items(reports: Sequence[Report]) -> list[PublicFeedItemOut]:
    signed_urls = _resolve_report_images_map(reports, first_only=True)
    return [serialize_public_feed_item(r, signed_urls=signed_urls) for r in reports]


def serialize_alert(alert: HealthAlert, read_alert_ids: Optional[Set[str]] = None) -> HealthAlertOut:
    is_read = alert.id in read_alert_ids if read_alert_ids is not None else False
    muni_name = alert.municipality.name if alert.municipality else None
    fallback_all = f"All Wards ({muni_name})" if muni_name else "All Wards (Municipality-Wide)"
    return HealthAlertOut(
        id=alert.id,
        municipality_id=alert.municipality_id,
        municipality_name=muni_name,
        ward_id=alert.ward_id,
        ward_name=alert.ward.name if alert.ward else fallback_all,
        severity=alert.severity,
        title=alert.title,
        description=alert.description,
        recommended_actions=list(alert.recommended_actions or []),
        is_active=alert.is_active,
        is_demo_data=alert.is_demo_data,
        published_at=alert.published_at,
        is_read=is_read,
    )
