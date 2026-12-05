-- Tambahan kontrol pembagian cabang per PIC / Magang (sesuai tabel NEW PIC 2026)
ALTER TABLE public.master_cabang_pic
  ADD COLUMN IF NOT EXISTS pic_utama TEXT;

-- RPC untuk menghitung Total Toko, DS, dan REG (SAPA) per Cabang secara cepat di database
CREATE OR REPLACE FUNCTION public.get_branch_store_stats(p_tanggal DATE)
RETURNS TABLE (
  cabang TEXT,
  total_toko BIGINT,
  ds_toko BIGINT,
  reg_toko BIGINT,
  total_tiket BIGINT,
  pending_tiket BIGINT
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    UPPER(TRIM(t.cabang)) AS cabang,
    COUNT(DISTINCT NULLIF(TRIM(t.kode_toko), ''))::BIGINT AS total_toko,
    COUNT(DISTINCT NULLIF(TRIM(t.kode_toko), '')) FILTER (WHERE t.tipe = 'DS')::BIGINT AS ds_toko,
    COUNT(DISTINCT NULLIF(TRIM(t.kode_toko), '')) FILTER (WHERE t.tipe = 'REG')::BIGINT AS reg_toko,
    COUNT(*)::BIGINT AS total_tiket,
    COUNT(*) FILTER (
      WHERE LOWER(COALESCE(t.status, 'belum')) NOT IN ('selesai', 'done', 'closed')
    )::BIGINT AS pending_tiket
  FROM public.monitoring_tickets t
  WHERE t.tanggal = p_tanggal
    AND t.cabang IS NOT NULL
    AND TRIM(t.cabang) <> ''
  GROUP BY UPPER(TRIM(t.cabang))
  ORDER BY cabang ASC;
$$;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION public.get_branch_store_stats(DATE) TO service_role;
