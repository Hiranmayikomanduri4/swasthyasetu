from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.entities import (
    AuthorityActivityLog,
    CitizenProfile,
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


def seed_demo_data(db: Session) -> None:
    """Populate clearly labelled demonstration data when the database has no wards yet."""
    if db.query(Ward).count() > 0:
        return

    now = datetime.now(timezone.utc)

    wards = [
        Ward(
            id="11111111-1111-4111-8111-111111111101",
            name="Ward 1 — Shanti Nagar",
            code="W-01",
            district="Nandigram Rural Block",
            state="Telangana",
            population=6400,
            center_lat=17.3920,
            center_lng=78.4810,
            current_risk_level="Low",
            current_risk_score=19.4,
            last_risk_updated_at=now - timedelta(hours=2),
        ),
        Ward(
            id="11111111-1111-4111-8111-111111111102",
            name="Ward 2 — Kaveri Colony",
            code="W-02",
            district="Nandigram Rural Block",
            state="Telangana",
            population=7850,
            center_lat=17.3985,
            center_lng=78.4915,
            current_risk_level="High",
            current_risk_score=84.6,
            last_risk_updated_at=now - timedelta(minutes=35),
        ),
        Ward(
            id="11111111-1111-4111-8111-111111111103",
            name="Ward 3 — Riverbank East",
            code="W-03",
            district="Nandigram Rural Block",
            state="Telangana",
            population=5920,
            center_lat=17.3860,
            center_lng=78.4960,
            current_risk_level="Medium",
            current_risk_score=56.2,
            last_risk_updated_at=now - timedelta(hours=1),
        ),
        Ward(
            id="11111111-1111-4111-8111-111111111104",
            name="Ward 4 — Gandhi Bazaar",
            code="W-04",
            district="Nandigram Rural Block",
            state="Telangana",
            population=9100,
            center_lat=17.3810,
            center_lng=78.4785,
            current_risk_level="Low",
            current_risk_score=24.8,
            last_risk_updated_at=now - timedelta(hours=3),
        ),
        Ward(
            id="11111111-1111-4111-8111-111111111105",
            name="Ward 5 — Lakeview Hamlet",
            code="W-05",
            district="Nandigram Rural Block",
            state="Telangana",
            population=4850,
            center_lat=17.4040,
            center_lng=78.4740,
            current_risk_level="Medium",
            current_risk_score=61.3,
            last_risk_updated_at=now - timedelta(hours=2),
        ),
        Ward(
            id="11111111-1111-4111-8111-111111111106",
            name="Ward 6 — Surya Peth",
            code="W-06",
            district="Nandigram Rural Block",
            state="Telangana",
            population=6700,
            center_lat=17.3755,
            center_lng=78.4890,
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
        ward_id=wards[1].id,  # Ward 2 (High Risk)
    )
    citizen_demo_2 = User(
        id="22222222-2222-4222-8222-222222222202",
        email="ananya.demo@swasthyasetu.org",
        full_name="Ananya Sharma (Demo Citizen)",
        phone="+91 98765 00002",
        password_hash=hash_password("Citizen@123"),
        role="CITIZEN",
        ward_id=wards[0].id,
    )
    officer_demo = User(
        id="22222222-2222-4222-8222-222222222203",
        email="officer.demo@swasthyasetu.org",
        full_name="Dr. Meera Nair",
        phone="+91 98765 00010",
        password_hash=hash_password("Authority@123"),
        role="AUTHORITY",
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
        ward_id=wards[0].id,
        designation="District Public Health Administrator",
    )
    db.add_all([citizen_demo, citizen_demo_2, officer_demo, admin_demo])
    db.flush()

    db.add_all(
        [
            CitizenProfile(
                user_id=citizen_demo.id,
                ward_id=wards[1].id,
                address_landmark="Near Overhead Tank Lane, Kaveri Colony",
                household_size=5,
                preferred_language="en",
            ),
            CitizenProfile(
                user_id=citizen_demo_2.id,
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
                actor_id=officer_demo.id,
                action_type="PUBLISHED_ALERT",
                entity_type="health_alert",
                entity_id="44444444-4444-4444-8444-444444444401",
                details={"title": "Boil Drinking Water Advisory — Ward 2", "severity": "High"},
                created_at=now - timedelta(hours=3),
            ),
            AuthorityActivityLog(
                actor_id=officer_demo.id,
                action_type="UPDATED_REPORT_STATUS",
                entity_type="report",
                entity_id=sample_reports[0].id,
                details={"report_code": "SS-DEMO-1001", "new_status": "Action Scheduled"},
                created_at=now - timedelta(hours=5),
            ),
            AuthorityActivityLog(
                actor_id=officer_demo.id,
                action_type="WATER_QUALITY_SCREENING",
                entity_type="water_quality_record",
                entity_id=wards[1].id,
                details={"sample_location": "Handpump #4", "classification": "Unsafe"},
                created_at=now - timedelta(hours=6),
            ),
        ]
    )

    db.commit()
