# Tutorial Update & Publikasi Ekstensi Chrome **SAPA • Gunakan Tab WhatsApp (v1.6.0)**

Dokumen ini memandu Anda langkah demi langkah untuk:
1. Menguji ekstensi secara langsung di Google Chrome lokal (Mode Developer / Load Unpacked).
2. Meng-upload update **v1.6.0** ke **Chrome Web Store** di internet agar seluruh tim (PIC & Admin) otomatis mendapatkan versi terbaru.

> [!NOTE]
> File paket ZIP siap upload sudah dibuat otomatis di:
> `extensions/extensions/sapa-whatsapp-tab.zip`

---

## A. Apa yang Diperbaiki di Versi 1.6.0?

1. **Perbaikan Masalah Ekstensi Tidak Terbaca di Monitoring + WhatsApp Web**:
   - Menambahkan dukungan domain `https://*.up.railway.app/*`, `https://*.railway.app/*`, Vercel, serta **semua port** `http://localhost/*` dan `http://127.0.0.1/*`.
   - Jembatan sekarang dimuat sejak `document_start` dan langsung mengirim sinyal `SAPA_WA_READY` sehingga Modal WA di Monitoring langsung mendeteksi ekstensi tanpa harus klik Refresh berkali-kali.
   - Menambahkan retry otomatis jika Service Worker Manifest V3 baru bangun dari mode sleep, serta memperbaiki pengecekan tab WhatsApp Web yang sedang *idle/discarded*.
   - Website Monitoring juga otomatis cek ulang status saat Anda berpindah kembali dari tab WhatsApp Web ke tab Monitoring.
2. **Rombak Total Tampilan Popup Ekstensi**:
   - Desain baru bergaya **SAPA Operational Console** (dukungan Mode Terang & Gelap otomatis), badge status ikon (`ON` hijau / `!` kuning), kartu status terpisah untuk **Portal Monitoring SAPA** dan **WhatsApp Web**, serta tombol 1-klik **`Fokuskan / Buka Monitoring`** dan **`Fokuskan / Buka WhatsApp`**.
3. **Aman untuk Update Otomatis User Lama**:
   - Tidak memakai izin tambahan yang memicu peringatan keras Chrome (`tabs`), sehingga user yang sudah menginstal dari Chrome Web Store tidak akan dinonaktifkan paksa saat auto-update ke v1.6.0.

---

## B. Cara Test Cepat di Chrome Lokal (Sebelum Upload ke Web Store)

1. Buka browser **Google Chrome**, ketik alamat: `chrome://extensions`
2. Aktifkan sakelar **Developer mode** (**Mode developer**) di pojok kanan atas.
3. Klik tombol **Load unpacked** (**Muat yang belum dibuka kemasannya**).
4. Pilih folder:
   `MONITORING-SAPA-Evo/extensions/extensions/sapa-whatsapp-tab`
5. *(Jika sebelumnya terpasang versi lama dari folder yang sama)* klik tombol ikon panah melingkar **Reload / Muat Ulang** pada kartu ekstensi.
6. Buka tab **WhatsApp Web** (`https://web.whatsapp.com/`) dan tab **Monitoring SAPA** di jendela/profil Chrome yang sama, lalu klik ikon ekstensi untuk memastikan kedua kartu berstatus **Aktif / Siap** dan badge ekstensi bertuliskan **`ON`** hijau.

---

## C. Cara Update Ekstensi di Internet (Chrome Web Store Developer Dashboard)

Ikuti langkah ini agar link Chrome Web Store resmi Anda otomatis meng-update ekstensi ke **v1.6.0** di browser semua PIC:

### Langkah 1 — Siapkan File ZIP Rilis Terbaru
File ZIP sudah tersedia di:
`extensions/extensions/sapa-whatsapp-tab.zip`

*(Jika suatu saat Anda mengubah kode ekstensi lagi di Mac/Linux/Git Bash, naikkan angka `"version"` di `manifest.json` lalu buat ulang ZIP dari dalam folder `sapa-whatsapp-tab` dengan mengecualikan `.DS_Store` dan `CHROMEWEBSTORE.md`.)*

### Langkah 2 — Login ke Chrome Web Store Developer Dashboard
1. Buka https://chrome.google.com/webstore/devconsole
2. Login memakai **akun Google developer** yang dulu mempublikasikan ekstensi `SAPA • Gunakan Tab WhatsApp`.
3. Di menu **Items**, klik nama ekstensi **`SAPA • Gunakan Tab WhatsApp`**.

### Langkah 3 — Upload Paket Versi `1.6.0`
1. Di menu sebelah kiri, klik **Package** (**Paket**).
2. Klik tombol **Upload new package** (**Upload paket baru**).
3. Pilih file **`sapa-whatsapp-tab.zip`** dari folder `extensions/extensions/`.
4. Pastikan versi berubah terbaca menjadi **`1.6.0`** tanpa error validasi.

### Langkah 4 — Perbarui Store Listing & Privacy (Jika Diminta)
1. Buka tab **Store listing**:
   - Anda bisa menyalin deskripsi terbaru & *What's new* dari file [CHROMEWEBSTORE.md](./extensions/sapa-whatsapp-tab/CHROMEWEBSTORE.md).
   - **Disarankan**: Ambil 1–2 screenshot tampilan popup v1.6.0 yang baru (ukuran `1280×800` atau `640×400`) dan unggah menggantikan screenshot lama agar lolos review lebih mulus.
2. Buka tab **Privacy practices**:
   - Pastikan justification izin `scripting`, `storage`, dan setiap `host_permissions` (termasuk `*.up.railway.app` dan `*.railway.app`) terisi spesifik sesuai tabel di `CHROMEWEBSTORE.md`.
   - Centang sertifikasi bahwa ekstensi tidak mengumpulkan/menjual data pengguna.

### Langkah 5 — Submit for Review & Terapkan Update di Laptop Tim
1. Klik **Save draft**, lalu klik tombol **Submit for review** (**Kirim untuk ditinjau**).
2. Review Chrome Web Store biasanya memakan waktu beberapa jam sampai 1–2 hari kerja (izin kita minimal & tanpa `<all_urls>`, jadi proses review jauh lebih cepat).
3. Setelah status menjadi **Published**:
   - Chrome pada komputer tim akan auto-update otomatis dalam beberapa jam, **atau**
   - PIC bisa update instan dengan membuka `chrome://extensions` → aktifkan **Developer mode** → klik tombol **Update** di bagian atas → **refresh (F5) tab Monitoring SAPA** sekali.
