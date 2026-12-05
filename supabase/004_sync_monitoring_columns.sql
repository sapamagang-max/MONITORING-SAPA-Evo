-- Jalankan script ini di Supabase SQL Editor (Project -> SQL Editor -> New Query)
-- untuk menambahkan kolom tambahan hasil export Pusat & kontak toko jika tabel sudah dibuat sebelumnya.

ALTER TABLE public.monitoring_tickets
  ADD COLUMN IF NOT EXISTS payment TEXT,
  ADD COLUMN IF NOT EXISTS status_order_pusat TEXT,
  ADD COLUMN IF NOT EXISTS order_type TEXT,
  ADD COLUMN IF NOT EXISTS ship_date TEXT,
  ADD COLUMN IF NOT EXISTS ship_hour TEXT;

ALTER TABLE public.master_toko
  ADD COLUMN IF NOT EXISTS no_toko TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;
