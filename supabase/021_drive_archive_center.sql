-- ============================================================================
-- 021_drive_archive_center.sql
-- Indeks Katalog Arsip Google Drive (`Pusat_Data_Monitoring`) & Pengaturan
-- Auto-Backup / Auto-Purge Hari Tertua (> 14 Hari Terverifikasi).
-- Bersifat idempoten (aman dijalankan berulang kali; backend Rust juga
-- otomatis menyiapkan tabel ini saat startup).
-- ============================================================================

-- 1. Katalog Arsip Google Drive (1 baris per paket periode & region)
CREATE TABLE IF NOT EXISTS public.drive_archive_index (
  id BIGSERIAL PRIMARY KEY,
  archive_scope TEXT NOT NULL CHECK (
    archive_scope IN (
      'DAILY',
      'REGION_DAILY',
      'REGION_MONTHLY',
      'REGION_YEARLY',
      'NATIONAL_MONTHLY',
      'NATIONAL_YEARLY'
    )
  ),
  period_key TEXT NOT NULL,           -- Contoh: '2026-12-14', '2026-12', '2026'
  region TEXT NOT NULL DEFAULT 'ALL', -- 'ALL' atau 'REG 1'..'REG 5' / 'TANPA_REGION'
  tanggal DATE,                       -- Diisi untuk scope DAILY / REGION_DAILY
  row_count INTEGER NOT NULL DEFAULT 0,
  unique_shipments INTEGER NOT NULL DEFAULT 0,
  upload_log_count INTEGER NOT NULL DEFAULT 0,
  tempad_log_count INTEGER NOT NULL DEFAULT 0,
  drive_folder_id TEXT,
  excel_file_id TEXT,
  excel_file_name TEXT,
  excel_web_link TEXT,
  excel_size_bytes BIGINT NOT NULL DEFAULT 0,
  audit_excel_file_id TEXT,
  audit_excel_web_link TEXT,
  machine_jsonl_file_id TEXT,
  machine_summary_file_id TEXT,
  machine_size_bytes BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    status IN ('PENDING', 'UPLOADED', 'VERIFIED', 'FAILED')
  ),
  verified_at TIMESTAMPTZ,
  purged_from_db_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (archive_scope, period_key, region)
);

CREATE INDEX IF NOT EXISTS idx_drive_archive_scope_date
  ON public.drive_archive_index (archive_scope, tanggal DESC, period_key DESC);

CREATE INDEX IF NOT EXISTS idx_drive_archive_purge_candidates
  ON public.drive_archive_index (archive_scope, status, purged_from_db_at, tanggal ASC)
  WHERE archive_scope = 'DAILY';

CREATE INDEX IF NOT EXISTS idx_drive_archive_period_region
  ON public.drive_archive_index (period_key, region);

-- 2. Pengaturan Global Auto-Backup & Saklar ON/OFF Auto-Purge Hari Tertua
CREATE TABLE IF NOT EXISTS public.drive_archive_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  root_folder_name TEXT NOT NULL DEFAULT 'Pusat_Data_Monitoring',
  auto_backup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  auto_purge_oldest_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  retention_days INTEGER NOT NULL DEFAULT 14 CHECK (retention_days >= 14),
  max_purge_days_per_run INTEGER NOT NULL DEFAULT 2 CHECK (
    max_purge_days_per_run >= 1 AND max_purge_days_per_run <= 7
  ),
  backup_hour_wib INTEGER NOT NULL DEFAULT 0 CHECK (
    backup_hour_wib >= 0 AND backup_hour_wib <= 23
  ),
  last_backup_run_at TIMESTAMPTZ,
  last_purge_run_at TIMESTAMPTZ,
  last_run_status TEXT,
  last_run_summary TEXT,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed pengaturan awal:
-- - Auto-Backup ke Drive: ON (TRUE)
-- - Auto-Hapus Hari Tertua (> 14 Hari): OFF (FALSE) sampai Admin menyalakan
INSERT INTO public.drive_archive_settings (
  id,
  root_folder_name,
  auto_backup_enabled,
  auto_purge_oldest_enabled,
  retention_days,
  max_purge_days_per_run,
  backup_hour_wib
)
VALUES (
  1,
  'Pusat_Data_Monitoring',
  TRUE,
  FALSE,
  14,
  2,
  0
)
ON CONFLICT (id) DO NOTHING;

-- Izin akses service_role (konsisten dengan skema Supabase proyek)
GRANT ALL ON TABLE public.drive_archive_index TO service_role;
GRANT ALL ON TABLE public.drive_archive_settings TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.drive_archive_index_id_seq TO service_role;
