import type { InfoPopupContent } from "@/components/ui/info-popup";

export const HELP_CONTENT = {
  bentoHome: {
    title: "Panduan Menu Utama (Bento Grid PIC)",
    subtitle: "Ringkasan pribadi sesuai akun PIC yang sedang login",
    summary:
      "Halaman ini menampilkan ringkasan pesanan dan cabang khusus untuk akun Anda. Setiap kotak diberi nomor dan nama (#01 s/d #09) agar mudah disesuaikan di masa depan.",
    items: [
      {
        title: "Kotak Berisi Data Aktif (#01 – #06)",
        description:
          "Menampilkan jumlah pesanan Anda hari ini, rincian DS vs REG, daftar lengkap 7 kategori SLA (dengan 7. > 12 Jam di paling atas berwarna merah sebagai prioritas utama), daftar cabang yang Anda pegang, tombol cepat Monitoring, serta ringkasan live pengajuan REQ BATAL dan Barang Diterima Tidak Bisa POD dari AC/AM pada Kotak #06.",
      },
      {
        title: "Kotak Slot Kosong (#07 – #09)",
        description:
          "Sengaja disiapkan sebagai slot kosong bernomor. Anda bisa meminta kapan saja untuk mengisi kotak nomor tertentu dengan grafik, target shift, atau daftar prioritas baru.",
      },
    ],
    tip: "Untuk langsung memproses antrean pesanan Anda, klik tombol 'Buka Monitoring Saya' pada Kotak #01.",
  } satisfies InfoPopupContent,

  dashboard: {
    title: "Panduan Dashboard Monitoring SAPA",
    subtitle: "Tampilan ringkas Per AC, Per Toko, dan Per Shipment",
    summary:
      "Data ribuan pesanan dikelompokkan otomatis agar mudah dipantau. Pilih mode tampilan sesuai kebutuhan kerja Anda.",
    items: [
      {
        title: "3 Mode Tampilan: Per AC, Per Toko, & Per Shipment",
        description:
          "Default menampilkan Per AC (berapa jumlah Toko dan total Shipment tiap AC). Pindah ke Per Toko untuk fokus per toko, atau Per Shipment untuk daftar tiket mentah.",
      },
      {
        title: "Popup Detail AC / Toko (Persimpel vs Perjelas)",
        description:
          "Klik baris AC atau Toko mana saja untuk membuka Popup Detail yang rapi. Gunakan tombol Persimpel / Perjelas untuk melihat ringkasan per toko atau membuka semua detail shipment di dalamnya, lalu klik shipment untuk edit.",
      },
      {
        title: "Kartu Rekap PIC & Filter Cepat",
        description:
          "Klik kartu nama PIC untuk menyaring data cabang Anda, atau saring berdasarkan Tanggal, Tipe (DS/REG), Jam Tarikan, SLA, dan pencarian cepat.",
      },
    ],
    tip: "Semua perubahan status dan kendala otomatis mencatat nama Anda dan waktu simpan sebagai riwayat kerja tim.",
  } satisfies InfoPopupContent,

  uploadTickets: {
    title: "Panduan Upload Data Pesanan Per Jam",
    subtitle: "Format CSV / Excel (.xlsx) dari Dashboard SAPA Pusat",
    summary:
      "Gunakan menu ini setiap jam untuk memasukkan file export pesanan terbaru. File dibaca langsung di browser agar proses cepat dan hemat kuota.",
    items: [
      {
        title: "Tanggal Otomatis & Jam Fleksibel",
        description:
          "Tanggal otomatis memakai hari ini (WIB). Jam tarikan juga terisi otomatis jam sekarang, dan bisa diubah lewat tombol 'Ubah Manual' jika perlu.",
      },
      {
        title: "Pemisahan Otomatis DS & REG",
        description:
          "Anda tidak perlu memisahkan file DS dan REG. Nama toko berawalan 'DS ...' otomatis masuk kategori DS, dan sisanya masuk REG.",
      },
      {
        title: "Deteksi Duplikat & Smart Upsert (Catatan PIC Aman)",
        description:
          "Jika file jam yang sama di-upload ulang, sistem akan menampilkan rincian jelas: berapa data Baru Masuk, Diperbarui (karena SLA/status Pusat berubah), Sudah Ada & Sama (dilewati), Kembar di File, dan Baris Kosong. Status serta kendala yang sudah diisi PIC tidak pernah tertimpa.",
      },
    ],
    tip: "Nomor HP AC & AM otomatis dilengkapi dari Master Toko berdasarkan kode toko.",
  } satisfies InfoPopupContent,

  uploadContacts: {
    title: "Panduan Update Kontak AC & AM Bulanan",
    subtitle: "Pembaruan Master Toko dari file DataKontakAC&AM",
    summary:
      "Gunakan fitur ini setiap awal bulan (atau saat ada AC/AM pindah toko) agar tombol Copy No AC, No AM, dan No Toko di panel edit selalu memakai nomor terbaru.",
    items: [
      {
        title: "Perapian Nomor HP Otomatis",
        description:
          "Nomor yang kehilangan angka 0 di depan akibat format Excel (misal 81294665251) otomatis dirapikan menjadi 081294665251.",
      },
      {
        title: "Aman untuk Pembagian Cabang",
        description:
          "Upload kontak hanya memperbarui nama toko, nomor toko, nama & nomor AC, serta nama & nomor AM tanpa menghapus pengaturan cabang.",
      },
    ],
    tip: "Fitur ini khusus akun Super Admin agar data kontak nasional tetap terkontrol.",
  } satisfies InfoPopupContent,

  adminUsers: {
    title: "Panduan Kelola Akun PIC & Reset PIN",
    subtitle: "Pengaturan akses petugas monitoring dan anak magang",
    summary:
      "Tambah akun petugas baru, ubah hak akses (PIC vs Super Admin), nonaktifkan akun yang sudah tidak bertugas, atau reset PIN jika ada yang lupa.",
    items: [
      {
        title: "PIN 4–6 Digit Angka",
        description:
          "Gunakan PIN 4 sampai 6 digit angka yang mudah diingat petugas. PIN disimpan dalam bentuk terenkripsi (aman).",
      },
      {
        title: "Perlindungan Akun Sendiri",
        description:
          "Anda tidak dapat menonaktifkan atau menurunkan role akun Super Admin yang sedang Anda pakai login agar akses Admin tidak terkunci.",
      },
    ],
  } satisfies InfoPopupContent,

  adminBranches: {
    title: "Panduan Kontrol Pembagian Cabang & Toko",
    subtitle: "Kontrol beban toko setiap PIC & anak magang (NEW PIC 2026)",
    summary:
      "Atur cabang mana yang ditangani oleh setiap PIC atau anak magang, pantau jumlah toko DS & REG per PIC, dan alihkan cabang dengan cepat lewat kolom Customize PIC.",
    items: [
      {
        title: "Muat 28 Cabang Nasional",
        description:
          "Gunakan tombol 'Muat 28 Cabang Nasional' untuk langsung mengisi daftar lengkap REGION 1–5 beserta Koordinator dan PIC bawaan.",
      },
      {
        title: "Customize PIC & Sinkronisasi Tiket",
        description:
          "Ubah dropdown 'Customize PIC' saat ada PIC libur atau dibantu anak magang, lalu klik 'Terapkan ke Tiket Hari Ini' agar tiket di dashboard langsung berpindah.",
      },
    ],
  } satisfies InfoPopupContent,

  adminStores: {
    title: "Panduan Master Toko Nasional",
    subtitle: "Pencarian dan pengeditan satuan data toko",
    summary:
      "Cari toko tertentu dari 20.000+ toko terdaftar berdasarkan kode toko, nama toko, nama AC, atau nama AM, lalu edit kontak atau cabang jika ada perubahan mendadak.",
    tip: "Untuk memperbarui ribuan toko sekaligus setiap bulan, gunakan menu Upload Data -> Update Kontak AC & AM Bulanan.",
  } satisfies InfoPopupContent,

  adminDropdowns: {
    title: "Panduan Opsi Dropdown Form Tiket",
    subtitle: "Menjaga keseragaman isian tim dan mencegah typo",
    summary:
      "Semua pilihan pada form edit tiket (Status, Kondisi Motor, Grouping, Konfirmasi Toko, Pusat Bantuan, Admin Tools) diatur dari daftar ini.",
    tip: "Jika suatu pilihan sudah tidak dipakai, sebaiknya klik 'Nonaktifkan' alih-alih menghapus agar riwayat tiket lama tetap terbaca.",
  } satisfies InfoPopupContent,

  adminCleanup: {
    title: "Panduan Bersihkan Data Lama (Hemat Kuota)",
    subtitle: "Menjaga penggunaan database di bawah batas Free Tier 500 MB",
    summary:
      "Setiap hari puluhan ribu pesanan masuk ke database. Hapus data lama (misal lebih dari 7 atau 14 hari) secara berkala agar sistem tetap cepat dan tidak penuh.",
    tip: "Wajib mengetik kata HAPUS sebagai pengaman agar tidak ada data hari ini yang terhapus tanpa sengaja.",
  } satisfies InfoPopupContent,

  setupFirstAdmin: {
    title: "Kenapa Harus Membuat Akun Super Admin Pertama?",
    subtitle: "Pengaturan awal sistem",
    summary:
      "Database belum memiliki akun petugas sama sekali. Akun pertama otomatis diberi hak Super Admin agar Anda bisa login, mengatur pembagian cabang, dan menambahkan akun PIC lainnya.",
    tip: "Form ini otomatis terkunci begitu akun Super Admin pertama selesai dibuat.",
  } satisfies InfoPopupContent,

  picProfile: {
    title: "Panduan Menu Profil & Direktori PIC",
    subtitle: "Lacak pemilik nomor kantor & atur settingan pribadi Anda",
    summary:
      "Menu ini memudahkan tim mencari nomor HP kantor PIC untuk mengetahui siapa pemiliknya, di Region mana ia bertugas, dan cabang mana saja yang dipegang.",
    items: [
      {
        title: "Tab Lacak Nomor Kantor & Direktori PIC",
        description:
          "Ketik nomor HP kantor (mis. 0812...), nama PIC, nama panggilan, region, atau nama cabang untuk melihat langsung detail pemilik nomor beserta daftar cabangnya.",
      },
      {
        title: "Tab Profil & Settingan Pribadi Saya",
        description:
          "Ubah nama panggilan, nomor kantor, jam shift, signature WA, tampilan default Monitoring, serta tambahkan settingan pribadi kustom sesuai kebutuhan Anda.",
      },
    ],
    tip: "Nama panggilan, nomor kantor, dan signature WA otomatis dipakai saat Anda mengirim pesan WA ke AC.",
  } satisfies InfoPopupContent,
} as const;
