import { translateErrorToFriendly, type FriendlyError } from "@/lib/error-messages";
import { getSupabaseAdmin, getSupabaseConfigStatus } from "@/lib/supabase/server";

export interface TableHealth {
  name: string;
  label: string;
  description: string;
  ready: boolean;
  count: number | null;
}

export interface SystemHealthReport {
  envConfigured: boolean;
  missingVars: string[];
  dbConnected: boolean;
  allTablesReady: boolean;
  tables: TableHealth[];
  friendlyError: FriendlyError | null;
}

const REQUIRED_TABLES: Array<{
  name: string;
  label: string;
  description: string;
}> = [
  {
    name: "users_pic",
    label: "Akun PIC & Admin",
    description: "Menyimpan nama petugas PIC, anak magang, dan PIN login.",
  },
  {
    name: "master_cabang_pic",
    label: "Pembagian Cabang -> PIC",
    description: "Memetakan cabang otomatis ke PIC penanggung jawab saat upload data.",
  },
  {
    name: "master_toko",
    label: "Master Toko Nasional",
    description: "Daftar kode toko, nama toko, serta kontak AC dan AM.",
  },
  {
    name: "dropdown_options",
    label: "Opsi Pilihan Form",
    description: "Pilihan standar untuk Status, Kendala, Grouping, dan Konfirmasi Toko.",
  },
  {
    name: "monitoring_tickets",
    label: "Data Tiket Monitoring (DS & REG)",
    description: "Tabel utama seluruh pesanan harian yang dipantau per jam.",
  },
];

export async function checkSystemHealth(): Promise<SystemHealthReport> {
  const config = getSupabaseConfigStatus();

  if (!config.configured) {
    return {
      envConfigured: false,
      missingVars: config.missingVars,
      dbConnected: false,
      allTablesReady: false,
      tables: REQUIRED_TABLES.map((t) => ({
        ...t,
        ready: false,
        count: null,
      })),
      friendlyError: {
        title: "Koneksi Database Supabase Belum Diatur",
        reason: `Variabel pengaturan (${config.missingVars.join(", ")}) belum diisi di file .env.local.`,
        action:
          "Salin file .env.example menjadi .env.local, isi URL dan Service Role Key dari Supabase Dashboard, lalu restart server (npm run dev).",
      },
    };
  }

  try {
    const supabase = getSupabaseAdmin();

    const tableResults = await Promise.all(
      REQUIRED_TABLES.map(async (table) => {
        const { count, error } = await supabase
          .from(table.name)
          .select("*", { count: "exact", head: true });

        if (error) {
          return {
            ...table,
            ready: false,
            count: null,
            errorMessage: error.message,
          };
        }

        return {
          ...table,
          ready: true,
          count: count ?? 0,
          errorMessage: null,
        };
      })
    );

    const firstError = tableResults.find((t) => t.errorMessage);
    const allTablesReady = tableResults.every((t) => t.ready);

    return {
      envConfigured: true,
      missingVars: [],
      dbConnected: true,
      allTablesReady,
      tables: tableResults.map((t) => ({
        name: t.name,
        label: t.label,
        description: t.description,
        ready: t.ready,
        count: t.count,
      })),
      friendlyError: firstError
        ? translateErrorToFriendly(
            new Error(firstError.errorMessage ?? "Tabel belum tersedia"),
            "memeriksa tabel database"
          )
        : null,
    };
  } catch (error) {
    return {
      envConfigured: true,
      missingVars: [],
      dbConnected: false,
      allTablesReady: false,
      tables: REQUIRED_TABLES.map((t) => ({
        ...t,
        ready: false,
        count: null,
      })),
      friendlyError: translateErrorToFriendly(error, "menghubungi Supabase"),
    };
  }
}
