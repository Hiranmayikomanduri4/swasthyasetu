# SwasthyaSetu Cloud Deployment Guide

This guide covers deploying SwasthyaSetu across **Supabase** (PostgreSQL + Auth + Storage), **Render** (FastAPI + ML backend), and **Vercel** (React/Vite PWA frontend).

---

## Step 1: Supabase Setup (Database, Auth & Storage)

1. Create a new project in [Supabase](https://supabase.com).
2. Open **SQL Editor** and run the migrations in order:
   - `database/migrations/001_initial_schema.sql`
   - `database/migrations/002_rls_policies.sql`
3. **First-Startup Auto-Seeding**:
   - Do **not** run `database/seed.sql` before the first FastAPI backend startup.
   - When `wards` is empty on first boot, the backend automatically seeds demo wards, demo users, demo reports, outbreak predictions, water quality records, and alerts in a single transaction (boot with a single Uvicorn worker).
   - Only run `database/seed.sql` afterward if needed—it safely skips existing wards via `ON CONFLICT (code) DO NOTHING`.
4. Open **Storage** and verify the `report-images` bucket exists and remains **PRIVATE** (`public = false`, as enforced by `002_rls_policies.sql`).
   - **Warning:** Never set this bucket to Public. The FastAPI backend issues short-lived signed URLs server-side using `SUPABASE_SERVICE_ROLE_KEY`.
5. Collect your credentials from **Project Settings → API** and **Database**:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (keep strictly on Render backend; NEVER put in Vercel frontend)
   - `SUPABASE_JWT_SECRET`
   - `DATABASE_URL` (for Render, use the **Session Pooler** URI on port `5432` with `?sslmode=require`)

---

## Step 2: Render Setup (FastAPI + ML Backend)

1. Push this repository to GitHub.
2. In [Render](https://render.com), create a **New Blueprint** (using `render.yaml`) or a **New Web Service** connected to your GitHub repo:
   - **Root Directory**: `.` (repo root, so both `backend/` and `ml/` are available)
   - **Build Command**:
     ```bash
     pip install -r backend/requirements.txt && python ml/training/train_outbreak_model.py && python ml/training/train_water_quality_model.py
     ```
   - **Start Command**:
     ```bash
     cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT
     ```
   - **Health Check Path**: `/api/health`
3. Set Render Environment Variables:
   - `ENVIRONMENT=production`
   - `SECRET_KEY=<generate-strong-random-string>`
   - `DATABASE_URL=<your-supabase-postgresql-url>`
   - `SUPABASE_URL=<your-supabase-url>`
   - `SUPABASE_ANON_KEY=<your-supabase-anon-key>`
   - `SUPABASE_SERVICE_ROLE_KEY=<your-supabase-service-role-key>`
   - `SUPABASE_JWT_SECRET=<your-supabase-jwt-secret>`
   - `SUPABASE_STORAGE_BUCKET=report-images`
   - `ALLOWED_ORIGINS=https://<your-vercel-domain>.vercel.app`
   - `MODEL_PATH=../ml/saved_models`
4. Verify `https://<your-render-url>.onrender.com/api/health` returns `"status": "healthy"`.

---

## Step 3: Vercel Setup (React + Vite Frontend)

1. In [Vercel](https://vercel.com), import the same GitHub repository.
2. Configure Project Settings:
   - **Root Directory**: `frontend`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add Environment Variables in Vercel:
   - `VITE_API_BASE_URL=https://<your-render-url>.onrender.com`
   - `VITE_SUPABASE_URL=<your-supabase-url>`
   - `VITE_SUPABASE_ANON_KEY=<your-supabase-anon-key>`
4. `frontend/vercel.json` already configures SPA fallback rewrites so refreshing nested routes like `/citizen/my-reports` or `/authority/reports` works cleanly.
5. Copy your final Vercel URL and update `ALLOWED_ORIGINS` on Render to include it.
