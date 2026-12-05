-- Jalankan script ini di Supabase SQL Editor (Project -> SQL Editor -> New Query)
-- untuk memberikan izin akses penuh kepada service_role yang dipakai server Next.js.

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;
