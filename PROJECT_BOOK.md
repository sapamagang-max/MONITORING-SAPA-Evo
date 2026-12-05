# PROJECT BOOK — Sistem Monitoring SAPA Evo (`HO Alfamart × AlfaGift`)

> **Tujuan Dokumen Ini:** Buku panduan teknis & fungsional lengkap (**Handover Knowledge Book**) agar saat Anda berpindah ke laptop lain atau bekerja bersama AI coding assistant lain (Claude, Gemini, ChatGPT, Codex, Cursor, dll.), AI dan developer tersebut langsung memahami 100% arsitektur, aturan bisnis, desain UI, batasan database, serta riwayat keputusan teknis yang sudah dibangun.

---

## 1. Identitas & Konteks Bisnis Proyek

- **Nama Aplikasi:** `HO SAPA Monitoring | Alfamart × AlfaGift` (`sistem-sapa`)
- **Repositori GitHub:** `https://github.com/sapamagang-max/MONITORING-SAPA-Evo.git` (branch utama: `main`)
- **Pengguna Utama:** Tim Monitoring SAPA Head Office (PIC Tetap & Anak Magang) serta koordinator (`super_admin`).
- **Masalah Bisnis yang Diselesaikan:**
  Menggantikan proses monitoring manual di Excel/Google Sheets yang berat (file tarikan Pusat mencapai **40.000+ baris/hari** & master toko nasional **21.964+ toko**) menjadi aplikasi web ringan berbasis Next.js + Supabase dengan tampilan Neo-Brutalism beridentitas visual **Alfamart × AlfaGift**.
- **Dua Kategori Layanan Utama:**
  - **`DS` (Darkstore):** Terdeteksi otomatis apabila `nama_toko` diawali `"DS "` (case-insensitive, misal `"DS SOEKARNO HATTA"`).
  - **`REG` (Reguler):** Semua toko lainnya.

---

## 2. Stack Teknis & Konvensi Kritis (Wajib Dipahami AI Baru)

| Komponen | Detail Aktual di Repositori |
|---|---|
| **Next.js** | **`16.5.0`** dengan Turbopack (`cacheComponents: true`, `partialPrefetching: true` di `next.config.ts`) |
| **React** | **`19.3.1`** |
| **Styling** | **Tailwind CSS `4.3.3`** via `@tailwindcss/turbopack` (`src/app/globals.css`) |
| **Database** | **Supabase PostgreSQL** (`@supabase/supabase-js ^2.120.0`) — diakses **hanya dari server** via `getSupabaseAdmin()` (`src/lib/supabase/server.ts`) |
| **Auth / Session** | PIN 4–6 digit + JWT `jose` dalam `HttpOnly` cookie (`src/lib/auth/session.ts`, `src/lib/auth/pin.ts`) |
| **Middleware** | Next.js 16 memakai **`src/proxy.ts`** (BUKAN `middleware.ts`) |
| **Validasi & Excel** | `zod ^4.6.7`, `xlsx ^0.18.5` (parsing dilakukan di browser di `src/lib/upload/csv-excel-parser.ts`) |

### Aturan Teknis Penting Next.js `16.5.0` & React `19` di Proyek Ini
1. **Lihat `AGENTS.md`:** Next.js 16 memiliki perbedaan API dibanding versi lama (`proxy.ts`, `searchParams` berupa `Promise<...>`, `cookies()` async). Jangan menghapus blok komentar Next.js di `AGENTS.md`.
2. **`cacheComponents: true`:** Setiap halaman Server Component yang membaca `cookies()`, `searchParams`, atau data real-time **WAJIB** memanggil `await connection()` dari `"next/server"` di dalam komponen yang dibungkus `<Suspense>` (lihat pola di `src/app/page.tsx`, `src/app/monitoring/page.tsx`, `src/app/upload/page.tsx`, `src/app/admin/page.tsx`).
3. **ESLint `react-hooks/set-state-in-effect` (React 19):**
   - **DILARANG** memanggil `setState(...)` secara sinkron di dalam body `useEffect`.
   - Pola yang benar di proyek ini: gunakan komponen inner dengan `key={...}` untuk reset state saat prop target berubah (lihat `TicketEditDrawer` dan `GroupDetailModalInner` di `src/components/dashboard/group-detail-modal.tsx`), atau lakukan `setState` hanya di callback async (`fetch().then(...)` / `setTimeout`).
4. **Lingkungan Windows PowerShell:** Jika menjalankan perintah di terminal Windows dengan ExecutionPolicy ketat, gunakan **`npm.cmd`** dan **`npx.cmd`**, bukan `npm` / `npx`.
5. **Selalu verifikasi sebelum selesai:**
   ```bash
   npx.cmd tsc --noEmit
   npm.cmd run lint
   npm.cmd run build
   ```

---

## 3. Prinsip Desain UI & UX

### A. Gaya Visual: Neo-Brutalism Alfamart × AlfaGift
- **Latar Utama:** `#FFFDF5` (krem hangat ringan, bukan abu-abu pucat)
- **Alfamart Blue:** `#00529B` (aksi utama, header aktif, Bento `#01`)
- **Alfamart Red:** `#E31E24` (peringatan kritis, SLA `7. > 12 Jam`, tombol hapus/batal penting)
- **Alfamart Yellow:** `#FFD100` (badge tag `#01`–`#09`, sorotan baris terpilih, tombol aksi cepat)
- **Bentuk Kartu & Tombol:** `border-2 border-zinc-900`, sudut `rounded-xl`/`rounded-2xl`, shadow tegas `shadow-[3px_3px_0px_#18181B]` (atau `2px` untuk elemen kecil).
- **Ukuran Nyaman (Standar):** Jangan mengecilkan font/padding secara berlebihan; pertahankan keterbacaan normal di layar desktop maupun tablet.

### B. Prinsip Popup Informasi (`InfoPopup`)
- Teks penjelasan panjang tidak boleh memenuhi layar. Gunakan komponen **`InfoPopup`** (`src/components/ui/info-popup.tsx`) dan simpan seluruh naskah panduan di **`src/lib/help-content.ts`** (`bentoHome`, `dashboard`, `uploadTickets`, `uploadContacts`, `adminUsers`, `adminBranches`, dll.).

### C. Pesan Error & Umpan Balik Ramah Orang Awam
- Gunakan `translateErrorToFriendly` (`src/lib/error-messages.ts`) agar setiap error menjelaskan **apa yang gagal**, **kenapa terjadi**, dan **solusi langkah demi langkah** dalam bahasa Indonesia sehari-hari.

---

## 4. Peta Modul & Alur Fitur Lengkap

### Modul 1: Autentikasi (`src/app/login/`, `src/app/api/auth/`, `src/proxy.ts`)
- Login memakai pilihan nama PIC aktif + PIN 4–6 digit.
- Jika tabel `users_pic` masih kosong (0 baris), `/login` menampilkan `SetupFirstAdminForm` untuk membuat akun `super_admin` pertama.
- Cookie sesi berisi `{ userId, nama, role }`; halaman `/admin` dan API `/api/admin/*` serta `/api/upload/contacts` dilindungi `requireSuperAdmin()`.

### Modul 2: Menu Utama — Bento Grid Pribadi PIC (`src/app/page.tsx`, `src/lib/home/bento-queries.ts`, `src/components/home/pic-bento-grid.tsx`)
Halaman awal setelah login adalah **Menu Utama Bento Grid** yang menampilkan data milik **PIC yang sedang login** pada hari ini (`getTodayDateWIB()`). Setiap kotak diberi **Nomor (`#01`–`#09`) dan Nama** agar mudah diminta perubahannya di masa depan:

| Nomor Kotak | Nama Resmi di UI | Isi Saat Ini |
|---|---|---|
| **`#01`** | **Ringkasan Antrean Saya** | Jumlah pending milik PIC, total tiket PIC, progress bar selesai (%), dan tombol `Buka Monitoring Saya` (`/monitoring?pic=<NAMA>`) |
| **`#02`** | **Cabang yang Saya Pegang** | Daftar cabang dari `master_cabang_pic` milik PIC + total toko per cabang dari `get_branch_store_stats` |
| **`#03`** | **Pesanan DS vs REG Saya** | Kartu perbandingan jumlah tiket `DS` vs `REG` milik PIC |
| **`#04`** | **Data SLA Pending** | Breakdown **7 kategori SLA** pending milik PIC berurutan dari kritis ke ringan: **`7. > 12 Jam` paling atas berwarna merah (`#E31E24`)** sebagai prioritas utama, diikuti `6. > 6 Jam`, `5. > 2 Jam`, `4. > 1 Jam`, `3. > 45 Menit`, `2. > 30 Menit`, `1. < 30 Menit`. Setiap baris bisa diklik langsung ke `/monitoring?pic=...&sla=...` |
| **`#05`** | **Akses Cepat & Nasional** | Angka pending nasional vs total nasional + tombol ke `/monitoring`, `/upload`, dan `/admin?tab=branches` (khusus Super Admin) |
| **`#06`** | **Slot Kosong A** | Slot siap pakai (belum diisi) |
| **`#07`** | **Slot Kosong B** | Slot siap pakai (belum diisi) |
| **`#08`** | **Slot Kosong C** | Slot siap pakai (belum diisi) |
| **`#09`** | **Slot Kosong D** | Slot siap pakai (belum diisi) |

### Modul 3: Halaman Monitoring (`src/app/monitoring/page.tsx`, `src/components/dashboard/`)
- **`MonitoringDashboard` (`monitoring-dashboard.tsx`):**
  - Mendukung query URL awal `?pic=...` dan `?sla=...`.
  - **Kartu Rekap PIC (`PicRecapBar`):** Klik kartu nama PIC untuk filter cepat.
  - **Pemilih Mode Tampilan (3 Mode):**
    1. **`Per AC` (default):** Memanggil `GET /api/monitoring/grouped?mode=ac` -> RPC PostgreSQL `get_monitoring_ac_recap`. Menampilkan AC, Cabang, **Jumlah Toko**, **Total Shipment**, Pending/Selesai, SLA terberat, PIC.
    2. **`Per Toko`:** Memanggil `GET /api/monitoring/grouped?mode=store` -> RPC PostgreSQL `get_monitoring_store_recap`. Menampilkan Toko, Cabang, AC/AM, Total Shipment, Pending/Selesai, SLA terberat, PIC.
    3. **`Per Shipment`:** Memanggil `GET /api/tickets` untuk daftar tiket mentah terpaginasi (25 atau 50 baris/halaman).
  - **Popup Detail (`GroupDetailModal` -> `GET /api/monitoring/group-detail`):**
    - Mengambil maksimal 400 shipment untuk AC/Toko yang diklik + melengkapi live `no_toko`, `no_ac`, `no_am` dari `master_toko`.
    - Menyediakan tombol **`Persimpel (Per Toko)`** vs **`Perjelas Semua Shipment`**, akordeon per toko, Copy WA AC/AM/Toko, **Copy Rekap WA**, serta klik baris shipment untuk edit di `TicketEditDrawer`.
  - **Drawer Edit Tiket (`TicketEditDrawer` -> `PATCH /api/tickets/[id]`):**
    - Copy nomor HP (`no_ac`, `no_am`, `no_toko` dari `master_toko`), edit status/kendala/atribut lapangan, simpan & lanjut ke tiket berikutnya (`Simpan & Tiket Berikutnya`).
  - **Empty State Pintar:** Jika tanggal yang dipilih tidak punya data, menampilkan tombol 1-klik `Lihat Data Terbaru (<latestAvailableDate>)`.

### Modul 4: Upload Data & Anti-Duplikat (`src/app/upload/`, `src/lib/upload/csv-excel-parser.ts`, `src/app/api/upload/`)
- **Upload Pesanan Harian (`TicketsUploader` + `POST /api/upload/tickets`):**
  - `tanggal` otomatis WIB hari ini (`getTodayDateWIB()`), `jam` otomatis jam sekarang WIB (`getCurrentHourWIB()`) dengan opsi **`Ubah Jam`** manual (`07.00` s/d `21.00` atau input bebas).
  - Di browser, baris tanpa `shipment` dihitung sebagai `skippedEmptyShipment` dan kembar `(tipe, shipment)` di file yang sama digabung menjadi `duplicateInFile`.
  - Di server API (`src/app/api/upload/tickets/route.ts`), sebelum menulis ke database:
    - Mengambil mapping `cabang -> pic_default` dari `master_cabang_pic` dan `kode_toko -> no_ac/no_am` dari `master_toko`.
    - Mengecek baris yang sudah ada di `monitoring_tickets` untuk `(tanggal, jam)` secara chunked (`120` shipment per query paralel) guna membedakan **3 kondisi**:
      1. `insertedCount` (**Baru Masuk**): belum ada di `(tanggal, jam, tipe, shipment)`.
      2. `updatedCount` (**Diperbarui**): sudah ada, namun ada perubahan nilai Pusat (`sla`, `status_order_pusat`, `pod_ac`, `apv_am`) atau kolom kosong toko/kontak/PIC yang terisi.
      3. `unchangedCount` (**Sudah Ada / Sama**): sudah ada di jam ini dengan isi identik $\rightarrow$ dilewati & tidak ditulis ke database.
    - Hanya baris Baru & Diperbarui (`toUpsert`) yang dikirim ke RPC **`bulk_smart_upsert_tickets`**, yang menjamin kolom kerja PIC (`status`, `kendala`, `kondisi_motor`, `jumlah_personil`, `nama_pejabat`, `grouping`, `status_konfirmasi_toko`, `input_pusat_bantuan`, `kategori_pusat_bantuan`, `input_admin_tools`, `gli`, `updated_by`, `updated_at`) **tidak pernah tertimpa**.
    - UI (`getSummaryMeta`) menampilkan banner khusus (merah jika semua duplikat di jam sama, kuning jika hanya update, biru jika campuran, hijau jika bersih baru) beserta 6 kotak angka dan solusi dalam bahasa awam + tombol `Ubah Jam & Upload Ulang`.
- **Upload Kontak AC & AM Bulanan (`ContactsUploader` + `POST /api/upload/contacts`):**
  - Khusus `super_admin`. Membandingkan isi `master_toko` yang sudah ada agar menampilkan jumlah **Toko Baru**, **Kontak Diperbarui**, **Sudah Sama (Dilewati)**, **Kembar di File**, dan **Kosong / Tidak Valid**.

### Modul 5: Panel Super Admin (`src/app/admin/`, `src/components/admin/`, `src/app/api/admin/`)
- **Tab `PIC & Reset PIN` (`users-tab.tsx`):** CRUD user `users_pic` & reset PIN.
- **Tab `Pembagian Cabang` (`branches-tab.tsx`):** Mengelola 28 cabang nasional (`REGION 1`–`REGION 5`, `koordinator`, `pic_utama`, `pic_default`) berdasarkan preset `NATIONAL_BRANCH_PRESET_2026` di `src/lib/admin/branch-preset.ts`, plus fitur **Terapkan ke Tiket Belum Dipetakan** (`apply_to_unmapped_tickets`).
- **Tab `Master Toko` (`stores-tab.tsx`):** Cari & edit `master_toko` secara paginasi.
- **Tab `Opsi Dropdown` (`dropdowns-tab.tsx`):** Kelola opsi di `dropdown_options`.
- **Tab `Data Lama (Storage)` (`cleanup-tab.tsx`):** Hapus histori `monitoring_tickets` sebelum tanggal tertentu.

---

## 5. Struktur Database Supabase (5 Tabel + 5 RPC Utama)

### Tabel
1. **`users_pic`** (`id`, `nama`, `pin_hash`, `role` [`pic` | `super_admin`], `is_active`, `created_at`)
2. **`master_cabang_pic`** (`id`, `cabang`, `region`, `koordinator`, `pic_utama`, `pic_default`)
3. **`master_toko`** (`kode_toko` PK, `nama_toko`, `no_toko`, `cabang` FK, `tipe_toko`, `nama_ac`, `no_ac`, `nama_am`, `no_am`, `updated_at`)
4. **`dropdown_options`** (`id`, `kategori`, `label`, `urutan`, `is_active`)
5. **`monitoring_tickets`** (`id`, `tanggal`, `jam`, `tipe`, `shipment`, `kode_toko`, `nama_toko`, `cabang`, `region`, `nama_konsumen`, `payment`, `status_order_pusat`, `order_type`, `ship_date`, `ship_hour`, `sla`, `nama_ac`, `no_ac`, `nama_am`, `no_am`, `pod_ac`, `apv_am`, `pic`, kolom kerja PIC `status` s/d `gli`, `updated_by`, `updated_at`) — dengan `UNIQUE (tanggal, jam, tipe, shipment)`.

### Fungsi RPC PostgreSQL
1. `get_pic_recap(p_tanggal, p_tipe, p_jam)` — Rekap pending & selesai per PIC.
2. `bulk_smart_upsert_tickets(p_rows)` — Upsert massal tanpa menimpa isian PIC.
3. `get_ticket_branches()` — Daftar cabang unik dari tiket & jumlah yang belum terpetakan.
4. `get_branch_store_stats(p_tanggal)` — Statistik total toko, toko DS, toko REG, total & pending tiket per cabang.
5. `get_monitoring_ac_recap(...)` & `get_monitoring_store_recap(...)` — Rekap server-side terpaginasi untuk tampilan `Per AC` & `Per Toko`.

---

## 6. Guardrail Free Tier & Keamanan yang Harus Selalu Dijaga AI

1. **JANGAN PERNAH** membuat query `SELECT *` tanpa batas pada `monitoring_tickets` atau `master_toko` — selalu gunakan paginasi (`range(from, to)`, maksimal `50`/`100`), `head: true`, atau RPC agregasi di database.
2. **JANGAN PERNAH** menyertakan `.env.local` atau folder `/DataPenting/` ke dalam commit Git (karena `/DataPenting/` berisi data CSV riil perusahaan & nomor kontak).
3. **JANGAN PERNAH** memanggil Supabase langsung dari komponen `"use client"` — semua query harus melewati Server Component atau Route Handler yang memvalidasi `requireSession()` / `requireSuperAdmin()`.
4. **JANGAN PERNAH** menaruh lebih dari ~150 item di dalam `.in(...)` query GET PostgREST (pecah per chunk `120–200` seperti di `/api/upload/tickets` dan `/api/upload/contacts`) agar tidak melewati batas panjang URL.

---

## 7. Panduan Cepat Memulai di AI Asisten Baru (Copy-Paste Prompt)

Saat Anda pindah ke laptop baru dan membuka folder proyek ini di AI asisten lain (Claude / Gemini / Cursor / Codex), Anda cukup kirim pesan awal seperti ini:

> *"Baca dulu `README.md`, `PROJECT_BOOK.md`, dan `AGENTS.md` agar kamu memahami arsitektur proyek Monitoring SAPA ini (Next.js 16.5.0, React 19, Supabase RPC, Neo-Brutalism Alfamart × AlfaGift, aturan Free Tier, dan kotak Bento `#01`–`#09`). Setelah paham, bantu saya mengerjakan: [tulis permintaan Anda di sini]. Jika ada perubahan kode, verifikasi dengan `tsc`, `lint`, `build`, lalu commit dan push ke `origin/main`."*
