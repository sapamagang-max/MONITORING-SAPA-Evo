-- ============================================================================
-- Migrasi 022: Pastikan `bulk_smart_upsert_tickets` Selalu Memperbarui Eskalasi SLA
-- (Misal SLA bertambah dari '4. > 1 Jam' menjadi '7. > 12 Jam' meskipun jam upload lebih awal)
-- Catatan: Backend Rust (`ho_upload.rs`) juga sudah memaksa update SLA bila terjadi eskalasi.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.bulk_smart_upsert_tickets(p_rows JSONB)
RETURNS TABLE (inserted_count INTEGER, updated_count INTEGER)
LANGUAGE plpgsql
AS $$
DECLARE
  v_inserted INTEGER := 0;
  v_updated  INTEGER := 0;
BEGIN
  WITH raw_rows AS (
    SELECT DISTINCT ON (
      (r->>'tanggal')::DATE,
      r->>'tipe',
      r->>'shipment'
    )
      (r->>'tanggal')::DATE AS tanggal,
      BTRIM(r->>'jam') AS jam,
      public.normalize_jam_key(r->>'jam') AS jam_sort,
      r->>'tipe' AS tipe,
      r->>'shipment' AS shipment,
      NULLIF(r->>'kode_toko', '') AS kode_toko,
      NULLIF(r->>'nama_toko', '') AS nama_toko,
      NULLIF(r->>'cabang', '') AS cabang,
      NULLIF(r->>'region', '') AS region,
      NULLIF(r->>'nama_konsumen', '') AS nama_konsumen,
      NULLIF(r->>'payment', '') AS payment,
      NULLIF(r->>'status_order_pusat', '') AS status_order_pusat,
      NULLIF(r->>'order_type', '') AS order_type,
      NULLIF(r->>'ship_date', '') AS ship_date,
      NULLIF(r->>'ship_hour', '') AS ship_hour,
      NULLIF(r->>'sla', '') AS sla,
      NULLIF(r->>'nama_ac', '') AS nama_ac,
      NULLIF(r->>'no_ac', '') AS no_ac,
      NULLIF(r->>'nama_am', '') AS nama_am,
      NULLIF(r->>'no_am', '') AS no_am,
      NULLIF(r->>'pod_ac', '') AS pod_ac,
      NULLIF(r->>'apv_am', '') AS apv_am,
      NULLIF(r->>'pic', '') AS pic
    FROM jsonb_array_elements(p_rows) AS r
    WHERE NULLIF(BTRIM(COALESCE(r->>'shipment', '')), '') IS NOT NULL
    ORDER BY
      (r->>'tanggal')::DATE,
      r->>'tipe',
      r->>'shipment',
      public.normalize_jam_key(r->>'jam') DESC
  ),
  upserted AS (
    INSERT INTO public.monitoring_tickets (
      tanggal, jam, first_jam, last_jam, first_jam_sort, last_jam_sort,
      jam_count, jam_history,
      tipe, shipment, kode_toko, nama_toko, cabang, region,
      nama_konsumen, payment, status_order_pusat, order_type, ship_date, ship_hour,
      sla, nama_ac, no_ac, nama_am, no_am, pod_ac, apv_am, pic
    )
    SELECT
      rr.tanggal, rr.jam, rr.jam, rr.jam, rr.jam_sort, rr.jam_sort,
      1, ARRAY[rr.jam],
      rr.tipe, rr.shipment, rr.kode_toko, rr.nama_toko, rr.cabang, rr.region,
      rr.nama_konsumen, rr.payment, rr.status_order_pusat, rr.order_type, rr.ship_date, rr.ship_hour,
      rr.sla, rr.nama_ac, rr.no_ac, rr.nama_am, rr.no_am, rr.pod_ac, rr.apv_am, rr.pic
    FROM raw_rows rr
    ON CONFLICT (tanggal, tipe, shipment) DO UPDATE
    SET
      first_jam = CASE
        WHEN EXCLUDED.first_jam_sort < public.monitoring_tickets.first_jam_sort THEN EXCLUDED.first_jam
        ELSE public.monitoring_tickets.first_jam
      END,
      first_jam_sort = LEAST(public.monitoring_tickets.first_jam_sort, EXCLUDED.first_jam_sort),
      last_jam = CASE
        WHEN EXCLUDED.last_jam_sort >= public.monitoring_tickets.last_jam_sort THEN EXCLUDED.last_jam
        ELSE public.monitoring_tickets.last_jam
      END,
      last_jam_sort = GREATEST(public.monitoring_tickets.last_jam_sort, EXCLUDED.last_jam_sort),
      jam = CASE
        WHEN EXCLUDED.last_jam_sort >= public.monitoring_tickets.last_jam_sort THEN EXCLUDED.jam
        ELSE public.monitoring_tickets.jam
      END,
      jam_history = public.merge_jam_history(public.monitoring_tickets.jam_history, EXCLUDED.jam),
      jam_count = cardinality(public.merge_jam_history(public.monitoring_tickets.jam_history, EXCLUDED.jam)),

      sla = CASE
        WHEN EXCLUDED.last_jam_sort >= public.monitoring_tickets.last_jam_sort
          THEN COALESCE(EXCLUDED.sla, public.monitoring_tickets.sla)
        WHEN COALESCE(EXCLUDED.sla, '') ~ '^[1-7]\.'
          AND COALESCE(public.monitoring_tickets.sla, '') ~ '^[1-7]\.'
          AND LEFT(EXCLUDED.sla, 1) > LEFT(public.monitoring_tickets.sla, 1)
          THEN EXCLUDED.sla
        WHEN NULLIF(BTRIM(COALESCE(public.monitoring_tickets.sla, '')), '') IS NULL
          THEN EXCLUDED.sla
        ELSE public.monitoring_tickets.sla
      END,
      status_order_pusat = CASE
        WHEN EXCLUDED.last_jam_sort >= public.monitoring_tickets.last_jam_sort
          THEN COALESCE(EXCLUDED.status_order_pusat, public.monitoring_tickets.status_order_pusat)
        ELSE public.monitoring_tickets.status_order_pusat
      END,
      pod_ac = CASE
        WHEN EXCLUDED.last_jam_sort >= public.monitoring_tickets.last_jam_sort
          THEN COALESCE(EXCLUDED.pod_ac, public.monitoring_tickets.pod_ac)
        ELSE public.monitoring_tickets.pod_ac
      END,
      apv_am = CASE
        WHEN EXCLUDED.last_jam_sort >= public.monitoring_tickets.last_jam_sort
          THEN COALESCE(EXCLUDED.apv_am, public.monitoring_tickets.apv_am)
        ELSE public.monitoring_tickets.apv_am
      END,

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
      pic = COALESCE(NULLIF(public.monitoring_tickets.pic, ''), EXCLUDED.pic),

      updated_at = now()
    WHERE
      public.merge_jam_history(public.monitoring_tickets.jam_history, EXCLUDED.jam) IS DISTINCT FROM public.monitoring_tickets.jam_history
      OR (
        COALESCE(EXCLUDED.sla, '') ~ '^[1-7]\.'
        AND COALESCE(public.monitoring_tickets.sla, '') ~ '^[1-7]\.'
        AND LEFT(EXCLUDED.sla, 1) > LEFT(public.monitoring_tickets.sla, 1)
      )
      OR (
        EXCLUDED.last_jam_sort >= public.monitoring_tickets.last_jam_sort
        AND (
          (EXCLUDED.sla IS NOT NULL AND EXCLUDED.sla IS DISTINCT FROM public.monitoring_tickets.sla)
          OR (EXCLUDED.status_order_pusat IS NOT NULL AND EXCLUDED.status_order_pusat IS DISTINCT FROM public.monitoring_tickets.status_order_pusat)
          OR (EXCLUDED.pod_ac IS NOT NULL AND EXCLUDED.pod_ac IS DISTINCT FROM public.monitoring_tickets.pod_ac)
          OR (EXCLUDED.apv_am IS NOT NULL AND EXCLUDED.apv_am IS DISTINCT FROM public.monitoring_tickets.apv_am)
        )
      )
      OR (NULLIF(public.monitoring_tickets.kode_toko, '') IS NULL AND EXCLUDED.kode_toko IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.nama_toko, '') IS NULL AND EXCLUDED.nama_toko IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.cabang, '') IS NULL AND EXCLUDED.cabang IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.region, '') IS NULL AND EXCLUDED.region IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.nama_konsumen, '') IS NULL AND EXCLUDED.nama_konsumen IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.payment, '') IS NULL AND EXCLUDED.payment IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.order_type, '') IS NULL AND EXCLUDED.order_type IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.ship_date, '') IS NULL AND EXCLUDED.ship_date IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.ship_hour, '') IS NULL AND EXCLUDED.ship_hour IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.nama_ac, '') IS NULL AND EXCLUDED.nama_ac IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.no_ac, '') IS NULL AND EXCLUDED.no_ac IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.nama_am, '') IS NULL AND EXCLUDED.nama_am IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.no_am, '') IS NULL AND EXCLUDED.no_am IS NOT NULL)
      OR (NULLIF(public.monitoring_tickets.pic, '') IS NULL AND EXCLUDED.pic IS NOT NULL)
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

GRANT EXECUTE ON FUNCTION public.bulk_smart_upsert_tickets(JSONB) TO service_role;
