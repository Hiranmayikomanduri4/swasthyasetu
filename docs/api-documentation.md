# SwasthyaSetu REST API Documentation

Base URL (local): `http://localhost:8000/api`
Interactive Swagger Docs: `/api/docs`
ReDoc: `/api/redoc`

## System
- `GET /api/health` — Database, Supabase, and ML model readiness status.
- `GET /api/wards` — Public list of monitored wards.

## Authentication
- `POST /api/auth/register` — Register a new citizen (`role` is always forced to `CITIZEN`).
- `POST /api/auth/login` — Authenticate with `email`, `password`, and optional `portal` (`citizen` | `authority`).
- `POST /api/auth/forgot-password` — Request password recovery instructions.
- `GET /api/auth/me` — Retrieve authenticated user details.

## Citizen Endpoints (`CITIZEN` role)
- `GET /api/citizen/profile` / `PATCH /api/citizen/profile` — View and update citizen ward and household profile.
- `GET /api/citizen/home` — Home dashboard summary, ward outbreak risk banner, report counts, latest alert.
- `GET /api/citizen/reports` — Paginated personal report history (with `total`, `pending`, `resolved` stats).
- `POST /api/citizen/reports` — Multipart form submission with photo upload, category, GPS, ward, and description.
- `GET /api/citizen/reports/{report_id}` — Detailed report view with 4-stage status history & official remarks (owner-only).
- `GET /api/citizen/feed` — Anonymized community feed & map markers (no private citizen PII).
- `GET /api/citizen/alerts` — Ward-specific & district-wide active health advisories with unread count.
- `PATCH /api/citizen/alerts/{alert_id}/read` — Mark an advisory as read.

## Authority Endpoints (`AUTHORITY` / `ADMIN` role)
- `GET /api/admin/overview` — KPIs, outbreak trend series, ward comparisons, priority wards, incoming reports, activity logs.
- `GET /api/admin/wards` / `GET /api/admin/wards/{ward_id}` — Ward summaries and detailed ward inspection.
- `GET /api/admin/reports` — Searchable & filterable all-citizen report queue.
- `GET /api/admin/reports/export` — Download filtered reports as CSV (`swasthyasetu_reports.csv`).
- `PATCH /api/admin/reports/{report_id}/status` — Verify, schedule action, resolve, or reject (with reason).
- `POST /api/admin/reports/{report_id}/remarks` — Add official remarks visible to the reporting citizen.
- `GET /api/admin/analytics` — Historical observations, ML feature importances, and ward AI predictions.
- `GET /api/admin/water-quality` — Historical water-quality screening records.
- `GET /api/admin/alerts` / `POST /api/admin/alerts` — List and publish ward-specific or district-wide health advisories.

## AI / Machine Learning Endpoints
- `GET /api/ml/model-status` — Metadata, validation metrics, and disclaimers for both Scikit-learn models.
- `POST /api/ml/outbreak/predict` (`AUTHORITY`/`ADMIN`) — Predict ward outbreak risk level, score, factors, and recommended actions.
- `POST /api/ml/water-quality/predict` (`AUTHORITY`/`ADMIN`) — Screen water-quality parameters (`ph`, `turbidity`, `tds`, optional chlorine/DO/nitrates).
