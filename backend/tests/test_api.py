from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

import httpx
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Isolate test database in a temporary file inside tests/
TEST_DB_PATH = BACKEND_DIR / "tests" / "test_swasthyasetu.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"
os.environ["ENVIRONMENT"] = "test"

from app.core.config import settings  # noqa: E402
from app.database.seed import seed_demo_data  # noqa: E402
from app.database.session import Base, SessionLocal, engine  # noqa: E402
from app.models.entities import CitizenProfile, User  # noqa: E402
from app.services import storage as storage_service  # noqa: E402
from app.services import supabase_client as supabase_client_service  # noqa: E402
from main import app  # noqa: E402


@pytest.fixture(scope="module", autouse=True)
def setup_test_db():
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_demo_data(db)
    finally:
        db.close()
    yield
    engine.dispose()
    if TEST_DB_PATH.exists():
        try:
            TEST_DB_PATH.unlink()
        except OSError:
            pass


def run_async(coro):
    return asyncio.run(coro)


async def _make_client() -> httpx.AsyncClient:
    transport = httpx.ASGITransport(app=app)
    return httpx.AsyncClient(transport=transport, base_url="http://testserver")


def test_health_and_wards():
    async def scenario():
        async with await _make_client() as client:
            res = await client.get("/api/health")
            assert res.status_code == 200
            data = res.json()
            assert data["status"] == "healthy"
            assert data["database_connected"] is True
            assert data["ml_models_ready"] is True

            wards_res = await client.get("/api/wards")
            assert wards_res.status_code == 200
            wards = wards_res.json()
            assert len(wards) >= 6

    run_async(scenario())


def test_citizen_registration_login_and_rbac():
    async def scenario():
        async with await _make_client() as client:
            wards = (await client.get("/api/wards")).json()
            ward_id = wards[1]["id"]

            reg_res = await client.post(
                "/api/auth/register",
                json={
                    "full_name": "Priya Test Citizen",
                    "email": "priya.test@example.com",
                    "password": "Password@123",
                    "phone": "+91 90000 11111",
                    "ward_id": ward_id,
                    "address_landmark": "Near Community Well",
                    "household_size": 4,
                },
            )
            assert reg_res.status_code == 201
            reg_data = reg_res.json()
            assert reg_data["user"]["role"] == "CITIZEN"
            citizen_token = reg_data["access_token"]

            # Citizen cannot log into authority portal
            bad_portal = await client.post(
                "/api/auth/login",
                json={
                    "email": "priya.test@example.com",
                    "password": "Password@123",
                    "portal": "authority",
                },
            )
            assert bad_portal.status_code == 403

            # Citizen cannot access authority endpoints
            forbidden_admin = await client.get(
                "/api/admin/overview",
                headers={"Authorization": f"Bearer {citizen_token}"},
            )
            assert forbidden_admin.status_code == 403

            forbidden_ml = await client.post(
                "/api/ml/water-quality/predict",
                headers={"Authorization": f"Bearer {citizen_token}"},
                json={
                    "ward_id": ward_id,
                    "sample_location": "Pump",
                    "ph": 7.1,
                    "turbidity": 1.2,
                    "tds": 240,
                },
            )
            assert forbidden_ml.status_code == 403

    run_async(scenario())


def test_full_report_and_alert_workflow():
    async def scenario():
        async with await _make_client() as client:
            wards = (await client.get("/api/wards")).json()
            ward_2_id = wards[1]["id"]

            # Login as demo citizen (Ward 2) and demo authority officer
            c_login = await client.post(
                "/api/auth/login",
                json={
                    "email": "citizen.demo@swasthyasetu.org",
                    "password": "Citizen@123",
                    "portal": "citizen",
                },
            )
            assert c_login.status_code == 200
            citizen_headers = {"Authorization": f"Bearer {c_login.json()['access_token']}"}

            a_login = await client.post(
                "/api/auth/login",
                json={
                    "email": "officer.demo@swasthyasetu.org",
                    "password": "Authority@123",
                    "portal": "authority",
                },
            )
            assert a_login.status_code == 200
            auth_headers = {"Authorization": f"Bearer {a_login.json()['access_token']}"}

            # 1. Citizen Home
            home_res = await client.get("/api/citizen/home", headers=citizen_headers)
            assert home_res.status_code == 200
            assert home_res.json()["risk_banner"]["risk_level"] in ("Low", "Medium", "High")

            # 2. Citizen submits report with image upload
            fake_png = (
                b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
                b"\x08\x02\x00\x00\x00\x90wS\xde"
            )
            submit_res = await client.post(
                "/api/citizen/reports",
                headers=citizen_headers,
                data={
                    "ward_id": ward_2_id,
                    "category": "Unsafe Water",
                    "location_text": "Pipeline Junction near Temple Street",
                    "latitude": "17.3988",
                    "longitude": "78.4919",
                    "description": "Strong odor and sediment in morning supply.",
                    "severity": "High",
                },
                files={"photo": ("issue.png", fake_png, "image/png")},
            )
            assert submit_res.status_code == 201
            created_report = submit_res.json()
            report_id = created_report["id"]
            assert created_report["status"] == "Reported"
            assert len(created_report["images"]) == 1

            # 3. Community Feed exposes report without private citizen name
            feed_res = await client.get(
                f"/api/citizen/feed?ward_id={ward_2_id}", headers=citizen_headers
            )
            assert feed_res.status_code == 200
            feed_items = feed_res.json()
            assert any(item["id"] == report_id for item in feed_items)
            assert "citizen_name" not in feed_items[0]

            # 4. Authority verifies, schedules, adds remark, and resolves
            for next_status in ["Verified by Official", "Action Scheduled", "Resolved"]:
                patch_res = await client.patch(
                    f"/api/admin/reports/{report_id}/status",
                    headers=auth_headers,
                    json={"status": next_status, "notes": f"Transitioned to {next_status}"},
                )
                assert patch_res.status_code == 200
                assert patch_res.json()["status"] == next_status

            remark_res = await client.post(
                f"/api/admin/reports/{report_id}/remarks",
                headers=auth_headers,
                json={"remark": "Line flushed and residual chlorine tested normal."},
            )
            assert remark_res.status_code == 201

            # 5. Citizen sees updated 4-stage progress history and remark
            detail_res = await client.get(
                f"/api/citizen/reports/{report_id}", headers=citizen_headers
            )
            assert detail_res.status_code == 200
            detail = detail_res.json()
            assert detail["status"] == "Resolved"
            assert len(detail["status_history"]) == 4
            assert len(detail["remarks"]) == 1

            # 6. Authority publishes a ward-specific alert and citizen marks it read
            alert_res = await client.post(
                "/api/admin/alerts",
                headers=auth_headers,
                json={
                    "ward_id": ward_2_id,
                    "severity": "High",
                    "title": "Test Ward 2 Boil Water Advisory",
                    "description": "Please boil water for 2 minutes until evening flushing completes.",
                    "recommended_actions": ["Boil drinking water", "Use clean covered vessels"],
                },
            )
            assert alert_res.status_code == 201
            alert_id = alert_res.json()["id"]

            c_alerts = (await client.get("/api/citizen/alerts", headers=citizen_headers)).json()
            assert any(a["id"] == alert_id and a["is_read"] is False for a in c_alerts["items"])

            read_res = await client.patch(
                f"/api/citizen/alerts/{alert_id}/read", headers=citizen_headers
            )
            assert read_res.status_code == 200
            assert read_res.json()["is_read"] is True

            # 7. Authority ML Outbreak & Water Quality Predictions + CSV export
            outbreak_res = await client.post(
                "/api/ml/outbreak/predict",
                headers=auth_headers,
                json={
                    "ward_id": ward_2_id,
                    "waterborne_cases": 14,
                    "diarrhoea_cases": 18,
                    "unsafe_water_reports": 9,
                    "sanitation_complaints": 10,
                    "avg_turbidity": 11.0,
                    "avg_ph": 6.1,
                    "avg_tds": 890.0,
                    "rainfall_mm": 75.0,
                    "avg_temp_c": 31.0,
                },
            )
            assert outbreak_res.status_code == 200
            assert outbreak_res.json()["risk_level"] in ("Low", "Medium", "High")

            wq_res = await client.post(
                "/api/ml/water-quality/predict",
                headers=auth_headers,
                json={
                    "ward_id": ward_2_id,
                    "sample_location": "Temple Street Standpipe",
                    "ph": 7.2,
                    "turbidity": 0.9,
                    "tds": 220.0,
                },
            )
            assert wq_res.status_code == 200
            assert wq_res.json()["predicted_classification"] in (
                "Safe",
                "Needs Further Testing",
                "Unsafe",
            )

            csv_res = await client.get("/api/admin/reports/export", headers=auth_headers)
            assert csv_res.status_code == 200
            assert "Report Code,Ward,Category" in csv_res.text

    run_async(scenario())


def test_local_fallback_and_private_supabase_signed_urls(monkeypatch):
    fake_png = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde"
    )
    created_local_files: list[Path] = []

    async def scenario():
        async with await _make_client() as client:
            wards = (await client.get("/api/wards")).json()
            ward_id = wards[0]["id"]

            c_login = await client.post(
                "/api/auth/login",
                json={
                    "email": "citizen.demo@swasthyasetu.org",
                    "password": "Citizen@123",
                    "portal": "citizen",
                },
            )
            assert c_login.status_code == 200
            citizen_headers = {"Authorization": f"Bearer {c_login.json()['access_token']}"}

            a_login = await client.post(
                "/api/auth/login",
                json={
                    "email": "officer.demo@swasthyasetu.org",
                    "password": "Authority@123",
                    "portal": "authority",
                },
            )
            assert a_login.status_code == 200
            auth_headers = {"Authorization": f"Bearer {a_login.json()['access_token']}"}

            # 1. Local fallback upload & serialization across My Reports, Feed, and Authority Queue
            local_submit = await client.post(
                "/api/citizen/reports",
                headers=citizen_headers,
                data={
                    "ward_id": ward_id,
                    "category": "Garbage Pileup",
                    "location_text": "Local Fallback Market Lane",
                    "latitude": "17.3921",
                    "longitude": "78.4812",
                    "severity": "Medium",
                },
                files={"photo": ("local_issue.png", fake_png, "image/png")},
            )
            assert local_submit.status_code == 201
            local_report = local_submit.json()
            local_report_id = local_report["id"]
            local_url = local_report["images"][0]["public_url"]
            assert "/uploads/reports/" in local_url
            local_filename = local_url.rsplit("/", 1)[-1]
            created_local_files.append(Path(settings.UPLOAD_DIR) / "reports" / local_filename)

            # Verify local static file is downloadable
            static_res = await client.get(f"/uploads/reports/{local_filename}")
            assert static_res.status_code == 200

            my_reports_local = (
                await client.get("/api/citizen/reports?page_size=50", headers=citizen_headers)
            ).json()
            my_local_item = next(i for i in my_reports_local["items"] if i["id"] == local_report_id)
            assert my_local_item["images"][0]["public_url"] == local_url

            feed_local = (await client.get("/api/citizen/feed?limit=100", headers=citizen_headers)).json()
            feed_local_item = next(i for i in feed_local if i["id"] == local_report_id)
            assert feed_local_item["thumbnail_url"] == local_url

            queue_local = (
                await client.get("/api/admin/reports?page_size=50", headers=auth_headers)
            ).json()
            queue_local_item = next(i for i in queue_local["items"] if i["id"] == local_report_id)
            assert queue_local_item["images"][0]["public_url"] == local_url

            # 2. Private Supabase Storage signed URL handling (mocked HTTP transport)
            storage_service.clear_signed_url_cache()
            monkeypatch.setattr(settings, "SUPABASE_URL", "https://demo-project.supabase.co")
            monkeypatch.setattr(settings, "SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key")
            monkeypatch.setattr(settings, "SUPABASE_STORAGE_BUCKET", "report-images")

            sign_requests: list[tuple[str, object]] = []
            sign_counter = {"n": 0}

            def handle_mock_supabase(request: httpx.Request) -> httpx.Response:
                path = request.url.path
                if path.startswith("/storage/v1/object/report-images/reports/"):
                    return httpx.Response(200, json={"Key": path.replace("/storage/v1/object/", "")})
                if path == "/storage/v1/object/sign/report-images":
                    import json as _json

                    body = _json.loads(request.content.decode("utf-8"))
                    sign_requests.append(("batch", body["paths"]))
                    sign_counter["n"] += 1
                    token_suffix = sign_counter["n"]
                    return httpx.Response(
                        200,
                        json=[
                            {
                                "error": None,
                                "path": p,
                                "signedURL": f"/object/sign/report-images/{p}?token=batch-{token_suffix}",
                            }
                            for p in body["paths"]
                        ],
                    )
                if path.startswith("/storage/v1/object/sign/report-images/"):
                    obj_path = path.split("/storage/v1/object/sign/report-images/", 1)[1]
                    sign_requests.append(("single", obj_path))
                    sign_counter["n"] += 1
                    return httpx.Response(
                        200,
                        json={
                            "signedURL": f"/object/sign/report-images/{obj_path}?token=single-{sign_counter['n']}"
                        },
                    )
                return httpx.Response(404, json={"error": "not found"})

            mock_transport = httpx.MockTransport(handle_mock_supabase)
            real_async_client = httpx.AsyncClient
            real_sync_client = httpx.Client

            monkeypatch.setattr(
                storage_service.httpx,
                "AsyncClient",
                lambda *args, **kwargs: real_async_client(
                    transport=mock_transport, **{k: v for k, v in kwargs.items() if k != "transport"}
                ),
            )
            monkeypatch.setattr(
                storage_service.httpx,
                "Client",
                lambda *args, **kwargs: real_sync_client(
                    transport=mock_transport, **{k: v for k, v in kwargs.items() if k != "transport"}
                ),
            )

            sb_submit = await client.post(
                "/api/citizen/reports",
                headers=citizen_headers,
                data={
                    "ward_id": ward_id,
                    "category": "Unsafe Water",
                    "location_text": "Private Bucket Standpipe",
                    "latitude": "17.3935",
                    "longitude": "78.4820",
                    "severity": "High",
                },
                files={"photo": ("private_issue.png", fake_png, "image/png")},
            )
            assert sb_submit.status_code == 201
            sb_report = sb_submit.json()
            sb_report_id = sb_report["id"]
            sb_url = sb_report["images"][0]["public_url"]
            assert sb_url.startswith("https://demo-project.supabase.co/storage/v1/object/sign/report-images/reports/")
            assert "/object/public/" not in sb_url
            assert "token=single-" in sb_url

            # Clear cache to verify fresh batch signing on read endpoints + local URL preservation
            storage_service.clear_signed_url_cache()
            sign_requests.clear()

            my_reports_sb = (
                await client.get("/api/citizen/reports?page_size=50", headers=citizen_headers)
            ).json()
            my_sb_item = next(i for i in my_reports_sb["items"] if i["id"] == sb_report_id)
            my_local_still_local = next(i for i in my_reports_sb["items"] if i["id"] == local_report_id)
            assert "token=batch-" in my_sb_item["images"][0]["public_url"]
            assert "/object/public/" not in my_sb_item["images"][0]["public_url"]
            assert my_local_still_local["images"][0]["public_url"] == local_url
            assert len(sign_requests) == 1
            assert sign_requests[0][0] == "batch"
            # Local /uploads/ image path must not be sent to Supabase sign API
            assert all("local_issue" not in p for p in sign_requests[0][1])

            # Subsequent Community Feed & Authority Reports Queue calls hit TTL cache (no extra sign calls)
            feed_sb = (await client.get("/api/citizen/feed?limit=100", headers=citizen_headers)).json()
            feed_sb_item = next(i for i in feed_sb if i["id"] == sb_report_id)
            feed_local_still = next(i for i in feed_sb if i["id"] == local_report_id)
            assert feed_sb_item["thumbnail_url"] == my_sb_item["images"][0]["public_url"]
            assert feed_local_still["thumbnail_url"] == local_url

            queue_sb = (await client.get("/api/admin/reports?page_size=50", headers=auth_headers)).json()
            queue_sb_item = next(i for i in queue_sb["items"] if i["id"] == sb_report_id)
            assert queue_sb_item["images"][0]["public_url"] == my_sb_item["images"][0]["public_url"]
            assert len(sign_requests) == 1

            # After cache expiry/clear, Authority Reports Queue re-signs with a fresh token
            storage_service.clear_signed_url_cache()
            queue_refreshed = (
                await client.get("/api/admin/reports?page_size=50", headers=auth_headers)
            ).json()
            refreshed_item = next(i for i in queue_refreshed["items"] if i["id"] == sb_report_id)
            assert refreshed_item["images"][0]["public_url"] != my_sb_item["images"][0]["public_url"]
            assert "token=batch-" in refreshed_item["images"][0]["public_url"]
            assert len(sign_requests) == 2

    try:
        run_async(scenario())
    finally:
        storage_service.clear_signed_url_cache()
        for fpath in created_local_files:
            if fpath.exists():
                try:
                    fpath.unlink()
                except OSError:
                    pass


def test_supabase_auth_mirroring_links_existing_email(monkeypatch):
    existing_sb_uid = "99999999-9999-4999-8999-999999999901"
    pages_requested: list[int] = []

    async def scenario():
        monkeypatch.setattr(settings, "SUPABASE_URL", "https://demo-project.supabase.co")
        monkeypatch.setattr(settings, "SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key")

        def handle_auth_admin(request: httpx.Request) -> httpx.Response:
            if request.method == "POST" and request.url.path == "/auth/v1/admin/users":
                return httpx.Response(
                    422,
                    json={"code": "email_exists", "msg": "A user with this email address has already been registered"},
                )
            if request.method == "GET" and request.url.path == "/auth/v1/admin/users":
                assert "filter" not in request.url.params
                page = int(request.url.params["page"])
                per_page = int(request.url.params["per_page"])
                pages_requested.append(page)
                if page < 6:
                    # Include partial-match lookalike on page 1; must NOT match
                    filler = [
                        {
                            "id": f"00000000-0000-4000-8000-{page:04d}{idx:08d}",
                            "email": (
                                "mirrored.citizen@example.com.evil.org"
                                if (page == 1 and idx == 0)
                                else f"other.{page}.{idx}@example.com"
                            ),
                        }
                        for idx in range(per_page)
                    ]
                    return httpx.Response(
                        200,
                        json={"users": filler},
                        headers={"link": f'</auth/v1/admin/users?page={page + 1}&per_page={per_page}>; rel="next"'},
                    )
                return httpx.Response(
                    200,
                    json={
                        "users": [
                            {"id": existing_sb_uid, "email": "  MIRRORED.CITIZEN@example.com  "},
                        ]
                    },
                )
            return httpx.Response(404)

        async with await _make_client() as client:
            wards = (await client.get("/api/wards")).json()

            mock_transport = httpx.MockTransport(handle_auth_admin)
            real_async_client = httpx.AsyncClient
            monkeypatch.setattr(
                supabase_client_service.httpx,
                "AsyncClient",
                lambda *args, **kwargs: real_async_client(
                    transport=mock_transport, **{k: v for k, v in kwargs.items() if k != "transport"}
                ),
            )

            reg_res = await client.post(
                "/api/auth/register",
                json={
                    "full_name": "Mirrored Citizen",
                    "email": "mirrored.citizen@example.com",
                    "password": "Password@123",
                    "ward_id": wards[0]["id"],
                },
            )
            assert reg_res.status_code == 201
            assert pages_requested == [1, 2, 3, 4, 5, 6]
            user_id = reg_res.json()["user"]["id"]

            db = SessionLocal()
            try:
                user = db.query(User).filter(User.id == user_id).first()
                assert user is not None
                assert user.supabase_uid == existing_sb_uid
            finally:
                db.close()

            # Duplicate email in app DB is rejected with 409
            dup_res = await client.post(
                "/api/auth/register",
                json={
                    "full_name": "Mirrored Citizen",
                    "email": "mirrored.citizen@example.com",
                    "password": "Password@123",
                    "ward_id": wards[0]["id"],
                },
            )
            assert dup_res.status_code == 409

    run_async(scenario())


def test_supabase_uid_conflict_returns_409_and_rolls_back(monkeypatch, caplog):
    conflict_uid = "88888888-8888-4888-8888-888888888801"

    async def scenario():
        monkeypatch.setattr(settings, "SUPABASE_URL", "https://demo-project.supabase.co")
        monkeypatch.setattr(settings, "SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key")

        async with await _make_client() as client:
            wards = (await client.get("/api/wards")).json()
            ward_id = wards[0]["id"]

            # 1. First user claims conflict_uid
            def handle_first(request: httpx.Request) -> httpx.Response:
                if request.method == "POST" and request.url.path == "/auth/v1/admin/users":
                    return httpx.Response(201, json={"id": conflict_uid})
                return httpx.Response(404)

            real_async_client = httpx.AsyncClient
            monkeypatch.setattr(
                supabase_client_service.httpx,
                "AsyncClient",
                lambda *args, **kwargs: real_async_client(
                    transport=httpx.MockTransport(handle_first),
                    **{k: v for k, v in kwargs.items() if k != "transport"},
                ),
            )
            first_res = await client.post(
                "/api/auth/register",
                json={
                    "full_name": "Original Linked Citizen",
                    "email": "first.linked@example.com",
                    "password": "Password@123",
                    "ward_id": ward_id,
                },
            )
            assert first_res.status_code == 201
            first_user_id = first_res.json()["user"]["id"]

            db = SessionLocal()
            try:
                before_users = db.query(User).count()
                before_profiles = db.query(CitizenProfile).count()
            finally:
                db.close()

            # 2. Second user with different email receives the same supabase_uid -> 409 & clean rollback
            conflict_res = await client.post(
                "/api/auth/register",
                json={
                    "full_name": "Conflicting Citizen",
                    "email": "second.conflict@example.com",
                    "password": "Password@123",
                    "ward_id": ward_id,
                },
            )
            assert conflict_res.status_code == 409

            db = SessionLocal()
            try:
                assert db.query(User).filter(User.email == "second.conflict@example.com").first() is None
                assert db.query(User).count() == before_users
                assert db.query(CitizenProfile).count() == before_profiles
                owner = db.query(User).filter(User.id == first_user_id).first()
                assert owner is not None
                assert owner.supabase_uid == conflict_uid
            finally:
                db.close()

            # 3. Malformed / error responses from Supabase Auth Admin API degrade safely without logging PII
            def handle_errors(request: httpx.Request) -> httpx.Response:
                if request.method == "POST":
                    return httpx.Response(422, json={"code": "email_exists"})
                if request.method == "GET":
                    return httpx.Response(200, content=b"not-valid-json")
                return httpx.Response(500)

            monkeypatch.setattr(
                supabase_client_service.httpx,
                "AsyncClient",
                lambda *args, **kwargs: real_async_client(
                    transport=httpx.MockTransport(handle_errors),
                    **{k: v for k, v in kwargs.items() if k != "transport"},
                ),
            )
            with caplog.at_level("WARNING"):
                fallback_res = await client.post(
                    "/api/auth/register",
                    json={
                        "full_name": "Fallback Citizen",
                        "email": "safe.fallback.pii@example.com",
                        "password": "Password@123",
                        "ward_id": ward_id,
                    },
                )
            assert fallback_res.status_code == 201
            assert "safe.fallback.pii@example.com" not in caplog.text

    run_async(scenario())
