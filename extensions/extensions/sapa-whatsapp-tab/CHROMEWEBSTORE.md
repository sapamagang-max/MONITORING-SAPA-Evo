# Chrome Web Store Listing — SAPA • Gunakan Tab WhatsApp

> Last Updated: 2026-12-12

## Store Listing

**Extension Name**
SAPA • Gunakan Tab WhatsApp

**Short Description**
Hubungkan Monitoring SAPA ke tab WhatsApp Web yang sudah terbuka agar follow-up cepat tanpa membuka tab baru.

**Detailed Description**
SAPA • Gunakan Tab WhatsApp membantu tim operasional membuka draf pesan follow-up dari portal Monitoring SAPA langsung ke tab WhatsApp Web yang sudah terbuka di browser Chrome, tanpa membuat banyak tab ganda.

Fitur Utama:
Menemukan tab WhatsApp Web aktif di jendela Chrome yang sedang dipakai dan langsung memfokuskan serta mengisi draf chat tujuan.
Menampilkan status koneksi dua arah antara tab Portal Monitoring SAPA (Railway, Vercel, atau Localhost) dan WhatsApp Web dari popup ekstensi maupun langsung di dalam modal chat SAPA.
Menyediakan tombol satu klik untuk memulihkan penghubung halaman secara otomatis setelah halaman dimuat ulang atau ekstensi diperbarui, serta tombol cepat untuk memfokuskan tab Monitoring atau WhatsApp Web.

Cara Penggunaan:
1. Buka tab WhatsApp Web (`web.whatsapp.com`) dan login seperti biasa.
2. Buka portal Monitoring SAPA di profil Chrome yang sama.
3. Klik ikon ekstensi untuk memastikan kedua kartu status berwarna hijau, lalu klik tombol kirim via ekstensi di halaman Monitoring. Pesan tetap diperiksa dan dikirim secara manual oleh pengguna.

Privasi & Keamanan:
Ekstensi ini tidak mengirim pesan otomatis tanpa sepengetahuan pengguna dan tidak mengumpulkan, menyimpan ke server luar, maupun menjual data pengguna apa pun. Seluruh komunikasi berjalan secara lokal di dalam browser.

**Category**
Productivity

**Single Purpose**
Routes WhatsApp draft links opened from the SAPA Monitoring portal into an existing WhatsApp Web browser tab instead of opening duplicate tabs.

**Primary Language**
Indonesian

---

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|---|---|---|---|
| Store Icon | 128x128 PNG | Ready | `icons/icon-128.png` |
| Hi-Res Logo | 512x512 PNG | Ready | `icons/icon-512.png` |
| Screenshot 1 | 1280x800 or 640x400 | Needs screenshot refresh (UI v1.6.0) | - |

---

## Permissions Justification

| Permission | Type | Justification |
|---|---|---|
| `scripting` | `permissions` | Injects the lightweight page-bridge script into already-open SAPA Monitoring tabs immediately when the extension installs, updates, or the user clicks "Sambungkan Ulang" in the popup so users do not lose connection mid-shift. |
| `storage` | `permissions` | Stores only the local timestamp and last connected SAPA origin on the user's own device (`chrome.storage.local`) so the popup can display recent connection activity. |
| `https://web.whatsapp.com/*` | `host_permissions` | Locates the user's open WhatsApp Web tab, focuses its window, and navigates it cleanly to `/send?phone=...&text=...` when the user clicks "Kirim Lewat Ekstensi". |
| `https://*.up.railway.app/*`, `https://*.railway.app/*` | `host_permissions` | Allows the SAPA Monitoring portal hosted on Railway to connect its WhatsApp modal to the existing WhatsApp Web tab. |
| `https://monitoring-sapa-evo.vercel.app/*`, `https://timsapa.vercel.app/*` | `host_permissions` | Supports legacy/backup SAPA Monitoring deployments on Vercel. |
| `http://localhost/*`, `http://127.0.0.1/*` | `host_permissions` | Enables local testing and development of the SAPA Monitoring portal across local development ports. |

---

## Privacy & Data Use

**Does the extension collect user data?** No

- Data is NOT collected, stored remotely, or transmitted off-device.
- Data is NOT sold to third parties.
- Data is NOT used for purposes unrelated to the extension's single purpose.
![alt text](image.png)- Data is NOT used for creditworthiness or lending purposes.

---

## Version History

| Version | Date | Changes | Status |
|---|---|---|---|
| 1.6.0 | 2026-12-12 | Total popup UI overhaul (Alfamart SAPA theme + dark mode + quick focus buttons), `document_start` + `SAPA_WA_READY` auto-detect fix, support for `*.railway.app` and any `localhost`/`127.0.0.1` port, service worker cold-wake retry, discarded WA tab priority fix, and live `ON` badge indicator. | Ready |
| 1.5.0 | 2026-12-06 | Added Railway `*.up.railway.app` support and initial reconnect repair check. | Previous |
| 1.4.0 | 2026-11-xx | Initial Vercel Monitoring WhatsApp tab reuse release. | Published (Store) |
