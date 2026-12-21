-- ============================================================================
-- Migrasi 024: Override Permanen Nomor WhatsApp AC / AM / Toko
-- Tujuan:
--   1. Saat PIC mengganti/menambahkan nomor WA AC/AM/Toko lewat /api/contacts/update,
--      nomor disimpan permanen di tabel ini (tidak hilang keesokan hari saat upload
--      pesanan baru maupun tertimpa saat upload ulang CSV kontak).
--   2. Backend Rust juga otomatis membuat tabel ini saat dibutuhkan (idempoten).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.contact_phone_overrides (
  scope TEXT NOT NULL CHECK (scope IN ('ac', 'am', 'toko')),
  cabang_key TEXT NOT NULL DEFAULT '',
  target_key TEXT NOT NULL,
  phone TEXT NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, cabang_key, target_key)
);

CREATE INDEX IF NOT EXISTS idx_contact_phone_overrides_scope_target
  ON public.contact_phone_overrides (scope, target_key);

ALTER TABLE public.contact_phone_overrides ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.contact_phone_overrides TO service_role;
