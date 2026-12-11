-- ============================================================================
-- 017_pengajuan_workflow_nodes.sql
-- Menyimpan konfigurasi Flow Node "Aksi Proses PIC" pada menu Panel Admin
-- -> Opsi Dropdown agar terhubung dinamis ke menu Pengajuan AC/AM & Monitoring.
-- Bersifat idempoten (aman dijalankan berulang kali; backend Rust juga
-- otomatis membuat & mengisi seed awal tabel ini saat startup).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pengajuan_workflow_nodes (
  id TEXT PRIMARY KEY,
  trigger_key TEXT NOT NULL,
  action_label TEXT NOT NULL,
  next_status TEXT NOT NULL,
  next_grouping TEXT,
  badge_tone TEXT NOT NULL DEFAULT 'emerald',
  marks_processed BOOLEAN NOT NULL DEFAULT TRUE,
  urutan INTEGER NOT NULL DEFAULT 0,
  pos_x INTEGER NOT NULL DEFAULT 0,
  pos_y INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workflow_nodes_trigger_order
  ON public.pengajuan_workflow_nodes (trigger_key, urutan ASC);
