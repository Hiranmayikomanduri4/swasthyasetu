from __future__ import annotations

import re
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.entities import (
    AuthorityActivityLog,
    CitizenProfile,
    District,
    HealthAlert,
    Municipality,
    OfficialRemark,
    OutbreakObservation,
    OutbreakPrediction,
    Report,
    ReportStatusHistory,
    State,
    User,
    Ward,
    WaterQualityRecord,
)

TELANGANA_STATE_ID = "a1000000-0000-4000-8000-000000000001"
AP_STATE_ID = "a1000000-0000-4000-8000-000000000002"

NANDIGRAM_DISTRICT_ID = "b1000000-0000-4000-8000-000000000001"
GUNTUR_DISTRICT_ID = "b1000000-0000-4000-8000-000000000002"
NTR_DISTRICT_ID = "b1000000-0000-4000-8000-000000000003"

NANDIGRAM_DEMO_MUNICIPALITY_ID = "c1000000-0000-4000-8000-000000000001"
GUNTUR_MUNICIPALITY_ID = "c1000000-0000-4000-8000-000000000002"
VIJAYAWADA_MUNICIPALITY_ID = "c1000000-0000-4000-8000-000000000003"

DEMO_WARD_IDS = frozenset(
    {
        "11111111-1111-4111-8111-111111111101",
        "11111111-1111-4111-8111-111111111102",
        "11111111-1111-4111-8111-111111111103",
        "11111111-1111-4111-8111-111111111104",
        "11111111-1111-4111-8111-111111111105",
        "11111111-1111-4111-8111-111111111106",
    }
)
DEMO_WARD_CODES = frozenset({"W-01", "W-02", "W-03", "W-04", "W-05", "W-06"})
DEMO_BLOCK_ALERT_ID = "44444444-4444-4444-8444-444444444403"


def _parse_ward_number(code: str) -> int | None:
    match = re.match(r"^W-(\d+)$", (code or "").strip(), re.IGNORECASE)
    return int(match.group(1)) if match else None


def _get_or_create_state(
    db: Session,
    *,
    name: str,
    code: str,
    preferred_id: str | None = None,
) -> State:
    existing = db.query(State).filter(func.lower(State.name) == name.strip().lower()).first()
    if existing:
        if existing.code.strip().lower() != code.strip().lower():
            raise ValueError(
                f"State identifier conflict: '{existing.name}' already exists with code '{existing.code}', expected '{code}'."
            )
        return existing

    code_owner = db.query(State).filter(func.lower(State.code) == code.strip().lower()).first()
    if code_owner:
        raise ValueError(
            f"State code collision: code '{code}' is already assigned to '{code_owner.name}'."
        )

    kwargs: dict = {
        "country_code": "IN",
        "country_name": "India",
        "name": name.strip(),
        "code": code.strip(),
    }
    if preferred_id:
        id_owner = db.get(State, preferred_id)
        if id_owner is not None:
            raise ValueError(
                f"State ID collision: preferred_id '{preferred_id}' already belongs to '{id_owner.name}' ({id_owner.code})."
            )
        kwargs["id"] = preferred_id

    try:
        with db.begin_nested():
            obj = State(**kwargs)
            db.add(obj)
            db.flush()
            return obj
    except IntegrityError as exc:
        existing = db.query(State).filter(func.lower(State.name) == name.strip().lower()).first()
        if existing and existing.code.strip().lower() == code.strip().lower():
            return existing
        raise ValueError(f"Failed to resolve or create state '{name}' ({code}).") from exc


def _get_or_create_district(
    db: Session,
    *,
    state: State,
    name: str,
    code: str,
    preferred_id: str | None = None,
) -> District:
    existing = (
        db.query(District)
        .filter(District.state_id == state.id, func.lower(District.name) == name.strip().lower())
        .first()
    )
    if existing:
        if existing.code.strip().lower() != code.strip().lower():
            raise ValueError(
                f"District identifier conflict: '{existing.name}' already exists with code '{existing.code}', expected '{code}'."
            )
        return existing

    code_owner = db.query(District).filter(func.lower(District.code) == code.strip().lower()).first()
    if code_owner:
        raise ValueError(
            f"District code collision: code '{code}' already belongs to '{code_owner.name}' (state_id={code_owner.state_id})."
        )

    kwargs: dict = {
        "state_id": state.id,
        "name": name.strip(),
        "code": code.strip(),
    }
    if preferred_id:
        id_owner = db.get(District, preferred_id)
        if id_owner is not None:
            raise ValueError(
                f"District ID collision: preferred_id '{preferred_id}' already belongs to '{id_owner.name}' ({id_owner.code})."
            )
        kwargs["id"] = preferred_id

    try:
        with db.begin_nested():
            obj = District(**kwargs)
            db.add(obj)
            db.flush()
            return obj
    except IntegrityError as exc:
        existing = (
            db.query(District)
            .filter(District.state_id == state.id, func.lower(District.name) == name.strip().lower())
            .first()
        )
        if existing and existing.code.strip().lower() == code.strip().lower():
            return existing
        raise ValueError(f"Failed to resolve or create district '{name}' ({code}).") from exc


def _get_or_create_municipality(
    db: Session,
    *,
    district: District,
    name: str,
    code: str,
    local_body_type: str,
    is_verified: bool,
    is_demo_data: bool,
    data_source: str,
    preferred_id: str | None = None,
) -> Municipality:
    existing = (
        db.query(Municipality)
        .filter(
            Municipality.district_id == district.id,
            func.lower(Municipality.name) == name.strip().lower(),
        )
        .first()
    )
    if existing:
        if existing.code.strip().lower() != code.strip().lower():
            raise ValueError(
                f"Municipality identifier conflict: '{existing.name}' already exists with code '{existing.code}', expected '{code}'."
            )
        return existing

    code_owner = (
        db.query(Municipality).filter(func.lower(Municipality.code) == code.strip().lower()).first()
    )
    if code_owner:
        raise ValueError(
            f"Municipality code collision: code '{code}' already belongs to '{code_owner.name}' (district_id={code_owner.district_id})."
        )

    kwargs: dict = {
        "district_id": district.id,
        "name": name.strip(),
        "code": code.strip(),
        "local_body_type": local_body_type,
        "center_lat": None,
        "center_lng": None,
        "is_verified": is_verified,
        "is_demo_data": is_demo_data,
        "data_source": data_source,
    }
    if preferred_id:
        id_owner = db.get(Municipality, preferred_id)
        if id_owner is not None:
            raise ValueError(
                f"Municipality ID collision: preferred_id '{preferred_id}' already belongs to '{id_owner.name}' ({id_owner.code})."
            )
        kwargs["id"] = preferred_id

    try:
        with db.begin_nested():
            obj = Municipality(**kwargs)
            db.add(obj)
            db.flush()
            return obj
    except IntegrityError as exc:
        existing = (
            db.query(Municipality)
            .filter(
                Municipality.district_id == district.id,
                func.lower(Municipality.name) == name.strip().lower(),
            )
            .first()
        )
        if existing and existing.code.strip().lower() == code.strip().lower():
            return existing
        raise ValueError(f"Failed to resolve or create municipality '{name}' ({code}).") from exc


def _ensure_baseline_hierarchy(db: Session) -> Municipality:
    """Resolve or create baseline states, districts, Nandigram demo municipality, and configurable city containers."""
    telangana = _get_or_create_state(
        db, name="Telangana", code="TG", preferred_id=TELANGANA_STATE_ID
    )
    andhra = _get_or_create_state(
        db, name="Andhra Pradesh", code="AP", preferred_id=AP_STATE_ID
    )

    nandigram_dist = _get_or_create_district(
        db,
        state=telangana,
        name="Nandigram Rural Block",
        code="TG-NRB",
        preferred_id=NANDIGRAM_DISTRICT_ID,
    )
    guntur_dist = _get_or_create_district(
        db,
        state=andhra,
        name="Guntur",
        code="AP-GNT",
        preferred_id=GUNTUR_DISTRICT_ID,
    )
    ntr_dist = _get_or_create_district(
        db,
        state=andhra,
        name="NTR",
        code="AP-NTR",
        preferred_id=NTR_DISTRICT_ID,
    )

    demo_muni = _get_or_create_municipality(
        db,
        district=nandigram_dist,
        name="Nandigram Rural Block (Demo)",
        code="TG-NANDIGRAM-DEMO",
        local_body_type="Rural Block",
        is_verified=False,
        is_demo_data=True,
        data_source="DEMO_SEED",
        preferred_id=NANDIGRAM_DEMO_MUNICIPALITY_ID,
    )

    # Configurable real municipal corporation containers (NO invented wards or coordinates)
    _get_or_create_municipality(
        db,
        district=guntur_dist,
        name="Guntur Municipal Corporation",
        code="AP-GMC",
        local_body_type="Municipal Corporation",
        is_verified=False,
        is_demo_data=False,
        data_source="CONFIGURED_AWAITING_VERIFIED_IMPORT",
        preferred_id=GUNTUR_MUNICIPALITY_ID,
    )
    _get_or_create_municipality(
        db,
        district=ntr_dist,
        name="Vijayawada Municipal Corporation",
        code="AP-VMC",
        local_body_type="Municipal Corporation",
        is_verified=False,
        is_demo_data=False,
        data_source="CONFIGURED_AWAITING_VERIFIED_IMPORT",
        preferred_id=VIJAYAWADA_MUNICIPALITY_ID,
    )

    return demo_muni


def _is_unambiguous_nandigram_demo_ward(ward: Ward) -> bool:
    state_norm = (ward.state or "").strip().lower()
    district_norm = (ward.district or "").strip().lower()
    if state_norm != "telangana" or district_norm != "nandigram rural block":
        return False
    code_norm = (ward.code or "").strip().upper()
    return bool(
        ward.id in DEMO_WARD_IDS
        or code_norm in DEMO_WARD_CODES
        or ward.is_demo_data
        or ward.data_source == "DEMO_SEED"
    )


def backfill_legacy_location_hierarchy(db: Session) -> dict[str, int]:
    """Explicit administrative backfill helper (no internal commit; caller owns transaction).

    Never infers a municipality from district alone and never overwrites non-null
    municipality_id assignments. Ambiguous legacy wards remain unassigned
    (municipality_id=NULL) and are flagged for manual verification.
    """
    demo_muni = _ensure_baseline_hierarchy(db)

    summary = {
        "wards_linked": 0,
        "wards_unassigned_manual": 0,
        "users_backfilled": 0,
        "profiles_backfilled": 0,
        "reports_backfilled": 0,
        "alerts_backfilled": 0,
        "observations_backfilled": 0,
        "predictions_backfilled": 0,
        "water_quality_backfilled": 0,
        "activities_backfilled": 0,
    }

    unlinked_wards = db.query(Ward).filter(Ward.municipality_id.is_(None)).all()
    for ward in unlinked_wards:
        if _is_unambiguous_nandigram_demo_ward(ward):
            ward.municipality_id = demo_muni.id
            ward.is_demo_data = True
            ward.is_verified = False
            ward.data_source = ward.data_source or "DEMO_SEED"
            summary["wards_linked"] += 1
        else:
            ward.is_verified = False
            ward.data_source = ward.data_source or "NEEDS_MANUAL_MUNICIPALITY_VERIFICATION"
            summary["wards_unassigned_manual"] += 1

        if ward.ward_number is None:
            ward.ward_number = _parse_ward_number(ward.code)

    db.flush()

    # Bulk lookups for consistent backfill without overwriting non-null values
    ward_muni_map = {
        w_id: m_id
        for w_id, m_id in db.query(Ward.id, Ward.municipality_id)
        .filter(Ward.municipality_id.isnot(None))
        .all()
    }

    for user in db.query(User).filter(User.municipality_id.is_(None), User.ward_id.isnot(None)).all():
        muni_id = ward_muni_map.get(user.ward_id)
        if muni_id:
            user.municipality_id = muni_id
            summary["users_backfilled"] += 1

    db.flush()

    user_muni_map = {
        u_id: m_id
        for u_id, m_id in db.query(User.id, User.municipality_id)
        .filter(User.municipality_id.isnot(None))
        .all()
    }

    for profile in db.query(CitizenProfile).filter(CitizenProfile.municipality_id.is_(None)).all():
        muni_id = None
        if profile.ward_id:
            muni_id = ward_muni_map.get(profile.ward_id)
        elif profile.user_id:
            muni_id = user_muni_map.get(profile.user_id)
        if muni_id:
            profile.municipality_id = muni_id
            summary["profiles_backfilled"] += 1

    for report in db.query(Report).filter(Report.municipality_id.is_(None)).all():
        muni_id = ward_muni_map.get(report.ward_id)
        if muni_id:
            report.municipality_id = muni_id
            summary["reports_backfilled"] += 1

    for alert in db.query(HealthAlert).filter(HealthAlert.municipality_id.is_(None)).all():
        if alert.ward_id:
            muni_id = ward_muni_map.get(alert.ward_id)
            if muni_id:
                alert.municipality_id = muni_id
                summary["alerts_backfilled"] += 1
        elif alert.is_demo_data:
            creator_muni = user_muni_map.get(alert.created_by) if alert.created_by else None
            title_lower = (alert.title or "").lower()
            if (
                alert.id == DEMO_BLOCK_ALERT_ID
                or creator_muni == demo_muni.id
                or "nandigram" in title_lower
            ):
                alert.municipality_id = demo_muni.id
                summary["alerts_backfilled"] += 1

    for obs in db.query(OutbreakObservation).filter(OutbreakObservation.municipality_id.is_(None)).all():
        muni_id = ward_muni_map.get(obs.ward_id)
        if muni_id:
            obs.municipality_id = muni_id
            summary["observations_backfilled"] += 1

    for pred in db.query(OutbreakPrediction).filter(OutbreakPrediction.municipality_id.is_(None)).all():
        muni_id = ward_muni_map.get(pred.ward_id)
        if muni_id:
            pred.municipality_id = muni_id
            summary["predictions_backfilled"] += 1

    for wq in db.query(WaterQualityRecord).filter(WaterQualityRecord.municipality_id.is_(None)).all():
        muni_id = ward_muni_map.get(wq.ward_id)
        if muni_id:
            wq.municipality_id = muni_id
            summary["water_quality_backfilled"] += 1

    for act in db.query(AuthorityActivityLog).filter(AuthorityActivityLog.municipality_id.is_(None)).all():
        if act.actor_id:
            muni_id = user_muni_map.get(act.actor_id)
            if muni_id:
                act.municipality_id = muni_id
                summary["activities_backfilled"] += 1

    db.flush()
    return summary


def run_explicit_backfill(db: Session) -> dict[str, int]:
    """Transaction-managed wrapper for explicitly invoked administrative backfill."""
    try:
        result = backfill_legacy_location_hierarchy(db)
        db.commit()
        return result
    except Exception:
        db.rollback()
        raise


def seed_demo_data(db: Session) -> None:
    """Populate clearly labelled demo data ONLY in non-production environments when enabled."""
    if settings.is_production or not settings.should_seed_demo_data:
        return

    if (
        db.query(Ward).count() > 0
        or db.query(User).count() > 0
        or db.query(Report).count() > 0
        or db.query(HealthAlert).count() > 0
    ):
        return

    try:
        _insert_demo_fixtures(db)
        db.commit()
    except Exception:
        db.rollback()
        raise


def _insert_demo_fixtures(db: Session) -> None:
    now = datetime.now(timezone.utc)
    demo_muni = _ensure_baseline_hierarchy(db)

    wards = [
        Ward(
            id="11111111-1111-4111-8111-111111111101",
            municipality_id=demo_muni.id,
            name="Ward 1 — Shanti Nagar",
            code="W-01",
            ward_number=1,
            district="Nandigram Rural Block",
            state="Telangana",
            population=6400,
            center_lat=17.3920,
            center_lng=78.4810,
            is_verified=False,
            is_demo_data=True,
            data_source="DEMO_SEED",
            current_risk_level="Low",
            current_risk_score=19.4,
            last_risk_updated_at=now - timedelta(hours=2),
        ),
        Ward(
            id="11111111-1111-4111-8111-111111111102",
            municipality_id=demo_muni.id,
            name="Ward 2 — Kaveri Colony",
            code="W-02",
            ward_number=2,
            district="Nandigram Rural Block",
            state="Telangana",
            population=7850,
            center_lat=17.3985,
            center_lng=78.4915,
            is_verified=False,
            is_demo_data=True,
            data_source="DEMO_SEED",
            current_risk_level="High",
            current_risk_score=84.6,
            last_risk_updated_at=now - timedelta(minutes=35),
        ),
        Ward(
            id="11111111-1111-4111-8111-111111111103",
            municipality_id=demo_muni.id,
            name="Ward 3 — Riverbank East",
            code="W-03",
            ward_number=3,
            district="Nandigram Rural Block",
            state="Telangana",
            population=5920,
            center_lat=17.3860,
            center_lng=78.4960,
            is_verified=False,
            is_demo_data=True,
            data_source="DEMO_SEED",
            current_risk_level="Medium",
            current_risk_score=56.2,
            last_risk_updated_at=now - timedelta(hours=1),
        ),
        Ward(
            id="11111111-1111-4111-8111-111111111104",
            municipality_id=demo_muni.id,
            name="Ward 4 — Gandhi Bazaar",
            code="W-04",
            ward_number=4,
            district="Nandigram Rural Block",
            state="Telangana",
            population=9100,
            center_lat=17.3810,
            center_lng=78.4785,
            is_verified=False,
            is_demo_data=True,
            data_source="DEMO_SEED",
            current_risk_level="Low",
            current_risk_score=24.8,
            last_risk_updated_at=now - timedelta(hours=3),
        ),
        Ward(
            id="11111111-1111-4111-8111-111111111105",
            municipality_id=demo_muni.id,
            name="Ward 5 — Lakeview Hamlet",
            code="W-05",
            ward_number=5,
            district="Nandigram Rural Block",
            state="Telangana",
            population=4850,
            center_lat=17.4040,
            center_lng=78.4740,
            is_verified=False,
            is_demo_data=True,
            data_source="DEMO_SEED",
            current_risk_level="Medium",
            current_risk_score=61.3,
            last_risk_updated_at=now - timedelta(hours=2),
        ),
        Ward(
            id="11111111-1111-4111-8111-111111111106",
            municipality_id=demo_muni.id,
            name="Ward 6 — Surya Peth",
            code="W-06",
            ward_number=6,
            district="Nandigram Rural Block",
            state="Telangana",
            population=6700,
            center_lat=17.3755,
            center_lng=78.4890,
            is_verified=False,
            is_demo_data=True,
            data_source="DEMO_SEED",
            current_risk_level="High",
            current_risk_score=78.5,
            last_risk_updated_at=now - timedelta(hours=1),
        ),
    ]
    db.add_all(wards)
    db.flush()

    # Demo Users
    citizen_demo = User(
        id="22222222-2222-4222-8222-222222222201",
        email="citizen.demo@swasthyasetu.org",
        full_name="Ramesh Kumar (Demo Citizen)",
        phone="+91 98765 00001",
        password_hash=hash_password("Citizen@123"),
        role="CITIZEN",
        municipality_id=demo_muni.id,
        ward_id=wards[1].id,  # Ward 2 (High Risk)
    )
    citizen_demo_2 = User(
        id="22222222-2222-4222-8222-222222222202",
        email="ananya.demo@swasthyasetu.org",
        full_name="Ananya Sharma (Demo Citizen)",
        phone="+91 98765 00002",
        password_hash=hash_password("Citizen@123"),
        role="CITIZEN",
        municipality_id=demo_muni.id,
        ward_id=wards[0].id,
    )
    officer_demo = User(
        id="22222222-2222-4222-8222-222222222203",
        email="officer.demo@swasthyasetu.org",
        full_name="Dr. Meera Nair",
        phone="+91 98765 00010",
        password_hash=hash_password("Authority@123"),
        role="AUTHORITY",
        municipality_id=demo_muni.id,
        ward_id=wards[1].id,
        designation="Block Health & Sanitation Officer",
    )
    admin_demo = User(
        id="22222222-2222-4222-8222-222222222204",
        email="admin.demo@swasthyasetu.org",
        full_name="Arjun Reddy",
        phone="+91 98765 00099",
        password_hash=hash_password("Admin@123"),
        role="ADMIN",
        municipality_id=demo_muni.id,
        ward_id=wards[0].id,
        designation="District Public Health Administrator",
    )
    db.add_all([citizen_demo, citizen_demo_2, officer_demo, admin_demo])
    db.flush()

    db.add_all(
        [
            CitizenProfile(
                user_id=citizen_demo.id,
                municipality_id=demo_muni.id,
                ward_id=wards[1].id,
                address_landmark="Near Overhead Tank Lane, Kaveri Colony",
                household_size=5,
                preferred_language="en",
            ),
            CitizenProfile(
                user_id=citizen_demo_2.id,
                municipality_id=demo_muni.id,
                ward_id=wards[0].id,
                address_landmark="Panchayat School Road, Shanti Nagar",
                household_size=4,
                preferred_language="en",
            ),
        ]
    )

    # Sample Citizen Reports (clearly marked is_demo_data=True)
    sample_reports = [
        Report(
            id="33333333-3333-4333-8333-333333333301",
            report_code="SS-DEMO-1001",
            citizen_id=citizen_demo.id,
            municipality_id=demo_muni.id,
            ward_id=wards[1].id,
            category="Unsafe Water",
            title="Muddy and foul-smelling tap water near Handpump #4",
            description="Water supplied this morning has visible sediment and an earthy odour affecting 15 households.",
            latitude=17.3991,
            longitude=78.4922,
            location_text="Handpump #4, Overhead Tank Lane, Ward 2",
            severity="High",
            status="Action Scheduled",
            assigned_official_id=officer_demo.id,
            scheduled_action_date=now + timedelta(hours=18),
            is_demo_data=True,
            created_at=now - timedelta(days=2),
            updated_at=now - timedelta(hours=5),
        ),
        Report(
            id="33333333-3333-4333-8333-333333333302",
            report_code="SS-DEMO-1002",
            citizen_id=citizen_demo.id,
            municipality_id=demo_muni.id,
            ward_id=wards[1].id,
            category="Open Drainage",
            title="Blocked stormwater drain overflowing onto school walkway",
            description="Stagnant drain water accumulating near primary school gate after rain.",
            latitude=17.3976,
            longitude=78.4905,
            location_text="Primary School Gate, Kaveri Colony, Ward 2",
            severity="High",
            status="Verified by Official",
            assigned_official_id=officer_demo.id,
            is_demo_data=True,
            created_at=now - timedelta(days=1, hours=6),
            updated_at=now - timedelta(hours=10),
        ),
        Report(
            id="33333333-3333-4333-8333-333333333303",
            report_code="SS-DEMO-1003",
            citizen_id=citizen_demo.id,
            municipality_id=demo_muni.id,
            ward_id=wards[1].id,
            category="Garbage Pileup",
            title="Uncollected waste bin near community vegetable stall",
            description="Organic waste overflowing for 3 days attracting flies.",
            latitude=17.3968,
            longitude=78.4931,
            location_text="East Market Corner, Ward 2",
            severity="Medium",
            status="Resolved",
            assigned_official_id=officer_demo.id,
            resolved_at=now - timedelta(days=1),
            is_demo_data=True,
            created_at=now - timedelta(days=5),
            updated_at=now - timedelta(days=1),
        ),
        Report(
            id="33333333-3333-4333-8333-333333333304",
            report_code="SS-DEMO-1004",
            citizen_id=citizen_demo_2.id,
            municipality_id=demo_muni.id,
            ward_id=wards[2].id,
            category="Unsafe Water",
            title="Cloudy borewell water near Riverbank East",
            description="Borewell pump #2 discharging turbid water after yesterday's shower.",
            latitude=17.3865,
            longitude=78.4968,
            location_text="Riverbank East Borewell #2, Ward 3",
            severity="Medium",
            status="Reported",
            is_demo_data=True,
            created_at=now - timedelta(hours=7),
            updated_at=now - timedelta(hours=7),
        ),
        Report(
            id="33333333-3333-4333-8333-333333333305",
            report_code="SS-DEMO-1005",
            citizen_id=citizen_demo_2.id,
            municipality_id=demo_muni.id,
            ward_id=wards[5].id,
            category="Open Drainage",
            title="Broken drain slab & sewage seepage near bus stop",
            description="Drainage channel leaking near drinking water standpipe.",
            latitude=17.3762,
            longitude=78.4884,
            location_text="Surya Peth Main Bus Stop, Ward 6",
            severity="High",
            status="Reported",
            is_demo_data=True,
            created_at=now - timedelta(hours=4),
            updated_at=now - timedelta(hours=4),
        ),
        Report(
            id="33333333-3333-4333-8333-333333333306",
            report_code="SS-DEMO-1006",
            citizen_id=citizen_demo_2.id,
            municipality_id=demo_muni.id,
            ward_id=wards[0].id,
            category="Other Hazard",
            title="Stagnant rainwater puddle behind community hall",
            description="Potential mosquito breeding site behind the rear boundary wall.",
            latitude=17.3924,
            longitude=78.4819,
            location_text="Community Hall Rear Lane, Ward 1",
            severity="Low",
            status="Resolved",
            assigned_official_id=officer_demo.id,
            resolved_at=now - timedelta(days=2),
            is_demo_data=True,
            created_at=now - timedelta(days=6),
            updated_at=now - timedelta(days=2),
        ),
    ]
    db.add_all(sample_reports)
    db.flush()

    # Status Histories & Remarks
    histories = [
        ReportStatusHistory(
            report_id=sample_reports[0].id,
            previous_status=None,
            new_status="Reported",
            changed_by=citizen_demo.id,
            notes="Report submitted by resident.",
            created_at=now - timedelta(days=2),
        ),
        ReportStatusHistory(
            report_id=sample_reports[0].id,
            previous_status="Reported",
            new_status="Verified by Official",
            changed_by=officer_demo.id,
            notes="Field inspector verified turbidity issue at Handpump #4.",
            created_at=now - timedelta(days=1, hours=12),
        ),
        ReportStatusHistory(
            report_id=sample_reports[0].id,
            previous_status="Verified by Official",
            new_status="Action Scheduled",
            changed_by=officer_demo.id,
            notes="Pipeline flushing & chlorination crew scheduled.",
            created_at=now - timedelta(hours=5),
        ),
        ReportStatusHistory(
            report_id=sample_reports[1].id,
            previous_status=None,
            new_status="Reported",
            changed_by=citizen_demo.id,
            notes="Report submitted by resident.",
            created_at=now - timedelta(days=1, hours=6),
        ),
        ReportStatusHistory(
            report_id=sample_reports[1].id,
            previous_status="Reported",
            new_status="Verified by Official",
            changed_by=officer_demo.id,
            notes="Verified stagnant drain near Primary School Gate.",
            created_at=now - timedelta(hours=10),
        ),
        ReportStatusHistory(
            report_id=sample_reports[2].id,
            previous_status=None,
            new_status="Reported",
            changed_by=citizen_demo.id,
            notes="Report submitted by resident.",
            created_at=now - timedelta(days=5),
        ),
        ReportStatusHistory(
            report_id=sample_reports[2].id,
            previous_status="Reported",
            new_status="Verified by Official",
            changed_by=officer_demo.id,
            notes="Verified overflowing waste bin.",
            created_at=now - timedelta(days=4),
        ),
        ReportStatusHistory(
            report_id=sample_reports[2].id,
            previous_status="Verified by Official",
            new_status="Action Scheduled",
            changed_by=officer_demo.id,
            notes="Sanitation truck assigned.",
            created_at=now - timedelta(days=2),
        ),
        ReportStatusHistory(
            report_id=sample_reports[2].id,
            previous_status="Action Scheduled",
            new_status="Resolved",
            changed_by=officer_demo.id,
            notes="Waste cleared and area disinfected with bleaching powder.",
            created_at=now - timedelta(days=1),
        ),
        ReportStatusHistory(
            report_id=sample_reports[3].id,
            previous_status=None,
            new_status="Reported",
            changed_by=citizen_demo_2.id,
            notes="Report submitted by resident.",
            created_at=now - timedelta(hours=7),
        ),
        ReportStatusHistory(
            report_id=sample_reports[4].id,
            previous_status=None,
            new_status="Reported",
            changed_by=citizen_demo_2.id,
            notes="Report submitted by resident.",
            created_at=now - timedelta(hours=4),
        ),
        ReportStatusHistory(
            report_id=sample_reports[5].id,
            previous_status=None,
            new_status="Reported",
            changed_by=citizen_demo_2.id,
            notes="Report submitted by resident.",
            created_at=now - timedelta(days=6),
        ),
        ReportStatusHistory(
            report_id=sample_reports[5].id,
            previous_status="Reported",
            new_status="Resolved",
            changed_by=officer_demo.id,
            notes="Puddle drained and larvicide applied.",
            created_at=now - timedelta(days=2),
        ),
    ]
    db.add_all(histories)

    db.add_all(
        [
            OfficialRemark(
                report_id=sample_reports[0].id,
                official_id=officer_demo.id,
                remark="Mobile water tanker arranged for Lane 4 until pipeline flushing completes.",
                created_at=now - timedelta(hours=4),
            ),
            OfficialRemark(
                report_id=sample_reports[2].id,
                official_id=officer_demo.id,
                remark="Daily 7 AM collection bin replaced and area sanitized.",
                created_at=now - timedelta(days=1),
            ),
        ]
    )

    # Historical Outbreak Observations (6 weeks across wards — demo data)
    today = date.today()
    obs_profiles = [
        (wards[0].id, 1, 2, 3, 1, 2, 10.0, 28.5, 1.4, 7.2, 260.0),
        (wards[1].id, 13, 18, 22, 8, 11, 74.0, 31.2, 10.8, 6.1, 880.0),
        (wards[2].id, 5, 7, 10, 4, 6, 36.0, 30.1, 5.2, 6.6, 540.0),
        (wards[3].id, 2, 3, 4, 1, 3, 14.0, 28.8, 1.9, 7.1, 310.0),
        (wards[4].id, 6, 9, 11, 4, 7, 42.0, 29.7, 5.8, 6.5, 610.0),
        (wards[5].id, 11, 15, 18, 7, 10, 62.0, 31.0, 9.4, 6.2, 820.0),
    ]
    observations = []
    for week_idx in range(6):
        obs_dt = today - timedelta(days=(5 - week_idx) * 7)
        factor = 0.72 + week_idx * 0.06
        for w_id, wb, diar, fev, uwr, san, rain, temp, turb, ph, tds in obs_profiles:
            observations.append(
                OutbreakObservation(
                    municipality_id=demo_muni.id,
                    ward_id=w_id,
                    observation_date=obs_dt,
                    waterborne_cases=max(0, round(wb * factor)),
                    diarrhoea_cases=max(0, round(diar * factor)),
                    fever_cases=max(0, round(fev * factor)),
                    unsafe_water_reports=max(0, round(uwr * factor)),
                    sanitation_complaints=max(0, round(san * factor)),
                    rainfall_mm=round(rain * (0.85 + week_idx * 0.04), 1),
                    avg_temp_c=temp,
                    avg_turbidity=round(turb * (0.9 + week_idx * 0.02), 2),
                    avg_ph=ph,
                    avg_tds=round(tds * (0.95 + week_idx * 0.01), 1),
                    is_demo_data=True,
                )
            )
    db.add_all(observations)

    # Seed latest AI Outbreak Predictions per ward
    predictions = [
        OutbreakPrediction(
            municipality_id=demo_muni.id,
            ward_id=wards[0].id,
            risk_level="Low",
            risk_score=19.4,
            confidence=0.91,
            model_version="1.0.0-demo",
            contributing_factors=["All monitored sanitation and water indicators within low-risk baseline"],
            recommended_actions=["Continue routine weekly sanitation inspections"],
            is_demo_prediction=True,
        ),
        OutbreakPrediction(
            municipality_id=demo_muni.id,
            ward_id=wards[1].id,
            risk_level="High",
            risk_score=84.6,
            confidence=0.89,
            model_version="1.0.0-demo",
            contributing_factors=[
                "Elevated reported waterborne illness cases (13)",
                "Multiple citizen unsafe-water reports (8)",
                "Elevated sample turbidity (10.8 NTU) and heavy rainfall runoff",
            ],
            recommended_actions=[
                "Issue immediate boil-water advisory for Ward 2",
                "Dispatch rapid chlorination and water-testing team",
                "Deploy mobile ORS/medical screening camp",
            ],
            is_demo_prediction=True,
        ),
        OutbreakPrediction(
            municipality_id=demo_muni.id,
            ward_id=wards[2].id,
            risk_level="Medium",
            risk_score=56.2,
            confidence=0.84,
            model_version="1.0.0-demo",
            contributing_factors=[
                "Moderate turbidity elevation (5.2 NTU) at riverbank borewells",
                "Increased diarrhoea & sanitation reports",
            ],
            recommended_actions=[
                "Inspect riverbank borewells within 48 hours",
                "Increase chlorine dosing checks",
            ],
            is_demo_prediction=True,
        ),
        OutbreakPrediction(
            municipality_id=demo_muni.id,
            ward_id=wards[3].id,
            risk_level="Low",
            risk_score=24.8,
            confidence=0.88,
            model_version="1.0.0-demo",
            contributing_factors=["Baseline sanitation compliance maintained across Gandhi Bazaar"],
            recommended_actions=["Maintain weekly chlorination logs"],
            is_demo_prediction=True,
        ),
        OutbreakPrediction(
            municipality_id=demo_muni.id,
            ward_id=wards[4].id,
            risk_level="Medium",
            risk_score=61.3,
            confidence=0.83,
            model_version="1.0.0-demo",
            contributing_factors=[
                "Elevated TDS (610 mg/L) and moderate turbidity (5.8 NTU)",
                "Drainage complaints following recent rainfall",
            ],
            recommended_actions=[
                "Schedule targeted drain desilting and water sampling",
            ],
            is_demo_prediction=True,
        ),
        OutbreakPrediction(
            municipality_id=demo_muni.id,
            ward_id=wards[5].id,
            risk_level="High",
            risk_score=78.5,
            confidence=0.87,
            model_version="1.0.0-demo",
            contributing_factors=[
                "High open-drainage & sewage seepage reports near water lines",
                "Elevated waterborne case trend (11) and turbidity (9.4 NTU)",
            ],
            recommended_actions=[
                "Isolate affected standpipe and issue boil-water advisory",
                "Repair broken drainage channel immediately",
            ],
            is_demo_prediction=True,
        ),
    ]
    db.add_all(predictions)

    # Seed Water Quality Records
    db.add_all(
        [
            WaterQualityRecord(
                municipality_id=demo_muni.id,
                ward_id=wards[1].id,
                recorded_by=officer_demo.id,
                sample_location="Handpump #4, Overhead Tank Lane",
                ph=5.9,
                turbidity=11.2,
                tds=920.0,
                residual_chlorine=0.05,
                dissolved_oxygen=4.1,
                nitrates=48.0,
                predicted_classification="Unsafe",
                confidence=0.94,
                explanation="ML screening flagged elevated turbidity (11.2 NTU), high TDS (920 mg/L), low residual chlorine (0.05 mg/L), and acidic pH (5.9).",
                recommendation="Restrict drinking use immediately and send physical sample to certified district lab.",
                is_lab_verified=False,
                is_demo_data=True,
                created_at=now - timedelta(hours=6),
            ),
            WaterQualityRecord(
                municipality_id=demo_muni.id,
                ward_id=wards[2].id,
                recorded_by=officer_demo.id,
                sample_location="Riverbank East Borewell #2",
                ph=6.6,
                turbidity=4.8,
                tds=540.0,
                residual_chlorine=0.14,
                dissolved_oxygen=5.6,
                nitrates=26.0,
                predicted_classification="Needs Further Testing",
                confidence=0.86,
                explanation="ML screening observed moderate turbidity (4.8 NTU) and borderline residual chlorine (0.14 mg/L).",
                recommendation="Schedule confirmatory bacteriological laboratory testing within 24 hours.",
                is_lab_verified=False,
                is_demo_data=True,
                created_at=now - timedelta(hours=14),
            ),
            WaterQualityRecord(
                municipality_id=demo_muni.id,
                ward_id=wards[0].id,
                recorded_by=officer_demo.id,
                sample_location="Shanti Nagar Municipal Overhead Tank",
                ph=7.2,
                turbidity=1.1,
                tds=245.0,
                residual_chlorine=0.42,
                dissolved_oxygen=7.5,
                nitrates=8.5,
                predicted_classification="Safe",
                confidence=0.95,
                explanation="ML screening parameters align with low-concern drinking water patterns (pH 7.2, turbidity 1.1 NTU, TDS 245 mg/L).",
                recommendation="Continue routine chlorination and periodic lab verification.",
                is_lab_verified=False,
                is_demo_data=True,
                created_at=now - timedelta(days=1),
            ),
        ]
    )

    # Seed Health Alerts
    db.add_all(
        [
            HealthAlert(
                id="44444444-4444-4444-8444-444444444401",
                municipality_id=demo_muni.id,
                ward_id=wards[1].id,
                created_by=officer_demo.id,
                severity="High",
                title="Boil Drinking Water Advisory — Ward 2 (Kaveri Colony)",
                description=(
                    "Demonstration Alert: Elevated turbidity and recent waterborne illness signals have been detected "
                    "near Overhead Tank Lane. Residents are advised to boil all drinking water for at least 1 minute "
                    "and use municipal tanker water until pipeline flushing is completed."
                ),
                recommended_actions=[
                    "Boil drinking water before consumption or use halogen/chlorine tablets",
                    "Avoid drawing water from Handpump #4 until cleared by officials",
                    "Use ORS immediately for diarrhoea symptoms and visit the Primary Health Sub-Centre",
                ],
                is_active=True,
                is_demo_data=True,
                published_at=now - timedelta(hours=3),
            ),
            HealthAlert(
                id="44444444-4444-4444-8444-444444444402",
                municipality_id=demo_muni.id,
                ward_id=wards[2].id,
                created_by=officer_demo.id,
                severity="Medium",
                title="Water & Drainage Precaution — Ward 3 (Riverbank East)",
                description=(
                    "Demonstration Alert: Post-rain turbidity rise observed at riverbank borewells. "
                    "Follow safe water storage practices and avoid contact with stagnant drain water."
                ),
                recommended_actions=[
                    "Cover all household water storage vessels cleanly",
                    "Avoid open drainage areas and wash hands with soap before meals",
                ],
                is_active=True,
                is_demo_data=True,
                published_at=now - timedelta(hours=9),
            ),
            HealthAlert(
                id="44444444-4444-4444-8444-444444444403",
                municipality_id=demo_muni.id,
                ward_id=None,
                created_by=officer_demo.id,
                severity="Positive",
                title="Weekend Mobile Health & Sanitation Camp — Nandigram Block",
                description=(
                    "Demonstration Update: Free ORS packets, chlorine water-testing kits, and community "
                    "hygiene checkups are available at Ward 1 & Ward 2 Panchayat Halls this Saturday (9 AM – 3 PM)."
                ),
                recommended_actions=[
                    "Bring a household drinking water sample for free screening",
                    "Collect free ORS sachets and chlorine tablets for emergency use",
                ],
                is_active=True,
                is_demo_data=True,
                published_at=now - timedelta(days=1),
            ),
        ]
    )

    # Seed Authority Activity Logs
    db.add_all(
        [
            AuthorityActivityLog(
                municipality_id=demo_muni.id,
                actor_id=officer_demo.id,
                action_type="PUBLISHED_ALERT",
                entity_type="health_alert",
                entity_id="44444444-4444-4444-8444-444444444401",
                details={"title": "Boil Drinking Water Advisory — Ward 2", "severity": "High"},
                created_at=now - timedelta(hours=3),
            ),
            AuthorityActivityLog(
                municipality_id=demo_muni.id,
                actor_id=officer_demo.id,
                action_type="UPDATED_REPORT_STATUS",
                entity_type="report",
                entity_id=sample_reports[0].id,
                details={"report_code": "SS-DEMO-1001", "new_status": "Action Scheduled"},
                created_at=now - timedelta(hours=5),
            ),
            AuthorityActivityLog(
                municipality_id=demo_muni.id,
                actor_id=officer_demo.id,
                action_type="WATER_QUALITY_SCREENING",
                entity_type="water_quality_record",
                entity_id=wards[1].id,
                details={"sample_location": "Handpump #4", "classification": "Unsafe"},
                created_at=now - timedelta(hours=6),
            ),
        ]
    )
