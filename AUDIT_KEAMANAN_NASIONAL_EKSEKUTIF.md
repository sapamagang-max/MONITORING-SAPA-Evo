# Laporan Audit Keamanan Aplikasi & QA Code Review (Read-Only)
**Fokus Audit:**
1. **Auto-Akses `@sat.co.id` pada `/nasional/`, `/region/`, `/cabang/` (`TemPad-SAPA`)**
2. **Profil Petinggi (`MANAGEMENT` / role `executive`) pada `/eksekutif/` (`MONITORING-SAPA-Evo`)**

**Tanggal Audit:** 23 Desember 2026  
**Metode:** Static Application Security Testing (SAST) manual berbasis kode sumber & penelusuran alur data *end-to-end* (*read-only*, tanpa modifikasi kode aplikasi/konfigurasi).  
**Revisi Repo yang Diaudit:**
- `MONITORING-SAPA-Evo`: commit `1e8cef3`
- `TemPad-SAPA`: commit `85ddc2e`

---

## 1. Ringkasan Eksekutif

- **Kesimpulan Kesiapan Rilis:** **AMAN DENGAN CATATAN (*Conditional Go — Perlu Hardening Segera pada Temuan High & Bug Pasca-Login*)**
- **Ikhtisar Risiko:** Arsitektur dasar kedua fitur sudah memiliki fondasi yang kuat—isolasi struktural antara JWT korporat (`tempad_corp_session`) dan JWT HO (`sapa_session`) tidak memungkinkan eskalasi silang dari `@sat.co.id` ke `MANAGEMENT`, validasi batas domain email sudah menggunakan *exact domain match* setelah `split_once('@')`, serta seluruh endpoint `/api/executive/*` dan `/api/corp/hierarchy` terverifikasi di sisi server (bukan sekadar disembunyikan di UI).
- **Namun**, ditemukan **3 temuan `High`**, **5 temuan `Medium`** (termasuk **1 bug fungsional nyata pada UI `/nasional/` saat pertama kali login**), **2 temuan `Low`**, dan **1 catatan `Info`** yang perlu segera ditambal agar sistem tahan terhadap salah konfigurasi environment, penyalahgunaan PostgREST Supabase, tebakan PIN, dan manipulasi metrik audit.

### Rekapitulasi Jumlah Temuan

| Tingkat Risiko | Jumlah | Ringkasan Temuan |
|---|---:|---|
| **Critical** | **0** | Tidak ditemukan *Remote Code Execution*, *SQL Injection*, atau *Authentication Bypass* langsung pada konfigurasi produksi standar. |
| **High** | **3** | **H-01:** Validasi `aud` Google ID Token bersifat *fail-open* bila `GOOGLE_OAUTH_CLIENT_ID` kosong.<br>**H-02:** Tidak ada *rate limiting* / *lockout* pada login PIN 4–6 digit + PIN awal `MANAGEMENT` statis (`123456`) dengan UUID terekspos publik.<br>**H-03:** Row Level Security (RLS) belum diaktifkan pada tabel baru `tempad_ac_sessions` dan `wa_contact_logs`. |
| **Medium** | **5** | **M-01 (Bug Fungsional UI):** `CorpHierarchyWorkspace` menembak API sebelum login `CorpDomainGate` selesai dan tidak me-*refetch* otomatis sesudah login pertama.<br>**M-02:** JWT *stateless* tidak mengecek pencabutan akun (`is_active` / perubahan role / perubahan `TEMPAD_ALLOWED_EMAILS`) selama masa berlaku token (12 jam HO / 30 hari Korporat).<br>**M-03:** `Super Admin` masih dapat memodifikasi metadata profil `MANAGEMENT` lewat `PATCH /api/profile` + tidak ada form ganti PIN di halaman `/profil/`.<br>**M-04:** IDOR horizontal & bypass status awal pada log audit WA (`PATCH /api/wa/contact-log/{id}` & `POST /api/wa/contact-log`).<br>**M-05:** Pengecekan mode simulasi lokal mempercayai header `X-Forwarded-Host` / `Host` tanpa validasi IP socket loopback. |
| **Low** | **2** | **L-01:** Durasi aktif `POST /api/tempad/presence` dapat di-*inflate* tanpa batas selisih waktu nyata di server & endpoint menerima `text/plain` tanpa cek `Origin`.<br>**L-02:** Aksi manajemen akun `executive` belum memiliki catatan *audit trail* persisten, serta flash pemanggilan `/api/home/bento` saat `executive` mendarat di `/`. |
| **Info** | **1** | **I-01:** Verifikasi token Google masih memakai endpoint HTTP `oauth2.googleapis.com/tokeninfo?id_token=...` dibanding verifikasi tanda tangan RS256 JWKS lokal + wajib klaim `hd`. |

---

## 2. Peta Alur Autentikasi & Otorisasi

### A. Daftar Lengkap File yang Diperiksa
1. **Konfigurasi & Startup Server:**
   - `MONITORING-SAPA-Evo/backend-rust/src/config.rs` (L26–65, L118–146, L329–401)
   - `MONITORING-SAPA-Evo/backend-rust/src/main.rs` (L68–112, L201–235)
   - `MONITORING-SAPA-Evo/backend-rust/.env.example` (L1–73)
2. **Kriptografi, JWT, Cookie & Guard Autentikasi:**
   - `MONITORING-SAPA-Evo/backend-rust/src/auth.rs` (L10–194 untuk HO/Executive; L353–509 untuk Corporate `@sat.co.id`)
3. **Router, Middleware Cache/ETag & CORS:**
   - `MONITORING-SAPA-Evo/backend-rust/src/routes/mod.rs` (L106–487)
4. **API Handlers Backend:**
   - `MONITORING-SAPA-Evo/backend-rust/src/routes/tempad_corp.rs` (L32–1032 — Presence, `/api/corp-auth/*`, `/api/corp/hierarchy`)
   - `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_executive.rs` (L62–1889 — Auto-DDL & seed `MANAGEMENT`, `/api/executive/*`, `/api/wa/contact-*`)
   - `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_auth.rs` (L15–350 — `/api/auth/users`, `/api/auth/me`, `/api/auth/login`)
   - `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_admin.rs` (L161–348 — Proteksi akun `executive` dari `super_admin`)
   - `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_monitoring.rs` (L1167–1280 — `get_profile` & `patch_profile`)
5. **Skema Database & Migrasi SQL:**
   - `MONITORING-SAPA-Evo/supabase/001_init_schema.sql` (L8–16, L292–305)
   - `MONITORING-SAPA-Evo/supabase/024_contact_phone_overrides.sql` (L1–30)
   - `MONITORING-SAPA-Evo/supabase/025_executive_and_audit.sql` (L1–84)
6. **Frontend Guard, State Cache & UI (`TemPad-SAPA` & `MONITORING-SAPA-Evo`):**
   - `TemPad-SAPA/src/components/CorpDomainGate.tsx` (L1–489)
   - `TemPad-SAPA/src/components/CorpHierarchyWorkspace.tsx` (L1–584)
   - `TemPad-SAPA/src/components/AcAmPresenceTracker.tsx` (L1–137)
   - `TemPad-SAPA/src/app/nasional/page.tsx`, `src/app/region/page.tsx`, `src/app/cabang/page.tsx`
   - `MONITORING-SAPA-Evo/src/components/layout/ho-app-shell.tsx` (L1–274)
   - `MONITORING-SAPA-Evo/src/components/layout/app-header.tsx` (L1–245)
   - `MONITORING-SAPA-Evo/src/app/page.tsx` (L19–85), `src/app/admin/page.tsx` (L58–75), `src/app/eksekutif/page.tsx` (L1–32), `src/app/profil/page.tsx` (L1–111)
   - `MONITORING-SAPA-Evo/src/components/executive/executive-workspace.tsx`, `executive-chart-card.tsx`, `executive-charts-deck.tsx`
   - `MONITORING-SAPA-Evo/src/lib/device-cache.ts` (L1–99)

*(Catatan: `TemPad-SAPA/backend-rust/src/` terkonfirmasi 100% identik secara byte dengan `MONITORING-SAPA-Evo/backend-rust/src/`).*

### B. Penelusuran Alur End-to-End

1. **Alur `/nasional/` (Auto-Akses `@sat.co.id` di `TemPad-SAPA`):**
   - Browser memuat shell statis `/nasional/index.html` -> komponen `CorpHierarchyWorkspace` merender `CorpDomainGate`.
   - `CorpDomainGate` memanggil `GET /api/corp-auth/me` (`no-store`). Server memeriksa cookie `tempad_corp_session` menggunakan `verify_corp_token(token, tempad_auth_secret)` (HS256, `validate_exp = true`).
   - Bila cookie belum ada/kedaluwarsa, `CorpDomainGate` memuat skrip `accounts.google.com/gsi/client`, mengaktifkan Google One Tap + FedCM (`auto_select: true`, `hosted_domain: "sat.co.id"`), lalu mengirim `credential` (Google ID Token) ke `POST /api/corp-auth/google`.
   - Server memverifikasi `id_token` ke `https://oauth2.googleapis.com/tokeninfo`, memeriksa `email_verified == "true"`, mencocokkan `aud` (jika `GOOGLE_OAUTH_CLIENT_ID` terisi), memvalidasi domain lewat `validate_corp_email_access`, lalu menerbitkan cookie `tempad_corp_session` (`HttpOnly`, `SameSite=Lax`, `Secure` otomatis aktif di Railway, `Max-Age=30 hari`).
   - Pengambilan data hierarki melalui `GET /api/corp/hierarchy` selalu divalidasi ulang di server oleh `require_corp_session`.

2. **Alur `/eksekutif/` (Akun `MANAGEMENT` di `MONITORING-SAPA-Evo`):**
   - Saat server HO menyala (`!is_tempad_only`), `ensure_executive_and_audit_tables` memperbarui `CHECK` constraint `users_pic.role` dan men-seed akun `MANAGEMENT` (`role = 'executive'`, PIN `123456` di-hash `scrypt`) bila belum ada akun `executive`.
   - Pengguna memilih `MANAGEMENT` di `/login/` -> `POST /api/auth/login` memverifikasi `is_active` dan `scrypt` `verify_pin` (constant-time `ct_eq`), lalu mencetak cookie `sapa_session` (`HttpOnly`, `SameSite=Lax`, `Secure` otomatis di Railway, `Max-Age=12 jam`) yang ditandatangani dengan `ho_auth_secret`.
   - `HoAppShell` memanggil `GET /api/auth/me` -> bila mendarat di `/`, `HomeContent` mengarahkan `role === "executive"` ke `/eksekutif/`.
   - Seluruh endpoint data & manajemen akun petinggi (`/api/executive/overview`, `/api/executive/directory`, `/api/executive/users`) memanggil `require_ho_executive` di sisi server (menolak `pic` dan `super_admin` dengan `403 Forbidden`). Sebaliknya, seluruh endpoint `/api/admin/*` memanggil `require_ho_super_admin` (menolak `executive` dengan `403 Forbidden`).

---

## 3. Daftar Temuan (Urut `Critical` -> `High` -> `Medium` -> `Low` -> `Info`)

---

### [H-01] `HIGH` — Bypass Validasi `aud` (Audience) Google ID Token Saat `GOOGLE_OAUTH_CLIENT_ID` Tidak Diset (*Fail-Open Audience Check*)
- **Kategori:** *Authentication / OAuth Token Validation (Confused Deputy)*
- **Status Bukti:** **Terkonfirmasi dari Kode**
- **Lokasi:** `MONITORING-SAPA-Evo/backend-rust/src/routes/tempad_corp.rs:248-254` (dan `TemPad-SAPA/backend-rust/src/routes/tempad_corp.rs:248-254`)
- **Potongan Kode:**
  ```rust
  if let Some(ref expected_client_id) = state.config.google_oauth_client_id {
      if info.aud.as_deref() != Some(expected_client_id.as_str()) {
          return Err(TempadError::forbidden(
              "Token Google tidak cocok dengan Client ID aplikasi ini.",
          ));
      }
  }
  ```
- **Mekanisme Masalah & Dampak:**
  Apabila `GOOGLE_OAUTH_CLIENT_ID` belum dipasang atau tidak sengaja terhapus pada salah satu instance server (mis. service HO dalam mode `dual`/`host`, atau service `TemPad-SAPA` saat redeploy konfigurasi), UI memang menyembunyikan tombol Google Sign-In, **tetapi endpoint `POST /api/corp-auth/google` tetap terbuka menerima `idToken`**. Karena pemeriksaan `aud` hanya dijalankan di dalam blok `if let Some(...)`, server gagal menolak (*fail-open*) token yang ditujukan untuk aplikasi lain: Google ID Token valid apa pun milik pengguna `@sat.co.id` yang diterbitkan untuk **aplikasi pihak ketiga lain** akan diterima untuk membuat sesi `tempad_corp_session`. Selain itu, klaim `iss` (*issuer*) belum diperiksa secara eksplisit di kode Rust.
- **Rekomendasi Perbaikan Konkret:**
  Wajibkan `google_oauth_client_id` terisi (*fail-closed*) sebelum memproses `id_token`, serta periksa `iss` secara eksplisit:
  ```rust
  let expected_client_id = state
      .config
      .google_oauth_client_id
      .as_deref()
      .ok_or_else(|| {
          TempadError::forbidden(
              "Login Google belum diaktifkan di server ini (GOOGLE_OAUTH_CLIENT_ID belum diset).",
          )
      })?;

  if info.aud.as_deref() != Some(expected_client_id) {
      return Err(TempadError::forbidden(
          "Token Google tidak cocok dengan Client ID aplikasi ini.",
      ));
  }
  if !matches!(
      info.iss.as_deref(),
      Some("accounts.google.com") | Some("https://accounts.google.com")
  ) {
      return Err(TempadError::forbidden("Issuer token Google tidak valid."));
  }
  ```

---

### [H-02] `HIGH` — Ketiadaan Rate Limiting Login PIN 4–6 Digit + Akun `MANAGEMENT` Di-Seed dengan PIN Statis `123456` dan Terekspos di Daftar Login Publik
- **Kategori:** *Broken Authentication / Brute-Force & Default Credentials*
- **Status Bukti:** **Terkonfirmasi dari Kode**
- **Lokasi:**
  - `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_executive.rs:180-209` (auto-seed `MANAGEMENT` dengan PIN `'123456'`)
  - `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_auth.rs:15-46` (`GET /api/auth/users` tanpa autentikasi)
  - `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_auth.rs:157-256` (`POST /api/auth/login` tanpa pembatas percobaan gagal)
  - `MONITORING-SAPA-Evo/backend-rust/src/auth.rs:20-23` (`is_valid_pin` mengizinkan 4–6 digit angka)
- **Potongan Kode:**
  ```rust
  // ho_executive.rs:188-199
  if exec_count == 0 {
      let pin_hash = tokio::task::spawn_blocking(|| hash_pin("123456")) ...;
      let inserted = sqlx::query(
          "INSERT INTO public.users_pic (nama, pin_hash, role, is_active)
           VALUES ('MANAGEMENT', $1, 'executive', true) ON CONFLICT (nama) DO NOTHING"
      )...
  ```
- **Mekanisme Masalah & Dampak:**
  1. `GET /api/auth/users` menampilkan seluruh akun aktif beserta `id` (UUID), `nama: "MANAGEMENT"`, dan `role: "executive"` secara publik kepada siapa pun yang membuka halaman `/login/`.
  2. Jika pemilik akun belum mengganti PIN awal `123456`, pihak mana pun yang mengetahui URL portal HO dapat langsung masuk sebagai `MANAGEMENT` dan bahkan membuat akun `executive` baru atau menonaktifkan akun petinggi lain.
  3. Bahkan setelah PIN diganti, ruang kunci PIN hanya 4–6 digit angka (`10.000` hingga `1.000.000` kemungkinan). Tanpa *rate limiting* atau *account cooldown* pada `POST /api/auth/login`, penyerang dapat melakukan *automated PIN guessing* sekaligus memicu beban CPU tinggi akibat pemanggilan `scrypt` paralel di `tokio::task::spawn_blocking`.
- **Rekomendasi Perbaikan Konkret:**
  1. Tambahkan *in-memory sliding-window lockout* pada `AppState` (mis. `DashMap`/`Mutex<HashMap<(Uuid, IpAddr), LoginAttemptState>>`: maksimal **5 kali gagal dalam 10 menit**, kunci sementara selama **15 menit** dengan `429 Too Many Requests`).
  2. Untuk role `executive`, wajibkan panjang PIN minimal **6 digit** (tolak PIN lemah seperti `123456`, `000000`, `111111` saat ganti PIN) dan tandai `must_change_pin = true` pada akun hasil auto-seed awal (atau ambil PIN awal dari env `INITIAL_EXECUTIVE_PIN` / generate acak ke log server).

---

### [H-03] `HIGH` — Row Level Security (RLS) Belum Diaktifkan pada Tabel Baru `tempad_ac_sessions` dan `wa_contact_logs`
- **Kategori:** *Database Security / Missing Row Level Security (Supabase PostgREST Exposure)*
- **Status Bukti:** **Terkonfirmasi dari Kode**
- **Lokasi:**
  - `MONITORING-SAPA-Evo/supabase/025_executive_and_audit.sql:30-84`
  - `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_executive.rs:108-178`
  - *(Pembanding aman di repo: `supabase/001_init_schema.sql:294-298` dan `supabase/024_contact_phone_overrides.sql:23`)*
- **Mekanisme Masalah & Dampak:**
  Di Supabase, setiap tabel pada skema `public` yang **tidak** menjalankan `ENABLE ROW LEVEL SECURITY` secara default dapat diakses melalui endpoint PostgREST (`/rest/v1/tempad_ac_sessions` dan `/rest/v1/wa_contact_logs`) menggunakan kunci `anon` atau `authenticated` Supabase. Tabel `wa_contact_logs` menyimpan nomor telepon WhatsApp AC/AM/Toko, nama PIC pengirim, kode toko, serta daftar nomor shipment; sedangkan `tempad_ac_sessions` menyimpan `session_token` dan riwayat kehadiran AC/AM. Seluruh tabel lama di `001_init_schema.sql` dan `024_contact_phone_overrides.sql` sudah mengaktifkan RLS untuk memblokir akses publik langsung ke database, namun migrasi `025` dan DDL otomatis di `ho_executive.rs` melewatkan perintah `ENABLE ROW LEVEL SECURITY`.
- **Rekomendasi Perbaikan Konkret:**
  Tambahkan penguncian RLS pada `025_executive_and_audit.sql` **dan** di dalam `ensure_executive_and_audit_tables` (`ho_executive.rs`):
  ```sql
  ALTER TABLE public.tempad_ac_sessions ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.wa_contact_logs ENABLE ROW LEVEL SECURITY;

  REVOKE ALL ON TABLE public.tempad_ac_sessions FROM PUBLIC, anon, authenticated;
  REVOKE ALL ON TABLE public.wa_contact_logs FROM PUBLIC, anon, authenticated;
  ```

---

### [M-01] `MEDIUM` — Bug Logika Siklus Hidup React: `/nasional/` Memanggil API Sebelum Login Selesai dan Tidak Memuat Ulang Data Secara Otomatis Sesudah Login Pertama
- **Kategori:** *Bug Logika & State Sinkronisasi Frontend*
- **Status Bukti:** **Terkonfirmasi dari Kode**
- **Lokasi:** `TemPad-SAPA/src/components/CorpHierarchyWorkspace.tsx:61-135`
- **Potongan Kode:**
  ```tsx
  export function CorpHierarchyWorkspace({ level, region, cabang, ac }: CorpHierarchyWorkspaceProps) {
    ...
    const fetchHierarchy = useCallback(async () => {
      ...
      const res = await fetch(`/api/corp/hierarchy?${params.toString()}`, { cache: "no-store" });
      ...
    }, [effectiveLevel, tanggal, region, cabang, ac, tipe, search]);

    useEffect(() => {
      void fetchHierarchy();
    }, [fetchHierarchy]);
    ...
    return (
      <CorpDomainGate>
        {({ user, onLogout }) => ( ... )}
      </CorpDomainGate>
    );
  }
  ```
- **Mekanisme Masalah & Dampak:**
  `useEffect` pemanggil `fetchHierarchy()` diletakkan di komponen induk `CorpHierarchyWorkspace` **di luar** batas autentikasi `CorpDomainGate`:
  1. Ketika pengguna membuka `/nasional/` dalam keadaan **belum memiliki cookie `tempad_corp_session`**, `CorpHierarchyWorkspace` langsung menembak `GET /api/corp/hierarchy` pada saat mount. Server merespons `401 Unauthorized` dan state `errorMsg` di `CorpHierarchyWorkspace` terisi `"Silakan login menggunakan akun Google Workspace perusahaan (@sat.co.id)..."` dengan `data = null`.
  2. Beberapa detik kemudian, pengguna berhasil login melalui Google One Tap / tombol Google di dalam `CorpDomainGate`. `CorpDomainGate` mengubah `status.authenticated = true` lalu merender fungsi `children`.
  3. **Karena `CorpHierarchyWorkspace` tidak pernah di-unmount dan tidak ada dependency terhadap `user.email` pada `useEffect` tersebut, `fetchHierarchy()` TIDAK terpanggil ulang setelah login berhasil.** Akibatnya, tepat setelah login pertama sukses, pengguna langsung disuguhi banner merah error `401` basi dan tabel kosong sampai pengguna menekan tombol **"Segarkan"** atau me-refresh browser secara manual.
- **Rekomendasi Perbaikan Konkret:**
  Pisahkan komponen pembungkus `CorpDomainGate` dari komponen pengambil data (`CorpHierarchyInner`), sehingga `useEffect(fetchHierarchy)` **hanya** dijalankan setelah `CorpDomainGate` memastikan sesi `@sat.co.id` terautentikasi:
  ```tsx
  export function CorpHierarchyWorkspace(props: CorpHierarchyWorkspaceProps) {
    return (
      <CorpDomainGate>
        {({ user, onLogout }) => (
          <CorpHierarchyAuthenticatedInner {...props} user={user} onLogout={onLogout} />
        )}
      </CorpDomainGate>
    );
  }
  ```

---

### [M-02] `MEDIUM` — Sesi JWT *Stateless* Tidak Memeriksa Pencabutan Akun (`is_active` / Perubahan Role / Whitelist Email) Selama Umur Token (12 Jam HO & 30 Hari Korporat)
- **Kategori:** *Session Management & Revocation*
- **Status Bukti:** **Terkonfirmasi dari Kode**
- **Lokasi:**
  - `MONITORING-SAPA-Evo/backend-rust/src/auth.rs:16-17, 114-147, 457-488`
  - `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_auth.rs:50-82`
  - `MONITORING-SAPA-Evo/backend-rust/src/routes/tempad_corp.rs:384-386`
- **Mekanisme Masalah & Dampak:**
  1. **Pada Portal HO (`/eksekutif/`):** `require_ho_session` dan `require_ho_executive` murni memercayai klaim `role` di dalam JWT `sapa_session` selama 12 jam tanpa mencocokkan ulang ke `state.cache.users` (padahal `MasterCache` sudah berada di RAM!). Jika akun seorang `executive` atau `pic` dinonaktifkan (`is_active = false`) atau di-reset PIN-nya karena perangkat hilang, sesi lama tetap aktif penuh hingga 12 jam. Bahkan di `GET /api/auth/me` (`ho_auth.rs:61-76`), server sudah membaca objek `profile` dari `cache.users_by_id`, tetapi tidak menolak sesi bila `profile.is_active == false`.
  2. **Pada Portal Korporat (`/nasional/`):** Cookie `tempad_corp_session` berlaku **30 hari** (`CORP_SESSION_MAX_AGE_SECS = 2_592_000`), dan `corp_hierarchy` (`tempad_corp.rs:386`) hanya memanggil `require_corp_session` tanpa memanggil ulang `validate_corp_email_access` terhadap konfigurasi `TEMPAD_ALLOWED_DOMAINS` / `TEMPAD_ALLOWED_EMAILS` terkini. Jika seorang staf keluar dari perusahaan atau dihapus dari `TEMPAD_ALLOWED_EMAILS`, browsernya tetap memiliki akses penuh ke data Nasional/Region/Cabang hingga 30 hari ke depan.
- **Rekomendasi Perbaikan Konkret:**
  - Tambahkan fungsi `require_active_ho_user(&state, &jar)` yang mengecek `state.cache.read().await.users_by_id`: tolak dengan `401` bila akun tidak ditemukan, `!u.is_active`, atau `u.role != session.role`.
  - Di `corp_hierarchy` dan `corp_auth_me`, jalankan kembali `validate_corp_email_access(&corp_user.email, None, &state.config.tempad_allowed_domains, &state.config.tempad_allowed_emails)` pada setiap request, dan pertimbangkan menurunkan umur JWT korporat menjadi **24 jam – 7 hari** (karena Google One Tap `auto_select` tetap akan memperbarui sesi secara transparan tanpa mengganggu pengguna).

---

### [M-03] `MEDIUM` — Pelanggaran Batas Hierarki di `PATCH /api/profile` (`Super Admin` Dapat Mengubah Profil `MANAGEMENT`) & Ketiadaan Form Ganti PIN di Halaman `/profil/`
- **Kategori:** *Broken Access Control (Privilege Hierarchy) & Functional Gap*
- **Status Bukti:** **Terkonfirmasi dari Kode**
- **Lokasi:**
  - `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_monitoring.rs:1194-1279`
  - `MONITORING-SAPA-Evo/src/components/layout/app-header.tsx:136-142`
  - `MONITORING-SAPA-Evo/src/app/profil/page.tsx:1-111`
- **Potongan Kode:**
  ```rust
  // ho_monitoring.rs:1206-1210
  if target_id_str != session.user_id && session.role != "super_admin" {
      return Err(HoError::forbidden(
          "Akun PIC hanya dapat mengubah profil & settingan pribadinya sendiri.",
      ));
  }
  ```
- **Mekanisme Masalah & Dampak:**
  1. Aturan bisnis menetapkan bahwa `super_admin` berada di bawah `executive` dan tidak boleh mengubah data akun `executive`. Aturan ini sudah ditegakkan di `PATCH /api/admin/users` (`ho_admin.rs:265-269`), namun **terlewat di `PATCH /api/profile`**. Seorang `super_admin` dapat mengirim `targetUserId` milik akun `MANAGEMENT` ke `PATCH /api/profile` untuk mengubah `nama_panggilan`, `no_kantor`, `catatan_pribadi`, dan `preferensi` (`wa_signature`) milik Petinggi.
  2. Di navigasi atas (`app-header.tsx:139`), menu untuk `executive` diberi label **"Profil & PIN"** yang mengarah ke `/profil/`, namun halaman `/profil/` sama sekali tidak menyediakan fitur perubahan PIN (fitur reset PIN petinggi justru hanya ada di panel kecil **"Akun Petinggi"** di dalam `/eksekutif/`). Hal ini berisiko membuat pengguna `MANAGEMENT` kesulitan mengganti PIN awal `123456`.
- **Rekomendasi Perbaikan Konkret:**
  - Di `patch_profile` (`ho_monitoring.rs`), setelah memuat `existing`, tambahkan pengecekan:
    ```rust
    if existing.role == "executive" && session.user_id != target_id_str {
        return Err(HoError::forbidden(
            "Super Admin tidak diizinkan mengubah profil akun Petinggi (Executive).",
        ));
    }
    ```
  - Tambahkan komponen **Ganti PIN Saya** (wajib memasukkan `currentPin` + `newPin` 6 digit) di halaman `/profil/`.

---

### [M-04] `MEDIUM` — IDOR Horizontal pada Konfirmasi Log WA (`PATCH /api/wa/contact-log/{id}`) & Bypass Verifikasi 2-Langkah Lewat `initialStatus`
- **Kategori:** *Broken Object Level Authorization (BOLA / IDOR) & Audit Integrity*
- **Status Bukti:** **Terkonfirmasi dari Kode**
- **Lokasi:** `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_executive.rs:1654-1812`
- **Potongan Kode:**
  ```rust
  // ho_executive.rs:1720-1727 (create_wa_contact_log)
  let status = match body.initial_status.as_deref().map(|s| s.trim().to_uppercase()).as_deref() {
      Some("CONFIRMED_SENT") => "CONFIRMED_SENT",
      _ => "OPENED",
  };
  ...
  // ho_executive.rs:1767-1797 (update_wa_contact_log)
  let _user = require_ho_session(&jar, &state.config.ho_auth_secret)?;
  ...
  UPDATE public.wa_contact_logs
  SET status = $1, confirmed_at = CASE WHEN $1 = 'CONFIRMED_SENT' THEN now() ELSE NULL END
  WHERE id = $2
  ```
- **Mekanisme Masalah & Dampak:**
  Data `wa_contact_logs` menjadi dasar KPI kinerja anak magang/PIC serta dasar **teguran Petinggi kepada AC** di `/eksekutif/`. Terdapat dua kelemahan integritas audit:
  1. Pada `PATCH /api/wa/contact-log/{id}`, ID bersifat sekuensial (`BIGSERIAL`) dan identitas `_user` tidak dicek terhadap `pic_user_id` pemilik log. PIC mana pun dapat mengonfirmasi atau membatalkan (`CANCELLED`) log WA milik PIC lain atau milik `MANAGEMENT`.
  2. Pada `POST /api/wa/contact-log`, klien dapat langsung mengirim `"initialStatus": "CONFIRMED_SENT"` dan `"shipmentCount": 999` tanpa melalui alur 2-langkah, sehingga metrik kepatuhan WA dapat dimanipulasi lewat pemanggilan API langsung.
- **Rekomendasi Perbaikan Konkret:**
  - Hapus dukungan `initial_status = "CONFIRMED_SENT"` dari input klien pada `POST /api/wa/contact-log` (selalu mulai dari `'OPENED'`), dan batasi `shipment_count` secara wajar.
  - Pada `PATCH /api/wa/contact-log/{id}`, kunci kepemilikan baris:
    `WHERE id = $2 AND pic_user_id = $3`.

---

### [M-05] `MEDIUM` — Deteksi `is_localhost_request` untuk Simulasi Login Tanpa OAuth Mempercayai Header `X-Forwarded-Host` / `Host`
- **Kategori:** *Trust Boundary Violation / Header Spoofing Risk*
- **Status Bukti:** **Terkonfirmasi dari Kode** *(Dampak runtime bergantung pada apakah `GOOGLE_OAUTH_CLIENT_ID` kosong dan perilaku reverse proxy)*
- **Lokasi:** `MONITORING-SAPA-Evo/backend-rust/src/routes/tempad_corp.rs:32-43, 174-175, 276-283`
- **Potongan Kode:**
  ```rust
  fn is_localhost_request(headers: &HeaderMap) -> bool {
      let raw_host = headers
          .get("x-forwarded-host")
          .or_else(|| headers.get(header::HOST))
          ...
      matches!(raw_host.as_str(), "localhost" | "127.0.0.1" | "::1")
  }
  ```
- **Mekanisme Masalah & Dampak:**
  Saat `GOOGLE_OAUTH_CLIENT_ID` sudah terisi di Railway (seperti saat ini), cabang `dev_email` **sudah mati sepenuhnya** (`state.config.google_oauth_client_id.is_some()` mengembalikan `403 Forbidden`). Namun, apabila suatu saat aplikasi di-deploy ke server baru/staging yang lupa mengisi `GOOGLE_OAUTH_CLIENT_ID` dan berada di balik proxy yang meneruskan `X-Forwarded-Host` dari klien (atau terekspos langsung tanpa proxy), header `X-Forwarded-Host: localhost` dapat dipalsukan untuk mengaktifkan login `devEmail` tanpa token Google.
- **Rekomendasi Perbaikan Konkret:**
  Gunakan kombinasi variabel environment eksplisit (`ALLOW_LOCAL_CORP_DEV=true`), pastikan `!running_on_railway` (`RAILWAY_ENVIRONMENT` tidak ada), **dan** periksa alamat IP socket TCP `ConnectInfo<SocketAddr>::ip().is_loopback()` alih-alih membaca header HTTP `X-Forwarded-Host`.

---

### [L-01] `LOW` — Manipulasi Durasi Aktif AC/AM pada `POST /api/tempad/presence` & Ketiadaan Validasi Header `Origin`
- **Kategori:** *Input Validation / Telemetry Integrity & Cross-Site Request*
- **Status Bukti:** **Terkonfirmasi dari Kode**
- **Lokasi:** `MONITORING-SAPA-Evo/backend-rust/src/routes/tempad_corp.rs:60-149`
- **Mekanisme Masalah & Dampak:**
  1. `record_presence` membatasi `delta_seconds.clamp(0, 180)` per request, tetapi query `ON CONFLICT (session_token) DO UPDATE` langsung menjumlahkan `active_seconds + EXCLUDED.active_seconds` tanpa memeriksa selisih waktu nyata sejak `last_seen_at` terakhir. Pengiriman banyak request beruntun dalam beberapa detik dapat menggelembungkan durasi aktif seorang AC menjadi berjam-jam di laporan `MANAGEMENT`.
  2. Karena endpoint menerima `body: String` (`text/plain` demi kompatibilitas `navigator.sendBeacon`) dan cookie memakai `SameSite=Lax`, halaman eksternal dapat mengirim `sendBeacon` lintas-situs apabila tidak ada pengecekan header `Origin` / `Sec-Fetch-Site`.
- **Rekomendasi Perbaikan Konkret:**
  - Batasi penambahan `active_seconds` di SQL berdasarkan waktu riil yang berlalu:
    ```sql
    active_seconds = public.tempad_ac_sessions.active_seconds +
      LEAST(
        EXCLUDED.active_seconds,
        GREATEST(0, EXTRACT(EPOCH FROM (now() - public.tempad_ac_sessions.last_seen_at))::INTEGER + 10)
      )
    ```
  - Tolak request `POST /api/tempad/presence` dan `POST /api/*/logout` jika header `Sec-Fetch-Site` bernilai `"cross-site"`.

---

### [L-02] `LOW` — Ketiadaan Audit Log pada Manajemen Akun `executive` & Pemanggilan `/api/home/bento` yang Tidak Perlu Saat Redirect `/` -> `/eksekutif/`
- **Kategori:** *Observability / Audit Logging & Minor Frontend Race*
- **Status Bukti:** **Terkonfirmasi dari Kode**
- **Lokasi:**
  - `MONITORING-SAPA-Evo/backend-rust/src/routes/ho_executive.rs:1503-1623`
  - `MONITORING-SAPA-Evo/src/app/page.tsx:26-66`
- **Mekanisme Masalah & Dampak:**
  1. Ketika seorang `executive` membuat akun petinggi baru (`POST /api/executive/users`), mereset PIN, atau menonaktifkan akun petinggi lain (`PATCH /api/executive/users`), tidak ada pencatatan `tracing::info!` maupun baris audit di database yang merekam *siapa* (`session.nama`) yang melakukan perubahan tersebut dan *kapan*.
  2. Di `src/app/page.tsx`, saat akun `executive` login dan diarahkan ke `/`, `useEffect` kedua (baris 33) tidak berhenti (`if (user.role === "executive") return;`), sehingga browser sempat menembak `GET /api/home/bento` secara sia-sia sebelum pindah ke `/eksekutif/`.
- **Rekomendasi Perbaikan Konkret:**
  - Tambahkan `if (!user || user.role === "executive") return;` pada `useEffect` fetch Bento di `src/app/page.tsx:34`, serta arahkan `LoginPinForm` / `HoAppShell` langsung ke `/eksekutif/` bila `user.role === "executive"`.
  - Catat setiap aksi `create_executive_user` dan `update_executive_user` ke `tracing::info!` serta tabel audit admin.

---

### [I-01] `INFO` — Hardening Verifikasi Token Google: Wajibkan Klaim `hd` pada Mode OAuth & Evaluasi Verifikasi JWKS Lokal
- **Kategori:** *Defense-in-Depth (OAuth / OIDC)*
- **Status Bukti:** **Terkonfirmasi dari Kode**
- **Lokasi:**
  - `MONITORING-SAPA-Evo/backend-rust/src/auth.rs:418-425`
  - `MONITORING-SAPA-Evo/backend-rust/src/routes/tempad_corp.rs:219-260`
- **Penjelasan & Rekomendasi:**
  - Saat ini `validate_corp_email_access` memeriksa klaim `hd` (*Google Workspace Hosted Domain*) **hanya jika `hd` ada** (`if let Some(hd) = hosted_domain`). Pada mode OAuth produksi (bukan simulasi lokal), sebaiknya klaim `hd` **diwajibkan ada** (`info.hd.is_none()` -> tolak `403`) agar memastikan akun benar-benar dikelola oleh organisasi Google Workspace `sat.co.id`.
  - Untuk jangka menengah, mengganti pemanggilan HTTP `https://oauth2.googleapis.com/tokeninfo?id_token=...` menjadi verifikasi tanda tangan RS256 lokal menggunakan kunci publik JWKS Google (di-cache di RAM sesuai header `Cache-Control` Google) beserta parameter `nonce` pada `google.accounts.id.initialize` akan menghilangkan ketergantungan jaringan per login dan mencegah *ID token replay*.

---

## 4. Area yang Sudah Baik & Keterbatasan Visibilitas

### A. Area yang Sudah Baik (Terverifikasi dari Kode)
1. **Validasi Batas Domain Email Ketat (*Exact Domain Boundary*):**  
   `validate_corp_email_access` (`auth.rs:384-416`) melakukan `.trim().to_lowercase()`, memecah dengan `split_once('@')`, menolak domain yang masih mengandung `@` atau tanpa titik, lalu membandingkan kesamaan persis (`domains.iter().any(|d| d == domain)`). Domain jebakan seperti `sat.co.id.evil.com`, `aliksat.co.id`, atau `user@evil.com@sat.co.id` **100% tertolak**. Klaim `email_verified == "true"` dari Google juga diperiksa wajib di server (`tempad_corp.rs:242-246`).
2. **Isolasi Ketat Antara `/nasional/` dan `/eksekutif/` (Zero Cross-Escalation):**  
   - Cookie berbeda nama (`tempad_corp_session` vs `sapa_session`) dan ditandatangani dengan secret berbeda (`tempad_auth_secret` vs `ho_auth_secret`, `config.rs:141-142`).
   - Struktur klaim JWT berbeda (`CorpJwtClaims` tidak memiliki `userId`/`role`, sedangkan `verify_ho_token` di `auth.rs:119-135` mewajibkan deserialisasi `HoJwtClaims` dan whitelist `role` eksplisit). Token `@sat.co.id` tidak mungkin diterima di endpoint `/api/executive/*` maupun `/api/admin/*`.
3. **Otorisasi Server-Side Konsisten & Proteksi Hierarki `Super Admin` vs `Executive` di Admin Users:**  
   - Seluruh endpoint `/api/executive/*` memanggil `require_ho_executive` di baris pertama handler (`ho_executive.rs:350, 1280, 1477, 1507, 1571`).
   - Seluruh endpoint `/api/admin/*` memanggil `require_ho_super_admin` (`ho_admin.rs`), sehingga `executive` maupun `pic` tertolak `403`.
   - `ho_admin::update_user` (`ho_admin.rs:250-282`) mengecek role akun target langsung ke PostgreSQL sebelum update dan menolak `super_admin` yang mencoba mengedit/mereset PIN/menonaktifkan akun `executive`, serta melarang `create_user` membuat role `executive` (`ho_admin.rs:181-187`).
4. **Keamanan Cache HTTP, ETag & Pembersihan Cache Perangkat Saat Logout:**  
   - `apply_cache_headers` (`routes/mod.rs:106-187`) mengecualikan `/api/auth/*` dan `/api/corp-auth/*` dari ETag dan memberi `Cache-Control: no-store`.
   - Untuk endpoint data JSON (`GET /api/corp/hierarchy`, `GET /api/executive/overview`), middleware memberi `Cache-Control: private, no-cache` dan `Vary: Cookie, Accept-Encoding`, serta menjalankan handler autentikasi **sebelum** mengecek `If-None-Match` (`304`), sehingga respons tidak dapat bocor antar-pengguna di browser yang sama maupun di CDN/proxy.
   - Saat logout di HO (`ho-app-shell.tsx:131-141`), `clearDeviceCacheByPrefix("")` membersihkan seluruh entri `localStorage` aplikasi sebelum mengarahkan ke `/login`.
5. **Keamanan Open Redirect & Parameterized SQL:**  
   - Validasi `next` pada `/login` (`ho-app-shell.tsx:176-178` & `login/page.tsx:25-27`) memastikan path diawali `"/"` *(catatan kecil: tambahkan `!nextParam.startsWith("//")` untuk menutup sempurna skema protocol-relative URL)*.
   - Seluruh query database di `ho_executive.rs` dan `tempad_corp.rs` menggunakan *bound parameters* SQLx (`$1, $2, ...`), bebas dari *SQL Injection*.

### B. Keterbatasan Visibilitas Audit
- Isi aktual variabel environment produksi di dashboard Railway (`HO_AUTH_SECRET`, `TEMPAD_AUTH_SECRET`, `GOOGLE_OAUTH_CLIENT_ID`, `TEMPAD_ALLOWED_EMAILS`, `COOKIE_SECURE`) tidak dibaca demi menjaga kerahasiaan kredensial dan berada di luar kode sumber repo.
- Pengaturan OAuth Consent Screen di Google Cloud Console (*Internal* vs *External*, daftar *Authorized JavaScript Origins*) tidak terlihat dari repositori.
- Konfigurasi aktif PostgREST / Data API di dashboard Supabase (apakah skema `public` diekspos ke publik atau sudah dimatikan) berada di luar repo.

---

## 5. Matriks Uji Validasi & Regresi (Aman di Staging)

| ID Uji | Area | Jenis | Skenario Pengujian (Tanpa Payload Serangan) | Hasil yang Diharapkan |
|---|---|---|---|---|
| **QA-01** | `/nasional/` | Positif | Buka `/nasional/` pada profil Chrome yang login akun `@sat.co.id` (kondisi belum punya cookie `tempad_corp_session`), lalu setujui Google One Tap. | Sesi `tempad_corp_session` terbentuk (`HttpOnly`, `Secure`), dan **data tabel Region langsung tampil otomatis** tanpa pesan error `401` sisa pra-login *(memverifikasi perbaikan M-01)*. |
| **QA-02** | `/nasional/` | Positif | Tutup tab lalu buka kembali `/nasional/` dan `/region/?r=REGION%201` di browser yang sama. | Halaman langsung terbuka otomatis (0 klik) tanpa menampilkan layar login ulang. |
| **QA-03** | `/nasional/` | Negatif | Buka `/nasional/` menggunakan profil browser dengan akun `@gmail.com` pribadi lalu coba masuk dengan Google. | Server mengembalikan `403 Forbidden` dengan pesan penolakan domain; tidak ada cookie `tempad_corp_session` yang diterbitkan. |
| **QA-04** | `/nasional/` | Negatif | Panggil langsung `GET /api/corp/hierarchy?level=nasional` di jendela Incognito tanpa cookie sesi. | Server menolak dengan `401 Unauthorized` dan tidak membocorkan data tiket/cabang. |
| **QA-05** | `/nasional/` | Negatif | Setelah login `@sat.co.id`, klik tombol **Keluar**, lalu tekan tombol *Back* browser atau panggil `GET /api/corp/hierarchy`. | Cookie terhapus (`Max-Age=0`), API mengembalikan `401`, dan Google One Tap tidak memaksa auto-login ulang seketika (`disableAutoSelect`). |
| **QA-06** | `/eksekutif/` | Positif | Login sebagai `MANAGEMENT`, buka `/`, lalu uji seluruh 5 tab di `/eksekutif/` serta tombol **Salin Gambar**, **PNG**, **Salin Teks**, dan **Salin Laporan WA**. | Redirect mulus ke `/eksekutif/`, grafik ECharts tampil sesuai filter, file PNG terunduh dengan header judul/tanggal, dan teks laporan tersalin rapi. |
| **QA-07** | `/eksekutif/` | Negatif (BFLA) | Login sebagai akun `pic` biasa dan sebagai `super_admin`, lalu akses `/eksekutif/` serta panggil `GET /api/executive/overview` dan `GET /api/executive/users`. | Seluruh endpoint mengembalikan `403 Forbidden`; UI mengarahkan keluar dari `/eksekutif/`. |
| **QA-08** | Hierarki Role | Negatif | Login sebagai `super_admin`, lalu coba ubah role/PIN/status akun `MANAGEMENT` lewat `/admin/` (`PATCH /api/admin/users`) **dan** coba ubah profil `MANAGEMENT` lewat `PATCH /api/profile`. | Kedua endpoint menolak dengan `403 Forbidden` *(memverifikasi perbaikan M-03)*. |
| **QA-09** | Isolasi Sesi | Negatif | Login `@sat.co.id` di TemPad, lalu akses `/eksekutif/` atau `/api/executive/overview` di browser yang sama tanpa login PIN HO. | Ditolak `401 Unauthorized` (sesi korporat TemPad tidak memberikan akses apa pun ke Portal HO/Eksekutif). |
| **QA-10** | Audit WA | Negatif (IDOR) | Login sebagai `PIC A`, buat 1 log WA (`OPENED`), lalu login sebagai `PIC B` dan coba konfirmasi ID log milik `PIC A` via `PATCH /api/wa/contact-log/{id}`. | Server menolak perubahan log milik PIC lain *(memverifikasi perbaikan M-04)*. |

---

## 6. Checklist Konfigurasi di Luar Repo (Wajib Dicek Manual)

- [ ] **Ganti Segera PIN Default `MANAGEMENT` (`123456`):** Masuk ke akun `MANAGEMENT` di produksi Railway -> buka menu **Akun Petinggi -> Reset PIN** -> ganti dari `123456` ke PIN 6 digit non-sekuensial yang hanya diketahui Petinggi.
- [ ] **Google Cloud Console — OAuth Consent Screen:** Jika seluruh pengguna yang berhak mengakses `/nasional/` berada di bawah organisasi Google Workspace `@sat.co.id`, set **User Type = `Internal`** di Google Cloud Console. Pengaturan `Internal` membuat Google sendiri menolak login dari akun di luar organisasi `@sat.co.id` bahkan sebelum token dikirim ke backend Anda.
- [ ] **Google Cloud Console — Authorized JavaScript Origins:** Pastikan **hanya** berisi domain HTTPS resmi TemPad produksi (mis. `https://tempad-sapa-production.up.railway.app`) tanpa domain liar; hapus `http://localhost:8081` dari Client ID produksi (gunakan Client ID terpisah untuk development lokal).
- [ ] **Railway Variables (`MONITORING-SAPA-Evo` & `TemPad-SAPA`):**
  - Pastikan `HO_AUTH_SECRET` dan `TEMPAD_AUTH_SECRET` masing-masing menggunakan string acak kriptografis minimal 32+ karakter dan **berbeda satu sama lain**.
  - Pastikan `GOOGLE_OAUTH_CLIENT_ID` terpasang di service `TemPad-SAPA` (dan juga di `MONITORING-SAPA-Evo` apabila menjalankan `APP_MODE=dual` atau `host`).
  - Isi `TEMPAD_ALLOWED_EMAILS` apabila akses `/nasional/` hanya diperuntukkan bagi daftar email manajemen tertentu (bukan seluruh staf `@sat.co.id`).
- [ ] **Supabase Dashboard (Security Advisor / RLS):** Setelah mengaktifkan RLS pada `tempad_ac_sessions` dan `wa_contact_logs`, buka **Supabase Dashboard -> Advisors -> Security Advisor** untuk memastikan **0 tabel `public` berstatus `RLS Disabled`**.
