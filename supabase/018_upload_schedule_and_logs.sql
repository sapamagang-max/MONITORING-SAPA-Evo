-- ============================================================================
-- 018_upload_schedule_and_logs.sql
-- Jadwal Piket Upload Data Harian (Shift Pagi 07:00-16:00 & Siang 17:00-21:00),
-- Roster Peserta Fleksibel (Tambah / Hapus Tengah Bulan), dan Log Audit Upload.
-- Bersifat idempoten (aman dijalankan berulang kali; backend Rust juga
-- otomatis membuat & menyiapkan tabel ini saat startup).
-- ============================================================================

-- 1. Roster PIC / Anak Magang yang ikut piket upload data monitoring
CREATE TABLE IF NOT EXISTS public.upload_schedule_members (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES public.users_pic(id) ON DELETE SET NULL,
  nama TEXT UNIQUE NOT NULL,
  kategori TEXT NOT NULL DEFAULT 'PIC' CHECK (kategori IN ('PIC', 'MAGANG')),
  active_from DATE NOT NULL DEFAULT CURRENT_DATE,
  inactive_from DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  urutan INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Jadwal Piket Harian (1 slot PAGI 07:00-16:00 & 1 slot SIANG 17:00-21:00 per tanggal)
CREATE TABLE IF NOT EXISTS public.upload_shift_schedules (
  tanggal DATE NOT NULL,
  shift_code TEXT NOT NULL CHECK (shift_code IN ('PAGI', 'SIANG')),
  pic_nama TEXT NOT NULL,
  pic_kategori TEXT NOT NULL DEFAULT 'PIC' CHECK (pic_kategori IN ('PIC', 'MAGANG')),
  catatan TEXT,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tanggal, shift_code)
);

CREATE INDEX IF NOT EXISTS idx_upload_shift_schedules_date
  ON public.upload_shift_schedules (tanggal ASC, shift_code ASC);

-- 3. Log Aktivitas Real Upload Data (mencatat siapa upload, jam tarik, jumlah baris)
CREATE TABLE IF NOT EXISTS public.upload_activity_logs (
  id BIGSERIAL PRIMARY KEY,
  session_key TEXT UNIQUE,
  tanggal DATE NOT NULL,
  jam TEXT NOT NULL,
  shift_code TEXT NOT NULL CHECK (shift_code IN ('PAGI', 'SIANG')),
  uploaded_by TEXT NOT NULL,
  uploaded_by_user_id TEXT,
  total_rows INTEGER NOT NULL DEFAULT 0,
  inserted_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  unchanged_count INTEGER NOT NULL DEFAULT 0,
  ds_count INTEGER NOT NULL DEFAULT 0,
  reg_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_upload_activity_logs_date_shift
  ON public.upload_activity_logs (tanggal DESC, shift_code, uploaded_by);
