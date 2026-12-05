-- Tambahan kolom nomor telepon toko (Cug Toko) dan waktu pembaruan pada Master Toko
ALTER TABLE public.master_toko
  ADD COLUMN IF NOT EXISTS no_toko TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
