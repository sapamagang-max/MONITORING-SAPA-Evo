# Product Requirements Document (PRD): Sistem Monitoring SAPA

Dokumen ini berfungsi sebagai spesifikasi produk sekaligus panduan arsitektur (*context file*) untuk pengembangan aplikasi **Sistem Monitoring SAPA (DS & REG)** menggunakan pendekatan *Vibe Coding*.

---

## 1. Ringkasan & Tujuan Proyek

* **Latar Belakang:** Operasional monitoring harian pada spreadsheet `MONITORING SAPA 3` semakin lambat akibat penumpukan tab harian (`DS` & `REG`), rentan terjadi salah ketik (*typo*) saat pengeditan bersamaan, dan tidak efisien saat memfilter ribuan baris data per jam.
* **Solusi:** Aplikasi web dashboard monitoring berbasis **Next.js (App Router) + Supabase (PostgreSQL)** yang super ringan, menggunakan login PIN sederhana, mendukung upload massal Excel/CSV per jam, serta menyediakan form edit terstruktur.
* **Target Utama:**
  1. Waktu muat dashboard harian dan kartu rekap PIC kurang dari 1 detik.
  2. Menjaga konsumsi di bawah batas **Vercel Free Tier** dan **Supabase Free Tier (500 MB Database, 5 GB Egress/bulan)**.
  3. Melindungi data isian PIC agar tidak tertimpa saat data per jam di-upload ulang (*Smart Upsert*).

---

## 2. Tech Stack & Strategi Hemat Kuota

| Layer | Teknologi | Peran |
| :--- | :--- | :--- |
| **Framework** | Next.js (App Router) + TypeScript | Fullstack framework, Server Components, Server Actions, native di Vercel. |
| **UI & Styling** | Tailwind CSS + shadcn/ui + Lucide Icons | Komponen ringan dan konsisten (Table, Sheet/Drawer, Select, Badge, Switch). |
| **Tabel & Form** | TanStack Table + React Hook Form + Zod | Pagination cepat dan validasi input ketat. |
| **Excel/CSV Parser** | `xlsx` (SheetJS) / `papaparse` | Parsing dilakukan di sisi browser (*client-side*) untuk menghemat eksekusi serverless Vercel. |
| **Database** | Supabase (PostgreSQL Free Tier) | Penyimpanan relasional dengan *composite index* dan *bulk upsert*. |
| **Autentikasi** | Custom PIN Auth (Hash + `jose` JWT di HttpOnly Cookie) | Login ringan berbasis Nama + PIN (4–6 digit) tanpa overhead email/password. |

### Aturan Wajib Hemat Kuota (Free Tier Guardrails)
1. **Dilarang `SELECT *` tanpa batas:** Tabel monitoring wajib memakai *server-side pagination* (default 25 atau 50 baris per halaman) dengan filter default **Tanggal Hari Ini**.
2. **Agregasi di Database:** Kartu rekap PIC wajib dihitung menggunakan query SQL `GROUP BY pic` atau Supabase RPC Function, bukan dengan menarik seluruh baris ke client lalu dihitung di JavaScript.
3. **Cache & Revalidate:** Simpan data referensi (`master_cabang_pic`, daftar PIC, opsi dropdown) di cache Next.js dan jalankan `revalidatePath` hanya saat terjadi mutasi data atau upload baru.

---

## 3. Panduan Coding untuk AI (Vibe Coding Standards)

* **Modular & Terpisah:** Pisahkan logika bisnis, query database, validasi Zod, dan komponen UI ke dalam file-file terpisah yang ringkas dan mudah dirawat.
* **Clean Code:** Tulis kode TypeScript yang rapi dengan penamaan variabel/fungsi yang jelas tanpa komentar inline berlebihan.
* **Keamanan Sisi Server:** Validasi sesi cookie dan role (`pic` vs `super_admin`) wajib dilakukan di Server Actions / Route Handlers, bukan hanya menyembunyikan tombol di UI.
* **Konsistensi Data:** Semua input kategorikal wajib mengacu pada tabel opsi dropdown di database agar tidak ada perbedaan penulisan teks.

---

## 4. Sistem Keamanan & Hak Akses (RBAC)

* **Mekanisme Login:** Pilih Nama PIC dari daftar + masukkan PIN (4–6 digit).
* **Sesi:** Disimpan dalam *HttpOnly, Secure Cookie* dengan masa aktif 12 jam (menyesuaikan durasi shift).

| Fitur / Modul | Role: `pic` (PIC / Anak Magang) | Role: `super_admin` |
| :--- | :---: | :---: |
| Lihat Dashboard & Filter Semua Tiket (DS & REG) | Ya | Ya |
| Edit Status, Kendala, & Konfirmasi Semua Tiket | Ya | Ya |
| Upload Data Excel/CSV Per Jam (DS & REG) | Ya | Ya |
| Kelola User & Reset PIN PIC/Magang | Tidak | Ya |
| Kelola Master Toko (Tambah/Edit/Import) | Tidak | Ya |
| Atur Pembagian Cabang / Region ke PIC (`Customize PIC`) | Tidak | Ya |
| Kelola Opsi Dropdown (Status, Grouping, Kategori, dll.) | Tidak | Ya |
| Hapus / Arsipkan Data Lama | Tidak | Ya |

> **Audit Trail:** Karena PIC dapat membantu mengedit tiket milik PIC lain, setiap penyimpanan form otomatis mencatat `updated_by` (nama user yang login) dan `updated_at`.

---

## 5. Arsitektur Database (Supabase PostgreSQL)

Seluruh tab harian spreadsheet (`DS` dan `REG`) digabung ke dalam satu tabel utama (`monitoring_tickets`), sedangkan data referensi dipisahkan ke tabel master untuk menghemat *storage*.

### A. `users_pic`
Menyimpan akun login PIC, anak magang, dan Super Admin.
* `id` (`UUID`, Primary Key)
* `nama` (`TEXT`, Unique, Not Null) — contoh: `SYAIFUL`, `ABRAR`, `JENIFER`, `APRIL`
* `pin_hash` (`TEXT`, Not Null)
* `role` (`TEXT`, Not Null, default `'pic'`) — nilai: `'pic'` | `'super_admin'`
* `is_active` (`BOOLEAN`, default `true`)
* `created_at` (`TIMESTAMPTZ`, default `now()`)

### B. `master_cabang_pic`
Menggantikan tab `NEW PIC 2026` untuk pemetaan otomatis Cabang/Region ke PIC saat upload.
* `id` (`SERIAL`, Primary Key)
* `cabang` (`TEXT`, Unique, Not Null) — contoh: `DC PEKANBARU`, `DC CIKOKOL`
* `region` (`TEXT`) — contoh: `REGION 1`, `Reg 5 HSS`
* `koordinator` (`TEXT`) — contoh: `SUKO`, `RIDWAN`, `ERLANGGA`
* `pic_default` (`TEXT`) — nama PIC yang bertanggung jawab atas cabang tersebut

### C. `master_toko`
Data referensi toko nasional untuk pencarian dan auto-lookup.
* `kode_toko` (`TEXT`, Primary Key) — contoh: `1AJX`, `Q935`
* `nama_toko` (`TEXT`, Not Null)
* `cabang` (`TEXT`, References `master_cabang_pic(cabang)`)
* `tipe_toko` (`TEXT`) — `'DS'` | `'REG'`
* `nama_ac`, `no_ac`, `nama_am`, `no_am` (`TEXT`)

### D. `dropdown_options`
Menyimpan daftar pilihan dropdown agar Super Admin bisa menambah/mengubah opsi tanpa deploy ulang kode.
* `id` (`SERIAL`, Primary Key)
* `kategori` (`TEXT`, Not Null) — contoh: `'status'`, `'kondisi_motor'`, `'grouping'`, `'status_konfirmasi'`, `'input_pusat_bantuan'`, `'kategori_pusat_bantuan'`, `'input_admin_tools'`
* `label` (`TEXT`, Not Null)
* `urutan` (`INTEGER`, default `0`)
* `is_active` (`BOOLEAN`, default `true`)

### E. `monitoring_tickets`
Tabel utama pengganti seluruh tab harian DS dan REG.
* **Identitas & Waktu:**
  * `id` (`BIGSERIAL`, Primary Key)
  * `tanggal` (`DATE`, Not Null)
  * `jam` (`TEXT`, Not Null) — contoh: `07.00`, `09.00`, `11.00`
  * `tipe` (`TEXT`, Not Null) — `'DS'` | `'REG'`
* **Data Hasil Upload (Mentah dari Excel/CSV):**
  * `shipment` (`TEXT`, Not Null)
  * `kode_toko` (`TEXT`)
  * `nama_toko` (`TEXT`)
  * `cabang` (`TEXT`)
  * `region` (`TEXT`)
  * `nama_konsumen` (`TEXT`)
  * `sla` (`TEXT`) — contoh: `6. > 6 Jam`, `7. > 12 Jam`
  * `nama_ac`, `no_ac`, `nama_am`, `no_am` (`TEXT`)
  * `pod_ac`, `apv_am` (`TEXT`)
  * `pic` (`TEXT`) — otomatis dipetakan dari `master_cabang_pic.pic_default` saat upload
* **Data Operasional (Diisi/Diedit PIC):**
  * `status` (`TEXT`, default `'Belum'`)
  * `kondisi_motor` (`TEXT`)
  * `jumlah_personil` (`INTEGER`)
  * `nama_pejabat` (`TEXT`)
  * `kendala` (`TEXT`)
  * `grouping` (`TEXT`)
  * `status_konfirmasi_toko` (`TEXT`)
  * `input_pusat_bantuan` (`TEXT`)
  * `kategori_pusat_bantuan` (`TEXT`)
  * `input_admin_tools` (`TEXT`)
  * `gli` (`BOOLEAN`, default `false`)
* **Audit:**
  * `updated_by` (`TEXT`)
  * `updated_at` (`TIMESTAMPTZ`, default `now()`)

### F. Index & Constraint Kritis
1. **Anti-Duplikat:** `UNIQUE (tanggal, jam, tipe, shipment)`
2. **Composite Index Filter:** `INDEX idx_monitoring_filter ON monitoring_tickets (tanggal DESC, tipe, jam, pic, status)`
3. **Search Index:** `INDEX idx_monitoring_shipment ON monitoring_tickets (shipment)` dan `INDEX idx_monitoring_kode_toko ON monitoring_tickets (kode_toko)`

---

## 6. Spesifikasi Fitur MVP & UX

### 6.1. Halaman Login PIN (`/login`)
* Form minimalis di tengah layar: pilih Nama PIC + input 4–6 digit PIN numerik.
* Auto-submit saat digit terakhir dimasukkan, lalu redirect ke `/`.

### 6.2. Dashboard Monitoring Utama (`/`)
1. **Baris Kartu Rekap PIC (Pengganti Baris Atas Sheet):**
   * Deretan kartu ringkas horizontal per PIC.
   * Menampilkan: **Nama PIC**, **Jumlah Pending (Belum Selesai)** dengan warna mencolok, dan **Total Tiket**.
   * **Interaktif:** Klik kartu PIC langsung memfilter tabel ke tiket milik PIC tersebut; klik ulang untuk reset.
2. **Filter Bar Cepat (Sticky):**
   * Date Picker (default Hari Ini).
   * Toggle Tipe: `Semua` | `DS` | `REG`.
   * Dropdown Filter: `Jam`, `SLA`, `Status`, `PIC`.
   * Search bar cepat: `Shipment`, `Kode Toko`, atau `Nama Toko`.
3. **Tabel Monitoring Ringkas:**
   * Menampilkan kolom esensial agar bebas *horizontal scroll* berlebihan: `Jam`, `Tipe`, `Toko (Kode & Nama)`, `Cabang`, `Shipment`, `SLA`, `PIC`, `Status`, dan cuplikan `Kendala`.

### 6.3. Edit Tiket: Slide-Over Drawer (Cepat & Minim Typo)
* Klik baris tiket mana saja untuk membuka **Drawer** di sisi kanan layar tanpa meninggalkan tabel.
* **Header Drawer (Read-Only):** Detail Shipment, Nama Konsumen, SLA, Toko, Cabang, serta tombol sekali klik **Copy No AC / No AM**.
* **Form Edit Terstruktur:**
  * Dropdown terstandarisasi untuk `Status`, `Kondisi Motor`, `Grouping`, `Status Konfirmasi Toko`, `Input Pusat Bantuan`, `Kategori Pusat Bantuan`, dan `Input Admin Tools`.
  * Switch/Toggle untuk `GLI`.
  * Input angka untuk `Jumlah Personil`.
  * Input teks/textarea untuk `Nama Pejabat` dan `Kendala`.
* **Navigasi Cepat:** Tombol **"Simpan"** dan **"Simpan & Tiket Berikutnya"** agar PIC dapat menyelesaikan antrean tiket secara berurutan tanpa menutup panel.

### 6.4. Modul Upload Excel/CSV Per Jam (`/upload`)
* Dapat diakses oleh `pic` dan `super_admin`.
* Input metadata: **Tanggal**, **Jam Update**, dan **Tipe (`DS`/`REG`)**.
* Drag & drop file `.xlsx` atau `.csv` yang diproses langsung di browser.
* **Auto-Mapping PIC:** Sistem mencocokkan kolom `Cabang` dari file dengan `master_cabang_pic` untuk mengisi kolom `pic` secara otomatis.
* **Preview Validasi:** Menampilkan jumlah baris siap upload dan mendeteksi kolom yang kosong/tidak cocok sebelum dikirim.
* **Smart Upsert:**
  * Jika `(tanggal, jam, tipe, shipment)` belum ada -> **INSERT** baris baru.
  * Jika sudah ada -> **UPDATE** hanya pada kolom mentah (`sla`, `pod_ac`, `apv_am`) dan **dilarang menimpa** kolom isian PIC (`status`, `kendala`, `grouping`, dll.).

### 6.5. Panel Super Admin (`/admin`)
Khusus role `super_admin`, terdiri dari 4 tab manajemen:
1. **PIC & PIN:** Tambah/edit user, ubah role, reset PIN, dan aktif/nonaktifkan akun.
2. **Pembagian Cabang:** Atur relasi `Cabang`, `Region`, `Koordinator`, dan `PIC Default`.
3. **Master Toko:** Cari, tambah, edit, dan import massal data toko nasional.
4. **Opsi Dropdown:** Tambah, urutkan, atau nonaktifkan pilihan dropdown form tiket.

---

## 7. Roadmap Eksekusi Vibe Coding

Kerjakan secara berurutan per tahap agar kode tetap bersih dan mudah diuji:

1. **Tahap 1 — Fondasi & Database:** Inisialisasi Next.js + Tailwind + shadcn/ui, jalankan script SQL migrasi 5 tabel, index, dan RPC rekap PIC di Supabase.
2. **Tahap 2 — Autentikasi PIN & RBAC:** Implementasi `/login`, verifikasi PIN + cookie *HttpOnly*, serta `middleware.ts` untuk proteksi rute `pic` dan `super_admin`.
3. **Tahap 3 — Modul Upload Excel/CSV & Smart Upsert:** Bangun halaman `/upload` dengan parser client-side (`xlsx`), auto-mapping PIC, preview validasi, dan API *bulk upsert*.
4. **Tahap 4 — Dashboard Monitoring & Slide-Over Drawer:** Bangun `/` dengan kartu rekap PIC interaktif, filter bar, tabel terpaginasi, serta Drawer edit tiket dengan fitur *Simpan & Tiket Berikutnya*.
5. **Tahap 5 — Panel Super Admin & Deploy:** Bangun 4 tab di `/admin`, lakukan pengujian kuota/performa, lalu deploy ke Vercel.