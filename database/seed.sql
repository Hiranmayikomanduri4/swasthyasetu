-- ============================================================================
-- SwasthyaSetu Demonstration Seed Script (DEV / DEMO ENVIRONMENTS ONLY)
-- WARNING: Inserts fictional Nandigram demo wards alongside configurable empty
-- Guntur and Vijayawada municipality containers (0 invented wards).
-- Do NOT execute blindly in production against verified municipal data.
-- Execute migrations 001–003 before running this script.
-- ============================================================================

INSERT INTO public.states (id, country_code, country_name, name, code)
SELECT v.id, v.country_code, v.country_name, v.name, v.code
FROM (
  VALUES
    ('a1000000-0000-4000-8000-000000000001'::uuid, 'IN', 'India', 'Telangana', 'TG'),
    ('a1000000-0000-4000-8000-000000000002'::uuid, 'IN', 'India', 'Andhra Pradesh', 'AP')
) AS v(id, country_code, country_name, name, code)
WHERE NOT EXISTS (
  SELECT 1 FROM public.states s WHERE s.id = v.id OR s.name = v.name OR s.code = v.code
);

INSERT INTO public.districts (id, state_id, name, code)
SELECT v.id, s.id, v.name, v.code
FROM (
  VALUES
    ('b1000000-0000-4000-8000-000000000001'::uuid, 'Telangana', 'Nandigram Rural Block', 'TG-NRB'),
    ('b1000000-0000-4000-8000-000000000002'::uuid, 'Andhra Pradesh', 'Guntur', 'AP-GNT'),
    ('b1000000-0000-4000-8000-000000000003'::uuid, 'Andhra Pradesh', 'NTR', 'AP-NTR')
) AS v(id, state_name, name, code)
JOIN public.states s ON s.name = v.state_name
WHERE NOT EXISTS (
  SELECT 1 FROM public.districts d
  WHERE d.id = v.id OR d.code = v.code OR (d.state_id = s.id AND d.name = v.name)
);

INSERT INTO public.municipalities (id, district_id, name, code, local_body_type, center_lat, center_lng, is_verified, is_demo_data, data_source)
SELECT v.id, d.id, v.name, v.code, v.local_body_type, NULL, NULL, FALSE, v.is_demo_data, v.data_source
FROM (
  VALUES
    ('c1000000-0000-4000-8000-000000000001'::uuid, 'Telangana', 'Nandigram Rural Block', 'Nandigram Rural Block (Demo)', 'TG-NANDIGRAM-DEMO', 'Rural Block', TRUE, 'DEMO_SEED'),
    ('c1000000-0000-4000-8000-000000000002'::uuid, 'Andhra Pradesh', 'Guntur', 'Guntur Municipal Corporation', 'AP-GMC', 'Municipal Corporation', FALSE, 'CONFIGURED_AWAITING_VERIFIED_IMPORT'),
    ('c1000000-0000-4000-8000-000000000003'::uuid, 'Andhra Pradesh', 'NTR', 'Vijayawada Municipal Corporation', 'AP-VMC', 'Municipal Corporation', FALSE, 'CONFIGURED_AWAITING_VERIFIED_IMPORT')
) AS v(id, state_name, district_name, name, code, local_body_type, is_demo_data, data_source)
JOIN public.states s ON s.name = v.state_name
JOIN public.districts d ON d.state_id = s.id AND d.name = v.district_name
WHERE NOT EXISTS (
  SELECT 1 FROM public.municipalities m
  WHERE m.id = v.id OR m.code = v.code OR (m.district_id = d.id AND m.name = v.name)
);

INSERT INTO public.wards (id, municipality_id, name, code, ward_number, district, state, population, center_lat, center_lng, is_verified, is_demo_data, data_source, current_risk_level, current_risk_score)
SELECT v.id, m.id, v.name, v.code, v.ward_number, 'Nandigram Rural Block', 'Telangana', v.population, v.center_lat, v.center_lng, FALSE, TRUE, 'DEMO_SEED', v.risk_level, v.risk_score
FROM (
  VALUES
    ('11111111-1111-4111-8111-111111111101'::uuid, 'Ward 1 — Shanti Nagar', 'W-01', 1, 6400, 17.3920, 78.4810, 'Low', 21.50),
    ('11111111-1111-4111-8111-111111111102'::uuid, 'Ward 2 — Kaveri Colony', 'W-02', 2, 7850, 17.3985, 78.4915, 'High', 81.40),
    ('11111111-1111-4111-8111-111111111103'::uuid, 'Ward 3 — Riverbank East', 'W-03', 3, 5920, 17.3860, 78.4960, 'Medium', 54.20),
    ('11111111-1111-4111-8111-111111111104'::uuid, 'Ward 4 — Gandhi Bazaar', 'W-04', 4, 9100, 17.3810, 78.4785, 'Low', 26.80),
    ('11111111-1111-4111-8111-111111111105'::uuid, 'Ward 5 — Lakeview Hamlet', 'W-05', 5, 4850, 17.4040, 78.4740, 'Medium', 61.90),
    ('11111111-1111-4111-8111-111111111106'::uuid, 'Ward 6 — Surya Peth', 'W-06', 6, 6700, 17.3755, 78.4890, 'High', 76.30)
) AS v(id, name, code, ward_number, population, center_lat, center_lng, risk_level, risk_score)
JOIN public.municipalities m ON m.code = 'TG-NANDIGRAM-DEMO'
WHERE NOT EXISTS (
  SELECT 1 FROM public.wards w
  WHERE w.id = v.id OR (w.municipality_id = m.id AND w.code = v.code)
);
