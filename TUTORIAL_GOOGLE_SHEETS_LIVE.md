# Panduan Google Sheets Live Auto-Sync (Rolling 2 Hari)

Fitur ini menghubungkan backend Rust **`MONITORING-SAPA-Evo`** secara langsung ke **Google Sheets** menggunakan kredensial **Google Workspace Service Account** yang sudah aktif di Railway — **tanpa membebani kuota Egress Supabase** (data dibaca dari RAM `TicketDayCache` & `MasterCache`).

## 1. Struktur 6 Tab Otomatis (Strict Rolling 2 Hari: Hari Ini & Kemarin)

Setiap kali hari berganti (`00:00 WIB`) maupun setiap ada perubahan data, backend Rust membersihkan isi lama dan menulis ulang tepat **2 hari terakhir (`Hari Ini` & `Kemarin`)** sehingga data yang lebih dari 2 hari **terhapus otomatis** dan sheet tidak pernah membengkak:

| Tab | Fungsi Utama |
|---|---|
| **`01_DASHBOARD_HARI_INI`** | Ringkasan KPI Hari Ini (Utama), KPI Kemarin, Pengajuan `REQ BATAL`/`POD`, Rekap per PIC, dan Rekap per Cabang. |
| **`02_RESPON_HARI_INI`** | **Tab paling utama** — khusus pesanan **Hari Ini** yang sudah diisi Anak Toko / AC / AM (terbaru di atas), lengkap dengan link klik **`Chat AC` (WhatsApp)** & **`Lihat Bukti` (Google Drive)**. |
| **`03_RESPON_2HARI_ALL`** | Gabungan respon TemPad **Hari Ini + Kemarin** (auto-dedup per shipment, otomatis bersih > 2 hari). |
| **`04_PENGAJUAN_AC_AM`** | Antrean `REQ BATAL`, `TIDAK BISA POD`, dan pengajuan AC/AM 2 hari (`PENDING` paling atas) + status foto bukti + link Drive + link WA AC & AM. |
| **`05_BELUM_DIISI_AC`** | Daftar **AC yang belum merespons Hari Ini**, diurutkan dari SLA paling kritis & pending terbanyak, lengkap dengan link **Chat WA AC** dan **Link TemPad AC** siap klik. |
| **`06_LOG_SUBMIT_2HARI`** | Live feed kronologis seluruh submit masuk dari `tempad_submission_logs` (2 hari saja, terbaru di atas, maks 1.000 entri). |

> **Aman untuk Tab Pribadi Anda:** Backend hanya menyentuh 6 tab di atas. Jika Anda membuat tab baru sendiri (misal `Filter_Saya` atau `Pivot_Cabang`), tab tersebut **tidak akan pernah disentuh atau dihapus**.

---

## 2. Langkah Aktifkan (Cukup 1 Klik di Google Cloud Console)

Karena backend memakai **Service Account & scope `https://www.googleapis.com/auth/drive`** yang sama dengan Google Drive Bukti/Arsip (aman untuk Shared Drive maupun Domain-Wide Delegation tanpa ubah DWD):

1. Buka [Google Cloud Console](https://console.cloud.google.com/) pada project Service Account yang sama dengan `GOOGLE_SERVICE_ACCOUNT_JSON_BASE64`.
2. Masuk ke **APIs & Services → Library**.
3. Cari **`Google Sheets API`** → klik **ENABLE**.
4. *(Opsional)* Di Railway Service **`MONITORING-SAPA-Evo` → Variables**:
   - **Cara Paling Simpel (Auto-Create):** Tidak perlu tambah variabel apa pun! Server otomatis membuat 1 file bernama **`SAPA_Live_Monitoring_2Hari`** di dalam folder `GOOGLE_DRIVE_FOLDER_ID` Anda.
   - **Jika ingin memakai Spreadsheet tertentu yang sudah Anda buat:** Share spreadsheet tersebut ke `client_email` Service Account sebagai **Editor**, lalu isi variabel:
     ```env
     GOOGLE_SHEETS_SPREADSHEET_ID=isi_id_spreadsheet_dari_url
     ```
   - Variabel opsional lainnya:
     ```env
     GOOGLE_SHEETS_AUTO_SYNC=true
     GOOGLE_SHEETS_SPREADSHEET_NAME=SAPA_Live_Monitoring_2Hari
     GOOGLE_SHEETS_DEBOUNCE_SECONDS=15
     ```

---

## 3. Cara Akses Cepat dari Website & HP

- Di halaman `/monitoring` (`MONITORING-SAPA-Evo`), klik tombol hijau **`Sheets Live`** di pojok kanan atas (atau di dalam modal **`Respon Toko & AC/AM`** → tombol **`Buka Spreadsheet`** & **`Sync Sheets`**).
- Simpan/bookmark URL Google Sheet tersebut di HP (aplikasi Google Sheets) atau browser Anda — data otomatis diperbarui ~15 detik setelah ada submit baru di `TemPad-SAPA` atau update di HO!
