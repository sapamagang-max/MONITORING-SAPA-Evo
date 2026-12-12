# Panduan Setup & Edit Project SAPA di Komputer Windows (Plus Setup Otomatis untuk AI)

Dokumen ini menjelaskan semua software yang wajib diinstal di **Windows 10 / 11** agar Anda (dan asisten AI di komputer Windows) bisa mengedit frontend **Next.js** maupun backend **Rust**, melakukan build, dan push ke GitHub untuk kedua repository yang saling terhubung:

1. `https://github.com/sapamagang-max/MONITORING-SAPA-Evo.git` *(Website HO Monitoring + Master `backend-rust`)*
2. `https://github.com/sapamagang-max/TemPad-SAPA.git` *(Website Lapangan Toko & AC/AM)*

> [!IMPORTANT]
> Kedua folder **wajib diletakkan berdampingan di dalam 1 folder induk yang sama**, misalnya:
> - `C:\Users\<NamaAnda>\Documents\WebTIMSAPAMagang\MONITORING-SAPA-Evo`
> - `C:\Users\<NamaAnda>\Documents\WebTIMSAPAMagang\TemPad-SAPA`
>
> Alasannya: script sinkronisasi backend Rust (`scripts/sync-rust-backend.ps1` / `.sh`) menyalin `backend-rust` ke `..\TemPad-SAPA\backend-rust`, dan mode dual lokal membaca `..\TemPad-SAPA\out`.

---

## 1. Software Apa Saja yang Perlu Diinstal di Windows?

| No | Software | Fungsi Utama | Wajib? |
|---:|---|---|---|
| 1 | **Git for Windows** (`Git.Git`) | Clone/pull/push repo GitHub + menyediakan **Git Bash** (agar script `.sh` juga bisa jalan) | **Wajib** |
| 2 | **Node.js LTS (v20 / v22)** (`OpenJS.NodeJS.LTS`) | Menjalankan `npm install`, `npm run dev`, `npm run build` untuk Next.js 16 + React 19 | **Wajib** |
| 3 | **Visual Studio 2022 C++ Build Tools** (`Microsoft.VisualStudio.2022.BuildTools`) | Menyediakan MSVC linker (`link.exe`) & Windows SDK — **tanpa ini, Rust gagal compile crate seperti `ring`, `sqlx`, dan `tokio` di Windows!** | **Wajib** |
| 4 | **Rustup (`rustc` & `cargo`)** (`Rustlang.Rustup`) | Toolchain Rust (`stable-x86_64-pc-windows-msvc`) untuk compile `backend-rust` | **Wajib** |
| 5 | **GitHub CLI (`gh`)** (`GitHub.cli`) | Login GitHub praktis dari terminal Windows (`gh auth login`) tanpa repot token manual | Disarankan |
| 6 | **Docker Desktop for Windows** (`Docker.DockerDesktop`) | Mengetes image container Linux persis seperti Railway di lokal | Opsional |
| 7 | **VS Code / Antigravity IDE** | Editor & AI coding assistant di Windows | Disarankan |

---

## 2. Cara Tercepat (Otomatis 1 Perintah PowerShell)

Sudah tersedia skrip otomatis **[`setup-windows.ps1`](./setup-windows.ps1)** di root repo `MONITORING-SAPA-Evo`.

Jika Anda sudah clone atau sudah download file `setup-windows.ps1`, buka **PowerShell (Run as Administrator jika perlu untuk VS Build Tools)** lalu jalankan:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1
```

Atau jika komputer Windows benar-benar masih kosong dari awal, jalankan langkah ini di PowerShell:

```powershell
# 1. Instal Git terlebih dahulu jika belum ada
winget install --id Git.Git -e --accept-package-agreements --accept-source-agreements

# Tutup & buka ulang PowerShell jika perintah `git` belum dikenal, lalu:
mkdir "$env:USERPROFILE\Documents\WebTIMSAPAMagang" -Force
cd "$env:USERPROFILE\Documents\WebTIMSAPAMagang"
git clone https://github.com/sapamagang-max/MONITORING-SAPA-Evo.git
cd MONITORING-SAPA-Evo

# 2. Jalankan installer otomatis seluruh environment (VS Build Tools + Rust + Node + Clone TemPad-SAPA + npm install + Build Check)
powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1
```

Setelah VS C++ Build Tools & Rust selesai diinstal pertama kali, **tutup dan buka ulang PowerShell** sekali agar `PATH` baru terbaca penuh.

---

## 3. Prompt Siap Pakai untuk Diberikan ke AI di Komputer Windows

Salin dan berikan teks di bawah ini ke **AI di komputer Windows Anda** (Anda juga bisa melampirkan file `PANDUAN_SETUP_WINDOWS.md` atau `setup-windows.ps1`):

````text
Tolong siapkan environment development di komputer Windows ini untuk 2 project SAPA yang saling terhubung:
1. https://github.com/sapamagang-max/MONITORING-SAPA-Evo.git
2. https://github.com/sapamagang-max/TemPad-SAPA.git

Langkah yang harus Anda kerjakan secara otomatis:
1. Buat folder induk `Documents\WebTIMSAPAMagang` dan clone kedua repo di atas secara berdampingan di dalamnya (`MONITORING-SAPA-Evo` dan `TemPad-SAPA` harus sejajar).
2. Jalankan `setup-windows.ps1` dari dalam folder `MONITORING-SAPA-Evo` dengan perintah:
   `powershell -ExecutionPolicy Bypass -File .\setup-windows.ps1`
   (Pastikan Git, Node.js LTS, Visual Studio C++ Build Tools / MSVC linker `link.exe`, Rustup `stable-x86_64-pc-windows-msvc`, dan `gh` CLI terinstal).
3. Jika `winget` baru saja menginstal Rust atau VS Build Tools sehingga `PATH` belum terbaca di terminal lama, refresh PATH environment sesi PowerShell lalu verifikasi `git --version`, `node -v`, `npm -v`, `rustc --version`, dan `cargo --version`.
4. Pastikan file `.env` di `MONITORING-SAPA-Evo\backend-rust\.env` sudah ada (salin dari `.env.example` jika belum ada), lalu beritahu saya variabel rahasia mana saja yang perlu saya tempelkan (`DATABASE_URL`, `HO_AUTH_SECRET`, `TEMPAD_AUTH_SECRET`, dan opsi Google Drive jika dipakai).
5. Verifikasi `npx tsc --noEmit` & `npm run build` di kedua folder, serta `cargo check` di `MONITORING-SAPA-Evo\backend-rust`. Jangan commit file `.env` atau JSON key rahasia ke Git.
````

---

## 4. Pengisian File Rahasia (`.env`) Setelah Setup

File `.env` **tidak pernah di-upload ke GitHub** demi keamanan. Salin nilai variabel berikut dari **Railway Variables** atau dari file `.env` di Mac Anda ke `MONITORING-SAPA-Evo\backend-rust\.env`:

```env
# WAJIB pakai Transaction Pooler Supabase (port 6543) + parameter statement cache 0
DATABASE_URL=postgresql://postgres.<project-ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:6543/postgres
PG_STATEMENT_CACHE_CAPACITY=0
PG_MAX_CONNECTIONS=15
PG_MIN_CONNECTIONS=1

# Samakan dengan Railway agar token login kompatibel
HO_AUTH_SECRET=isi-secret-ho-anda
TEMPAD_AUTH_SECRET=isi-secret-tempad-anda

# Mode lokal Windows menjalankan HO (:8080) + TemPad (:8081) sekaligus
APP_MODE=dual
COOKIE_SECURE=false
HO_BIND=0.0.0.0:8080
TEMPAD_BIND=0.0.0.0:8081
HO_STATIC_DIR=../out
TEMPAD_STATIC_DIR=../../TemPad-SAPA/out

# Opsional: aktifkan hanya jika ingin uji upload foto bukti Google Drive dari Windows
# GOOGLE_DRIVE_FOLDER_ID=1UVYQkU1rK-qma-jsj8TodzeElbNIhuuv
# GOOGLE_SERVICE_ACCOUNT_JSON_BASE64=...
```

> [!TIP]
> Jika sebelumnya Anda memiliki file JSON Google Service Account (`sapa-workspace-storage-*.json`) atau `.env` di Mac, pindahkan lewat Flashdisk / Google Drive pribadi / salin langsung dari Railway — **jangan pernah di-push ke GitHub**.

---

## 5. Alur Kerja Edit & Run Harian di Windows

### Menjalankan Lokal (Full Stack Rust + UI Statis)
Setiap kali selesai mengedit tampilan frontend (`src/`), build ulang static export terlebih dahulu lalu jalankan server Rust:

```powershell
# 1. Build frontend HO (menghasilkan folder out/)
cd "$env:USERPROFILE\Documents\WebTIMSAPAMagang\MONITORING-SAPA-Evo"
npm run build

# 2. Build frontend TemPad-SAPA jika ada perubahan di TemPad (menghasilkan folder out/)
cd "$env:USERPROFILE\Documents\WebTIMSAPAMagang\TemPad-SAPA"
npm run build

# 3. Jalankan backend Rust lokal (otomatis melayani HO di :8080 & TemPad di :8081)
cd "$env:USERPROFILE\Documents\WebTIMSAPAMagang\MONITORING-SAPA-Evo\backend-rust"
cargo run --release
```

Buka browser di Windows:
- **HO Monitoring**: `http://localhost:8080`
- **TemPad-SAPA**: `http://localhost:8081`

### Sinkronisasi Saat Mengubah Backend Rust (`backend-rust/`)
Kedua repository berbagi kode Rust yang sama di `backend-rust/`. Jika Anda mengedit file Rust di `MONITORING-SAPA-Evo\backend-rust`, wajib sinkronkan ke `TemPad-SAPA\backend-rust` sebelum commit & push ke GitHub:

```powershell
cd "$env:USERPROFILE\Documents\WebTIMSAPAMagang\MONITORING-SAPA-Evo"
powershell -ExecutionPolicy Bypass -File .\scripts\sync-rust-backend.ps1
```

### Cek Login Git & Push ke GitHub dari Windows
Jika baru pertama kali push dari komputer Windows:

```powershell
# Login mudah lewat browser menggunakan GitHub CLI:
gh auth login
gh auth setup-git

# Atur identitas Git lokal:
git config --global user.name "Nama Anda"
git config --global user.email "email-github@anda.com"
```

Setelah itu Anda tinggal edit, `git status` (pastikan tidak ada `.env` atau `.json` kredensial), `git add`, `git commit`, dan `git push origin main` di masing-masing repo — Railway akan otomatis men-deploy pembaruannya.
