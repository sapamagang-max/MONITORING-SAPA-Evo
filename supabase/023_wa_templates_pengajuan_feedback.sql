-- Izinkan kategori template WA khusus balasan Pengajuan AC/AM (`pengajuan_feedback`)
-- di tabel `public.wa_templates`. Aman dijalankan berulang (idempoten).

DO $$
DECLARE
  rec RECORD;
  has_valid BOOLEAN := FALSE;
BEGIN
  IF to_regclass('public.wa_templates') IS NULL THEN
    RETURN;
  END IF;

  FOR rec IN
    SELECT conname, pg_get_constraintdef(oid) AS def
    FROM pg_constraint
    WHERE conrelid = 'public.wa_templates'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%kategori%'
  LOOP
    IF rec.def ILIKE '%pengajuan_feedback%' THEN
      has_valid := TRUE;
    ELSE
      EXECUTE 'ALTER TABLE public.wa_templates DROP CONSTRAINT ' || quote_ident(rec.conname);
    END IF;
  END LOOP;

  IF NOT has_valid THEN
    ALTER TABLE public.wa_templates
      ADD CONSTRAINT wa_templates_kategori_check
      CHECK (kategori IN ('ac_followup', 'ac_urgent', 'store_followup', 'ticket_detail', 'pengajuan_feedback'));
  END IF;
END $$;
