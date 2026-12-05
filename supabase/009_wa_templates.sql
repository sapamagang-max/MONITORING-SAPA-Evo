-- ============================================================================
-- Migrasi 009: Tabel Template Pesan WhatsApp Dinamis & Aturan Otomatis
-- Jalankan di Supabase SQL Editor (Project -> SQL Editor -> New Query)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.wa_templates (
  id SERIAL PRIMARY KEY,
  nama TEXT NOT NULL,
  kategori TEXT NOT NULL DEFAULT 'ac_followup' CHECK (
    kategori IN ('ac_followup', 'ac_urgent', 'store_followup', 'ticket_detail')
  ),
  isi_template TEXT NOT NULL,
  auto_rule TEXT NOT NULL DEFAULT 'manual' CHECK (
    auto_rule IN ('manual', 'default_ac', 'if_over_12h', 'default_store', 'default_ticket')
  ),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed 4 template bawaan yang hidup, natural, dan kaya variabel
INSERT INTO public.wa_templates (nama, kategori, isi_template, auto_rule, created_by)
SELECT * FROM (
  VALUES
    (
      'Follow-Up AC (Standar)',
      'ac_followup',
      E'{{sapaan}} Bapak/Ibu *{{nama_ac}}* ({{cabang}}),\nMohon bantu koordinasinya terkait pesanan SAPA yang masih pending per update {{tarikan_terbaru}} ({{tanggal}}).\n\nRingkasan Area:\n• Jumlah Toko: *{{total_toko}} toko*\n• Total Pending: *{{total_pending}} shipment* (DS: {{jumlah_ds}} | REG: {{jumlah_reg}})\n• SLA Terberat: *{{sla_terberat}}*\n{{catatan_prioritas}}\n\nRincian per Toko:\n{{daftar_toko}}\n\nMohon infonya jika sudah ada kendala/tindak lanjut di toko. Terima kasih 🙏\n— {{nama_pic}} (Tim Monitoring SAPA HO)',
      'default_ac',
      'SYSTEM'
    ),
    (
      'Prioritas Urgent AC (> 12 Jam)',
      'ac_urgent',
      E'{{sapaan}} Bapak/Ibu *{{nama_ac}}* ({{cabang}}) ⚠️\n*PRIORITAS SEGERA:* Terdapat *{{jumlah_lewat_12_jam}} pesanan* yang sudah melewati SLA *> 12 Jam* per pembaruan jam {{tarikan_terbaru}}.\n\nTotal di bawah pengawasan Anda:\n• Toko terdampak: *{{total_toko}} toko*\n• Total Pending: *{{total_pending}} shipment*\n• SLA tertinggi: *{{sla_terberat}}*\n\nDaftar Toko & Jumlah Pending:\n{{daftar_toko}}\n\nDaftar Shipment Prioritas:\n{{daftar_shipment}}\n\nMohon bantu follow-up cepat ke toko terkait agar tidak terjadi cancel/komplain konsumen. Terima kasih banyak 🙏\n— {{nama_pic}} (HO SAPA)',
      'if_over_12h',
      'SYSTEM'
    ),
    (
      'Follow-Up Per Toko ke AC',
      'store_followup',
      E'{{sapaan}} Bapak/Ibu *{{nama_ac}}*,\nMohon bantu cek toko *{{kode_toko}} - {{nama_toko}}* ({{cabang}}) untuk pesanan SAPA yang masih pending ({{tanggal}}):\n\n• Total Pending: *{{total_pending}} shipment* (DS: {{jumlah_ds}} | REG: {{jumlah_reg}})\n• SLA Terberat: *{{sla_terberat}}*\n{{catatan_prioritas}}\n\nDetail Shipment:\n{{daftar_shipment}}\n\nMohon bantu konfirmasi ke tim toko ya Pak/Bu. Terima kasih 🙏\n— {{nama_pic}} (HO SAPA)',
      'default_store',
      'SYSTEM'
    ),
    (
      'Tanya Detail 1 Shipment ke AC',
      'ticket_detail',
      E'{{sapaan}} Bapak/Ibu *{{nama_ac}}*,\nMohon bantu pengecekan 1 pesanan SAPA berikut ({{tanggal}}):\n\n• Toko: *{{kode_toko}} - {{nama_toko}}* ({{cabang}})\n• No. Shipment: *{{shipment}}* ({{tipe}})\n• SLA Saat Ini: *{{sla}}*\n• Muncul di Tarikan: *{{jam_muncul}}*\n• Status Pusat: {{status_pusat}}\n• Konsumen: {{nama_konsumen}} ({{payment}})\n• Catatan/Kendala: {{kendala}}\n\nMohon bantu konfirmasinya apakah pesanan ini sedang diproses/terkendala di toko ya Pak/Bu. Terima kasih 🙏\n— {{nama_pic}} (HO SAPA)',
      'default_ticket',
      'SYSTEM'
    )
) AS seed(nama, kategori, isi_template, auto_rule, created_by)
WHERE NOT EXISTS (SELECT 1 FROM public.wa_templates LIMIT 1);

GRANT ALL PRIVILEGES ON TABLE public.wa_templates TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.wa_templates_id_seq TO service_role;
