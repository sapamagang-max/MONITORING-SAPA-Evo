export interface FriendlyError {
  title: string;
  reason: string;
  action: string;
}

export function translateErrorToFriendly(
  error: unknown,
  context: string = "memproses data"
): FriendlyError {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : JSON.stringify(error ?? "");

  const lower = rawMessage.toLowerCase();

  if (lower.includes("auth_secret")) {
    return {
      title: "Kunci Keamanan Login (AUTH_SECRET) Belum Diatur",
      reason:
        "Variabel AUTH_SECRET di file .env.local belum diisi atau kurang dari 16 karakter.",
      action:
        "Buka file .env.local lalu isi AUTH_SECRET dengan kombinasi huruf/angka acak minimal 32 karakter, kemudian restart server.",
    };
  }

  if (
    lower.includes("supabase") &&
    (lower.includes("belum diisi") || lower.includes("missing") || lower.includes("invalid url"))
  ) {
    return {
      title: "Koneksi Database Belum Diatur",
      reason:
        "File pengaturan .env.local belum berisi alamat URL atau kunci rahasia Supabase yang valid.",
      action:
        "Salin file .env.example menjadi .env.local, lalu isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY dari Dashboard Supabase Anda.",
    };
  }

  if (lower.includes("fetch failed") || lower.includes("enotfound") || lower.includes("network")) {
    return {
      title: `Gagal Terhubung ke Server saat ${context}`,
      reason:
        "Koneksi internet terputus, alamat server Supabase salah, atau server database sedang tidak dapat dijangkau.",
      action:
        "Periksa koneksi internet Anda, pastikan proyek Supabase dalam keadaan aktif (tidak di-pause), lalu coba muat ulang halaman.",
    };
  }

  if (lower.includes("permission denied") || lower.includes("42501")) {
    return {
      title: `Izin Akses Tabel Database Ditolak saat ${context}`,
      reason:
        "Kunci server (service_role) di Supabase belum diberi izin baca/tulis pada tabel di schema public.",
      action:
        "Buka Supabase SQL Editor lalu jalankan file supabase/002_grant_service_role.sql (perintah GRANT ALL ... TO service_role).",
    };
  }

  if (lower.includes("column") && lower.includes("does not exist")) {
    return {
      title: `Struktur Kolom Tabel Perlu Diperbarui saat ${context}`,
      reason: `Tabel sudah ada, tetapi ada kolom baru yang belum ditambahkan di database (${rawMessage}).`,
      action:
        "Buka Supabase SQL Editor lalu jalankan isi file supabase/004_sync_monitoring_columns.sql, kemudian coba upload kembali.",
    };
  }

  if (lower.includes("relation") && lower.includes("does not exist")) {
    return {
      title: "Tabel Database Belum Dibuat",
      reason:
        "Database Supabase sudah terhubung, tetapi tabel yang dibutuhkan aplikasi belum tersedia.",
      action:
        "Buka Supabase SQL Editor lalu jalankan seluruh isi file supabase/001_init_schema.sql.",
    };
  }

  if (lower.includes("duplicate key") || lower.includes("23505")) {
    return {
      title: `Data Duplikat Ditemukan saat ${context}`,
      reason:
        "Data dengan kode atau kombinasi yang sama persis sudah tercatat sebelumnya di sistem.",
      action:
        "Periksa kembali input Anda agar tidak memasukkan nama, kode toko, atau nomor shipment yang sama dua kali.",
    };
  }

  if (lower.includes("foreign key") || lower.includes("23503")) {
    return {
      title: `Data Referensi Tidak Ditemukan saat ${context}`,
      reason:
        "Data yang Anda pilih merujuk ke cabang atau master data lain yang belum terdaftar.",
      action:
        "Pastikan nama cabang sudah didaftarkan terlebih dahulu di menu Admin -> Pembagian Cabang.",
    };
  }

  if (lower.includes("unauthorized") || lower.includes("jwt") || lower.includes("sesi")) {
    return {
      title: "Sesi Login Sudah Berakhir",
      reason:
        "Masa aktif login (12 jam) telah habis atau Anda belum masuk dengan PIN PIC.",
      action: "Silakan login ulang dengan memilih nama PIC dan memasukkan PIN Anda.",
    };
  }

  return {
    title: `Terjadi Kendala saat ${context}`,
    reason: rawMessage
      ? `Sistem melaporkan kendala teknis: "${rawMessage}"`
      : "Terjadi gangguan yang tidak terduga pada sistem.",
    action:
      "Coba ulangi beberapa saat lagi. Jika masih berulang, catat pesan di atas dan hubungi Super Admin.",
  };
}
