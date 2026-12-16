# Draf Pembahasan & Blueprint Teknis: Opsi A — Ekstensi Chrome "1-Klik / Terjadwal" di Laptop PIC (Auto-Tarik Data Looker Studio)

> **Status Dokumen:** Draf Diskusi Aktif (*Living Document*) — **Masih dapat berubah & disesuaikan** sesuai hasil pembahasan lanjutan mengenai detail email karyawan, link dashboard Looker Studio, struktur tabel, serta kebijakan operasional tim. Belum ada perubahan kode produksi untuk fitur ini.

---

## 1. Latar Belakang & Alasan Memilih Opsi A

Saat ini proses pembaruan data Monitoring SAPA dilakukan dengan membuka Dashboard **Google Looker Studio** menggunakan akun **email domain karyawan/perusahaan** (yang dipinjamkan pada laptop PIC), melakukan export data (~4.000–5.000 baris per tarikan tiap jam), lalu mengunggah file hasil export ke menu `/upload` ([tickets-uploader.tsx](src/components/upload/tickets-uploader.tsx)).

Secara arsitektur, kita tidak bisa langsung menyuruh server **Railway** (`backend-rust`) atau **Google Apps Script** menarik data Looker Studio dari luar karena:
1. Dashboard Looker Studio diproteksi oleh akun **Google Workspace perusahaan** (domain khusus karyawan, SSO internal, kemungkinan 2FA/MFA, atau pembatasan perangkat/IP).
2. Memindahkan cookie login atau kredensial email karyawan ke server pihak ketiga (Railway) berisiko tinggi secara keamanan maupun kebijakan IT perusahaan.

**Mengapa Opsi A (Ekstensi Chrome di Laptop PIC) paling realistis saat ini?**
- Ekstensi berjalan **langsung di browser Google Chrome pada laptop PIC yang memang sudah login secara sah** memakai email karyawan tersebut.
- Tidak perlu membobol, mem-bypass login, ataupun menyimpan password akun karyawan di server Railway.
- Ekstensi bisa memanfaatkan jalur API upload yang sudah ada (`POST /api/upload/tickets`) lengkap dengan sistem deduplikasi 1 baris per shipment per hari dan pencatatan `jam_history`.

---

## 2. Gambaran Arsitektur Opsi A (End-to-End)

Sebelumnya, repositori ini sudah memiliki pengalaman & fondasi Ekstensi Chrome Manifest V3 di [extensions/extensions/sapa-whatsapp-tab/](extensions/extensions/sapa-whatsapp-tab/manifest.json) yang berkomunikasi dengan web Monitoring SAPA melalui [extension-bridge.ts](src/lib/wa/extension-bridge.ts).

Untuk fitur **Auto-Tarik Looker Studio**, kita bisa memilih salah satu pendekatan kemasan ekstensi (akan diputuskan nanti):
- **Pendekatan 1 (Terpisah — Direkomendasikan):** Membuat ekstensi khusus bernama misalnya **`SAPA • Auto Tarik Looker Studio`** supaya permission sensitif seperti `downloads`, `tabs`, `alarms`, dan akses `https://lookerstudio.google.com/*` terisolasi dari ekstensi WhatsApp.
- **Pendekatan 2 (Digabung):** Menambahkan modul baru ke ekstensi `sapa-whatsapp-tab` agar PIC hanya menginstal 1 ekstensi. *(Catatan: perlu update permission di `manifest.json` dan semua PIC harus update ulang ekstensinya).*

### Diagram Alur Kerja Opsi A

```mermaid
flowchart TD
    A["Trigger: Tombol 1-Klik PIC atau Alarm Terjadwal (chrome.alarms)"] --> B["Cek Profil & Sesi Browser Chrome"]
    B --> C{"Sesi Email Karyawan & Dashboard Valid?"}
    C -- "Belum Login / Kena SSO / 2FA" --> D["Stop & Notifikasi Desktop ke PIC agar Login Manual"]
    C -- "Sudah Login & Report Terbuka" --> E["Buka / Fokus Tab Link Dashboard Looker Studio"]
    E --> F["Tunggu Data Chart/Tabel Selesai Render + Cek Filter"]
    F --> G["Trigger Export Data (CSV / Excel) via UI atau Download Listener"]
    G --> H["Tangkap File Download via chrome.downloads (Tanpa Buka Explorer)"]
    H --> I["Parse File menjadi JSON Baris (Menyamakan Parser csv-excel-parser.ts)"]
    I --> J{"Validasi Jumlah Baris & Header Kolom Aman?"}
    J -- "Anomali / 0 Baris / Kolom Berubah" --> K["Batalkan Upload & Tampilkan Error Jelas ke PIC"]
    J -- "Valid" --> L["Kirim Batch ke POST /api/upload/tickets (800 baris/batch)"]
    L --> M["Backend Rust Dedup & Update SLA + Jam History + Catat upload_logs"]
    M --> N["Notifikasi Berhasil ke PIC (Jumlah Insert / Update / Jam Tarikan)"]
```

### Komponen Utama dalam Ekstensi Manifest V3
1. **Popup & Halaman Pengaturan (`popup.html` / `options.html`)**
   - Tombol utama **"Tarik & Upload Sekarang (1-Klik)"**.
   - Saklar **Auto-Sync Terjadwal** (`ON` / `OFF`) beserta daftar jam target (mis. per jam `07.00`–`21.00 WIB`).
   - Pengaturan **Link Dashboard Looker Studio** (tersimpan lokal di `chrome.storage.local` / `sync`, tidak di-hardcode di GitHub publik).
   - Indikator status sesi Monitoring SAPA (PIC yang login) dan status akses Looker Studio.
2. **Background Service Worker (`background.js`)**
   - Mengelola jadwal otomatis via `chrome.alarms` agar tetap memicu tarikan meski tab Monitoring sedang ditutup (selama browser Chrome dengan profil tersebut terbuka).
   - Membuka/mengaktifkan tab Looker Studio di latar belakang atau tab tersembunyi.
   - Mendengarkan event unduhan (`chrome.downloads.onCreated` & `onChanged`) untuk menangkap file hasil export sebelum menumpuk di folder `Downloads` Windows.
   - Mengatur pengiriman chunk JSON ke backend Railway (`https://monitoring-sapa-evo-production.up.railway.app/api/upload/tickets` atau URL dev lokal).
3. **Content Script Khusus Looker Studio (`looker-content.js`)**
   - Aktif hanya pada pola URL `https://lookerstudio.google.com/reporting/*`.
   - Mendeteksi apakah halaman sedang dialihkan ke `accounts.google.com` (sesi habis) atau sudah masuk ke halaman laporan.
   - Menunggu indikator loading komponen Looker Studio selesai.
   - Menjalankan otomasi klik menu export atau membaca state halaman sesuai konfigurasi selector/URL.
4. **Parser & Normalizer Data**
   - Menyamakan aturan header & normalisasi kolom dengan [csv-excel-parser.ts](src/lib/upload/csv-excel-parser.ts) (kolom `shipment`, `kode_toko`, `nama_toko`, `cabang`, `region`, `nama_konsumen`, `payment`, `status_order_pusat`, `order_type`, `ship_date`, `ship_hour`, `sla`, `nama_ac`, `no_ac`, `nama_am`, `no_am`, `pod_ac`, `apv_am`) sehingga tidak ada perbedaan format antara upload manual dan upload via ekstensi.

---

## 3. Pembahasan Detail: Akun Email Karyawan & Profil Chrome

Bagian ini sangat krusial karena akses ke Looker Studio bergantung penuh pada email karyawan berdomain khusus (mis. `@sat.co` / domain perusahaan lain).

### 3.1. Pemisahan Profil Chrome (Multi-Profile Isolation)
- Di Windows, Google Chrome mendukung fitur **Profile** (misal: *Profil 1: Pribadi* vs *Profil 2: Kerja / Email Karyawan*).
- Ekstensi sebaiknya diinstal **hanya pada Profil Chrome yang memang login email karyawan** agar:
  1. Tidak mencampur cookie pribadi PIC dengan sesi kerja.
  2. Ketika PIC memakai browser pribadi, alarm scheduler tidak gagal terus-menerus karena akun tidak punya akses Looker.
- Alternatif jika PIC membuka Chrome profil kerja sekaligus membuka tab Monitoring SAPA di profil yang sama: ekstensi akan mengecek dua sesi sekaligus:
  - **Sesi 1 (Sumber Data):** Login Google Workspace karyawan di `lookerstudio.google.com`.
  - **Sesi 2 (Tujuan Upload):** Sesi login PIC HO di `monitoring-sapa-evo` (`ho_token` cookie atau API Key khusus PIC yang tersimpan di pengaturan ekstensi).

### 3.2. Validasi Akun & Penanganan Sesi Kedaluwarsa (SSO / 2FA)
- Ekstensi **tidak boleh dan tidak akan pernah** menyimpan password akun Google karyawan ataupun mengakali halaman login / CAPTCHA / 2FA.
- Sebelum melakukan tarikan, ekstensi mengecek kondisi halaman:
  - Jika URL ter-redirect ke `accounts.google.com` atau muncul pesan Google *"You need access / Request access"* (artinya Chrome sedang salah akun Google atau sesi SSO perusahaan habis):
    - Jadwal tarikan pada siklus tersebut langsung **berhenti dengan aman** (*fail-safe*).
    - Ekstensi memunculkan notifikasi Windows (`chrome.notifications`): *"Sesi email karyawan Looker Studio kedaluwarsa / salah akun. Silakan buka tab Looker dan login ulang."*
  - Jika akun Google yang login lebih dari 1 akun dalam 1 profil Chrome (*Multi-Login Google*, misal `authuser=0` adalah Gmail pribadi dan `authuser=1` adalah email karyawan):
    - Link dashboard dapat dikonfigurasi memakai parameter **`?authuser=emailkaryawan@...`** atau ekstensi membaca parameter akun yang benar agar tidak nyasar ke Gmail pribadi!

### 3.3. Skenario Pemakaian Email antar PIC (Pagi / Siang / Banyak Laptop)
Karena tim anak magang/PIC bekerja bergiliran (shift Pagi & Siang atau per region), ada beberapa hal terkait email yang perlu disepakati nanti:
- **Skenario 1 — 1 Email Karyawan Dipinjam Bergantian di Laptop Piket:** Cukup instal ekstensi di laptop yang sedang piket, atau sinkronkan jadwal piket dengan status aktif/nonaktif auto-sync di masing-masing laptop.
- **Skenario 2 — Beberapa Laptop Login Email yang Sama Bersamaan:** Perlu mekanisme *Lock / Anti-Tabrakan* di backend agar kedua laptop tidak sama-sama men-download dan meng-upload data jam yang sama secara bersamaan.

### 3.4. Daftar Pertanyaan Lanjutan (Untuk Dibahas Nanti Soal Email)
- [ ] Domain email karyawan persisnya apa (mis. `@sat.co.id` atau lainnya) dan apakah selalu diletakkan di profil Chrome terpisah atau multi-account (`authuser`)?
- [ ] Berapa lama rata-rata masa aktif login email karyawan di Chrome sebelum diminta login ulang / re-auth SSO / verifikasi OTP?
- [ ] Apakah ada pembatasan akses dari email tersebut (misal hanya boleh dibuka di jaringan Wi-Fi/VPN kantor, atau bisa dari mana saja)?
- [ ] Saat jadwal shift Pagi & Siang, berapa laptop yang aktif login akun tersebut secara bersamaan?

---

## 4. Pembahasan Detail: Link Dashboard Looker Studio & Struktur Pengambilan Data

Bagian ini membahas bagaimana ekstensi berinteraksi dengan **link Dashboard Looker Studio** yang berisi data pesanan harian.

### 4.1. Anatomi Link Dashboard Looker Studio
Umumnya URL Looker Studio berbentuk seperti:
```text
https://lookerstudio.google.com/reporting/<REPORT_ID>/page/<PAGE_ID>
```
Atau kadang membawa parameter filter (*URL Parameters / Bookmark Link*):
```text
https://lookerstudio.google.com/reporting/<REPORT_ID>/page/<PAGE_ID>?params=...&authuser=1
```

**Hal Penting Soal Link Dashboard:**
1. **Keamanan Link:** Link report perusahaan **tidak perlu dan jangan di-hardcode di kode sumber repositori GitHub**. Link dimasukkan lewat halaman **Pengaturan Ekstensi** di laptop PIC (atau disimpan di konfigurasi server backend yang hanya bisa diakses admin HO terotentikasi).
2. **Stabilitas Filter via Link:** Jika di dashboard ada filter (misalnya filter tanggal, status pending, atau wilayah nasional), Looker Studio punya fitur *"Enable viewer settings in report link"* / *Bookmark link*. Jika link yang disimpan sudah mengandung state filter default yang benar, ekstensi tidak perlu lagi repot mengklik dropdown filter satu per satu setiap kali menarik data.
3. **Refresh Data di Looker Studio:** Kadang cache Looker Studio belum mengambil data jam terbaru jika hanya membuka tab lama. Ekstensi perlu menekan tombol **"Refresh data"** milik Looker Studio (atau me-reload URL report dengan parameter segar) dan menunggu sampai seluruh tabel selesai dimuat sebelum melakukan export.

### 4.2. Perbandingan 3 Teknik Penarikan Data dari Halaman Dashboard
Saat link dashboard sudah terbuka dan data tampil, ada 3 cara teknis untuk mengambil datanya (akan dipilih setelah kita mengecek langsung struktur dashboard saat diskusi nanti):

| Teknik | Cara Kerja | Kelebihan | Kekurangan / Risiko |
| :--- | :--- | :--- | :--- |
| **1. Auto-Export CSV / Excel via Menu Tabel (`chrome.downloads`)** *(Paling Direkomendasikan untuk Fase Awal)* | Ekstensi menemukan elemen tabel data di Looker Studio -> memicu klik menu opsi tabel (`More` / titik tiga) -> pilih `Export` -> `CSV` atau `Excel` -> menangkap file yang terdownload otomatis di background -> parse & upload ke SAPA. | - Format kolom 100% identik dengan tarikan manual.<br>- Tidak kena limitasi virtual scroll (semua ~4.600 baris ikut terexport).<br>- Kompatibel langsung dengan logika `csv-excel-parser.ts`. | - Bergantung pada struktur tombol UI Looker Studio (jika Google mengubah class tombol Export, selector di ekstensi perlu diperbarui).<br>- File sementara sempat masuk antrean download browser (bisa dihapus otomatis dari riwayat download setelah terupload jika diinginkan). |
| **2. Network Payload / Response Intercept** | Ekstensi menyadap respons request `batchedData` / query internal Looker Studio saat tabel dimuat di tab. | - Sangat cepat, tidak perlu klik menu UI atau mendownload file fisik ke disk. | - Format JSON internal Looker Studio kompleks/terobfuskasi.<br>- Jika tabel Looker Studio melakukan paginasi server (hanya memuat 100 atau 500 baris per halaman), payload awal belum tentu berisi seluruh ~4.600 baris. |
| **3. DOM Scraping Langsung dari Tabel HTML** | Membaca teks `<tr>` / `<td>` langsung dari DOM halaman Looker Studio. | - Sederhana untuk tabel kecil (< 100 baris). | - **Tidak disarankan** untuk data 4.000+ baris karena Looker Studio memakai *virtual scrolling* (baris di bawah layar tidak dirender di DOM) dan sangat lambat/rentan terpotong. |

### 4.3. Penanganan Tabel & Multi-Halaman
Beberapa dashboard Looker Studio memiliki lebih dari 1 tabel (misalnya: *Tabel DS vs Tabel REG*, atau *Page 1: Ringkasan, Page 2: Detail Shipment*). Ekstensi dapat dirancang mendukung daftar target tarikan (*Target List*), misalnya:
- Target 1: `URL Page Detail All Order` -> `Tabel Utama`
- Target 2 *(jika terpisah)*: `URL Page DS` & `URL Page REG` -> digabung sebelum dikirim ke `/api/upload/tickets`.

### 4.4. Daftar Pertanyaan Lanjutan (Untuk Dibahas Nanti Soal Link Dashboard)
- [ ] Apakah dashboard target hanya terdiri dari **1 halaman & 1 tabel utama**, atau ada beberapa tab/halaman/tabel terpisah (mis. DS dan REG dipisah)?
- [ ] Format export apa yang tersedia & biasa dipakai dari Looker Studio tersebut: **CSV**, **CSV (Excel)**, atau **Google Sheets**?
- [ ] Apakah setiap kali membuka link dashboard harus menekan tombol **"Refresh data"** (ikon petir/panah memutar di pojok kanan atas Looker) atau otomatis menarik data terbaru?
- [ ] Apakah ada **filter tanggal / cabang / status** yang wajib diset manual sebelum Export, atau tampilan bawaan link sudah langsung siap di-export?
- [ ] Kira-kira berapa lama waktu loading Looker Studio dari membuka link sampai tabel ~4.600 baris selesai tampil dan siap di-export (apakah 5 detik, 15 detik, atau >30 detik)?

---

## 5. Pembahasan Detail: Mekanisme "1-Klik", Penjadwalan, & Anti-Bentrok

### 5.1. Dua Mode Operasi Ekstensi
1. **Mode 1 — Tombol "1-Klik Tarik & Upload" (Semi-Otomatis / Paling Aman Saat Awal):**
   - PIC cukup membuka Chrome (di mana email karyawan sudah login) dan klik **1 tombol** di popup ekstensi (atau dari tombol shortcut di halaman `/upload` Monitoring SAPA).
   - Ekstensi otomatis membuka link Looker -> tunggu render -> export -> parse -> upload ke server -> lapor ringkasan *(mis. "Jam 09.00: 120 data baru, 4.310 data diperbarui SLA-nya")*.
   - PIC tidak perlu lagi klik-klik download, mencari file di folder `Downloads`, memilih jam di web, dan drag-drop file secara manual.

2. **Mode 2 — Jadwal Otomatis (`Auto-Schedule` per Jam):**
   - PIC mengaktifkan saklar **Auto-Tarik** dan menentukan jam target (misal setiap menit ke-02 pada jam `07.02, 08.02, 09.02, ..., 21.02 WIB`).
   - Selama laptop menyala dan Chrome terbuka, `chrome.alarms` membangunkan Service Worker ekstensi untuk melakukan penarikan & upload otomatis, lalu mengirim notifikasi desktop hasil upload.
   - Cocok diaktifkan bertahap setelah Mode 1-Klik terbukti stabil 100% selama beberapa hari.

### 5.2. Perlindungan Anti-Bentrok & Integrasi dengan Backend Rust
Karena beberapa PIC bisa saja sama-sama menginstal ekstensi, kita harus mencegah skenario *"Laptop A dan Laptop B sama-sama auto-upload jam 09.00 pada detik yang sama"*:
- **Integrasi Jadwal & Lock di Backend:** Sebelum ekstensi memulai penarikan ke Looker Studio, ekstensi memanggil endpoint ringan (misal rencana: `POST /api/upload/auto-claim` atau pengecekan status tarikan terakhir di jam aktif). Jika jam `09.00` baru saja di-upload dalam 5–10 menit terakhir oleh PIC lain (atau sedang diklaim laptop lain), laptop kedua otomatis melewati siklus itu (kecuali jika PIC menekan **Paksa Tarik 1-Klik Manual**).
- **Idempoten di Level Database:** Berkat pembaruan `supabase/019_single_row_per_shipment_per_day.sql` dan `supabase/022_sla_escalation_upgrade.sql` yang sudah berjalan di sistem saat ini, data pengiriman yang sama dalam 1 hari tidak akan menjadi baris duplikat; hanya `jam_history` dan eskalasi `sla` terbarunya yang diperbarui.
- **Penandaan Sumber Upload (`upload_logs`):** Setiap upload dari ekstensi akan membawa flag sumber (misalnya `AUTO_CHROME_EXT` atau `1CLICK_CHROME_EXT`) di samping `MANUAL_WEB`, sehingga di rekap upload PIC tetap terlihat jelas siapa dan jam berapa tarikan masuk.

### 5.3. Validasi Keamanan Data Sebelum Upload (Guardrails)
Ekstensi **dilarang** melakukan upload buta jika hasil export Looker Studio bermasalah:
- **Cek Ukuran & Jumlah Baris Minimum:** Jika file hasil tarikan ternyata hanya `0` baris atau jauh lebih sedikit dari ambang wajar (mis. `< 10` baris akibat dashboard masih loading/kena filter kosong), batalkan upload dan beri peringatan ke PIC.
- **Cek Header Wajib:** Pastikan kolom kunci seperti `shipment` (atau alias resminya di parser) benar-benar ditemukan sebelum dikirim ke `/api/upload/tickets`.
- **Timeout & Retry Terbatas:** Jika Looker Studio gagal memuat karena jaringan lambat, tunggu maksimal misal 60–90 detik lalu batalkan dengan pesan yang jelas (jangan melakukan spam refresh ke server Google).

---

## 6. Batasan Keamanan & Kebijakan Operasional

1. **Tidak Menyimpan Kredensial Google:** Ekstensi tidak meminta, membaca, atau menyimpan username/password akun `@sat.co` / email karyawan. Autentikasi sepenuhnya mengandalkan sesi normal yang dibuka PIC di Chrome.
2. **Tidak Membypass Kontrol Akses:** Jika Google meminta 2FA, verifikasi perangkat, atau CAPTCHA, ekstensi berhenti dan meminta tindakan manusia (PIC).
3. **Rahasia URL Internal:** Link Looker Studio serta token PIC tidak ditulis statis di dalam kode repository GitHub; keduanya dikonfigurasi melalui UI pengaturan ekstensi (atau disuplai terproteksi setelah PIC login ke Monitoring SAPA).
4. **Kill-Switch / Tombol Jeda Cepat:** Selalu tersedia tombol Pause di popup ekstensi maupun saklar server (jika diperlukan) untuk mematikan fitur terjadwal seketika tanpa harus uninstall ekstensi.

---

## 7. Agenda & Checklist Diskusi Berikutnya

Saat kita melanjutkan pembahasan nanti, berikut poin-poin yang akan kita finalisasi bersama sebelum mulai membuat prototipe kode:

| No | Topik Pembahasan | Detail yang Perlu Dicek / Disepakati | Status |
| :--- | :--- | :--- | :--- |
| 1 | **Email Karyawan & Profil Chrome** | Domain email, mekanisme login (profil terpisah vs multi-account), dan seberapa sering sesi logout | *Menunggu Diskusi* |
| 2 | **Link & Struktur Dashboard Looker** | Berapa halaman/tabel yang ditarik, apakah perlu klik "Refresh data", dan apakah link membawa parameter filter | *Menunggu Diskusi* |
| 3 | **Format File & Mapping Kolom** | Output Looker (`.csv` / `.xlsx`) dan kecocokan 100% dengan `csv-excel-parser.ts` | *Menunggu Diskusi* |
| 4 | **Kemasan Ekstensi** | Gabung ke ekstensi WA (`sapa-whatsapp-tab`) atau buat ekstensi baru terpisah khusus Auto-Tarik Data | *Menunggu Diskusi* |
| 5 | **Jadwal & Role PIC** | Jam operasional alarm otomatis (per jam / per shift) + aturan anti-tabrakan antar laptop PIC | *Menunggu Diskusi* |
| 6 | **Tahap Uji Coba** | Uji coba bertahap dengan Mode **1-Klik Manual** lebih dulu sebelum menyalakan **Auto-Schedule** | *Belum Dimulai* |

---

*Catatan: Silakan tambahkan catatan langsung di dokumen ini atau diskusikan poin mana pun (email, link dashboard, tombol export Looker, dan jam kerja piket) pada sesi berikutnya sebelum implementasi dimulai.*
