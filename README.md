# HO SAPA Monitoring — Alfamart × AlfaGift

> Aplikasi web internal **Head Office (HO) Alfamart & AlfaGift** untuk memantau pesanan **SAPA** kategori **DS (Darkstore)** dan **REG (Reguler)** dari 28+ cabang nasional, dilengkapi Menu Utama Bento Grid per PIC, rekap **Per AC / Per Toko / Per Shipment**, Smart Upload anti-duplikat, dan Panel Super Admin.

---

## Daftar Isi

1. [Fitur Utama](#-fitur-utama)
2. [Tech Stack & Versi](#-tech-stack--versi)
3. [Desain UI (Neo-Brutalism Alfamart × AlfaGift)](#-desain-ui-neo-brutalism-alfamart--alfagift)
4. [Setup di Laptop Baru](#-setup-di-laptop-baru)
5. [Skema & Urutan Migrasi SQL Supabase](#-skema--urutan-migrasi-sql-supabase)
6. [Struktur Direktori & Peta Kode](#-struktur-direktori--peta-kode)
7. [Daftar Route Halaman & API](#-daftar-route-halaman--api)
8. [Mekanisme Upload & Anti-Duplikat (Smart Upsert)](#-mekanisme-upload--anti-duplikat-smart-upsert)
9. [Arsitektur Hemat Kuota (Supabase Free Tier)](#-arsitektur-hemat-kuota-supabase-free-tier)
10. [Dokumentasi Lanjutan (`PROJECT_BOOK.md`)](#-dokumentasi-lanjutan-project_bookmd)

---

## ✨ Fitur Utama

### 1. Autentikasi PIN & Hak Akses (`pic` vs `super_admin`)
- Login cepat menggunakan **Nama PIC** + **PIN 4–6 digit** (disimpan terenkripsi dengan hash, sesi menggunakan JWT `jose` dalam `HttpOnly` cookie, dijaga oleh middleware [src/proxy.ts](src/proxy.ts)).
- Halaman `/login` otomatis mendeteksi apabila `users_pic` masih kosong dan menampilkan formulir pembuatan **Super Admin Pertama**.
- Dua peran akses:
  - **`pic` (Petugas / Anak Magang):** Menu Utama (`/`), Monitoring (`/monitoring`), dan Upload Pesanan Harian (`/upload`).
  - **`super_admin`:** Semua akses `pic` + Upload Master Kontak AC & AM Bulanan + Panel Admin (`/admin`) lengkap dengan kontrol pembagian cabang (`NEW PIC 2026`).

### 2. Menu Utama — Bento Grid Pribadi Per PIC (`/`)
Saat login, petugas langsung melihat dashboard **Bento Grid bernomor `#01` s/d `#09`** ([pic-bento-grid.tsx](src/components/home/pic-bento-grid.tsx)):
- **`#01` Ringkasan Antrean Saya:** Total pending, progres selesai (%), dan tombol cepat `Buka Monitoring Saya`.
- **`#02` Cabang yang Saya Pegang:** Daftar DC/Cabang milik PIC tersebut beserta jumlah toko aktif.
- **`#03` Pesanan DS vs REG Saya:** Perbandingan pesanan Darkstore vs Reguler milik PIC.
- **`#04` Data SLA Pending:** Menampilkan **7 kategori SLA** berurutan dari paling kritis:
  - **`7. > 12 Jam`** paling atas dengan sorotan **merah (`#E31E24`)** agar PIC segera menindaklanjuti pesanan lewat 12 jam.
  - **`6. > 6 Jam`**, **`5. > 2 Jam`**, **`4. > 1 Jam`**, **`3. > 45 Menit`**, **`2. > 30 Menit`**, **`1. < 30 Menit`**.
  - Setiap baris SLA bisa diklik untuk langsung membuka `/monitoring?pic=...&sla=...`.
- **`#05` Akses Cepat & Skala Nasional:** Ringkasan pending nasional dan tombol navigasi cepat.
- **`#06` – `#09` Slot Kosong Terstruktur:** Disiapkan bernomor agar mudah ditambahkan modul baru di masa depan.

### 3. Halaman Monitoring (`/monitoring`)
Dirancang untuk menangani **puluhan ribu baris pesanan harian** secara ringan:
- **3 Mode Tampilan:**
  1. **`Per AC` (Default):** Ringkasan per Area Coordinator (`nama_ac`, `cabang`, kontak WA, **Jumlah Toko**, **Total Shipment**, Pending/Selesai, SLA terberat, PIC).
  2. **`Per Toko`:** Ringkasan per toko (`kode_toko`, `nama_toko`, `cabang`, AC/AM, Total Shipment, Pending/Selesai, SLA terberat).
  3. **`Per Shipment`:** Daftar detail setiap shipment satu per satu (paginasi server-side 25 / 50 baris).
- **Popup Detail AC / Toko (`GroupDetailModal`):**
  - Klik baris AC atau Toko untuk membuka popup detail dengan tombol **`Persimpel (Per Toko)`** vs **`Perjelas Semua Shipment`**.
  - Tersedia tombol cepat **Copy WA AC / AM / Toko**, **Copy Rekap WA**, serta klik shipment mana saja untuk membuka **`TicketEditDrawer`**.
- **Panel Edit Cepat (`TicketEditDrawer`):**
  - Mengedit `status`, `kondisi_motor`, `jumlah_personil`, `nama_pejabat`, `kendala`, `grouping`, `status_konfirmasi_toko`, `input_pusat_bantuan`, `kategori_pusat_bantuan`, `input_admin_tools`, dan `gli`.
  - Tombol **`Simpan & Tiket Berikutnya`** dan pencatatan audit otomatis (`updated_by`, `updated_at`).
- **Lompat ke Tanggal Data Terbaru:** Jika tanggal hari ini belum memiliki upload, tersedia tombol 1-klik untuk pindah ke tanggal data terakhir di database.

### 4. Upload Data Pintar (`/upload`)
- **Parsing 100% di Browser** menggunakan SheetJS (`xlsx`) untuk `.csv`, `.xlsx`, dan `.xls` sebelum dikirim bertahap dalam batch `800` (pesanan) / `1000` (kontak).
- **Deteksi Otomatis DS & REG:** Nama toko berawalan `DS ...` otomatis masuk `DS`, lainnya `REG`.
- **Auto-Mapping PIC & Kontak:** Otomatis mengisi `pic` dari `master_cabang_pic` dan melengkapi `nama_ac`, `no_ac`, `nama_am`, `no_am` dari `master_toko` (sekaligus merapikan angka `0` di depan nomor HP yang terpotong Excel).
- **Laporan Hasil Upload Ramah Pengguna:** Membedakan secara jujur jumlah **Total Baris File**, **Baru Masuk**, **Diperbarui**, **Sudah Ada & Sama (Dilewati)**, **Kembar di File**, dan **Tidak Valid/Kosong**, lengkap dengan penjelasan penyebab dan tombol **Ubah Jam & Upload Ulang** bila seluruh data duplikat di jam yang sama.

### 5. Panel Super Admin (`/admin`)
Terdiri dari 5 tab terpadu:
1. **`PIC & Reset PIN`:** Tambah akun PIC/Magang/Super Admin, ubah role, aktif/nonaktif, dan reset PIN.
2. **`Pembagian Cabang`:** Kontrol pembagian 28 cabang nasional (`REGION 1`–`REGION 5`) sesuai standar `NEW PIC 2026`, termasuk tombol sinkronisasi preset nasional dan statistik jumlah toko per cabang (`get_branch_store_stats`).
3. **`Master Toko`:** Pencarian dan pengelolaan daftar `21.964+` toko beserta kontak Cug Toko / AC / AM.
4. **`Opsi Dropdown`:** Pengaturan terpusat isi dropdown Status, Kendala, Kondisi Motor, Grouping, dll.
5. **`Data Lama (Storage)`:** Hapus data tiket lama berdasarkan rentang tanggal agar kapasitas Free Tier tetap lega.

---

## 🛠 Tech Stack & Versi

| Lapisan | Teknologi |
|---|---|
| Framework | **Next.js `16.5.0`** (App Router, Turbopack, `cacheComponents: true`, `partialPrefetching: true`) |
| UI Library | **React `19.3.1`**, **Tailwind CSS `4.3.3`**, **Lucide React `1.87.0`**, **@tanstack/react-table `9.3.1`** |
| Database & RPC | **Supabase PostgreSQL** (`@supabase/supabase-js ^2.120.0`) |
| Autentikasi & Validasi | **jose `^6.2.19`** (JWT `HttpOnly`), **zod `^4.6.7`** |
| Parser Excel/CSV | **xlsx `^0.18.5`** (SheetJS client-side parsing) |
| Bahasa | **TypeScript `^5`** |

---

## 🎨 Desain UI (Neo-Brutalism Alfamart × AlfaGift)

- **Palet Warna:**
  - Kanvas Hangat: `#FFFDF5`
  - Alfamart Blue: `#00529B` (aksi utama & kartu utama `#01`)
  - Alfamart Red: `#E31E24` (peringatan kritis & SLA `7. > 12 Jam`)
  - Alfamart Yellow: `#FFD100` (sorotan aksi, tag Bento `#01–#09`, tombol buka)
  - Aksen Kontras: Border tegas `border-2 border-zinc-900` dengan bayangan solid `shadow-[3px_3px_0px_#18181B]`
- **Logo Resmi:** Tersimpan di `public/logos/` (`alfamart-logo.png`, `alfagift-logo.png`, `alfamart-alt.webp`).
- **Popup Panduan (`InfoPopup`):** Penjelasan panjang disembunyikan di balik tombol `Info` / `Cara Pakai` agar tampilan operasional tetap bersih dan ringan.

---

## 💻 Setup di Laptop Baru

### Prasyarat
- **Node.js 20+** (disarankan LTS) & npm
- Akun & Project **Supabase** (atau menggunakan kredensial project Supabase tim yang sudah ada)
- Git

### Langkah Instalasi

1. **Clone repositori**
   ```bash
   git clone https://github.com/sapamagang-max/MONITORING-SAPA-Evo.git
   cd MONITORING-SAPA-Evo
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Buat file `.env.local`** di root folder proyek (jangan pernah commit `.env.local` ke Git):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
   AUTH_SECRET=isi-dengan-string-acak-minimal-32-karakter
   ```
   > **Catatan:** Jangan menaruh kunci rahasia lain di repo. `.gitignore` sudah mengabaikan `.env*` dan `/DataPenting/`.

4. **Siapkan Database Supabase** *(lewati jika memakai database tim yang sudah aktif)*  
   Jalankan skrip SQL di **Supabase → SQL Editor** sesuai panduan pada bagian [Skema & Urutan Migrasi SQL Supabase](#-skema--urutan-migrasi-sql-supabase).

5. **Jalankan server development**
   ```bash
   npm run dev
   ```
   Buka [http://localhost:3000](http://localhost:3000). Jika ini database baru yang masih kosong, Anda akan langsung diarahkan ke formulir pembuatan akun **Super Admin** pertama.

6. **Perintah Verifikasi Kode (sebelum commit/deploy)**
   ```bash
   npx tsc --noEmit
   npm run lint
   npm run build
   ```
   > **Tips Windows PowerShell:** Jika `npm.ps1` terblokir ExecutionPolicy, gunakan `npm.cmd` dan `npx.cmd`.

---

## 🗄 Skema & Urutan Migrasi SQL Supabase

Seluruh file SQL berada di folder [`supabase/`](supabase/):

| File | Fungsi | Wajib untuk DB Baru? |
|---|---|---|
| [`supabase/001_init_schema.sql`](supabase/001_init_schema.sql) | Skema lengkap 5 tabel (`users_pic`, `master_cabang_pic`, `master_toko`, `dropdown_options`, `monitoring_tickets`), index performa, seed dropdown awal, dan fungsi RPC utama (termasuk `get_pic_recap`, `bulk_smart_upsert_tickets`, `get_ticket_branches`, `get_monitoring_ac_recap`, `get_monitoring_store_recap`) | **Wajib** |
| [`supabase/002_grant_service_role.sql`](supabase/002_grant_service_role.sql) | Memberi hak akses penuh (`GRANT`) schema `public` ke `service_role` | **Wajib** |
| [`supabase/003_add_no_toko_contacts.sql`](supabase/003_add_no_toko_contacts.sql) | Migrasi tambahan kolom `no_toko` & `updated_at` pada `master_toko` (sudah tergabung di `001`) | Untuk DB lama |
| [`supabase/004_sync_monitoring_columns.sql`](supabase/004_sync_monitoring_columns.sql) | Sinkronisasi kolom export Pusat (`payment`, `status_order_pusat`, `order_type`, `ship_date`, `ship_hour`) (sudah tergabung di `001`) | Untuk DB lama |
| [`supabase/005_admin_branch_helpers.sql`](supabase/005_admin_branch_helpers.sql) | Fungsi `get_ticket_branches()` untuk Panel Admin (sudah tergabung di `001`) | Untuk DB lama |
| [`supabase/006_branch_distribution.sql`](supabase/006_branch_distribution.sql) | Kolom `pic_utama` pada `master_cabang_pic` + fungsi RPC `get_branch_store_stats(DATE)` untuk statistik toko per cabang | **Wajib** |
| [`supabase/007_ac_store_monitoring_views.sql`](supabase/007_ac_store_monitoring_views.sql) | Fungsi RPC `get_monitoring_ac_recap` & `get_monitoring_store_recap` untuk mode tampilan `Per AC` & `Per Toko` (sudah tergabung di akhir `001`) | Untuk DB lama |

**Ringkasnya, untuk database Supabase baru yang benar-benar kosong**, cukup jalankan berurutan:
1. `001_init_schema.sql`
2. `006_branch_distribution.sql`
3. `002_grant_service_role.sql`

---

## 📁 Struktur Direktori & Peta Kode

```text
SistemSAPA/
├── AGENTS.md                        # Aturan Next.js 16.5.0 (dipertahankan otomatis oleh next dev)
├── GAMINI.md                        # Dokumen PRD & guardrail arsitektur awal proyek
├── PROJECT_BOOK.md                  # Buku handover teknis lengkap untuk developer & AI asisten lain
├── README.md                        # Dokumentasi utama repositori GitHub
├── next.config.ts                   # Konfigurasi Next.js (cacheComponents, partialPrefetching, Turbopack)
├── public/logos/                    # Asset logo resmi Alfamart & AlfaGift
├── supabase/                        # Kumpulan skrip SQL migrasi & RPC Supabase
└── src/
    ├── proxy.ts                     # Middleware auth Next.js 16 (pengganti middleware.ts)
    ├── types/database.ts            # Definisi tipe TypeScript tabel & data
    ├── app/
    │   ├── page.tsx                 # Menu Utama (Bento Grid PIC #01–#09)
    │   ├── login/page.tsx           # Login PIN / Setup Super Admin pertama
    │   ├── monitoring/page.tsx      # Halaman Monitoring (Per AC / Per Toko / Per Shipment)
    │   ├── upload/page.tsx          # Halaman Upload CSV/Excel Pesanan & Kontak AC/AM
    │   ├── admin/page.tsx           # Panel Super Admin
    │   └── api/                     # Route Handlers REST API (Auth, Monitoring, Upload, Admin)
    ├── components/
    │   ├── home/                    # Komponen Bento Grid (#01–#09)
    │   ├── dashboard/               # FilterBar, PicRecapBar, MonitoringDashboard, GroupDetailModal, TicketEditDrawer
    │   ├── upload/                  # TicketsUploader, ContactsUploader, UploadWorkspace
    │   ├── admin/                   # UsersTab, BranchesTab, StoresTab, DropdownsTab, CleanupTab
    │   ├── auth/                    # LoginPinForm, SetupFirstAdminForm
    │   ├── layout/                  # AppHeader (Navigasi & Logout)
    │   └── ui/                      # Komponen Neo-Brutalism (Button, Badge, Card, AlertBanner, InfoPopup, InfoTip)
    └── lib/
        ├── auth/                    # Session JWT (jose) & PIN hashing
        ├── dashboard/               # Query awal & konstanta SLA_OPTIONS / STANDARD_HOURS
        ├── home/                    # Query agregasi Bento Grid (getPicBentoSummary)
        ├── admin/                   # Preset 28 cabang nasional (NATIONAL_BRANCH_PRESET_2026)
        ├── upload/                  # Parser Excel/CSV client-side (csv-excel-parser.ts)
        ├── supabase/                # Supabase admin client & health check
        ├── error-messages.ts        # Penerjemah error ramah pengguna (apa salahnya + solusinya)
        ├── help-content.ts          # Konten popup panduan tiap halaman
        └── utils.ts                 # Helper format tanggal WIB, jam WIB, kelas CSS
```

---

## 🔌 Daftar Route Halaman & API

### Halaman Aplikasi
- `/` — Menu Utama Bento Grid PIC (protected)
- `/login` — Masuk dengan Nama PIC + PIN / Setup Super Admin Pertama
- `/monitoring` — Dashboard Monitoring (`?pic=...&sla=...`)
- `/upload` — Upload Pesanan Per Jam & Update Kontak AC/AM
- `/admin` — Panel Super Admin (`?tab=users|branches|stores|dropdowns|cleanup`)

### Endpoint API (`src/app/api/`)
- **Auth:** `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/setup-admin`
- **Monitoring:**
  - `GET /api/monitoring/grouped` — Rekap server-side `Per AC` & `Per Toko` + paginasi
  - `GET /api/monitoring/group-detail` — Daftar toko & shipment untuk Popup Detail AC/Toko
  - `GET /api/tickets` — Daftar tiket `Per Shipment` terpaginasi + rekap PIC
  - `PATCH /api/tickets/[id]` — Simpan pembaruan status, kendala, dan detail penanganan PIC
- **Upload:**
  - `POST /api/upload/tickets` — Deduplikasi batch, pemetaan PIC/kontak, komparasi duplikat, dan Smart Upsert
  - `POST /api/upload/contacts` — Upsert Master Kontak Toko (`master_toko`) dengan deteksi baru/update/sama (Super Admin only)
- **Admin (Super Admin only):**
  - `GET/POST/PATCH /api/admin/users`
  - `GET/POST/PATCH/DELETE /api/admin/branches`
  - `GET/POST/PATCH /api/admin/stores`
  - `GET/POST/PATCH/DELETE /api/admin/dropdowns`
  - `GET/POST /api/admin/cleanup`

---

## 🔄 Mekanisme Upload & Anti-Duplikat (Smart Upsert)

1. **Deduplikasi di Browser:** Baris di dalam 1 file yang sama dengan kombinasi `(tipe, shipment)` kembar otomatis digabung menjadi 1 (mengambil baris terakhir) dan dihitung sebagai *Kembar di File*. Baris tanpa nomor `shipment` dilewati dan dihitung sebagai *Tidak Valid / Kosong*.
2. **Kunci Unik Database:** Tabel `monitoring_tickets` memiliki constraint `UNIQUE (tanggal, jam, tipe, shipment)`.
3. **Deteksi Perubahan Sebelum Tulis DB:**
   - Upload di **`tanggal` + `jam` berbeda** $\rightarrow$ dicatat sebagai sesi tarikan jam baru.
   - Upload di **`tanggal` + `jam` sama**:
     - **Baru Masuk:** Belum ada di jam tersebut $\rightarrow$ ditambahkan.
     - **Diperbarui:** Sudah ada di jam tersebut dan ada perubahan dari Pusat (`sla`, `status_order_pusat`, `pod_ac`, `apv_am`) atau pengisian kolom toko/kontak/PIC yang sebelumnya kosong $\rightarrow$ diperbarui **tanpa menimpa kolom kerja PIC** (`status`, `kendala`, `kondisi_motor`, `jumlah_personil`, `nama_pejabat`, `grouping`, `status_konfirmasi_toko`, `input_pusat_bantuan`, `kategori_pusat_bantuan`, `input_admin_tools`, `gli`, `updated_by`, `updated_at`).
     - **Sudah Ada & Sama Persis:** Semua kolom sama persis $\rightarrow$ dilewati dan **tidak menulis ulang ke database**, lalu ditampilkan dengan peringatan yang jelas di UI.

---

## 🛡 Arsitektur Hemat Kuota (Supabase Free Tier)

- **Tidak ada `SELECT *` tanpa batas:** Seluruh query tabel monitoring memakai paginasi `25` / `50` baris atau agregasi `COUNT(*)` / `head: true` langsung di PostgreSQL melalui RPC.
- **Parsing file berat di browser:** File CSV/XLSX 40.000+ baris dibaca di browser user (memanfaatkan RAM lokal), hanya data bersih yang dikirim dalam batch kecil ke API.
- **Semua akses database lewat server Next.js (`service_role`):** Klien/browser tidak pernah memanggil Supabase secara langsung, sehingga keamanan dan kontrol RBAC terjaga penuh di server.

---

## 📘 Dokumentasi Lanjutan (`PROJECT_BOOK.md`)

Jika Anda memindahkan proyek ini ke **laptop baru** atau **bekerja bersama AI coding assistant lain**, baca atau referensikan file **[`PROJECT_BOOK.md`](PROJECT_BOOK.md)** yang berisi buku panduan arsitektur menyeluruh, konvensi teknis Next.js 16.5.0 + React 19, daftar aturan bisnis, serta template prompt agar AI lain langsung nyambung dengan konteks proyek ini.
