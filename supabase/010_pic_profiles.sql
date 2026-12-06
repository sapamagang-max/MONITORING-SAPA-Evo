-- ============================================================================
-- Migrasi 010: Profil Lengkap PIC, Nomor Kantor, Nama Panggilan & Preferensi
-- Jalankan di Supabase SQL Editor (Project -> SQL Editor -> New Query)
-- ============================================================================

ALTER TABLE public.users_pic
  ADD COLUMN IF NOT EXISTS nama_panggilan TEXT,
  ADD COLUMN IF NOT EXISTS no_kantor TEXT,
  ADD COLUMN IF NOT EXISTS jam_shift TEXT,
  ADD COLUMN IF NOT EXISTS catatan_pribadi TEXT,
  ADD COLUMN IF NOT EXISTS preferensi JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_users_pic_no_kantor
  ON public.users_pic (no_kantor);

GRANT ALL PRIVILEGES ON TABLE public.users_pic TO service_role;
