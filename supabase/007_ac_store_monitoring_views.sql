-- ============================================================================
-- RPC Rekap Monitoring Per AC dan Per Toko (Server-Side Pagination & Hemat Kuota)
-- Jalankan di Supabase SQL Editor (Project -> SQL Editor -> New Query)
-- ============================================================================

-- 1. Rekap Per AC (Menampilkan jumlah Toko & Total Shipment tiap AC)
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

-- 2. Rekap Per Toko (Menampilkan jumlah Shipment tiap Toko)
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
