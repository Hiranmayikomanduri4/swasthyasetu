from __future__ import annotations

from typing import Dict, Optional, Sequence, Set

from app.core.config import settings
from app.models.entities import HealthAlert, Report, User
from app.schemas.schemas import (
    HealthAlertOut,
    OfficialRemarkOut,
    PublicFeedItemOut,
    ReportImageOut,
    ReportOut,
    ReportStatusHistoryOut,
    UserOut,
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


def serialize_user(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        role=user.role,
        ward_id=user.ward_id,
        ward_name=user.ward.name if user.ward else None,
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
    return HealthAlertOut(
        id=alert.id,
        ward_id=alert.ward_id,
        ward_name=alert.ward.name if alert.ward else "All Wards (District-Wide)",
        severity=alert.severity,
        title=alert.title,
        description=alert.description,
        recommended_actions=list(alert.recommended_actions or []),
        is_active=alert.is_active,
        is_demo_data=alert.is_demo_data,
        published_at=alert.published_at,
        is_read=is_read,
    )
