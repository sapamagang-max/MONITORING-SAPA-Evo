# SAPA WA Web Connector — Panduan Chrome Extension

Ekstensi Chrome (Manifest V3) ini menghubungkan website **HO SAPA Monitoring** langsung dengan tab **WhatsApp Web (`https://web.whatsapp.com`)** yang sudah terbuka di browser Anda, tanpa perlu membuka tab baru berkali-kali.

---

## 1. Cara Tes Langsung di Chrome Laptop Ini (Tanpa Tunggu Review)

1. Buka Google Chrome lalu ketik di address bar:
   ```text
   chrome://extensions
   ```
2. Aktifkan sakelar **Developer mode** (Mode pengembang) di pojok kanan atas.
3. Klik tombol **Load unpacked** (Muat yang belum dipaketkan).
4. Pilih folder:
   ```text
   ...\SistemSAPA\chrome-extension
   ```
5. Pastikan ekstensi **SAPA WA Web Connector** aktif (`ON`).
6. Buka dan login ke **[https://web.whatsapp.com](https://web.whatsapp.com)** di salah satu tab Chrome.
7. Buka website Monitoring SAPA (`http://localhost:3000/monitoring`), lalu refresh (`F5`). Status akan langsung berubah menjadi **"Extension Terhubung • WA Web Siap"**.

---

## 2. Cara Upload ke Chrome Web Store (Akun Developer Anda)

1. *(Opsional jika memakai domain custom perusahaan selain `vercel.app` / `localhost`)*:  
   Tambahkan URL domain aplikasi Anda di bagian `"matches"` untuk `sapa-bridge.js` di dalam `manifest.json`, misalnya:
   ```json
   "https://monitoring-sapa.perusahaan.co.id/*"
   ```
2. Buat file `.zip` dari **isi folder `chrome-extension/`** (pastikan `manifest.json` berada tepat di root file `.zip`, bukan di dalam subfolder lagi).
3. Login ke **[Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)**.
4. Klik **New Item** $\rightarrow$ upload file `.zip` tersebut.
5. **Isi Justifikasi Permission (untuk formulir Privacy Practices Google):**
   - **Single Purpose:** *"Connects the internal Alfamart × AlfaGift SAPA Monitoring dashboard to an open WhatsApp Web tab to pre-fill area coordinator follow-up messages."*
   - **Permission `tabs`:** *"Used solely to locate an existing open `https://web.whatsapp.com` tab and bring it into focus without opening duplicate tabs."*
   - **Host permission `https://web.whatsapp.com/*`:** *"Used to open the selected recipient chat and paste the user-approved follow-up message text inside the active WhatsApp Web tab."*
   - **Data Usage:** Aplikasi ini **tidak mengumpulkan, menyimpan, atau mengirim** data browsing/WhatsApp pengguna ke server mana pun (`Do not collect user data`).
6. Setelah disetujui (`Published` atau `Unlisted` untuk tim internal), bagikan link Chrome Web Store tersebut ke seluruh tim PIC & Magang agar semua cukup klik **Add to Chrome** satu kali.
