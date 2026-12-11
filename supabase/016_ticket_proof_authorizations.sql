-- ============================================================================
-- 016_ticket_proof_authorizations.sql
-- Menyimpan metadata bukti gambar Google Drive & otorisasi persetujuan AC/AM
-- untuk pengajuan REQ BATAL / lainnya dari TemPad-SAPA -> MONITORING-SAPA-Evo.
-- Bersifat idempoten (aman dijalankan berulang kali).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ticket_proof_authorizations (
  id BIGSERIAL PRIMARY KEY,
  tanggal DATE NOT NULL,
  tipe TEXT NOT NULL,
  shipment TEXT NOT NULL,
  kode_toko TEXT,
  nama_toko TEXT,
  cabang TEXT,
  nama_ac TEXT,
  nama_am TEXT,
  pic TEXT,
  status_pesanan TEXT,
  kategori_alasan TEXT,
  has_image BOOLEAN NOT NULL DEFAULT FALSE,
  approved_without_image BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by TEXT,
  drive_file_id TEXT,
  drive_file_name TEXT,
  drive_web_view_link TEXT,
  drive_primary_path TEXT,
  drive_shortcut_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_size_bytes INTEGER,
  actor_role TEXT,
  actor_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ticket_proof_day_tipe_ship UNIQUE (tanggal, tipe, shipment)
);

CREATE INDEX IF NOT EXISTS idx_ticket_proof_tanggal
  ON public.ticket_proof_authorizations (tanggal DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_ticket_proof_drive_file_id
  ON public.ticket_proof_authorizations (drive_file_id)
  WHERE drive_file_id IS NOT NULL;
