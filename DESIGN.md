# DESIGN.md — MONITORING-SAPA-Evo (HO SAPA Command Center)

## 1. Identity & Personality
- **Product:** Portal Operasional Head Office (HO) & Manajemen untuk pemantauan pesanan SAPA (DS & Reguler) Alfamart × AlfaGift.
- **Character:** Tegas, cepat dibaca dalam tekanan operasional, padat data tanpa terasa penuh sesak (*high-contrast operational utility*), dan berkarakter khas ritel Indonesia—bukan template SaaS generik.
- **Language & Tone:** Bahasa Indonesia operasional yang lugas, ringkas, dan jelas antara label status, angka KPI, dan tombol aksi.

## 2. Color System
- **Canvas & Surfaces:**
  - Warm Paper Cream (`#FFFDF5`) untuk latar utama agar nyaman dipantau berjam-jam.
  - Pure White (`#FFFFFF`) untuk kartu data, tabel spreadsheet, dan modal.
  - Soft Highlight (`#FFF8D6`) untuk hover baris, banner konfirmasi, dan fokus aktif.
  - Analytics / BI Surface (`#F4F7FB`) khusus portal `/analytics` korporat.
- **Brand & Semantic Tokens:**
  - **Alfamart Blue (`#00529B`):** Aksi utama, navigasi aktif, header tabel, dan indikator Digital Store (DS).
  - **Alfamart Red (`#E31E24`):** Pending aktif, peringatan SLA kritis, `Day SLA`, dan tombol teguran/batal.
  - **AlfaGold (`#FFD100`):** Sorotan brand, tab aktif, badge prioritas, dan tombol aksi sekunder penting.
  - **Spreadsheet Green (`#107C41`):** Status selesai, WhatsApp terverifikasi terkirim, dan ekspor/sinkronisasi Sheets.
  - **Crisp Ink (`#18181B` / `zinc-900`):** Teks utama dan garis batas tegas.

## 3. Structural & Elevation Language
- **Neo-Brutalist Operational Crispness:** Kartu dan kontrol utama memakai `border-2 border-zinc-900` dengan bayangan keras terukur (`shadow-[3px_3px_0px_#18181B]` / `4px`) agar hierarki elemen jelas tanpa blur berlebihan.
- **No Generic AI Decor:** Dilarang memakai gradasi ungu/indigo SaaS generik, *glassmorphism* tanpa fungsi, kartu fitur 3-kolom berulang, atau ikon dekoratif yang tidak mewakili aksi/data.

## 4. Typography & Data Density
- **Primary UI Font:** Sans-serif sistem yang tajam dengan bobot tegas (`font-bold` / `font-extrabold` untuk label & KPI, `font-black` untuk heading utama).
- **Tabular Monospace:** Nomor shipment (`S-YYMMDD-...`), kode toko, PIN, jam tarikan, dan nomor WhatsApp wajib memakai `font-mono tabular-nums` agar kolom angka sejajar vertikal.
- **Charting (ECharts):** Gunakan warna semantik brand (`#00529B`, `#E31E24`, `#107C41`, `#F59E0B`), label angka langsung yang mudah dibaca saat diunduh PNG atau disalin ke WhatsApp.
