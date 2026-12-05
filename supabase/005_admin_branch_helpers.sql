-- Opsional tapi mempercepat deteksi daftar cabang unik di Panel Admin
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
