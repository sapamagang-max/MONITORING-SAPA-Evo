-- ============================================================================
-- Migrasi 011:
-- 1. Menyembunyikan status order pusat "Sampai Tujuan" secara default pada monitoring
-- 2. Mengurutkan Per Shipment rapi & terkumpul:
--    Jam Muncul terbaru di atas (last_jam DESC) -> Nama AC (A-Z) -> Kode Toko (A-Z) -> Shipment (A-Z)
-- Jalankan di Supabase SQL Editor (Project -> SQL Editor -> New Query)
-- ============================================================================

-- 1. Update Rekap PIC (mendukung sembunyikan Sampai Tujuan)
DROP FUNCTION IF EXISTS public.get_pic_recap(DATE, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.get_pic_recap(DATE, TEXT, TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION public.get_pic_recap(
  p_tanggal DATE,
  p_tipe TEXT DEFAULT NULL,
  p_jam TEXT DEFAULT NULL,
  p_hide_sampai_tujuan BOOLEAN DEFAULT true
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
  WITH base AS (
    SELECT DISTINCT ON (t.tipe, t.shipment)
      t.pic,
      t.status,
      t.status_order_pusat
    FROM public.monitoring_tickets t
    WHERE t.tanggal = p_tanggal
      AND (p_tipe IS NULL OR p_tipe = '' OR p_tipe = 'ALL' OR t.tipe = p_tipe)
      AND (p_jam IS NULL OR p_jam = '' OR p_jam = 'ALL' OR t.jam = p_jam)
    ORDER BY
      t.tipe,
      t.shipment,
      REPLACE(t.jam, '.', ':') DESC,
      t.id DESC
  ),
  filtered_base AS (
    SELECT *
    FROM base b
    WHERE NOT p_hide_sampai_tujuan
      OR LOWER(TRIM(COALESCE(b.status_order_pusat, ''))) <> 'sampai tujuan'
  )
  SELECT
    COALESCE(NULLIF(TRIM(f.pic), ''), 'Belum Dipetakan') AS pic,
    COUNT(*)::BIGINT AS total_tiket,
    COUNT(*) FILTER (
      WHERE LOWER(COALESCE(f.status, 'belum')) NOT IN ('selesai', 'done', 'closed')
    )::BIGINT AS pending_tiket,
    COUNT(*) FILTER (
      WHERE LOWER(COALESCE(f.status, 'belum')) IN ('selesai', 'done', 'closed')
    )::BIGINT AS selesai_tiket
  FROM filtered_base f
  GROUP BY COALESCE(NULLIF(TRIM(f.pic), ''), 'Belum Dipetakan')
  ORDER BY pending_tiket DESC, total_tiket DESC, pic ASC;
$$;

-- 2. Rekap Per AC (mendukung p_hide_sampai_tujuan)
DROP FUNCTION IF EXISTS public.get_monitoring_ac_recap(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.get_monitoring_ac_recap(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN);

CREATE OR REPLACE FUNCTION public.get_monitoring_ac_recap(
  p_tanggal DATE,
  p_tipe TEXT DEFAULT NULL,
  p_jam TEXT DEFAULT NULL,
  p_sla TEXT DEFAULT NULL,
  p_status TEXT DEFAULT NULL,
  p_pic TEXT DEFAULT NULL,
  p_q TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 25,
  p_offset INTEGER DEFAULT 0,
  p_hide_sampai_tujuan BOOLEAN DEFAULT true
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
  first_jam TEXT,
  last_jam TEXT,
  total_groups BIGINT
)
LANGUAGE sql
STABLE
AS $$
  WITH shipment_span AS (
    SELECT
      t.tipe,
      t.shipment,
      MIN(t.jam) AS first_jam,
      MAX(t.jam) AS last_jam
    FROM public.monitoring_tickets t
    WHERE t.tanggal = p_tanggal
    GROUP BY t.tipe, t.shipment
  ),
  latest_per_shipment AS (
    SELECT DISTINCT ON (t.tipe, t.shipment)
      t.*,
      s.first_jam,
      s.last_jam
    FROM public.monitoring_tickets t
    JOIN shipment_span s
      ON s.tipe = t.tipe AND s.shipment = t.shipment
    WHERE t.tanggal = p_tanggal
      AND (p_tipe IS NULL OR p_tipe = '' OR p_tipe = 'ALL' OR t.tipe = p_tipe)
      AND (p_jam IS NULL OR p_jam = '' OR p_jam = 'ALL' OR t.jam = p_jam)
    ORDER BY
      t.tipe,
      t.shipment,
      REPLACE(t.jam, '.', ':') DESC,
      t.id DESC
  ),
  latest_filtered AS (
    SELECT *
    FROM latest_per_shipment f
    WHERE (
        NOT p_hide_sampai_tujuan
        OR LOWER(TRIM(COALESCE(f.status_order_pusat, ''))) <> 'sampai tujuan'
      )
      AND (p_sla IS NULL OR p_sla = '' OR p_sla = 'ALL' OR f.sla = p_sla)
      AND (p_status IS NULL OR p_status = '' OR p_status = 'ALL' OR f.status = p_status)
      AND (
        p_pic IS NULL OR p_pic = '' OR p_pic = 'ALL'
        OR (p_pic = 'Belum Dipetakan' AND (f.pic IS NULL OR TRIM(f.pic) = ''))
        OR f.pic = p_pic
      )
      AND (
        p_q IS NULL OR TRIM(p_q) = ''
        OR f.nama_ac ILIKE '%' || TRIM(p_q) || '%'
        OR f.cabang ILIKE '%' || TRIM(p_q) || '%'
        OR f.kode_toko ILIKE '%' || TRIM(p_q) || '%'
        OR f.nama_toko ILIKE '%' || TRIM(p_q) || '%'
        OR f.shipment ILIKE '%' || TRIM(p_q) || '%'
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
      MAX(NULLIF(TRIM(f.sla), '')) AS max_sla,
      MIN(f.first_jam) AS first_jam,
      MAX(f.last_jam) AS last_jam
    FROM latest_filtered f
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

-- 3. Rekap Per Toko (mendukung p_hide_sampai_tujuan)
DROP FUNCTION IF EXISTS public.get_monitoring_store_recap(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.get_monitoring_store_recap(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN);

CREATE OR REPLACE FUNCTION public.get_monitoring_store_recap(
  p_tanggal DATE,
  p_tipe TEXT DEFAULT NULL,
  p_jam TEXT DEFAULT NULL,
  p_sla TEXT DEFAULT NULL,
  p_status TEXT DEFAULT NULL,
  p_pic TEXT DEFAULT NULL,
  p_q TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 25,
  p_offset INTEGER DEFAULT 0,
  p_hide_sampai_tujuan BOOLEAN DEFAULT true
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
  first_jam TEXT,
  last_jam TEXT,
  total_groups BIGINT
)
LANGUAGE sql
STABLE
AS $$
  WITH shipment_span AS (
    SELECT
      t.tipe,
      t.shipment,
      MIN(t.jam) AS first_jam,
      MAX(t.jam) AS last_jam
    FROM public.monitoring_tickets t
    WHERE t.tanggal = p_tanggal
    GROUP BY t.tipe, t.shipment
  ),
  latest_per_shipment AS (
    SELECT DISTINCT ON (t.tipe, t.shipment)
      t.*,
      s.first_jam,
      s.last_jam
    FROM public.monitoring_tickets t
    JOIN shipment_span s
      ON s.tipe = t.tipe AND s.shipment = t.shipment
    WHERE t.tanggal = p_tanggal
      AND (p_tipe IS NULL OR p_tipe = '' OR p_tipe = 'ALL' OR t.tipe = p_tipe)
      AND (p_jam IS NULL OR p_jam = '' OR p_jam = 'ALL' OR t.jam = p_jam)
    ORDER BY
      t.tipe,
      t.shipment,
      REPLACE(t.jam, '.', ':') DESC,
      t.id DESC
  ),
  latest_filtered AS (
    SELECT *
    FROM latest_per_shipment f
    WHERE (
        NOT p_hide_sampai_tujuan
        OR LOWER(TRIM(COALESCE(f.status_order_pusat, ''))) <> 'sampai tujuan'
      )
      AND (p_sla IS NULL OR p_sla = '' OR p_sla = 'ALL' OR f.sla = p_sla)
      AND (p_status IS NULL OR p_status = '' OR p_status = 'ALL' OR f.status = p_status)
      AND (
        p_pic IS NULL OR p_pic = '' OR p_pic = 'ALL'
        OR (p_pic = 'Belum Dipetakan' AND (f.pic IS NULL OR TRIM(f.pic) = ''))
        OR f.pic = p_pic
      )
      AND (
        p_q IS NULL OR TRIM(p_q) = ''
        OR f.kode_toko ILIKE '%' || TRIM(p_q) || '%'
        OR f.nama_toko ILIKE '%' || TRIM(p_q) || '%'
        OR f.nama_ac ILIKE '%' || TRIM(p_q) || '%'
        OR f.cabang ILIKE '%' || TRIM(p_q) || '%'
        OR f.shipment ILIKE '%' || TRIM(p_q) || '%'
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
      MAX(NULLIF(TRIM(f.sla), '')) AS max_sla,
      MIN(f.first_jam) AS first_jam,
      MAX(f.last_jam) AS last_jam
    FROM latest_filtered f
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

-- 4. Per Shipment (Urut: Jam Muncul Terbaru di Atas -> Nama AC A-Z -> Kode Toko A-Z -> Shipment A-Z)
DROP FUNCTION IF EXISTS public.get_monitoring_tickets_page(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.get_monitoring_tickets_page(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN);

CREATE OR REPLACE FUNCTION public.get_monitoring_tickets_page(
  p_tanggal DATE,
  p_tipe TEXT DEFAULT NULL,
  p_jam TEXT DEFAULT NULL,
  p_sla TEXT DEFAULT NULL,
  p_status TEXT DEFAULT NULL,
  p_pic TEXT DEFAULT NULL,
  p_q TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 25,
  p_offset INTEGER DEFAULT 0,
  p_hide_sampai_tujuan BOOLEAN DEFAULT true
)
RETURNS TABLE (
  id BIGINT,
  tanggal DATE,
  jam TEXT,
  tipe TEXT,
  shipment TEXT,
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
  status TEXT,
  kondisi_motor TEXT,
  jumlah_personil INTEGER,
  nama_pejabat TEXT,
  kendala TEXT,
  grouping TEXT,
  status_konfirmasi_toko TEXT,
  input_pusat_bantuan TEXT,
  kategori_pusat_bantuan TEXT,
  input_admin_tools TEXT,
  gli BOOLEAN,
  updated_by TEXT,
  updated_at TIMESTAMPTZ,
  first_jam TEXT,
  last_jam TEXT,
  jam_count INTEGER,
  jam_history TEXT[],
  latest_pull_jam TEXT,
  total_count BIGINT
)
LANGUAGE sql
STABLE
AS $$
  WITH latest_pull AS (
    SELECT MAX(t.jam) AS latest_jam
    FROM public.monitoring_tickets t
    WHERE t.tanggal = p_tanggal
  ),
  shipment_span AS (
    SELECT
      t.tipe,
      t.shipment,
      MIN(t.jam) AS first_jam,
      MAX(t.jam) AS last_jam,
      COUNT(DISTINCT t.jam)::INTEGER AS jam_count,
      ARRAY_AGG(DISTINCT t.jam ORDER BY t.jam) AS jam_history
    FROM public.monitoring_tickets t
    WHERE t.tanggal = p_tanggal
    GROUP BY t.tipe, t.shipment
  ),
  latest_per_shipment AS (
    SELECT DISTINCT ON (t.tipe, t.shipment)
      t.id,
      t.tanggal,
      t.jam,
      t.tipe,
      t.shipment,
      t.kode_toko,
      t.nama_toko,
      t.cabang,
      t.region,
      t.nama_konsumen,
      t.payment,
      t.status_order_pusat,
      t.order_type,
      t.ship_date,
      t.ship_hour,
      t.sla,
      t.nama_ac,
      t.no_ac,
      t.nama_am,
      t.no_am,
      t.pod_ac,
      t.apv_am,
      t.pic,
      t.status,
      t.kondisi_motor,
      t.jumlah_personil,
      t.nama_pejabat,
      t.kendala,
      t.grouping,
      t.status_konfirmasi_toko,
      t.input_pusat_bantuan,
      t.kategori_pusat_bantuan,
      t.input_admin_tools,
      t.gli,
      t.updated_by,
      t.updated_at,
      s.first_jam,
      s.last_jam,
      s.jam_count,
      s.jam_history,
      lp.latest_jam AS latest_pull_jam
    FROM public.monitoring_tickets t
    JOIN shipment_span s
      ON s.tipe = t.tipe AND s.shipment = t.shipment
    CROSS JOIN latest_pull lp
    WHERE t.tanggal = p_tanggal
      AND (p_tipe IS NULL OR p_tipe = '' OR p_tipe = 'ALL' OR t.tipe = p_tipe)
      AND (p_jam IS NULL OR p_jam = '' OR p_jam = 'ALL' OR t.jam = p_jam)
    ORDER BY
      t.tipe,
      t.shipment,
      REPLACE(t.jam, '.', ':') DESC,
      t.id DESC
  ),
  dedup_rows AS (
    SELECT *
    FROM latest_per_shipment d
    WHERE (
        NOT p_hide_sampai_tujuan
        OR LOWER(TRIM(COALESCE(d.status_order_pusat, ''))) <> 'sampai tujuan'
      )
      AND (p_sla IS NULL OR p_sla = '' OR p_sla = 'ALL' OR d.sla = p_sla)
      AND (p_status IS NULL OR p_status = '' OR p_status = 'ALL' OR d.status = p_status)
      AND (
        p_pic IS NULL OR p_pic = '' OR p_pic = 'ALL'
        OR (p_pic = 'Belum Dipetakan' AND (d.pic IS NULL OR TRIM(d.pic) = ''))
        OR d.pic = p_pic
      )
      AND (
        p_q IS NULL OR TRIM(p_q) = ''
        OR d.shipment ILIKE '%' || TRIM(p_q) || '%'
        OR d.kode_toko ILIKE '%' || TRIM(p_q) || '%'
        OR d.nama_toko ILIKE '%' || TRIM(p_q) || '%'
        OR d.nama_ac ILIKE '%' || TRIM(p_q) || '%'
      )
  )
  SELECT
    d.*,
    COUNT(*) OVER()::BIGINT AS total_count
  FROM dedup_rows d
  ORDER BY
    REPLACE(COALESCE(d.last_jam, d.jam), '.', ':') DESC,
    REPLACE(COALESCE(d.first_jam, d.jam), '.', ':') DESC,
    NULLIF(TRIM(d.nama_ac), '') ASC NULLS LAST,
    NULLIF(TRIM(d.kode_toko), '') ASC NULLS LAST,
    d.shipment ASC,
    d.id ASC
  LIMIT GREATEST(1, LEAST(p_limit, 100))
  OFFSET GREATEST(0, p_offset);
$$;

GRANT EXECUTE ON FUNCTION public.get_pic_recap(DATE, TEXT, TEXT, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_monitoring_ac_recap(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_monitoring_store_recap(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_monitoring_tickets_page(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN) TO service_role;
