import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getTodayDateWIB } from "@/lib/utils";
import type {
  DropdownOption,
  MonitoringTicket,
  PicRecapItem,
} from "@/types/database";

export const SLA_OPTIONS = [
  "1. < 30 Menit",
  "2. > 30 Menit",
  "3. > 45 Menit",
  "4. > 1 Jam",
  "5. > 2 Jam",
  "6. > 6 Jam",
  "7. > 12 Jam",
] as const;

export const STANDARD_HOURS = [
  "06.00",
  "07.00",
  "08.00",
  "09.00",
  "10.00",
  "11.00",
  "12.00",
  "13.00",
  "14.00",
  "15.00",
  "16.00",
  "17.00",
  "18.00",
  "19.00",
  "20.00",
  "21.00",
  "22.00",
  "23.00",
] as const;

export type GroupedDropdownOptions = Record<string, string[]>;

export interface InitialDashboardData {
  tanggal: string;
  tickets: MonitoringTicket[];
  totalCount: number;
  pageSize: number;
  totalPages: number;
  recap: PicRecapItem[];
  dropdowns: GroupedDropdownOptions;
  activePics: string[];
}

export async function getInitialDashboardData(
  initialPic: string = "ALL",
  initialViewMode: "ac" | "store" | "shipment" = "ac"
): Promise<InitialDashboardData> {
  const tanggal = getTodayDateWIB();
  const pageSize = 25;
  const supabase = getSupabaseAdmin();

  let ticketsQuery = supabase
    .from("monitoring_tickets")
    .select(
      "id, tanggal, jam, tipe, shipment, kode_toko, nama_toko, cabang, region, nama_konsumen, payment, status_order_pusat, order_type, ship_date, ship_hour, sla, nama_ac, no_ac, nama_am, no_am, pod_ac, apv_am, pic, status, kondisi_motor, jumlah_personil, nama_pejabat, kendala, grouping, status_konfirmasi_toko, input_pusat_bantuan, kategori_pusat_bantuan, input_admin_tools, gli, updated_by, updated_at",
      { count: "exact" }
    )
    .eq("tanggal", tanggal);

  if (initialPic && initialPic !== "ALL") {
    if (initialPic === "Belum Dipetakan") {
      ticketsQuery = ticketsQuery.or("pic.is.null,pic.eq.");
    } else {
      ticketsQuery = ticketsQuery.eq("pic", initialPic);
    }
  }

  const [ticketsRes, initialRecapRes, dropdownRes, usersRes] = await Promise.all([
    initialViewMode === "shipment"
      ? ticketsQuery
          .order("jam", { ascending: false })
          .order("nama_ac", { ascending: true })
          .order("kode_toko", { ascending: true })
          .order("shipment", { ascending: true })
          .range(0, pageSize - 1)
      : Promise.resolve({ data: [], count: 0, error: null }),
    supabase.rpc("get_pic_recap", {
      p_tanggal: tanggal,
      p_tipe: null,
      p_jam: null,
      p_hide_sampai_tujuan: false,
    }),
    supabase
      .from("dropdown_options")
      .select("id, kategori, label, urutan, is_active")
      .eq("is_active", true)
      .order("urutan", { ascending: true }),
    supabase
      .from("users_pic")
      .select("nama")
      .eq("is_active", true)
      .order("nama", { ascending: true }),
  ]);

  let recapRes = initialRecapRes;

  if (
    recapRes.error &&
    recapRes.error.message.toLowerCase().includes("could not find the function")
  ) {
    recapRes = await supabase.rpc("get_pic_recap", {
      p_tanggal: tanggal,
      p_tipe: null,
      p_jam: null,
    });
  }

  if (ticketsRes.error) throw new Error(ticketsRes.error.message);
  if (recapRes.error) throw new Error(recapRes.error.message);
  if (dropdownRes.error) throw new Error(dropdownRes.error.message);
  if (usersRes.error) throw new Error(usersRes.error.message);

  const dropdowns: GroupedDropdownOptions = {};
  for (const item of (dropdownRes.data ?? []) as DropdownOption[]) {
    if (!dropdowns[item.kategori]) {
      dropdowns[item.kategori] = [];
    }
    dropdowns[item.kategori].push(item.label);
  }

  const recap = ((recapRes.data ?? []) as Array<{
    pic: string;
    total_tiket: number | string;
    pending_tiket: number | string;
    selesai_tiket: number | string;
  }>).map<PicRecapItem>((r) => ({
    pic: r.pic,
    total_tiket: Number(r.total_tiket ?? 0),
    pending_tiket: Number(r.pending_tiket ?? 0),
    selesai_tiket: Number(r.selesai_tiket ?? 0),
  }));

  const picSet = new Set<string>();
  for (const r of recap) picSet.add(r.pic);
  for (const u of usersRes.data ?? []) {
    if (u.nama) picSet.add(u.nama);
  }

  const totalCount = ticketsRes.count ?? 0;

  return {
    tanggal,
    tickets: (ticketsRes.data ?? []) as MonitoringTicket[],
    totalCount,
    pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    recap,
    dropdowns,
    activePics: Array.from(picSet),
  };
}
