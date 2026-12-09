import { SLA_OPTIONS } from "@/lib/dashboard/queries";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getTodayDateWIB } from "@/lib/utils";

export interface PicBranchItem {
  cabang: string;
  region: string | null;
  totalToko: number;
  dsToko: number;
  regToko: number;
}

export interface PicSlaBreakdownItem {
  sla: string;
  pendingCount: number;
}

export interface PicBentoSummary {
  tanggal: string;
  picName: string;
  myTotalTickets: number;
  myPendingTickets: number;
  myDoneTickets: number;
  myDsTickets: number;
  myRegTickets: number;
  myCriticalSlaPending: number;
  mySlaBreakdown: PicSlaBreakdownItem[];
  nationalTotalTickets: number;
  nationalPendingTickets: number;
  myBranches: PicBranchItem[];
  myTotalStores: number;
}

// Urutan paling tinggi/kritis di atas: 7. > 12 Jam paling pertama
const SLA_DESCENDING_ORDER = [...SLA_OPTIONS].reverse();

export async function getPicBentoSummary(
  picName: string
): Promise<PicBentoSummary> {
  const tanggal = getTodayDateWIB();
  const normalizedPic = picName.trim().toUpperCase();
  const supabase = getSupabaseAdmin();

  const slaCountPromises = SLA_DESCENDING_ORDER.map((slaLabel) =>
    supabase
      .from("monitoring_tickets")
      .select("id", { count: "exact", head: true })
      .eq("tanggal", tanggal)
      .eq("pic", normalizedPic)
      .eq("sla", slaLabel)
      .neq("status", "Selesai")
  );

  const [
    initialRecapRes,
    dsCountRes,
    regCountRes,
    branchesRes,
    statsRes,
    ...slaResults
  ] = await Promise.all([
    supabase.rpc("get_pic_recap", {
      p_tanggal: tanggal,
      p_tipe: null,
      p_jam: null,
      p_hide_sampai_tujuan: false,
    }),
    supabase
      .from("monitoring_tickets")
      .select("id", { count: "exact", head: true })
      .eq("tanggal", tanggal)
      .eq("pic", normalizedPic)
      .eq("tipe", "DS"),
    supabase
      .from("monitoring_tickets")
      .select("id", { count: "exact", head: true })
      .eq("tanggal", tanggal)
      .eq("pic", normalizedPic)
      .eq("tipe", "REG"),
    supabase
      .from("master_cabang_pic")
      .select("cabang, region")
      .eq("pic_default", normalizedPic)
      .order("cabang", { ascending: true }),
    supabase.rpc("get_branch_store_stats", { p_tanggal: tanggal }),
    ...slaCountPromises,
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

  if (recapRes.error) throw new Error(recapRes.error.message);
  if (dsCountRes.error) throw new Error(dsCountRes.error.message);
  if (regCountRes.error) throw new Error(regCountRes.error.message);
  if (branchesRes.error) throw new Error(branchesRes.error.message);

  const mySlaBreakdown: PicSlaBreakdownItem[] = SLA_DESCENDING_ORDER.map(
    (sla, idx) => {
      const res = slaResults[idx];
      if (res.error) throw new Error(res.error.message);
      return {
        sla,
        pendingCount: res.count ?? 0,
      };
    }
  );

  const myCriticalSlaPending = mySlaBreakdown
    .filter((item) => item.sla.startsWith("7.") || item.sla.startsWith("6."))
    .reduce((sum, item) => sum + item.pendingCount, 0);

  const recapRows = (recapRes.data ?? []) as Array<{
    pic: string;
    total_tiket: number | string;
    pending_tiket: number | string;
    selesai_tiket: number | string;
  }>;

  let myTotalTickets = 0;
  let myPendingTickets = 0;
  let myDoneTickets = 0;
  let nationalTotalTickets = 0;
  let nationalPendingTickets = 0;

  for (const r of recapRows) {
    const total = Number(r.total_tiket ?? 0);
    const pending = Number(r.pending_tiket ?? 0);
    const done = Number(r.selesai_tiket ?? 0);
    nationalTotalTickets += total;
    nationalPendingTickets += pending;

    if ((r.pic ?? "").trim().toUpperCase() === normalizedPic) {
      myTotalTickets = total;
      myPendingTickets = pending;
      myDoneTickets = done;
    }
  }

  const branchStatsMap = new Map<
    string,
    { total_toko: number; ds_toko: number; reg_toko: number }
  >();

  if (!statsRes.error && Array.isArray(statsRes.data)) {
    for (const s of statsRes.data) {
      branchStatsMap.set(String(s.cabang).trim().toUpperCase(), {
        total_toko: Number(s.total_toko ?? 0),
        ds_toko: Number(s.ds_toko ?? 0),
        reg_toko: Number(s.reg_toko ?? 0),
      });
    }
  }

  const myBranches: PicBranchItem[] = (branchesRes.data ?? []).map((b) => {
    const key = b.cabang.trim().toUpperCase();
    const stat = branchStatsMap.get(key);
    return {
      cabang: b.cabang,
      region: b.region ?? null,
      totalToko: stat?.total_toko ?? 0,
      dsToko: stat?.ds_toko ?? 0,
      regToko: stat?.reg_toko ?? 0,
    };
  });

  const myTotalStores = myBranches.reduce((sum, b) => sum + b.totalToko, 0);

  return {
    tanggal,
    picName: normalizedPic,
    myTotalTickets,
    myPendingTickets,
    myDoneTickets,
    myDsTickets: dsCountRes.count ?? 0,
    myRegTickets: regCountRes.count ?? 0,
    myCriticalSlaPending,
    mySlaBreakdown,
    nationalTotalTickets,
    nationalPendingTickets,
    myBranches,
    myTotalStores,
  };
}
