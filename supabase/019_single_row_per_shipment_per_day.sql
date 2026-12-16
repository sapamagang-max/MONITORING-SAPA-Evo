-- ============================================================================
-- Migrasi 019: Single-Row Per Shipment Per Hari + Timeline Jam Native
--              (Hemat 75%–90% Storage Supabase, Tanpa Duplikat Lintas Jam,
--               Tanpa Trigger Berat, & Tanpa Kehilangan Riwayat Tarikan Jam)
--
-- Latar Belakang & Tujuan:
-- 1. Sebelumnya `public.monitoring_tickets` memakai UNIQUE (tanggal, jam, tipe, shipment)
--    sehingga upload jam 07:00 (4.640 baris) + jam 08:00 (4.550 baris, 4.100 sama)
--    menyimpan 9.190 baris fisik (dan 10x upload/hari = ~45.000 baris/hari),
--    ditambah salinan tabel fisik `monitoring_shipment_latest` + trigger per baris.
-- 2. Setelah migrasi ini:
--    - `public.monitoring_tickets` menjadi Single Source of Truth:
--      1 baris unik per (tanggal, tipe, shipment) dengan kolom riwayat jam native:
--      `first_jam`, `last_jam`, `first_jam_sort`, `last_jam_sort`, `jam_count`, `jam_history`.
--    - Jika pesanan jam 07:00 muncul lagi di tarikan jam 08:00:
--      * TIDAK membuat baris duplikat baru!
--      * `first_jam` TETAP '07:00' (bukti pesanan sudah ada sejak jam 07:00),
--        `last_jam` & `jam` naik ke '08:00', `jam_history` menjadi ['07:00', '08:00'],
--        `jam_count` menjadi 2.
--      * Kolom operasional (status, kendala, grouping, kondisi_motor, updated_by, dll.)
--        OTOMATIS TERJAGA di baris yang sama tanpa perlu Carry-Forward & ID tiket tetap stabil!
--    - Kolom precomputed (`is_done`, `is_sampai_tujuan`, `update_source`, `is_req_batal`)
--      menggunakan PostgreSQL GENERATED ALWAYS AS (...) STORED (selalu konsisten, 0 trigger).
--    - Tabel fisik duplikat `public.monitoring_shipment_latest` diganti menjadi
--      ZERO-STORAGE VIEW (`security_invoker = true`) 1-to-1 ke `public.monitoring_tickets`
--      sehingga 100% kompatibel dengan seluruh query, RPC, dan backend existing!
--
-- Cara Menjalankan:
-- 1. Jalankan seluruh script ini di Supabase SQL Editor (aman dijalankan ulang / idempotent).
-- 2. Setelah selesai, jalankan secara terpisah (di tab query baru, di luar transaksi):
--      VACUUM (ANALYZE) public.monitoring_tickets;
--    (atau `VACUUM FULL public.monitoring_tickets;` saat sepi jika ingin langsung
--     mengecilkan ukuran file disk database di dashboard Supabase).
-- ============================================================================

-- 1. Helper normalisasi jam ("7.00" / "7:00" / "07:00" -> "07:00")
CREATE OR REPLACE FUNCTION public.normalize_jam_key(p_jam TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_jam IS NULL OR BTRIM(p_jam) = '' THEN '00:00'
    WHEN BTRIM(p_jam) ~ '^\d{1,2}[.:]\d{1,2}$' THEN
      LPAD(SPLIT_PART(REPLACE(BTRIM(p_jam), '.', ':'), ':', 1), 2, '0')
      || ':' ||
      LPAD(SPLIT_PART(REPLACE(BTRIM(p_jam), '.', ':'), ':', 2), 2, '0')
    ELSE REPLACE(BTRIM(p_jam), '.', ':')
  END;
$$;

-- 2. Helper merge riwayat jam kronologis & anti-duplikat (mis. ['07:00'] + '08:00' -> ['07:00','08:00'])
CREATE OR REPLACE FUNCTION public.merge_jam_history(p_existing TEXT[], p_jam TEXT)
RETURNS TEXT[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    (
      SELECT ARRAY_AGG(j_pick ORDER BY j_key ASC)
      FROM (
        SELECT DISTINCT ON (public.normalize_jam_key(j))
          public.normalize_jam_key(j) AS j_key,
          BTRIM(j) AS j_pick
        FROM UNNEST(
          CASE
            WHEN p_jam IS NULL OR BTRIM(p_jam) = '' THEN COALESCE(p_existing, ARRAY[]::TEXT[])
            ELSE array_append(COALESCE(p_existing, ARRAY[]::TEXT[]), BTRIM(p_jam))
          END
        ) AS j
        WHERE j IS NOT NULL AND BTRIM(j) <> ''
        ORDER BY public.normalize_jam_key(j), LENGTH(BTRIM(j)) DESC, BTRIM(j) ASC
      ) dedup
    ),
    ARRAY[]::TEXT[]
  );
$$;

-- 3. Hentikan trigger sinkronisasi tabel snapshot lama (tidak lagi dibutuhkan)
DROP TRIGGER IF EXISTS trg_monitoring_tickets_sync_upsert ON public.monitoring_tickets;
DROP TRIGGER IF EXISTS trg_monitoring_tickets_sync_delete ON public.monitoring_tickets;
DROP FUNCTION IF EXISTS public.sync_monitoring_shipment_latest_upsert();
DROP FUNCTION IF EXISTS public.sync_monitoring_shipment_latest_delete();

-- 4. Tambahkan kolom timeline & kolom precomputed (GENERATED STORED) langsung ke monitoring_tickets
ALTER TABLE public.monitoring_tickets
  ADD COLUMN IF NOT EXISTS first_jam TEXT,
  ADD COLUMN IF NOT EXISTS last_jam TEXT,
  ADD COLUMN IF NOT EXISTS first_jam_sort TEXT,
  ADD COLUMN IF NOT EXISTS last_jam_sort TEXT,
  ADD COLUMN IF NOT EXISTS jam_count INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS jam_history TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'monitoring_tickets' AND column_name = 'is_done'
  ) THEN
    ALTER TABLE public.monitoring_tickets
      ADD COLUMN is_done BOOLEAN GENERATED ALWAYS AS (
        LOWER(COALESCE(status, 'belum')) IN ('selesai', 'done', 'closed')
      ) STORED;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'monitoring_tickets' AND column_name = 'is_sampai_tujuan'
  ) THEN
    ALTER TABLE public.monitoring_tickets
      ADD COLUMN is_sampai_tujuan BOOLEAN GENERATED ALWAYS AS (
        LOWER(BTRIM(COALESCE(status_order_pusat, ''))) = 'sampai tujuan'
      ) STORED;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'monitoring_tickets' AND column_name = 'update_source'
  ) THEN
    ALTER TABLE public.monitoring_tickets
      ADD COLUMN update_source TEXT GENERATED ALWAYS AS (
        CASE
          WHEN BTRIM(COALESCE(updated_by, '')) = '' THEN 'NONE'
          WHEN UPPER(BTRIM(updated_by)) LIKE 'TOKO:%' THEN 'TOKO'
          WHEN UPPER(BTRIM(updated_by)) LIKE 'AC:%' THEN 'AC'
          WHEN UPPER(BTRIM(updated_by)) LIKE 'AM:%' THEN 'AM'
          ELSE 'HO'
        END
      ) STORED;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'monitoring_tickets' AND column_name = 'is_req_batal'
  ) THEN
    ALTER TABLE public.monitoring_tickets
      ADD COLUMN is_req_batal BOOLEAN GENERATED ALWAYS AS (
        UPPER(BTRIM(COALESCE(kendala, ''))) LIKE '[REQ BATAL]%'
      ) STORED;
  END IF;
END;
$$;

-- 5. Lepas constraint unik lama (tanggal, jam, tipe, shipment) SEBELUM proses penggabungan data
ALTER TABLE public.monitoring_tickets
  DROP CONSTRAINT IF EXISTS uq_monitoring_ticket;

-- 6. Gabungkan (Deduplikasi) data multi-jam lama menjadi 1 baris per (tanggal, tipe, shipment)
--    menggunakan TEMP TABLE terindeks agar super cepat (~1-2 detik, bebas nested loop CTE).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.monitoring_tickets
    GROUP BY tanggal, tipe, shipment
    HAVING COUNT(*) > 1
    LIMIT 1
  ) THEN
    CREATE TEMP TABLE tmp_dup_rows ON COMMIT DROP AS
    SELECT t.*, public.normalize_jam_key(t.jam) AS jam_sort_tmp
    FROM public.monitoring_tickets t
    JOIN (
      SELECT tanggal, tipe, shipment
      FROM public.monitoring_tickets
      GROUP BY tanggal, tipe, shipment
      HAVING COUNT(*) > 1
    ) g ON g.tanggal = t.tanggal AND g.tipe = t.tipe AND g.shipment = t.shipment;

    CREATE INDEX idx_tmp_dup_rows_key ON tmp_dup_rows (tanggal, tipe, shipment, jam_sort_tmp DESC, id DESC);

    CREATE TEMP TABLE tmp_dup_survivor ON COMMIT DROP AS
    SELECT DISTINCT ON (tanggal, tipe, shipment)
      id AS keep_id,
      tanggal,
      tipe,
      shipment
    FROM tmp_dup_rows
    ORDER BY tanggal, tipe, shipment, jam_sort_tmp DESC, id DESC;
    ALTER TABLE tmp_dup_survivor ADD PRIMARY KEY (tanggal, tipe, shipment);

    CREATE TEMP TABLE tmp_dup_timeline ON COMMIT DROP AS
    WITH expanded AS (
      SELECT
        dr.tanggal,
        dr.tipe,
        dr.shipment,
        BTRIM(j_val) AS j_val
      FROM tmp_dup_rows dr
      CROSS JOIN LATERAL UNNEST(
        CASE
          WHEN dr.jam_history IS NOT NULL AND cardinality(dr.jam_history) > 0
            THEN array_append(dr.jam_history, dr.jam)
          ELSE ARRAY[dr.jam]
        END
      ) AS j_val
      WHERE j_val IS NOT NULL AND BTRIM(j_val) <> ''
    ),
    dedup AS (
      SELECT DISTINCT ON (tanggal, tipe, shipment, public.normalize_jam_key(j_val))
        tanggal,
        tipe,
        shipment,
        public.normalize_jam_key(j_val) AS j_key,
        j_val
      FROM expanded
      ORDER BY tanggal, tipe, shipment, public.normalize_jam_key(j_val), LENGTH(j_val) DESC, j_val ASC
    )
    SELECT
      tanggal,
      tipe,
      shipment,
      ARRAY_AGG(j_val ORDER BY j_key ASC) AS merged_history
    FROM dedup
    GROUP BY tanggal, tipe, shipment;
    ALTER TABLE tmp_dup_timeline ADD PRIMARY KEY (tanggal, tipe, shipment);

    CREATE TEMP TABLE tmp_dup_best_ops ON COMMIT DROP AS
    SELECT DISTINCT ON (tanggal, tipe, shipment)
      tanggal,
      tipe,
      shipment,
      COALESCE(status, 'Belum') AS status,
      kondisi_motor,
      jumlah_personil,
      nama_pejabat,
      kendala,
      "grouping",
      status_konfirmasi_toko,
      input_pusat_bantuan,
      kategori_pusat_bantuan,
      input_admin_tools,
      COALESCE(gli, false) AS gli,
      updated_by,
      COALESCE(updated_at, now()) AS updated_at
    FROM tmp_dup_rows
    ORDER BY
      tanggal,
      tipe,
      shipment,
      (
        CASE
          WHEN LOWER(COALESCE(status, 'belum')) NOT IN ('', 'belum')
            OR NULLIF(BTRIM(COALESCE(updated_by, '')), '') IS NOT NULL
            OR NULLIF(BTRIM(COALESCE(kendala, '')), '') IS NOT NULL
            OR NULLIF(BTRIM(COALESCE("grouping", '')), '') IS NOT NULL
            OR NULLIF(BTRIM(COALESCE(kondisi_motor, '')), '') IS NOT NULL
            OR COALESCE(gli, false) = true
          THEN 1 ELSE 0
        END
      ) DESC,
      updated_at DESC,
      jam_sort_tmp DESC,
      id DESC;
    ALTER TABLE tmp_dup_best_ops ADD PRIMARY KEY (tanggal, tipe, shipment);

    CREATE TEMP TABLE tmp_dup_best_master ON COMMIT DROP AS
    SELECT
      tanggal,
      tipe,
      shipment,
      (ARRAY_AGG(kode_toko ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(kode_toko), '') IS NOT NULL))[1] AS kode_toko,
      (ARRAY_AGG(nama_toko ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(nama_toko), '') IS NOT NULL))[1] AS nama_toko,
      (ARRAY_AGG(cabang ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(cabang), '') IS NOT NULL))[1] AS cabang,
      (ARRAY_AGG(region ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(region), '') IS NOT NULL))[1] AS region,
      (ARRAY_AGG(nama_konsumen ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(nama_konsumen), '') IS NOT NULL))[1] AS nama_konsumen,
      (ARRAY_AGG(payment ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(payment), '') IS NOT NULL))[1] AS payment,
      (ARRAY_AGG(status_order_pusat ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(status_order_pusat), '') IS NOT NULL))[1] AS status_order_pusat,
      (ARRAY_AGG(order_type ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(order_type), '') IS NOT NULL))[1] AS order_type,
      (ARRAY_AGG(ship_date ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(ship_date), '') IS NOT NULL))[1] AS ship_date,
      (ARRAY_AGG(ship_hour ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(ship_hour), '') IS NOT NULL))[1] AS ship_hour,
      (ARRAY_AGG(sla ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(sla), '') IS NOT NULL))[1] AS sla,
      (ARRAY_AGG(nama_ac ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(nama_ac), '') IS NOT NULL))[1] AS nama_ac,
      (ARRAY_AGG(no_ac ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(no_ac), '') IS NOT NULL))[1] AS no_ac,
      (ARRAY_AGG(nama_am ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(nama_am), '') IS NOT NULL))[1] AS nama_am,
      (ARRAY_AGG(no_am ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(no_am), '') IS NOT NULL))[1] AS no_am,
      (ARRAY_AGG(pod_ac ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(pod_ac), '') IS NOT NULL))[1] AS pod_ac,
      (ARRAY_AGG(apv_am ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(apv_am), '') IS NOT NULL))[1] AS apv_am,
      (ARRAY_AGG(pic ORDER BY jam_sort_tmp DESC, id DESC) FILTER (WHERE NULLIF(BTRIM(pic), '') IS NOT NULL))[1] AS pic
    FROM tmp_dup_rows
    GROUP BY tanggal, tipe, shipment;
    ALTER TABLE tmp_dup_best_master ADD PRIMARY KEY (tanggal, tipe, shipment);

    UPDATE public.monitoring_tickets t
    SET
      jam = tl.merged_history[cardinality(tl.merged_history)],
      first_jam = tl.merged_history[1],
      last_jam = tl.merged_history[cardinality(tl.merged_history)],
      first_jam_sort = public.normalize_jam_key(tl.merged_history[1]),
      last_jam_sort = public.normalize_jam_key(tl.merged_history[cardinality(tl.merged_history)]),
      jam_count = cardinality(tl.merged_history),
      jam_history = tl.merged_history,
      kode_toko = COALESCE(bm.kode_toko, t.kode_toko),
      nama_toko = COALESCE(bm.nama_toko, t.nama_toko),
      cabang = COALESCE(bm.cabang, t.cabang),
      region = COALESCE(bm.region, t.region),
      nama_konsumen = COALESCE(bm.nama_konsumen, t.nama_konsumen),
      payment = COALESCE(bm.payment, t.payment),
      status_order_pusat = COALESCE(bm.status_order_pusat, t.status_order_pusat),
      order_type = COALESCE(bm.order_type, t.order_type),
      ship_date = COALESCE(bm.ship_date, t.ship_date),
      ship_hour = COALESCE(bm.ship_hour, t.ship_hour),
      sla = COALESCE(bm.sla, t.sla),
      nama_ac = COALESCE(bm.nama_ac, t.nama_ac),
      no_ac = COALESCE(bm.no_ac, t.no_ac),
      nama_am = COALESCE(bm.nama_am, t.nama_am),
      no_am = COALESCE(bm.no_am, t.no_am),
      pod_ac = COALESCE(bm.pod_ac, t.pod_ac),
      apv_am = COALESCE(bm.apv_am, t.apv_am),
      pic = COALESCE(bm.pic, t.pic),
      status = bo.status,
      kondisi_motor = bo.kondisi_motor,
      jumlah_personil = bo.jumlah_personil,
      nama_pejabat = bo.nama_pejabat,
      kendala = bo.kendala,
      "grouping" = bo."grouping",
      status_konfirmasi_toko = bo.status_konfirmasi_toko,
      input_pusat_bantuan = bo.input_pusat_bantuan,
      kategori_pusat_bantuan = bo.kategori_pusat_bantuan,
      input_admin_tools = bo.input_admin_tools,
      gli = bo.gli,
      updated_by = bo.updated_by,
      updated_at = bo.updated_at
    FROM tmp_dup_survivor s
    JOIN tmp_dup_timeline tl
      ON tl.tanggal = s.tanggal AND tl.tipe = s.tipe AND tl.shipment = s.shipment
    JOIN tmp_dup_best_ops bo
      ON bo.tanggal = s.tanggal AND bo.tipe = s.tipe AND bo.shipment = s.shipment
    JOIN tmp_dup_best_master bm
      ON bm.tanggal = s.tanggal AND bm.tipe = s.tipe AND bm.shipment = s.shipment
    WHERE t.id = s.keep_id;

    DELETE FROM public.monitoring_tickets t
    USING tmp_dup_survivor s
    WHERE t.tanggal = s.tanggal
      AND t.tipe = s.tipe
      AND t.shipment = s.shipment
      AND t.id <> s.keep_id;
  END IF;
END;
$$;

-- 7. Backfill kolom timeline untuk baris yang sejak awal hanya muncul 1 jam
UPDATE public.monitoring_tickets
SET
  first_jam = COALESCE(NULLIF(BTRIM(first_jam), ''), jam),
  last_jam = COALESCE(NULLIF(BTRIM(last_jam), ''), jam),
  first_jam_sort = public.normalize_jam_key(COALESCE(NULLIF(BTRIM(first_jam), ''), jam)),
  last_jam_sort = public.normalize_jam_key(COALESCE(NULLIF(BTRIM(last_jam), ''), jam)),
  jam_history = CASE
    WHEN jam_history IS NULL OR cardinality(jam_history) = 0 THEN ARRAY[jam]
    ELSE jam_history
  END,
  jam_count = CASE
    WHEN jam_history IS NULL OR cardinality(jam_history) = 0 THEN 1
    ELSE cardinality(jam_history)
  END
WHERE first_jam IS NULL
   OR last_jam IS NULL
   OR first_jam_sort IS NULL
   OR last_jam_sort IS NULL
   OR jam_history IS NULL
   OR cardinality(jam_history) = 0;

ALTER TABLE public.monitoring_tickets
  ALTER COLUMN first_jam SET NOT NULL,
  ALTER COLUMN last_jam SET NOT NULL,
  ALTER COLUMN first_jam_sort SET NOT NULL,
  ALTER COLUMN last_jam_sort SET NOT NULL;

-- Pengaman ringan HANYA untuk INSERT manual yang tidak mengisi first_jam/jam_history
CREATE OR REPLACE FUNCTION public.monitoring_tickets_before_insert_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_jam TEXT := COALESCE(NULLIF(BTRIM(NEW.jam), ''), '00:00');
  v_sort TEXT := public.normalize_jam_key(v_jam);
BEGIN
  NEW.jam := v_jam;
  IF NEW.first_jam IS NULL OR BTRIM(NEW.first_jam) = '' THEN
    NEW.first_jam := v_jam;
  END IF;
  IF NEW.last_jam IS NULL OR BTRIM(NEW.last_jam) = '' THEN
    NEW.last_jam := v_jam;
  END IF;
  IF NEW.first_jam_sort IS NULL OR BTRIM(NEW.first_jam_sort) = '' THEN
    NEW.first_jam_sort := public.normalize_jam_key(NEW.first_jam);
  END IF;
  IF NEW.last_jam_sort IS NULL OR BTRIM(NEW.last_jam_sort) = '' THEN
    NEW.last_jam_sort := public.normalize_jam_key(NEW.last_jam);
  END IF;
  IF NEW.jam_history IS NULL OR cardinality(NEW.jam_history) = 0 THEN
    NEW.jam_history := ARRAY[v_jam];
  END IF;
  NEW.jam_count := GREATEST(1, cardinality(NEW.jam_history));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_monitoring_tickets_before_insert_defaults ON public.monitoring_tickets;
CREATE TRIGGER trg_monitoring_tickets_before_insert_defaults
  BEFORE INSERT ON public.monitoring_tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.monitoring_tickets_before_insert_defaults();

-- 8. Pasang Constraint Unik Baru: 1 Baris Per (tanggal, tipe, shipment) + Covering Indexes Optimal
ALTER TABLE public.monitoring_tickets
  DROP CONSTRAINT IF EXISTS uq_monitoring_ticket_day_tipe_shipment;

ALTER TABLE public.monitoring_tickets
  ADD CONSTRAINT uq_monitoring_ticket_day_tipe_shipment
  UNIQUE (tanggal, tipe, shipment);

-- Hapus index redundan yang sudah ter-cover oleh constraint unik baru
DROP INDEX IF EXISTS public.idx_monitoring_ticket_sync;

-- Index performa tinggi langsung di tabel utama monitoring_tickets
CREATE INDEX IF NOT EXISTS idx_mt_date_sort
  ON public.monitoring_tickets (
    tanggal DESC,
    last_jam_sort DESC,
    first_jam_sort DESC,
    nama_ac ASC,
    kode_toko ASC,
    shipment ASC
  );

CREATE INDEX IF NOT EXISTS idx_mt_date_pic_flags
  ON public.monitoring_tickets (
    tanggal DESC,
    pic,
    is_sampai_tujuan,
    is_done,
    tipe,
    sla
  );

CREATE INDEX IF NOT EXISTS idx_mt_date_toko
  ON public.monitoring_tickets (tanggal DESC, kode_toko);

CREATE INDEX IF NOT EXISTS idx_mt_date_ac_lower
  ON public.monitoring_tickets (tanggal DESC, cabang, LOWER(nama_ac));

CREATE INDEX IF NOT EXISTS idx_mt_date_am_lower
  ON public.monitoring_tickets (tanggal DESC, cabang, LOWER(nama_am));

CREATE INDEX IF NOT EXISTS idx_mt_date_source
  ON public.monitoring_tickets (tanggal DESC, update_source, is_req_batal);

CREATE INDEX IF NOT EXISTS idx_mt_date_updated_at
  ON public.monitoring_tickets (tanggal, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_mt_jam_history_gin
  ON public.monitoring_tickets USING GIN (jam_history);

-- 9. Ganti tabel fisik duplikat `monitoring_shipment_latest` menjadi ZERO-STORAGE VIEW
--    sehingga menghemat ~50% storage tambahan sambil tetap 100% kompatibel dengan semua query & RPC!
DO $$
DECLARE
  v_relkind CHAR;
BEGIN
  SELECT c.relkind
  INTO v_relkind
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'monitoring_shipment_latest';

  IF v_relkind = 'r' THEN
    DROP TABLE public.monitoring_shipment_latest CASCADE;
  ELSIF v_relkind = 'm' THEN
    DROP MATERIALIZED VIEW public.monitoring_shipment_latest CASCADE;
  END IF;
END;
$$;

CREATE OR REPLACE VIEW public.monitoring_shipment_latest AS
SELECT
  t.tanggal,
  t.tipe,
  t.shipment,
  t.id AS latest_ticket_id,
  t.jam,
  t.first_jam,
  t.last_jam,
  t.first_jam_sort,
  t.last_jam_sort,
  t.jam_count,
  t.jam_history,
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
  t."grouping",
  t.status_konfirmasi_toko,
  t.input_pusat_bantuan,
  t.kategori_pusat_bantuan,
  t.input_admin_tools,
  t.gli,
  t.updated_by,
  t.updated_at,
  t.is_done,
  t.is_sampai_tujuan,
  t.update_source,
  t.is_req_batal
FROM public.monitoring_tickets t;

ALTER VIEW public.monitoring_shipment_latest SET (security_invoker = true);

-- 10. Upgrade RPC `bulk_smart_upsert_tickets`:
--     Merge per (tanggal, tipe, shipment), akumulasi riwayat jam (`first_jam`, `last_jam`, `jam_history`),
--     jaga 100% kolom operasional, dan skip write (hemat WAL) bila tidak ada perubahan!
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
      -- 1. Riwayat jam tarikan (terurut kronologis, jam pertama tetap tercatat)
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

      -- 2. Data dinamis dari pusat (timpa jika jam masuk >= last_jam_sort,
      --    dan untuk SLA selalu izinkan kenaikan tier mis. '4. > 1 Jam' -> '7. > 12 Jam' meskipun jam lebih awal)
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

      -- 3. Lengkapi data master/kontak hanya jika sebelumnya kosong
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

      -- 4. Perbarui updated_at agar incremental delta-sync Railway langsung sinkron;
      --    status, kendala, grouping, kondisi_motor, jumlah_personil, nama_pejabat,
      --    status_konfirmasi_toko, input_pusat_bantuan, kategori_pusat_bantuan,
      --    input_admin_tools, gli, updated_by TIDAK TERSENTUH!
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

-- 11. Perbarui RPC `cleanup_monitoring_before` (tidak lagi double-delete ke tabel snapshot)
CREATE OR REPLACE FUNCTION public.cleanup_monitoring_before(p_before_date DATE)
RETURNS TABLE (
  deleted_tickets BIGINT,
  deleted_snapshots BIGINT,
  deleted_logs BIGINT
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_tickets BIGINT := 0;
  v_logs BIGINT := 0;
BEGIN
  DELETE FROM public.monitoring_tickets
  WHERE tanggal < p_before_date;
  GET DIAGNOSTICS v_tickets = ROW_COUNT;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'tempad_submission_logs'
  ) THEN
    DELETE FROM public.tempad_submission_logs
    WHERE tanggal < p_before_date;
    GET DIAGNOSTICS v_logs = ROW_COUNT;
  END IF;

  RETURN QUERY SELECT v_tickets, 0::BIGINT, v_logs;
END;
$$;

-- 12. Pastikan seluruh RPC yang bergantung pada VIEW `monitoring_shipment_latest` tetap aktif
CREATE OR REPLACE FUNCTION public.get_pic_bento_summary(
  p_tanggal DATE,
  p_pic TEXT
)
RETURNS JSONB
LANGUAGE sql
STABLE
AS $$
  WITH my_rows AS (
    SELECT tipe, sla, is_done
    FROM public.monitoring_shipment_latest
    WHERE tanggal = p_tanggal
      AND UPPER(BTRIM(COALESCE(pic, ''))) = UPPER(BTRIM(COALESCE(p_pic, '')))
  ),
  nat AS (
    SELECT
      COUNT(*)::BIGINT AS total_all,
      COUNT(*) FILTER (WHERE NOT is_done)::BIGINT AS pending_all
    FROM public.monitoring_shipment_latest
    WHERE tanggal = p_tanggal
  ),
  sla_agg AS (
    SELECT sla, COUNT(*)::BIGINT AS cnt
    FROM my_rows
    WHERE NOT is_done AND sla IS NOT NULL
    GROUP BY sla
  )
  SELECT jsonb_build_object(
    'myTotalTickets', (SELECT COUNT(*)::BIGINT FROM my_rows),
    'myPendingTickets', (SELECT COUNT(*) FILTER (WHERE NOT is_done)::BIGINT FROM my_rows),
    'myDoneTickets', (SELECT COUNT(*) FILTER (WHERE is_done)::BIGINT FROM my_rows),
    'myDsTickets', (SELECT COUNT(*) FILTER (WHERE tipe = 'DS')::BIGINT FROM my_rows),
    'myRegTickets', (SELECT COUNT(*) FILTER (WHERE tipe = 'REG')::BIGINT FROM my_rows),
    'nationalTotalTickets', (SELECT total_all FROM nat),
    'nationalPendingTickets', (SELECT pending_all FROM nat),
    'slaCounts', COALESCE((SELECT jsonb_object_agg(sla, cnt) FROM sla_agg), '{}'::jsonb)
  );
$$;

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
  SELECT
    COALESCE(NULLIF(BTRIM(m.pic), ''), 'Belum Dipetakan') AS pic,
    COUNT(*)::BIGINT AS total_tiket,
    COUNT(*) FILTER (WHERE NOT m.is_done)::BIGINT AS pending_tiket,
    COUNT(*) FILTER (WHERE m.is_done)::BIGINT AS selesai_tiket
  FROM public.monitoring_shipment_latest m
  WHERE m.tanggal = p_tanggal
    AND (p_tipe IS NULL OR p_tipe = '' OR p_tipe = 'ALL' OR m.tipe = p_tipe)
    AND (p_jam IS NULL OR p_jam = '' OR p_jam = 'ALL' OR p_jam = ANY(m.jam_history))
    AND (NOT p_hide_sampai_tujuan OR NOT m.is_sampai_tujuan)
  GROUP BY COALESCE(NULLIF(BTRIM(m.pic), ''), 'Belum Dipetakan')
  ORDER BY pending_tiket DESC, total_tiket DESC, pic ASC;
$$;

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
    UPPER(BTRIM(m.cabang)) AS cabang,
    COUNT(DISTINCT NULLIF(BTRIM(m.kode_toko), ''))::BIGINT AS total_toko,
    COUNT(DISTINCT NULLIF(BTRIM(m.kode_toko), '')) FILTER (WHERE m.tipe = 'DS')::BIGINT AS ds_toko,
    COUNT(DISTINCT NULLIF(BTRIM(m.kode_toko), '')) FILTER (WHERE m.tipe = 'REG')::BIGINT AS reg_toko,
    COUNT(*)::BIGINT AS total_tiket,
    COUNT(*) FILTER (WHERE NOT m.is_done)::BIGINT AS pending_tiket
  FROM public.monitoring_shipment_latest m
  WHERE m.tanggal = p_tanggal
    AND m.cabang IS NOT NULL
    AND BTRIM(m.cabang) <> ''
  GROUP BY UPPER(BTRIM(m.cabang))
  ORDER BY cabang ASC;
$$;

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
  WITH grouped AS (
    SELECT
      COALESCE(NULLIF(BTRIM(f.nama_ac), ''), 'Tanpa Nama AC') AS nama_ac,
      MAX(NULLIF(BTRIM(f.no_ac), '')) AS no_ac,
      COALESCE(NULLIF(BTRIM(f.cabang), ''), '-') AS cabang,
      COALESCE(MAX(NULLIF(BTRIM(f.pic), '')), 'Belum Dipetakan') AS pic,
      COUNT(DISTINCT NULLIF(BTRIM(f.kode_toko), ''))::BIGINT AS total_toko,
      COUNT(*)::BIGINT AS total_shipment,
      COUNT(*) FILTER (WHERE NOT f.is_done)::BIGINT AS pending_shipment,
      COUNT(*) FILTER (WHERE f.is_done)::BIGINT AS selesai_shipment,
      COUNT(*) FILTER (WHERE f.tipe = 'DS')::BIGINT AS ds_shipment,
      COUNT(*) FILTER (WHERE f.tipe = 'REG')::BIGINT AS reg_shipment,
      MAX(NULLIF(BTRIM(f.sla), '')) AS max_sla,
      MIN(f.first_jam) AS first_jam,
      MAX(f.last_jam) AS last_jam
    FROM public.monitoring_shipment_latest f
    WHERE f.tanggal = p_tanggal
      AND (NOT p_hide_sampai_tujuan OR NOT f.is_sampai_tujuan)
      AND (p_tipe IS NULL OR p_tipe = '' OR p_tipe = 'ALL' OR f.tipe = p_tipe)
      AND (p_jam IS NULL OR p_jam = '' OR p_jam = 'ALL' OR p_jam = ANY(f.jam_history))
      AND (p_sla IS NULL OR p_sla = '' OR p_sla = 'ALL' OR f.sla = p_sla)
      AND (p_status IS NULL OR p_status = '' OR p_status = 'ALL' OR f.status = p_status)
      AND (
        p_pic IS NULL OR p_pic = '' OR p_pic = 'ALL'
        OR (p_pic = 'Belum Dipetakan' AND (f.pic IS NULL OR BTRIM(f.pic) = ''))
        OR f.pic = p_pic
      )
      AND (
        p_q IS NULL OR BTRIM(p_q) = ''
        OR f.nama_ac ILIKE '%' || BTRIM(p_q) || '%'
        OR f.cabang ILIKE '%' || BTRIM(p_q) || '%'
        OR f.kode_toko ILIKE '%' || BTRIM(p_q) || '%'
        OR f.nama_toko ILIKE '%' || BTRIM(p_q) || '%'
        OR f.shipment ILIKE '%' || BTRIM(p_q) || '%'
      )
    GROUP BY
      COALESCE(NULLIF(BTRIM(f.nama_ac), ''), 'Tanpa Nama AC'),
      COALESCE(NULLIF(BTRIM(f.cabang), ''), '-')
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
  WITH grouped AS (
    SELECT
      COALESCE(NULLIF(BTRIM(f.kode_toko), ''), '-') AS kode_toko,
      COALESCE(MAX(NULLIF(BTRIM(f.nama_toko), '')), '-') AS nama_toko,
      COALESCE(NULLIF(BTRIM(f.cabang), ''), '-') AS cabang,
      COALESCE(MAX(NULLIF(BTRIM(f.nama_ac), '')), '-') AS nama_ac,
      MAX(NULLIF(BTRIM(f.no_ac), '')) AS no_ac,
      COALESCE(MAX(NULLIF(BTRIM(f.nama_am), '')), '-') AS nama_am,
      MAX(NULLIF(BTRIM(f.no_am), '')) AS no_am,
      COALESCE(MAX(NULLIF(BTRIM(f.pic), '')), 'Belum Dipetakan') AS pic,
      COUNT(*)::BIGINT AS total_shipment,
      COUNT(*) FILTER (WHERE NOT f.is_done)::BIGINT AS pending_shipment,
      COUNT(*) FILTER (WHERE f.is_done)::BIGINT AS selesai_shipment,
      COUNT(*) FILTER (WHERE f.tipe = 'DS')::BIGINT AS ds_shipment,
      COUNT(*) FILTER (WHERE f.tipe = 'REG')::BIGINT AS reg_shipment,
      MAX(NULLIF(BTRIM(f.sla), '')) AS max_sla,
      MIN(f.first_jam) AS first_jam,
      MAX(f.last_jam) AS last_jam
    FROM public.monitoring_shipment_latest f
    WHERE f.tanggal = p_tanggal
      AND (NOT p_hide_sampai_tujuan OR NOT f.is_sampai_tujuan)
      AND (p_tipe IS NULL OR p_tipe = '' OR p_tipe = 'ALL' OR f.tipe = p_tipe)
      AND (p_jam IS NULL OR p_jam = '' OR p_jam = 'ALL' OR p_jam = ANY(f.jam_history))
      AND (p_sla IS NULL OR p_sla = '' OR p_sla = 'ALL' OR f.sla = p_sla)
      AND (p_status IS NULL OR p_status = '' OR p_status = 'ALL' OR f.status = p_status)
      AND (
        p_pic IS NULL OR p_pic = '' OR p_pic = 'ALL'
        OR (p_pic = 'Belum Dipetakan' AND (f.pic IS NULL OR BTRIM(f.pic) = ''))
        OR f.pic = p_pic
      )
      AND (
        p_q IS NULL OR BTRIM(p_q) = ''
        OR f.kode_toko ILIKE '%' || BTRIM(p_q) || '%'
        OR f.nama_toko ILIKE '%' || BTRIM(p_q) || '%'
        OR f.nama_ac ILIKE '%' || BTRIM(p_q) || '%'
        OR f.cabang ILIKE '%' || BTRIM(p_q) || '%'
        OR f.shipment ILIKE '%' || BTRIM(p_q) || '%'
      )
    GROUP BY
      COALESCE(NULLIF(BTRIM(f.kode_toko), ''), '-'),
      COALESCE(NULLIF(BTRIM(f.cabang), ''), '-')
  )
  SELECT
    g.*,
    COUNT(*) OVER()::BIGINT AS total_groups
  FROM grouped g
  ORDER BY g.pending_shipment DESC, g.total_shipment DESC, g.kode_toko ASC
  LIMIT GREATEST(1, LEAST(p_limit, 100))
  OFFSET GREATEST(0, p_offset);
$$;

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
  p_hide_sampai_tujuan BOOLEAN DEFAULT true,
  p_source TEXT DEFAULT 'ALL'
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
  "grouping" TEXT,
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
    SELECT MAX(m.last_jam) AS latest_jam
    FROM public.monitoring_shipment_latest m
    WHERE m.tanggal = p_tanggal
  )
  SELECT
    d.latest_ticket_id AS id,
    d.tanggal,
    d.jam,
    d.tipe,
    d.shipment,
    d.kode_toko,
    d.nama_toko,
    d.cabang,
    d.region,
    d.nama_konsumen,
    d.payment,
    d.status_order_pusat,
    d.order_type,
    d.ship_date,
    d.ship_hour,
    d.sla,
    d.nama_ac,
    d.no_ac,
    d.nama_am,
    d.no_am,
    d.pod_ac,
    d.apv_am,
    d.pic,
    d.status,
    d.kondisi_motor,
    d.jumlah_personil,
    d.nama_pejabat,
    d.kendala,
    d."grouping",
    d.status_konfirmasi_toko,
    d.input_pusat_bantuan,
    d.kategori_pusat_bantuan,
    d.input_admin_tools,
    d.gli,
    d.updated_by,
    d.updated_at,
    d.first_jam,
    d.last_jam,
    d.jam_count,
    d.jam_history,
    lp.latest_jam AS latest_pull_jam,
    COUNT(*) OVER()::BIGINT AS total_count
  FROM public.monitoring_shipment_latest d
  CROSS JOIN latest_pull lp
  WHERE d.tanggal = p_tanggal
    AND (NOT p_hide_sampai_tujuan OR NOT d.is_sampai_tujuan)
    AND (p_tipe IS NULL OR p_tipe = '' OR p_tipe = 'ALL' OR d.tipe = p_tipe)
    AND (p_jam IS NULL OR p_jam = '' OR p_jam = 'ALL' OR p_jam = ANY(d.jam_history))
    AND (p_sla IS NULL OR p_sla = '' OR p_sla = 'ALL' OR d.sla = p_sla)
    AND (p_status IS NULL OR p_status = '' OR p_status = 'ALL' OR d.status = p_status)
    AND (
      p_pic IS NULL OR p_pic = '' OR p_pic = 'ALL'
      OR (p_pic = 'Belum Dipetakan' AND (d.pic IS NULL OR BTRIM(d.pic) = ''))
      OR d.pic = p_pic
    )
    AND (
      p_source IS NULL OR p_source = '' OR p_source = 'ALL'
      OR (p_source = 'TOKO' AND d.update_source = 'TOKO')
      OR (p_source = 'AC_AM' AND d.update_source IN ('AC', 'AM'))
      OR (p_source = 'TEMPAD' AND d.update_source IN ('TOKO', 'AC', 'AM'))
      OR (p_source = 'HO' AND d.update_source = 'HO')
      OR (p_source = 'REQ_BATAL' AND d.is_req_batal)
      OR (p_source = 'BELUM_LAPOR' AND d.update_source = 'NONE' AND LOWER(COALESCE(d.status, 'belum')) = 'belum')
    )
    AND (
      p_q IS NULL OR BTRIM(p_q) = ''
      OR d.shipment ILIKE '%' || BTRIM(p_q) || '%'
      OR d.kode_toko ILIKE '%' || BTRIM(p_q) || '%'
      OR d.nama_toko ILIKE '%' || BTRIM(p_q) || '%'
      OR d.nama_ac ILIKE '%' || BTRIM(p_q) || '%'
    )
  ORDER BY
    d.last_jam_sort DESC,
    d.first_jam_sort DESC,
    NULLIF(BTRIM(d.nama_ac), '') ASC NULLS LAST,
    NULLIF(BTRIM(d.kode_toko), '') ASC NULLS LAST,
    d.shipment ASC,
    d.latest_ticket_id ASC
  LIMIT GREATEST(1, LEAST(p_limit, 100))
  OFFSET GREATEST(0, p_offset);
$$;

-- 13. Izin akses service_role
GRANT SELECT ON public.monitoring_shipment_latest TO service_role;
GRANT EXECUTE ON FUNCTION public.normalize_jam_key(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.merge_jam_history(TEXT[], TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.bulk_smart_upsert_tickets(JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_monitoring_before(DATE) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_pic_bento_summary(DATE, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_pic_recap(DATE, TEXT, TEXT, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_branch_store_stats(DATE) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_monitoring_ac_recap(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_monitoring_store_recap(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_monitoring_tickets_page(DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, BOOLEAN, TEXT) TO service_role;

-- 14. Catatan Pasca-Migrasi (jalankan terpisah di tab SQL Editor baru):
--     VACUUM (ANALYZE) public.monitoring_tickets;
--     (Opsional saat tidak ada upload aktif agar ukuran disk langsung menyusut drastis:)
--     VACUUM FULL public.monitoring_tickets;
