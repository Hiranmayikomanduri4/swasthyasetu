# SwasthyaSetu Cloud Deployment Guide

This guide covers deploying SwasthyaSetu across **Supabase** (PostgreSQL + Auth + Storage), **Render** (FastAPI + ML backend), and **Vercel** (React/Vite PWA frontend).

---

## Step 1: Supabase Setup (Database, Auth & Storage)

1. Create a new project in [Supabase](https://supabase.com).
2. Open **SQL Editor** and run:
   - `database/migrations/001_initial_schema.sql`
   - `database/migrations/002_rls_policies.sql`
   - (Optional) `database/seed.sql` (Note: the FastAPI backend also auto-seeds demo wards, demo users, and demo records on first startup if `wards` is empty.)
3. Open **Storage** and verify the `report-images` bucket exists and is set to **Public** (or run the bucket insert at the bottom of `002_rls_policies.sql`).
4. Collect your credentials from **Project Settings → API** and **Database**:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (keep strictly on Render backend; NEVER put in Vercel frontend)
   - `SUPABASE_JWT_SECRET`
   - `DATABASE_URL` (PostgreSQL connection string)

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
