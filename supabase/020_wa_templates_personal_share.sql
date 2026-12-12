-- ============================================================================
-- Migrasi 020: Template Pesan WA Pribadi PIC & Fitur Bagikan (Share) ke PIC Lain
-- Jalankan di Supabase SQL Editor (opsional — backend Rust juga auto-migrate)
-- ============================================================================

ALTER TABLE public.wa_templates
  ADD COLUMN IF NOT EXISTS owner_user_id TEXT;

ALTER TABLE public.wa_templates
  ADD COLUMN IF NOT EXISTS is_shared BOOLEAN NOT NULL DEFAULT false;

-- Template lama / bawaan sistem (tanpa owner_user_id) otomatis dibagikan agar tetap bisa dipakai semua PIC
UPDATE public.wa_templates
SET is_shared = true
WHERE owner_user_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_wa_templates_owner_shared
  ON public.wa_templates (owner_user_id, is_shared);
