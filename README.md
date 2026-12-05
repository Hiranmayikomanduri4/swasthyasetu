# SwasthyaSetu

**AI-Integrated Health and Sanitation Monitoring Platform for Community Wellbeing**
*Connecting Communities. Preventing Health Risks.*

SwasthyaSetu is a full-stack public-health and community sanitation platform built for semi-urban and rural wards. Citizens can report unsafe drinking water, open drainage, and waste hazards with photos and GPS coordinates, track 4-stage resolution progress, and receive ward-specific advisories—while health authorities monitor ward risk, verify reports, run Scikit-learn outbreak & water-quality predictions, and issue localized alerts.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, Lucide React, Recharts, Leaflet + OpenStreetMap, React Hook Form, Axios, PWA (`manifest.webmanifest` + `sw.js`)
- **Backend:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, JWT + PBKDF2 security
- **Database & Storage:** Supabase PostgreSQL + Supabase Auth + Supabase Storage (with automatic local SQLite + local upload fallback for instant local development)
- **AI / ML:** Scikit-learn (`RandomForestClassifier` pipelines), Pandas, NumPy, Joblib

---

## Project Structure

```
swatsyasetu/
├── frontend/               # React + TypeScript + Vite PWA
├── backend/                # FastAPI REST API + tests
├── database/               # PostgreSQL migrations, RLS policies, seed.sql
├── ml/                     # Datasets, training scripts, saved .joblib models
├── docs/                   # Architecture, API docs, cloud deployment guide
├── render.yaml             # Render backend deployment blueprint
└── .env.example            # Environment variable templates
```

---

## Local Quick Start

### 1. Train ML Models (optional — pre-trained `.joblib` artifacts are already included)
```bash
python ml/training/train_outbreak_model.py
python ml/training/train_water_quality_model.py
```

### 2. Start the FastAPI Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
- API Docs: `http://localhost:8000/api/docs`
- Health Check: `http://localhost:8000/api/health`
- On first startup with no `DATABASE_URL`, SQLite (`backend/swasthyasetu_dev.db`) is automatically initialized and seeded with clearly labelled **demonstration** wards, reports, observations, alerts, and sample accounts.

### 3. Start the React Frontend
```bash
cd frontend
npm install
npm run dev
```
- Open `http://localhost:5173`

---

## Demonstration Accounts (Fictional Demo Data)

| Portal | Email | Password | Role |
|---|---|---|---|
| Citizen Portal | `citizen.demo@swasthyasetu.org` | `Citizen@123` | `CITIZEN` |
| Citizen Portal | `ananya.demo@swasthyasetu.org` | `Citizen@123` | `CITIZEN` |
| Authority Console | `officer.demo@swasthyasetu.org` | `Authority@123` | `AUTHORITY` |
| Authority Console | `admin.demo@swasthyasetu.org` | `Admin@123` | `ADMIN` |

> **Important Notice:** All seeded community reports, disease observations, water-quality records, and ML training data are clearly labelled synthetic demonstration datasets for Community Service Project evaluation. ML predictions are statistical decision-support estimates and do not constitute medical diagnoses or certified laboratory water testing.

---

## Running Tests & Builds

```bash
# Backend API & ML integration tests
python -m pytest backend/tests/test_api.py -v

# Frontend TypeScript check & production build
cd frontend && npm run build
```

For production cloud deployment to **Supabase + Render + Vercel**, see [docs/deployment.md](docs/deployment.md).
