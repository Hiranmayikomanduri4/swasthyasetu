# SwasthyaSetu Architecture

**Tagline:** Connecting Communities. Preventing Health Risks.

## 1. System Overview

SwasthyaSetu connects semi-urban and rural citizens, local public health authorities, and Scikit-learn ML models across a unified backend and PostgreSQL database:

```
Citizen Browser / PWA  ──┐
  (React + Vite + TS)    ├──▶ FastAPI REST API (Render) ──▶ PostgreSQL / Supabase DB
Authority Console      ──┘      ├── Auth & RBAC (JWT + Supabase)
                                ├── Photo Storage (Supabase Storage / Local fallback)
                                └── ML Inference (Outbreak Risk + Water Quality)
```

## 2. Two Separate Application Experiences

1. **Citizen Application (`/citizen/*`)**:
   - Mobile-first light teal & mint interface with bottom navigation on mobile.
   - Five primary screens: Home, Report an Issue, Community Feed, My Reports (4-stage tracker), Health Alerts.
   - Public registration strictly assigns `CITIZEN` role.
2. **Authority Dashboard (`/authority/*`)**:
   - Sidebar-driven desktop/tablet dashboard with KPI overview, interactive Ward Map, Reports Queue (verify, schedule, resolve, reject, remarks, CSV export), Outbreak Analytics + Predictor, Water Quality ML Screening, and Alert Management.
   - Restricted to `AUTHORITY` and `ADMIN` roles enforced on both backend routes and Supabase RLS.

## 3. Database Design

13 relational tables defined in `database/migrations/001_initial_schema.sql` with RLS policies in `002_rls_policies.sql`:
`wards`, `users`, `citizen_profiles`, `reports`, `report_images`, `report_status_history`, `official_remarks`, `outbreak_observations`, `outbreak_predictions`, `water_quality_records`, `health_alerts`, `alert_read_status`, `authority_activity_logs`.

## 4. Machine Learning Modules

- **Outbreak Risk Classifier (`ml/training/train_outbreak_model.py`)**: RandomForest pipeline with median imputation and standard scaling classifying ward-week indicators into `Low Risk`, `Medium Risk`, or `High Risk`.
- **Water Quality Classifier (`ml/training/train_water_quality_model.py`)**: RandomForest pipeline screening `ph`, `turbidity`, `tds` (plus optional `residual_chlorine`, `dissolved_oxygen`, `nitrates`) into `Safe`, `Needs Further Testing`, or `Unsafe`.
- Both models are trained on clearly labelled synthetic demonstration datasets (`ml/datasets/`) and include explicit disclaimers distinguishing ML screening from medical diagnoses or certified lab testing.
