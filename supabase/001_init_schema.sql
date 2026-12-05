-- ============================================================================
-- Sistem Monitoring SAPA (DS & REG)
-- Tahap 1: Skema Database, Index, Fungsi Rekap PIC, dan Smart Upsert
-- Jalankan script ini di Supabase SQL Editor (Project -> SQL Editor -> New Query)
-- ============================================================================

-- 1. Tabel Akun PIC, Anak Magang & Super Admin
CREATE TABLE IF NOT EXISTS public.users_pic (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama TEXT UNIQUE NOT NULL,
  pin_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'pic' CHECK (role IN ('pic', 'super_admin')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Tabel Master Cabang -> PIC Default (Pengganti Tab NEW PIC 2026)
CREATE TABLE IF NOT EXISTS public.master_cabang_pic (
  id SERIAL PRIMARY KEY,
  cabang TEXT UNIQUE NOT NULL,
  region TEXT,
  koordinator TEXT,
  pic_utama TEXT,
  pic_default TEXT
);

-- 3. Tabel Master Toko Nasional
CREATE TABLE IF NOT EXISTS public.master_toko (
  kode_toko TEXT PRIMARY KEY,
  nama_toko TEXT NOT NULL,
  no_toko TEXT,
  cabang TEXT REFERENCES public.master_cabang_pic(cabang) ON UPDATE CASCADE ON DELETE SET NULL,
  tipe_toko TEXT CHECK (tipe_toko IS NULL OR tipe_toko IN ('DS', 'REG')),
  nama_ac TEXT,
  no_ac TEXT,
  nama_am TEXT,
  no_am TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Tabel Opsi Dropdown Terstandarisasi
CREATE TABLE IF NOT EXISTS public.dropdown_options (
  id SERIAL PRIMARY KEY,
  kategori TEXT NOT NULL,
  label TEXT NOT NULL,
  urutan INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT uq_dropdown_kategori_label UNIQUE (kategori, label)
);

-- 5. Tabel Utama Tiket Monitoring (Gabungan DS & REG)
CREATE TABLE IF NOT EXISTS public.monitoring_tickets (
  id BIGSERIAL PRIMARY KEY,
  tanggal DATE NOT NULL,
  jam TEXT NOT NULL,
  tipe TEXT NOT NULL CHECK (tipe IN ('DS', 'REG')),

  -- Data mentah hasil upload Excel/CSV (sesuai export Pusat & DS/REG)
  shipment TEXT NOT NULL,
  kode_toko TEXT,
  nama_toko TEXT,
  cabang TEXT,
  region TEXT,
  nama_konsumen TEXT,
  payment TEXT,
  status_order_pusat TEXT,
  order_type TEXT,
  ship_date TEXT,
  ship_hour TEXT,
  sla TEXT,
  nama_ac TEXT,
  no_ac TEXT,
  nama_am TEXT,
  no_am TEXT,
  pod_ac TEXT,
  apv_am TEXT,
  pic TEXT,

  -- Data operasional yang diisi/diedit oleh PIC
  status TEXT NOT NULL DEFAULT 'Belum',
  kondisi_motor TEXT,
  jumlah_personil INTEGER,
  nama_pejabat TEXT,
  kendala TEXT,
  grouping TEXT,
  status_konfirmasi_toko TEXT,
  input_pusat_bantuan TEXT,
  kategori_pusat_bantuan TEXT,
  input_admin_tools TEXT,
  gli BOOLEAN NOT NULL DEFAULT false,

  -- Audit trail
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Anti-duplikat per (tanggal, jam, tipe, shipment)
  CONSTRAINT uq_monitoring_ticket UNIQUE (tanggal, jam, tipe, shipment)
);

-- Pastikan kolom tambahan tetap terbuat jika tabel sudah ada sebelumnya
ALTER TABLE public.monitoring_tickets
  ADD COLUMN IF NOT EXISTS payment TEXT,
  ADD COLUMN IF NOT EXISTS status_order_pusat TEXT,
  ADD COLUMN IF NOT EXISTS order_type TEXT,
  ADD COLUMN IF NOT EXISTS ship_date TEXT,
  ADD COLUMN IF NOT EXISTS ship_hour TEXT;

ALTER TABLE public.master_toko
  ADD COLUMN IF NOT EXISTS no_toko TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 6. Index Performa (Wajib untuk Dashboard < 1 Detik & Hemat Kuota)
CREATE INDEX IF NOT EXISTS idx_monitoring_filter
  ON public.monitoring_tickets (tanggal DESC, tipe, jam, pic, status);

CREATE INDEX IF NOT EXISTS idx_monitoring_shipment
  ON public.monitoring_tickets (shipment);

CREATE INDEX IF NOT EXISTS idx_monitoring_kode_toko
  ON public.monitoring_tickets (kode_toko);

CREATE INDEX IF NOT EXISTS idx_dropdown_kategori
  ON public.dropdown_options (kategori, is_active, urutan);

-- 7. RPC Function: Agregasi Kartu Rekap PIC di Database (Hemat Egress & Cepat)
CREATE OR REPLACE FUNCTION public.get_pic_recap(
  p_tanggal DATE,
  p_tipe TEXT DEFAULT NULL,
  p_jam TEXT DEFAULT NULL
)
RETURNS TABLE (
  pic TEXT,
  total_tiket BIGINT,
  pending_tiket BIGINT,
  selesai_tiket BIGINT
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    COALESCE(NULLIF(TRIM(t.pic), ''), 'Belum Dipetakan') AS pic,
    COUNT(*)::BIGINT AS total_tiket,
    COUNT(*) FILTER (
      WHERE LOWER(COALESCE(t.status, 'belum')) NOT IN ('selesai', 'done', 'closed')
    )::BIGINT AS pending_tiket,
    COUNT(*) FILTER (
      WHERE LOWER(COALESCE(t.status, 'belum')) IN ('selesai', 'done', 'closed')
    )::BIGINT AS selesai_tiket
  FROM public.monitoring_tickets t
  WHERE t.tanggal = p_tanggal
    AND (p_tipe IS NULL OR p_tipe = '' OR p_tipe = 'ALL' OR t.tipe = p_tipe)
    AND (p_jam IS NULL OR p_jam = '' OR p_jam = 'ALL' OR t.jam = p_jam)
  GROUP BY COALESCE(NULLIF(TRIM(t.pic), ''), 'Belum Dipetakan')
  ORDER BY pending_tiket DESC, total_tiket DESC, pic ASC;
$$;

-- 8. RPC Function: Smart Upsert Massal (Tidak Menimpa Isian PIC yang Sudah Ada)
CREATE OR REPLACE FUNCTION public.bulk_smart_upsert_tickets(p_rows JSONB)
RETURNS TABLE (
  inserted_count INTEGER,
  updated_count INTEGER
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_inserted INTEGER := 0;
  v_updated INTEGER := 0;
BEGIN
  WITH upserted AS (
    INSERT INTO public.monitoring_tickets (
      tanggal,
      jam,
      tipe,
      shipment,
      kode_toko,
      nama_toko,
      cabang,
      region,
      nama_konsumen,
      payment,
      status_order_pusat,
      order_type,
      ship_date,
      ship_hour,
      sla,
      nama_ac,
      no_ac,
      nama_am,
      no_am,
      pod_ac,
      apv_am,
      pic
    )
    SELECT
      (r->>'tanggal')::DATE,
      r->>'jam',
      r->>'tipe',
      r->>'shipment',
      NULLIF(r->>'kode_toko', ''),
      NULLIF(r->>'nama_toko', ''),
      NULLIF(r->>'cabang', ''),
      NULLIF(r->>'region', ''),
      NULLIF(r->>'nama_konsumen', ''),
      NULLIF(r->>'payment', ''),
      NULLIF(r->>'status_order_pusat', ''),
      NULLIF(r->>'order_type', ''),
      NULLIF(r->>'ship_date', ''),
      NULLIF(r->>'ship_hour', ''),
      NULLIF(r->>'sla', ''),
      NULLIF(r->>'nama_ac', ''),
      NULLIF(r->>'no_ac', ''),
      NULLIF(r->>'nama_am', ''),
      NULLIF(r->>'no_am', ''),
      NULLIF(r->>'pod_ac', ''),
      NULLIF(r->>'apv_am', ''),
      NULLIF(r->>'pic', '')
    FROM jsonb_array_elements(p_rows) AS r
    ON CONFLICT (tanggal, jam, tipe, shipment) DO UPDATE
    SET
      sla = COALESCE(EXCLUDED.sla, public.monitoring_tickets.sla),
      status_order_pusat = COALESCE(EXCLUDED.status_order_pusat, public.monitoring_tickets.status_order_pusat),
      pod_ac = COALESCE(EXCLUDED.pod_ac, public.monitoring_tickets.pod_ac),
      apv_am = COALESCE(EXCLUDED.apv_am, public.monitoring_tickets.apv_am),
      -- Lengkapi data toko/PIC hanya jika sebelumnya kosong
      kode_toko = COALESCE(NULLIF(public.monitoring_tickets.kode_toko, ''), EXCLUDED.kode_toko),
      nama_toko = COALESCE(NULLIF(public.monitoring_tickets.nama_toko, ''), EXCLUDED.nama_toko),
      cabang = COALESCE(NULLIF(public.monitoring_tickets.cabang, ''), EXCLUDED.cabang),
      region = COALESCE(NULLIF(public.monitoring_tickets.region, ''), EXCLUDED.region),
      nama_konsumen = COALESCE(NULLIF(public.monitoring_tickets.nama_konsumen, ''), EXCLUDED.nama_konsumen),
      payment = COALESCE(NULLIF(public.monitoring_tickets.payment, ''), EXCLUDED.payment),
      order_type = COALESCE(NULLIF(public.monitoring_tickets.order_type, ''), EXCLUDED.order_type),
      ship_date = COALESCE(NULLIF(public.monitoring_tickets.ship_date, ''), EXCLUDED.ship_date),
      ship_hour = COALESCE(NULLIF(public.monitoring_tickets.ship_hour, ''), EXCLUDED.ship_hour),
      nama_ac = COALESCE(NULLIF(public.monitoring_tickets.nama_ac, ''), EXCLUDED.nama_ac),
      no_ac = COALESCE(NULLIF(public.monitoring_tickets.no_ac, ''), EXCLUDED.no_ac),
      nama_am = COALESCE(NULLIF(public.monitoring_tickets.nama_am, ''), EXCLUDED.nama_am),
      no_am = COALESCE(NULLIF(public.monitoring_tickets.no_am, ''), EXCLUDED.no_am),
      pic = COALESCE(NULLIF(public.monitoring_tickets.pic, ''), EXCLUDED.pic)
      -- PENTING: status, kondisi_motor, jumlah_personil, nama_pejabat, kendala,
      -- grouping, status_konfirmasi_toko, input_pusat_bantuan, kategori_pusat_bantuan,
      -- input_admin_tools, gli, updated_by, updated_at TIDAK TERSENTUH!
    RETURNING (xmax = 0) AS is_insert
  )
  SELECT
    COUNT(*) FILTER (WHERE is_insert)::INTEGER,
    COUNT(*) FILTER (WHERE NOT is_insert)::INTEGER
  INTO v_inserted, v_updated
  FROM upserted;

  RETURN QUERY SELECT v_inserted, v_updated;
END;
$$;

-- 9. Seed Opsi Dropdown Awal (Aman dijalankan berulang kali)
INSERT INTO public.dropdown_options (kategori, label, urutan) VALUES
  ('status', 'Belum', 1),
  ('status', 'Proses', 2),
  ('status', 'Menunggu Konfirmasi Toko', 3),
  ('status', 'Eskalasi Pusat Bantuan', 4),
  ('status', 'Selesai', 5),

  ('kondisi_motor', 'Motor Ready', 1),
  ('kondisi_motor', 'Motor Rusak / Bengkel', 2),
  ('kondisi_motor', 'Tidak Ada Motor', 3),
  ('kondisi_motor', 'Driver Tidak Masuk', 4),

  ('grouping', 'Kendala Driver / Armada', 1),
  ('grouping', 'Kendala Toko / Personil', 2),
  ('grouping', 'Kendala Konsumen', 3),
  ('grouping', 'Kendala Aplikasi / Sistem', 4),
  ('grouping', 'Sudah Terkirim (Belum Update)', 5),

  ('status_konfirmasi', 'Belum Dikonfirmasi', 1),
  ('status_konfirmasi', 'Sudah Chat / Telepon Toko', 2),
  ('status_konfirmasi', 'Toko Tidak Merespon', 3),
  ('status_konfirmasi', 'Sudah Follow Up AC/AM', 4),

  ('input_pusat_bantuan', 'Belum Input', 1),
  ('input_pusat_bantuan', 'Sudah Input', 2),
  ('input_pusat_bantuan', 'Tidak Perlu Input', 3),

  ('kategori_pusat_bantuan', 'Pembatalan Pesanan', 1),
  ('kategori_pusat_bantuan', 'Kendala Pengiriman / SLA', 2),
  ('kategori_pusat_bantuan', 'Stok Kosong', 3),
  ('kategori_pusat_bantuan', 'Ubah Alamat / Titik Koordinat', 4),

  ('input_admin_tools', 'Belum Input', 1),
  ('input_admin_tools', 'Sudah Input', 2),
  ('input_admin_tools', 'Tidak Perlu Input', 3)
ON CONFLICT (kategori, label) DO NOTHING;

-- 10. Keamanan RLS (Aktifkan RLS agar akses publik/anon langsung ke database diblokir;
--     semua akses data wajib melalui Next.js Server menggunakan Service Role Key + Cookie PIN)
ALTER TABLE public.users_pic ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_cabang_pic ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_toko ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dropdown_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monitoring_tickets ENABLE ROW LEVEL SECURITY;

-- 11. Izin Akses Eksplisit untuk service_role (Dipakai oleh Server Next.js)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- 12. RPC Function: Deteksi Cabang Unik di Data Pesanan (Untuk Panel Admin)
CREATE OR REPLACE FUNCTION public.get_ticket_branches()
RETURNS TABLE (
  cabang TEXT,
  region TEXT,
  total_tiket BIGINT,
  unmapped_tiket BIGINT
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    TRIM(t.cabang) AS cabang,
    MAX(NULLIF(TRIM(t.region), '')) AS region,
    COUNT(*)::BIGINT AS total_tiket,
    COUNT(*) FILTER (WHERE t.pic IS NULL OR TRIM(t.pic) = '')::BIGINT AS unmapped_tiket
  FROM public.monitoring_tickets t
  WHERE t.cabang IS NOT NULL AND TRIM(t.cabang) <> ''
  GROUP BY TRIM(t.cabang)
  ORDER BY unmapped_tiket DESC, cabang ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_ticket_branches() TO service_role;

-- ============================================================================
-- RPC Rekap Monitoring Per AC dan Per Toko (Server-Side Pagination)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_monitoring_ac_recap(
  p_tanggal DATE,
  p_tipe TEXT DEFAULT NULL,
  p_jam TEXT DEFAULT NULL,
  p_sla TEXT DEFAULT NULL,
  p_status TEXT DEFAULT NULL,
  p_pic TEXT DEFAULT NULL,
  p_q TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 25,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  nama_ac TEXT,
  no_ac TEXT,
  cabang TEXT,
  pic TEXT,
  total_toko BIGINT,
  total_shipment BIGINT,
  pending_shipment BIGINT,
  selesai_shipment BIGINT,
  ds_shipment BIGINT,
  reg_shipment BIGINT,
  max_sla TEXT,
  total_groups BIGINT
)
LANGUAGE sql
STABLE
AS $$
  WITH filtered AS (
    SELECT t.*
    FROM public.monitoring_tickets t
    WHERE t.tanggal = p_tanggal
      AND (p_tipe IS NULL OR p_tipe = '' OR p_tipe = 'ALL' OR t.tipe = p_tipe)
      AND (p_jam IS NULL OR p_jam = '' OR p_jam = 'ALL' OR t.jam = p_jam)
      AND (p_sla IS NULL OR p_sla = '' OR p_sla = 'ALL' OR t.sla = p_sla)
      AND (p_status IS NULL OR p_status = '' OR p_status = 'ALL' OR t.status = p_status)
      AND (
        p_pic IS NULL OR p_pic = '' OR p_pic = 'ALL'
        OR (p_pic = 'Belum Dipetakan' AND (t.pic IS NULL OR TRIM(t.pic) = ''))
        OR t.pic = p_pic
      )
      AND (
        p_q IS NULL OR TRIM(p_q) = ''
        OR t.nama_ac ILIKE '%' || TRIM(p_q) || '%'
        OR t.cabang ILIKE '%' || TRIM(p_q) || '%'
        OR t.kode_toko ILIKE '%' || TRIM(p_q) || '%'
        OR t.nama_toko ILIKE '%' || TRIM(p_q) || '%'
        OR t.shipment ILIKE '%' || TRIM(p_q) || '%'
      )
  ),
  grouped AS (
    SELECT
      COALESCE(NULLIF(TRIM(f.nama_ac), ''), 'Tanpa Nama AC') AS nama_ac,
      MAX(NULLIF(TRIM(f.no_ac), '')) AS no_ac,
      COALESCE(NULLIF(TRIM(f.cabang), ''), '-') AS cabang,
      COALESCE(MAX(NULLIF(TRIM(f.pic), '')), 'Belum Dipetakan') AS pic,
      COUNT(DISTINCT NULLIF(TRIM(f.kode_toko), ''))::BIGINT AS total_toko,
      COUNT(*)::BIGINT AS total_shipment,
      COUNT(*) FILTER (
        WHERE LOWER(COALESCE(f.status, 'belum')) NOT IN ('selesai', 'done', 'closed')
      )::BIGINT AS pending_shipment,
      COUNT(*) FILTER (
        WHERE LOWER(COALESCE(f.status, 'belum')) IN ('selesai', 'done', 'closed')
      )::BIGINT AS selesai_shipment,
      COUNT(*) FILTER (WHERE f.tipe = 'DS')::BIGINT AS ds_shipment,
      COUNT(*) FILTER (WHERE f.tipe = 'REG')::BIGINT AS reg_shipment,
      MAX(NULLIF(TRIM(f.sla), '')) AS max_sla
    FROM filtered f
    GROUP BY
      COALESCE(NULLIF(TRIM(f.nama_ac), ''), 'Tanpa Nama AC'),
      COALESCE(NULLIF(TRIM(f.cabang), ''), '-')
  )
  SELECT
    g.*,
    COUNT(*) OVER()::BIGINT AS total_groups
  FROM grouped g
  ORDER BY g.pending_shipment DESC, g.total_shipment DESC, g.nama_ac ASC
  LIMIT GREATEST(1, LEAST(p_limit, 100))
  OFFSET GREATEST(0, p_offset);
$$;

CREATE OR REPLACE FUNCTION public.get_monitoring_store_recap(
  p_tanggal DATE,
  p_tipe TEXT DEFAULT NULL,
  p_jam TEXT DEFAULT NULL,
  p_sla TEXT DEFAULT NULL,
  p_status TEXT DEFAULT NULL,
  p_pic TEXT DEFAULT NULL,
  p_q TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 25,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  kode_toko TEXT,
  nama_toko TEXT,
  cabang TEXT,
  nama_ac TEXT,
  no_ac TEXT,
  nama_am TEXT,
  no_am TEXT,
  pic TEXT,
  total_shipment BIGINT,
  pending_shipment BIGINT,
  selesai_shipment BIGINT,
  ds_shipment BIGINT,
  reg_shipment BIGINT,
  max_sla TEXT,
  total_groups BIGINT
)
LANGUAGE sql
STABLE
AS $$
  WITH filtered AS (
    SELECT t.*
    FROM public.monitoring_tickets t
    WHERE t.tanggal = p_tanggal
      AND (p_tipe IS NULL OR p_tipe = '' OR p_tipe = 'ALL' OR t.tipe = p_tipe)
      AND (p_jam IS NULL OR p_jam = '' OR p_jam = 'ALL' OR t.jam = p_jam)
      AND (p_sla IS NULL OR p_sla = '' OR p_sla = 'ALL' OR t.sla = p_sla)
      AND (p_status IS NULL OR p_status = '' OR p_status = 'ALL' OR t.status = p_status)
      AND (
        p_pic IS NULL OR p_pic = '' OR p_pic = 'ALL'
        OR (p_pic = 'Belum Dipetakan' AND (t.pic IS NULL OR TRIM(t.pic) = ''))
        OR t.pic = p_pic
      )
      AND (
        p_q IS NULL OR TRIM(p_q) = ''
        OR t.kode_toko ILIKE '%' || TRIM(p_q) || '%'
        OR t.nama_toko ILIKE '%' || TRIM(p_q) || '%'
        OR t.nama_ac ILIKE '%' || TRIM(p_q) || '%'
        OR t.cabang ILIKE '%' || TRIM(p_q) || '%'
        OR t.shipment ILIKE '%' || TRIM(p_q) || '%'
      )
  ),
  grouped AS (
    SELECT
      COALESCE(NULLIF(TRIM(f.kode_toko), ''), '-') AS kode_toko,
      COALESCE(MAX(NULLIF(TRIM(f.nama_toko), '')), '-') AS nama_toko,
      COALESCE(NULLIF(TRIM(f.cabang), ''), '-') AS cabang,
      COALESCE(MAX(NULLIF(TRIM(f.nama_ac), '')), '-') AS nama_ac,
      MAX(NULLIF(TRIM(f.no_ac), '')) AS no_ac,
      COALESCE(MAX(NULLIF(TRIM(f.nama_am), '')), '-') AS nama_am,
      MAX(NULLIF(TRIM(f.no_am), '')) AS no_am,
      COALESCE(MAX(NULLIF(TRIM(f.pic), '')), 'Belum Dipetakan') AS pic,
      COUNT(*)::BIGINT AS total_shipment,
      COUNT(*) FILTER (
        WHERE LOWER(COALESCE(f.status, 'belum')) NOT IN ('selesai', 'done', 'closed')
      )::BIGINT AS pending_shipment,
      COUNT(*) FILTER (
        WHERE LOWER(COALESCE(f.status, 'belum')) IN ('selesai', 'done', 'closed')
      )::BIGINT AS selesai_shipment,
      COUNT(*) FILTER (WHERE f.tipe = 'DS')::BIGINT AS ds_shipment,
      COUNT(*) FILTER (WHERE f.tipe = 'REG')::BIGINT AS reg_shipment,
      MAX(NULLIF(TRIM(f.sla), '')) AS max_sla
    FROM filtered f
    GROUP BY
      COALESCE(NULLIF(TRIM(f.kode_toko), ''), '-'),
      COALESCE(NULLIF(TRIM(f.cabang), ''), '-')
  )
  SELECT
    g.*,
    COUNT(*) OVER()::BIGINT AS total_groups
  FROM grouped g
  ORDER BY g.pending_shipment DESC, g.total_shipment DESC, g.kode_toko ASC
  LIMIT GREATEST(1, LEAST(p_limit, 100))
  OFFSET GREATEST(0, p_offset);
$$;

GRANT EXECUTE ON FUNCTION public.get_monitoring_ac_recap(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_monitoring_store_recap(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER) TO service_role;
