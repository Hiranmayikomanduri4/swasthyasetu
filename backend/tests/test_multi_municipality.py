from __future__ import annotations

import inspect
import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.api.routes import admin, auth, citizen, locations, ml, system  # noqa: E402
from app.core.config import Settings  # noqa: E402
from app.database import seed as seed_mod  # noqa: E402
from app.database.session import Base, configure_sqlite_engine  # noqa: E402
from app.models.entities import (  # noqa: E402
    AuthorityWardAssignment,
    CitizenProfile,
    District,
    HealthAlert,
    Municipality,
    Report,
    State,
    User,
    Ward,
)
from app.schemas.schemas import (  # noqa: E402
    AuthorityScopeUpdateRequest,
    CitizenProfileUpdate,
    HealthAlertCreateRequest,
    LoginRequest,
    MunicipalityCreateRequest,
    MunicipalityUpdateRequest,
    OfficialRemarkCreateRequest,
    OutbreakPredictRequest,
    RegisterRequest,
    ReportStatusUpdateRequest,
    WardCreateRequest,
    WardUpdateRequest,
    WaterQualityPredictRequest,
)
from app.core.security import hash_password, require_roles  # noqa: E402


def make_test_session() -> sessionmaker:
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    configure_sqlite_engine(engine)
    Base.metadata.create_all(bind=engine)
    return sessionmaker(bind=engine, autocommit=False, autoflush=False)


def _seed_isolated(db: Session) -> None:
    dev_settings = Settings(ENVIRONMENT="development", SEED_DEMO_DATA=True)
    with patch.object(seed_mod, "settings", dev_settings):
        seed_mod.seed_demo_data(db)


def _drive_coro_sync(coro):
    """Execute a non-blocking coroutine without spawning an asyncio socketpair event loop."""
    try:
        coro.send(None)
    except StopIteration as stop:
        return stop.value
    raise RuntimeError("Coroutine yielded unexpectedly while offline/sandboxed.")


def test_municipality_crud_search_filters_and_rbac():
    SessionLocal = make_test_session()
    with SessionLocal() as db:
        _seed_isolated(db)
        admin_user = db.query(User).filter(User.role == "ADMIN").one()
        auth_user = db.query(User).filter(User.role == "AUTHORITY").one()
        gnt_dist = db.query(District).filter(District.code == "AP-GNT").one()

        # Baseline configured municipalities: Nandigram Demo, Guntur (0 wards), Vijayawada (0 wards)
        listed = locations.list_municipalities(
            state_id=None,
            district_id=None,
            q=None,
            active_only=True,
            include_inactive=False,
            page=1,
            page_size=50,
            db=db,
        )
        assert listed.total == 3
        by_code = {m.code: m for m in listed.items}
        assert by_code["TG-NANDIGRAM-DEMO"].ward_count == 6
        assert by_code["TG-NANDIGRAM-DEMO"].is_demo_data is True
        assert by_code["AP-GMC"].ward_count == 0
        assert by_code["AP-GMC"].center_lat is None
        assert by_code["AP-VMC"].ward_count == 0
        assert by_code["AP-VMC"].center_lng is None

        # Create a new municipality in Guntur district
        created = locations.create_municipality(
            payload=MunicipalityCreateRequest(
                district_id=gnt_dist.id,
                name="Mangalagiri Municipal Corporation",
                code="AP-MTMC",
                local_body_type="Municipal Corporation",
                center_lat=16.4307,
                center_lng=80.5681,
                is_verified=True,
                is_demo_data=False,
            ),
            current_user=admin_user,
            db=db,
        )
        assert created.code == "AP-MTMC"
        assert created.district_name == "Guntur"
        assert created.state_name == "Andhra Pradesh"
        assert created.country_code == "IN"

        # Search & district filter
        filtered = locations.list_municipalities(
            state_id=None,
            district_id=gnt_dist.id,
            q="Mangalagiri",
            active_only=True,
            include_inactive=False,
            page=1,
            page_size=50,
            db=db,
        )
        assert filtered.total == 1
        assert filtered.items[0].id == created.id

        # Duplicate code & duplicate (district, name) rejected with 409
        with pytest.raises(HTTPException) as dup_code:
            locations.create_municipality(
                payload=MunicipalityCreateRequest(
                    district_id=gnt_dist.id,
                    name="Duplicate Code City",
                    code="ap-mtmc",
                ),
                current_user=admin_user,
                db=db,
            )
        assert dup_code.value.status_code == 409

        with pytest.raises(HTTPException) as dup_name:
            locations.create_municipality(
                payload=MunicipalityCreateRequest(
                    district_id=gnt_dist.id,
                    name="mangalagiri municipal corporation",
                    code="AP-MTMC-2",
                ),
                current_user=admin_user,
                db=db,
            )
        assert dup_name.value.status_code == 409

        # Edit & deactivate municipality
        updated = locations.update_municipality(
            municipality_id=created.id,
            payload=MunicipalityUpdateRequest(is_active=False, name="Mangalagiri-Tadepalli MC"),
            current_user=admin_user,
            db=db,
        )
        assert updated.is_active is False
        assert updated.name == "Mangalagiri-Tadepalli MC"

        active_only = locations.list_municipalities(
            state_id=None,
            district_id=gnt_dist.id,
            q=None,
            active_only=True,
            include_inactive=False,
            page=1,
            page_size=50,
            db=db,
        )
        assert all(m.id != created.id for m in active_only.items)

        # AUTHORITY role fails ADMIN role guard with 403
        admin_guard = require_roles("ADMIN")
        with pytest.raises(HTTPException) as auth_denied:
            admin_guard(current_user=auth_user)
        assert auth_denied.value.status_code == 403


def test_ward_crud_and_municipality_filtering():
    SessionLocal = make_test_session()
    with SessionLocal() as db:
        _seed_isolated(db)
        admin_user = db.query(User).filter(User.role == "ADMIN").one()
        demo_muni = db.query(Municipality).filter(Municipality.code == "TG-NANDIGRAM-DEMO").one()
        gmc = db.query(Municipality).filter(Municipality.code == "AP-GMC").one()
        vmc = db.query(Municipality).filter(Municipality.code == "AP-VMC").one()

        # Guntur & Vijayawada initially have 0 wards (never fallback to demo wards)
        assert locations.list_wards_for_municipality(municipality_id=gmc.id, include_inactive=False, db=db) == []
        assert locations.list_wards_for_municipality(municipality_id=vmc.id, include_inactive=False, db=db) == []
        assert system.list_public_wards(municipality_id=gmc.id, include_inactive=False, db=db) == []

        # Create wards in Guntur reusing code W-01 safely (per-municipality uniqueness!)
        gmc_w1 = locations.create_ward(
            payload=WardCreateRequest(
                municipality_id=gmc.id,
                name="Brodipet Division 1",
                code="W-01",
                ward_number=1,
                population=14200,
                is_verified=True,
            ),
            current_user=admin_user,
            db=db,
        )
        assert gmc_w1.municipality_id == gmc.id
        assert gmc_w1.district == "Guntur"
        assert gmc_w1.state == "Andhra Pradesh"
        assert gmc_w1.center_lat is None and gmc_w1.center_lng is None  # no fabricated coords

        # Same code within Guntur rejected (409)
        with pytest.raises(HTTPException) as dup_ward:
            locations.create_ward(
                payload=WardCreateRequest(
                    municipality_id=gmc.id,
                    name="Other Ward",
                    code="w-01",
                    population=9000,
                ),
                current_user=admin_user,
                db=db,
            )
        assert dup_ward.value.status_code == 409

        # Dynamic municipality filter never leaks Nandigram or Vijayawada wards
        gmc_wards = system.list_public_wards(municipality_id=gmc.id, include_inactive=False, db=db)
        assert [w.id for w in gmc_wards] == [gmc_w1.id]
        demo_wards = system.list_public_wards(municipality_id=demo_muni.id, include_inactive=False, db=db)
        assert len(demo_wards) == 6
        assert all(w.municipality_id == demo_muni.id for w in demo_wards)

        # Edit ward & deactivate
        edited = locations.update_ward(
            ward_id=gmc_w1.id,
            payload=WardUpdateRequest(population=15500, is_active=False),
            current_user=admin_user,
            db=db,
        )
        assert edited.population == 15500
        assert edited.is_active is False
        assert system.list_public_wards(municipality_id=gmc.id, include_inactive=False, db=db) == []
        assert len(system.list_public_wards(municipality_id=gmc.id, include_inactive=True, db=db)) == 1

        with pytest.raises(HTTPException) as bad_muni:
            system.list_public_wards(municipality_id="non-existent-muni-id", include_inactive=False, db=db)
        assert bad_muni.value.status_code == 404


def test_citizen_registration_profile_and_mismatch_validation():
    SessionLocal = make_test_session()
    with SessionLocal() as db:
        _seed_isolated(db)
        admin_user = db.query(User).filter(User.role == "ADMIN").one()
        demo_muni = db.query(Municipality).filter(Municipality.code == "TG-NANDIGRAM-DEMO").one()
        gmc = db.query(Municipality).filter(Municipality.code == "AP-GMC").one()

        gmc_w1 = locations.create_ward(
            payload=WardCreateRequest(
                municipality_id=gmc.id,
                name="Pattabhipuram Ward",
                code="GMC-01",
                population=11000,
                center_lat=16.3067,
                center_lng=80.4365,
                is_verified=True,
            ),
            current_user=admin_user,
            db=db,
        )
        demo_w1 = db.query(Ward).filter(Ward.municipality_id == demo_muni.id).first()

        # Mismatched municipality_id + ward_id must fail 400
        with pytest.raises(HTTPException) as mismatch_exc:
            _drive_coro_sync(
                auth.register_citizen(
                    payload=RegisterRequest(
                        full_name="Mismatch Citizen",
                        email="mismatch@example.com",
                        password="Password@123",
                        municipality_id=gmc.id,
                        ward_id=demo_w1.id,
                    ),
                    db=db,
                )
            )
        assert mismatch_exc.value.status_code == 400

        # Valid Guntur citizen registration persists both municipality_id & ward_id
        reg_resp = _drive_coro_sync(
            auth.register_citizen(
                payload=RegisterRequest(
                    full_name="Lakshmi Guntur",
                    email="lakshmi.guntur@example.com",
                    password="Password@123",
                    municipality_id=gmc.id,
                    ward_id=gmc_w1.id,
                    address_landmark="Main Road",
                    household_size=4,
                ),
                db=db,
            )
        )
        assert reg_resp.user.municipality_id == gmc.id
        assert reg_resp.user.ward_id == gmc_w1.id

        guntur_citizen = db.query(User).filter(User.email == "lakshmi.guntur@example.com").one()
        prof = db.query(CitizenProfile).filter(CitizenProfile.user_id == guntur_citizen.id).one()
        assert prof.municipality_id == gmc.id
        assert prof.ward_id == gmc_w1.id

        # Login portal enforcement intact
        with pytest.raises(HTTPException) as wrong_portal:
            auth.login(
                payload=LoginRequest(
                    email="lakshmi.guntur@example.com",
                    password="Password@123",
                    portal="authority",
                ),
                db=db,
            )
        assert wrong_portal.value.status_code == 403

        # Citizen profile update blocks mismatched municipality + ward
        with pytest.raises(HTTPException) as bad_prof:
            citizen.update_citizen_profile(
                payload=CitizenProfileUpdate(municipality_id=demo_muni.id, ward_id=gmc_w1.id),
                current_user=guntur_citizen,
                db=db,
            )
        assert bad_prof.value.status_code == 400


def test_authority_rbac_and_cross_municipality_isolation():
    SessionLocal = make_test_session()
    with SessionLocal() as db:
        _seed_isolated(db)
        admin_user = db.query(User).filter(User.role == "ADMIN").one()
        nandigram_officer = db.query(User).filter(User.email == "officer.demo@swasthyasetu.org").one()
        nandigram_muni = db.query(Municipality).filter(Municipality.code == "TG-NANDIGRAM-DEMO").one()
        gmc = db.query(Municipality).filter(Municipality.code == "AP-GMC").one()

        gmc_w1 = locations.create_ward(
            payload=WardCreateRequest(
                municipality_id=gmc.id,
                name="Arundelpet Ward 1",
                code="GMC-01",
                population=12500,
                center_lat=16.3100,
                center_lng=80.4400,
                is_verified=True,
            ),
            current_user=admin_user,
            db=db,
        )
        gmc_w2 = locations.create_ward(
            payload=WardCreateRequest(
                municipality_id=gmc.id,
                name="Lakshmipuram Ward 2",
                code="GMC-02",
                population=13100,
                center_lat=16.3150,
                center_lng=80.4450,
                is_verified=True,
            ),
            current_user=admin_user,
            db=db,
        )

        # Register Guntur citizen & create Guntur report + alert + ML prediction + WQ record
        _drive_coro_sync(
            auth.register_citizen(
                payload=RegisterRequest(
                    full_name="Ravi Guntur",
                    email="ravi.gnt@example.com",
                    password="Password@123",
                    municipality_id=gmc.id,
                    ward_id=gmc_w1.id,
                ),
                db=db,
            )
        )
        guntur_citizen = db.query(User).filter(User.email == "ravi.gnt@example.com").one()
        nandigram_citizen = db.query(User).filter(User.email == "citizen.demo@swasthyasetu.org").one()

        gnt_report = Report(
            report_code="GNT-TEST-001",
            citizen_id=guntur_citizen.id,
            municipality_id=gmc.id,
            ward_id=gmc_w1.id,
            category="Unsafe Water",
            title="Turbit tap water in Arundelpet",
            latitude=16.3101,
            longitude=80.4401,
            location_text="Arundelpet 4th Line",
            severity="High",
            status="Reported",
        )
        db.add(gnt_report)
        db.commit()

        gnt_alert = admin.create_health_alert(
            payload=HealthAlertCreateRequest(
                municipality_id=gmc.id,
                ward_id=gmc_w1.id,
                severity="High",
                title="Guntur Chlorine Check Advisory",
                description="Boil water advisory specifically for Arundelpet Ward 1 residents.",
                recommended_actions=["Boil water"],
            ),
            current_user=admin_user,
            db=db,
        )

        # 1. Citizen isolation: Nandigram citizen cannot see Guntur alert or Guntur report detail
        ng_alerts = citizen.list_citizen_alerts(ward_id=None, current_user=nandigram_citizen, db=db)
        assert all(a.municipality_id == nandigram_muni.id for a in ng_alerts["items"])
        assert all(a.id != gnt_alert.id for a in ng_alerts["items"])

        with pytest.raises(HTTPException) as other_rep:
            citizen.get_my_report_detail(report_id=gnt_report.id, current_user=nandigram_citizen, db=db)
        assert other_rep.value.status_code == 403

        # Guntur citizen sees ONLY Guntur alert on /citizen/alerts & home
        gnt_alerts = citizen.list_citizen_alerts(ward_id=None, current_user=guntur_citizen, db=db)
        assert [a.id for a in gnt_alerts["items"]] == [gnt_alert.id]
        gnt_home = citizen.get_citizen_home(current_user=guntur_citizen, db=db)
        assert gnt_home.municipality and gnt_home.municipality.id == gmc.id
        assert gnt_home.ward and gnt_home.ward.id == gmc_w1.id
        assert gnt_home.latest_alert and gnt_home.latest_alert.id == gnt_alert.id

        # 2. Authority cross-municipality isolation: Nandigram officer blocked (403) from Guntur
        with pytest.raises(HTTPException) as exc1:
            admin.get_authority_overview(
                municipality_id=gmc.id, ward_id=None, current_user=nandigram_officer, db=db
            )
        assert exc1.value.status_code == 403

        with pytest.raises(HTTPException) as exc2:
            admin.get_ward_detail(ward_id=gmc_w1.id, current_user=nandigram_officer, db=db)
        assert exc2.value.status_code == 403

        with pytest.raises(HTTPException) as exc3:
            admin.update_report_status(
                report_id=gnt_report.id,
                payload=ReportStatusUpdateRequest(status="Verified by Official"),
                current_user=nandigram_officer,
                db=db,
            )
        assert exc3.value.status_code == 403

        with pytest.raises(HTTPException) as exc4:
            admin.add_official_remark(
                report_id=gnt_report.id,
                payload=OfficialRemarkCreateRequest(remark="Unauthorized cross-muni note"),
                current_user=nandigram_officer,
                db=db,
            )
        assert exc4.value.status_code == 403

        with pytest.raises(HTTPException) as exc5:
            admin.create_health_alert(
                payload=HealthAlertCreateRequest(
                    municipality_id=gmc.id,
                    severity="Medium",
                    title="Cross Municipality Alert",
                    description="Should fail server-side RBAC check.",
                ),
                current_user=nandigram_officer,
                db=db,
            )
        assert exc5.value.status_code == 403

        with pytest.raises(HTTPException) as exc6:
            ml.predict_outbreak_risk(
                payload=OutbreakPredictRequest(ward_id=gmc_w1.id, waterborne_cases=5),
                current_user=nandigram_officer,
                db=db,
            )
        assert exc6.value.status_code == 403

        with pytest.raises(HTTPException) as exc7:
            ml.predict_water_quality(
                payload=WaterQualityPredictRequest(
                    ward_id=gmc_w1.id, sample_location="Pipe", ph=7.0, turbidity=1.0, tds=200
                ),
                current_user=nandigram_officer,
                db=db,
            )
        assert exc7.value.status_code == 403

        # Unfiltered calls for Nandigram officer return ONLY Nandigram records (zero Guntur leakage)
        ng_ov = admin.get_authority_overview(
            municipality_id=None, ward_id=None, current_user=nandigram_officer, db=db
        )
        assert ng_ov["kpis"]["total_wards"] == 6
        assert all(w["municipality_id"] == nandigram_muni.id for w in ng_ov["ward_comparison"])

        ng_reports = admin.list_all_reports(
            q=None,
            municipality_id=None,
            ward_id=None,
            category=None,
            severity=None,
            status_filter=None,
            page=1,
            page_size=20,
            current_user=nandigram_officer,
            db=db,
        )
        assert all(r.municipality_id == nandigram_muni.id for r in ng_reports.items)

        # 3. Ward-level authority restriction via AuthorityWardAssignment
        gnt_officer = User(
            email="ward1.gnt@swasthyasetu.org",
            full_name="Guntur Ward 1 Officer",
            password_hash=hash_password("Authority@123"),
            role="AUTHORITY",
            municipality_id=gmc.id,
            ward_id=gmc_w1.id,
        )
        db.add(gnt_officer)
        db.flush()
        db.add(AuthorityWardAssignment(user_id=gnt_officer.id, ward_id=gmc_w1.id))
        db.commit()

        # Ward 1 officer can access Ward 1 & Guntur report, but NOT Ward 2
        w1_detail = admin.get_ward_detail(ward_id=gmc_w1.id, current_user=gnt_officer, db=db)
        assert w1_detail["ward"].id == gmc_w1.id

        with pytest.raises(HTTPException) as w2_blocked:
            admin.get_ward_detail(ward_id=gmc_w2.id, current_user=gnt_officer, db=db)
        assert w2_blocked.value.status_code == 403

        # Admin can view/manage Guntur, Nandigram, and update authority scope cleanly
        gnt_admin_ov = admin.get_authority_overview(
            municipality_id=gmc.id, ward_id=None, current_user=admin_user, db=db
        )
        assert gnt_admin_ov["kpis"]["total_wards"] == 2
        assert gnt_admin_ov["kpis"]["total_population"] == 12500 + 13100

        scoped = admin.update_authority_scope(
            user_id=gnt_officer.id,
            payload=AuthorityScopeUpdateRequest(municipality_id=gmc.id, ward_ids=[gmc_w1.id, gmc_w2.id]),
            current_user=admin_user,
            db=db,
        )
        assert set(scoped.assigned_ward_ids) == {gmc_w1.id, gmc_w2.id}

        # Now Ward 2 is accessible to gnt_officer
        w2_detail = admin.get_ward_detail(ward_id=gmc_w2.id, current_user=gnt_officer, db=db)
        assert w2_detail["ward"].id == gmc_w2.id


def test_ml_reports_csv_and_stage1_safety_guards():
    SessionLocal = make_test_session()
    with SessionLocal() as db:
        _seed_isolated(db)
        admin_user = db.query(User).filter(User.role == "ADMIN").one()
        nandigram_muni = db.query(Municipality).filter(Municipality.code == "TG-NANDIGRAM-DEMO").one()
        w2 = db.query(Ward).filter(Ward.municipality_id == nandigram_muni.id, Ward.code == "W-02").one()

        # ML Outbreak & Water Quality predictions stamp municipality_id cleanly
        out_res = ml.predict_outbreak_risk(
            payload=OutbreakPredictRequest(
                ward_id=w2.id,
                waterborne_cases=14,
                diarrhoea_cases=18,
                unsafe_water_reports=9,
                sanitation_complaints=10,
                avg_turbidity=11.0,
                avg_ph=6.1,
                avg_tds=890.0,
                rainfall_mm=75.0,
                avg_temp_c=31.0,
            ),
            current_user=admin_user,
            db=db,
        )
        assert out_res.risk_level in ("Low", "Medium", "High")

        wq_res = ml.predict_water_quality(
            payload=WaterQualityPredictRequest(
                ward_id=w2.id,
                sample_location="Temple Standpipe",
                ph=7.2,
                turbidity=0.9,
                tds=220.0,
            ),
            current_user=admin_user,
            db=db,
        )
        assert wq_res.predicted_classification in ("Safe", "Needs Further Testing", "Unsafe")

        # CSV Export scoped by municipality
        csv_resp = admin.export_reports_csv(
            q=None,
            municipality_id=nandigram_muni.id,
            ward_id=None,
            category=None,
            severity=None,
            status_filter=None,
            current_user=admin_user,
            db=db,
        )
        assert csv_resp.media_type == "text/csv"
        assert "swasthyasetu_reports.csv" in csv_resp.headers.get("content-disposition", "")
        scoped_rows = db.query(Report).filter(Report.municipality_id == nandigram_muni.id).all()
        csv_text = admin._build_reports_csv(scoped_rows)
        assert "Report Code,Municipality,Ward,Category" in csv_text
        assert "Nandigram Rural Block (Demo)" in csv_text

        # Production startup guard: never seeds even if SEED_DEMO_DATA=True
        assert "force" not in inspect.signature(seed_mod.seed_demo_data).parameters
        prod_settings = Settings(ENVIRONMENT="production", SEED_DEMO_DATA=True)
        assert prod_settings.is_production is True and prod_settings.should_seed_demo_data is False

    # Migration 003 & 004 static checks
    mig004 = (BACKEND_DIR.parent / "database" / "migrations" / "004_municipality_ward_management.sql").read_text(
        encoding="utf-8"
    )
    rb004 = (
        BACKEND_DIR.parent / "database" / "migrations" / "004_municipality_ward_management_rollback.sql"
    ).read_text(encoding="utf-8")
    assert "fk_observations_ward_municipality" in mig004 and "fk_observations_ward_municipality" in rb004
    assert "fk_predictions_ward_municipality" in mig004 and "fk_predictions_ward_municipality" in rb004
    assert "fk_water_quality_ward_municipality" in mig004 and "fk_water_quality_ward_municipality" in rb004
    assert "Rollback 004 aborted" in rb004
