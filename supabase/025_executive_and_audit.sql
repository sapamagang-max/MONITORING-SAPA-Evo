-- ============================================================================
-- Migrasi 025: Profil Petinggi (Executive), Tracking Aktivitas AC/AM TemPad,
-- dan Audit Kontak WhatsApp 2-Langkah Terverifikasi
-- ============================================================================

-- 1. Perluas CHECK constraint role pada public.users_pic agar mendukung 'executive'
DO $$
DECLARE
  con_name TEXT;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'users_pic'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.users_pic DROP CONSTRAINT IF EXISTS %I', con_name);
  END LOOP;
END $$;

ALTER TABLE public.users_pic
  ADD CONSTRAINT users_pic_role_check
  CHECK (role IN ('pic', 'super_admin', 'executive'));

-- 2. Tabel Pelacakan Kunjungan & Durasi Aktif AC/AM di TemPad-SAPA
--    1 baris per sesi tab (di-upsert tiap heartbeat 60 detik saat tab benar-benar visible)
CREATE TABLE IF NOT EXISTS public.tempad_ac_sessions (
  session_token  TEXT PRIMARY KEY,
  tanggal        DATE NOT NULL,
  actor_role     TEXT NOT NULL CHECK (actor_role IN ('AC', 'AM', 'TOKO')),
  actor_name     TEXT NOT NULL,
  cabang         TEXT,
  started_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  active_seconds INTEGER NOT NULL DEFAULT 0 CHECK (active_seconds >= 0),
  page_views     INTEGER NOT NULL DEFAULT 1 CHECK (page_views >= 0),
  device_type    TEXT
);

CREATE INDEX IF NOT EXISTS idx_tempad_ac_sessions_date_actor
  ON public.tempad_ac_sessions (tanggal DESC, actor_role, actor_name);

CREATE INDEX IF NOT EXISTS idx_tempad_ac_sessions_date_cabang
  ON public.tempad_ac_sessions (tanggal DESC, cabang);

-- 3. Tabel Audit Kontak WhatsApp 2-Langkah (OPENED -> CONFIRMED_SENT / CANCELLED)
CREATE TABLE IF NOT EXISTS public.wa_contact_logs (
  id             BIGSERIAL PRIMARY KEY,
  tanggal        DATE NOT NULL,
  pic_user_id    TEXT,
  pic_nama       TEXT NOT NULL,
  target_role    TEXT NOT NULL CHECK (target_role IN ('AC', 'AM', 'TOKO')),
  target_name    TEXT NOT NULL,
  cabang         TEXT,
  kode_toko      TEXT,
  phone          TEXT,
  shipments      TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  shipment_count INTEGER NOT NULL DEFAULT 0 CHECK (shipment_count >= 0),
  status         TEXT NOT NULL DEFAULT 'OPENED'
                 CHECK (status IN ('OPENED', 'CONFIRMED_SENT', 'CANCELLED')),
  source_menu    TEXT NOT NULL DEFAULT 'monitoring',
  opened_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at   TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_wa_contact_logs_date_status
  ON public.wa_contact_logs (tanggal DESC, status, target_name);

CREATE INDEX IF NOT EXISTS idx_wa_contact_logs_date_pic
  ON public.wa_contact_logs (tanggal DESC, pic_nama);

-- Grant akses service_role (konsisten dengan migrasi 002 & 024)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE public.tempad_ac_sessions TO service_role;
    GRANT ALL ON TABLE public.wa_contact_logs TO service_role;
    GRANT USAGE, SELECT ON SEQUENCE public.wa_contact_logs_id_seq TO service_role;
  END IF;
END $$;
