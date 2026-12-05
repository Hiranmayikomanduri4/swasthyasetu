-- ============================================================================
-- SwasthyaSetu Demonstration Seed Script (Fictional Demo Data Only)
-- Use this in Supabase SQL Editor if seeding manually.
-- Note: The FastAPI backend also auto-seeds demo data on startup when empty.
-- ============================================================================

INSERT INTO public.wards (id, name, code, district, state, population, center_lat, center_lng, current_risk_level, current_risk_score)
VALUES
  ('11111111-1111-4111-8111-111111111101', 'Ward 1 — Shanti Nagar', 'W-01', 'Nandigram Rural Block', 'Telangana', 6400, 17.3920, 78.4810, 'Low', 21.50),
  ('11111111-1111-4111-8111-111111111102', 'Ward 2 — Kaveri Colony', 'W-02', 'Nandigram Rural Block', 'Telangana', 7850, 17.3985, 78.4915, 'High', 81.40),
  ('11111111-1111-4111-8111-111111111103', 'Ward 3 — Riverbank East', 'W-03', 'Nandigram Rural Block', 'Telangana', 5920, 17.3860, 78.4960, 'Medium', 54.20),
  ('11111111-1111-4111-8111-111111111104', 'Ward 4 — Gandhi Bazaar', 'W-04', 'Nandigram Rural Block', 'Telangana', 9100, 17.3810, 78.4785, 'Low', 26.80),
  ('11111111-1111-4111-8111-111111111105', 'Ward 5 — Lakeview Hamlet', 'W-05', 'Nandigram Rural Block', 'Telangana', 4850, 17.4040, 78.4740, 'Medium', 61.90),
  ('11111111-1111-4111-8111-111111111106', 'Ward 6 — Surya Peth', 'W-06', 'Nandigram Rural Block', 'Telangana', 6700, 17.3755, 78.4890, 'High', 76.30)
ON CONFLICT (code) DO NOTHING;
