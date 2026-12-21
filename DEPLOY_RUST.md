# Panduan Deploy Railway & Lokal — SAPA Rust Unified Architecture

Arsitektur baru menggabungkan frontend statis (`out/`) dan backend Rust **Axum + SQLx + RAM `MasterCache`** menjadi container ringan **tanpa proses Node.js di runtime (~25–45 MB RAM)**.

> **Catatan tentang Vercel**: Arsitektur Rust + RAM Cache + Koneksi Pool PostgreSQL langsung ini **tidak cocok untuk Vercel Free** (karena Vercel berbasis serverless per-request tanpa RAM menetap). Dengan **Railway** (termasuk paket Free/Trial 1 bulan), container Rust terus hidup sehingga RAM cache (`master_toko` 21k+, cabang, PIC, dropdown) & pool PostgreSQL tetap hangat, memberikan respons **< 5–30 ms**.

---

## Bagian 1 — Wajib Pertama Kali: Jalankan Migrasi SQL `015` di Supabase

1. Buka **Supabase Dashboard → SQL Editor → New Query**.
2. Salin seluruh isi file `supabase/015_performance_snapshot_and_indexes.sql`.
3. Klik **Run** (pastikan muncul `Success`).
   - *Migrasi ini sudah diperbaiki (meng-quote kolom `"grouping"`) dan bersifat idempoten/aman untuk data lama.*

---

## Bagian 2 — Cara Menjalankan di Lokal (Laptop/Mac)

Error yang sebelumnya muncul (`DATABASE_URL wajib diisi` dan `backend-rust/.env not found`) terjadi karena file `backend-rust/.env` belum dibuat.

### Opsi A — Langsung Pakai Binary Rust (Paling Cepat)
1. Buat file `.env` di folder `backend-rust/`:
   ```bash
   cd MONITORING-SAPA-Evo/backend-rust
   cp .env.example .env
   ```
2. Buka `MONITORING-SAPA-Evo/backend-rust/.env` dan isi **3 baris wajib**:
   - `DATABASE_URL`: Ambil dari **Supabase Dashboard → Connect → Transaction pooler (URI, port `6543`)**.
     *(Contoh: `postgres://postgres.xxxx:[PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?sslmode=require`)*
   - `HO_AUTH_SECRET`: Isi dengan `AUTH_SECRET` lama (atau minimal 32 karakter acak).
   - `TEMPAD_AUTH_SECRET`: Isi dengan `TEMPAD_AUTH_SECRET` lama (atau minimal 32 karakter acak).
   - `COOKIE_SECURE=false` *(wajib `false` untuk `http://localhost`!)*.
3. Jalankan server Rust dari folder `backend-rust`:
   ```bash
   ./target/release/sapa-backend
   ```
   *(Atau `cargo run --release` jika ada perubahan kode Rust).*
4. Buka di browser:
   - **Portal HO**: `http://localhost:8080`
   - **Portal TemPad-SAPA**: `http://localhost:8081`

### Opsi B — Docker Compose Lokal
Pastikan `backend-rust/.env` sudah dibuat seperti langkah di atas, lalu jalankan perintah dari folder **`MONITORING-SAPA-Evo/`** (bukan di dalam `backend-rust/`):
```bash
cd MONITORING-SAPA-Evo
docker compose up -d --build
```

---

## Bagian 3 — Tutorial Lengkap Deploy ke Railway (Gratis 1 Bulan / Trial)

Karena `MONITORING-SAPA-Evo` dan `TemPad-SAPA` berada di 2 repo GitHub terpisah, **keduanya sudah disiapkan `Dockerfile` + `railway.toml` mandiri** (`APP_MODE=ho` & `APP_MODE=tempad`). Anda cukup membuat **1 Project di Railway** dengan **2 Service**.

### Persiapan Git Push
Pastikan semua perubahan terbaru di kedua folder sudah di-commit & di-push ke GitHub masing-masing (`MONITORING-SAPA-Evo` dan `TemPad-SAPA`). *(Folder `node_modules/`, `.next/`, `out/`, dan `backend-rust/target/` otomatis diabaikan oleh `.gitignore` dan `.dockerignore`.)*

---

### Step 1 — Buat Project & Service Pertama (Portal HO `MONITORING-SAPA-Evo`)
1. Login ke [railway.app](https://railway.app) menggunakan GitHub Anda.
2. Klik **New Project → Deploy from GitHub repo**.
3. Pilih repository **`MONITORING-SAPA-Evo`**.
4. Railway otomatis membaca `Dockerfile` + `railway.toml` dan langsung mulai build.
5. Klik service tersebut → masuk ke tab **Variables → Raw Editor**, lalu tempel variabel berikut:
   ```env
   APP_MODE=ho
   DATABASE_URL=postgres://postgres.xxxx:PASSWORD@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?sslmode=require
   PG_STATEMENT_CACHE_CAPACITY=0
   PG_MAX_CONNECTIONS=8
   PG_MIN_CONNECTIONS=0
   PG_ACQUIRE_TIMEOUT_SECONDS=20
   PG_IDLE_TIMEOUT_SECONDS=90
   PG_MAX_LIFETIME_SECONDS=600
   HO_AUTH_SECRET=isi_secret_ho_minimal_32_karakter_sama_seperti_dulu
   TEMPAD_AUTH_SECRET=isi_secret_tempad_minimal_32_karakter
   CACHE_REFRESH_SECONDS=300
   STORE_REFRESH_SECONDS=1800
   RAILWAY_CACHE_DIR=/data
   COOKIE_SECURE=true
   ```
   > **Sangat Disarankan (0 Egress saat Restart/Redeploy):** Pasang **Railway Volume** pada service HO dengan Mount Path **`/data`**. Dengan `RAILWAY_CACHE_DIR=/data`, `master_toko` (21k+ toko) dan hari historis dipulihkan langsung dari disk Volume lalu cukup dicek header 32-byte ke Supabase!
6. Masuk ke tab **Settings → Networking → Public Networking → Generate Domain**.
   - Domain aktif saat ini: `https://monitoring-sapa-evo-production.up.railway.app`

---

### Step 2 — Buat Service Kedua di Project yang Sama (`TemPad-SAPA`)
1. Di halaman Canvas Project Railway yang sama, klik kanan ruang kosong (atau tombol **+ Create**) → **GitHub Repo**.
2. Pilih repository **`TemPad-SAPA`**.
3. Masuk ke tab **Variables → Raw Editor** pada service TemPad ini, isi:
   ```env
   APP_MODE=tempad
   DATABASE_URL=postgres://postgres.xxxx:PASSWORD@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?sslmode=require
   PG_STATEMENT_CACHE_CAPACITY=0
   PG_MAX_CONNECTIONS=6
   PG_MIN_CONNECTIONS=0
   PG_ACQUIRE_TIMEOUT_SECONDS=20
   PG_IDLE_TIMEOUT_SECONDS=90
   PG_MAX_LIFETIME_SECONDS=600
   HO_AUTH_SECRET=isi_secret_ho_minimal_32_karakter_sama_seperti_dulu
   TEMPAD_AUTH_SECRET=isi_secret_tempad_minimal_32_karakter
   CACHE_REFRESH_SECONDS=300
   STORE_REFRESH_SECONDS=1800
   RAILWAY_CACHE_DIR=/data
   COOKIE_SECURE=true
   ```
   *(Catatan: `DATABASE_URL` menggunakan database Supabase yang sama persis dengan Service HO. Pasang juga **Railway Volume** di `/data` agar `master_toko` 21k+ toko tidak perlu ditarik ulang tiap redeploy).*
4. Masuk ke tab **Settings → Networking → Public Networking → Generate Domain**.
   - Domain aktif saat ini: `https://tempad-sapa-production.up.railway.app`

---

### Step 3 — Hubungkan Link TemPad Toko di Portal HO
1. Kembali ke Service 1 (**`MONITORING-SAPA-Evo`**) → tab **Variables**.
2. Tambahkan 1 variabel:
   ```env
   NEXT_PUBLIC_TEMPAD_URL=https://tempad-sapa-production.up.railway.app
   ```
   *(Ganti dengan domain asli Service TemPad dari Step 2).*
3. Klik **Redeploy** pada Service HO agar tombol **"Copy Link TemPad Toko"** di panel edit HO mengarah ke URL Railway baru.

---

### Step 4 — Verifikasi
1. Cek healthcheck di browser:
   - `https://domain-ho.up.railway.app/api/health` → harus mengembalikan `"ok": true, "engine": "rust-axum-sqlx"` serta jumlah `stores`, `branches`, `users` di RAM cache.
   - `https://domain-tempad.up.railway.app/api/health` → harus mengembalikan `"ok": true, "engine": "rust-axum-sqlx"`.
2. Cek pemakaian RAM di tab **Metrics** Railway — tiap service Rust biasanya hanya memakan **~25–45 MB RAM** dan tetap responsif di bawah 30 ms tanpa cold start lambat!

---

## Tips Penting Saat Update Kode Rust di Masa Depan
Jika Anda mengubah kode di `MONITORING-SAPA-Evo/backend-rust/src`, jalankan skrip sinkronisasi sebelum `git push` kedua repo:
- **Windows (PowerShell):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\scripts\sync-rust-backend.ps1
  ```
- **macOS / Linux:**
  ```bash
  ./scripts/sync-rust-backend.sh
  ```
